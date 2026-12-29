import { File } from 'expo-file-system';

import type { NewItemFields } from '@/db';
import { formatCents, formatDateTime, pluralize } from '@/lib/format';
import { readPdfText, type PdfText } from '@/lib/pdf-text';
import { readXlsx, type CellValue } from '@/lib/xlsx';

/** A purchase read from a file written by `sharePurchase` (see `export-purchase.ts`). */
export type PurchaseImport = {
  name: string | null;
  place: string | null;
  category: string | null;
  purchasedAt: number;
  /** In the order they were added, as in the file. */
  items: NewItemFields[];
};

const importTotalCents = ({ items }: PurchaseImport) =>
  items.reduce((sum, item) => sum + item.priceCents * item.quantity, 0);

/** "3 itens · R$ 12,00" */
export const describeImportItems = (purchase: PurchaseImport) =>
  `${pluralize(purchase.items.length, 'item', 'itens')} · ${formatCents(importTotalCents(purchase))}`;

/** The purchase in a few lines, to be checked before it is imported. */
export function describeImport(purchase: PurchaseImport): string {
  return [
    purchase.name,
    purchase.place,
    purchase.category,
    formatDateTime(purchase.purchasedAt),
    describeImportItems(purchase),
  ]
    .filter((line) => line !== null)
    .join('\n');
}

/** Why a file could not be imported, in words to show to the user. */
export class ImportError extends Error {}

const NOT_A_PURCHASE = 'Escolha um arquivo PDF ou Excel exportado pelo PreçoSoma.';

/** Far above any exported purchase; keeps a wrong file from freezing the app. */
const MAX_FILE_BYTES = 10 * 1024 * 1024;

const MIME_TYPES = [
  'application/pdf',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
];

/**
 * Opens the system's file picker and reads the purchase in the file chosen; null when none is.
 * Throws an `ImportError` when the file is not an exported purchase.
 */
export async function pickPurchase(): Promise<PurchaseImport | null> {
  const picked = await File.pickFileAsync({ mimeTypes: MIME_TYPES });
  if (picked.canceled) return null;
  if (picked.result.size > MAX_FILE_BYTES) throw new ImportError(NOT_A_PURCHASE);
  return parsePurchase(await picked.result.bytes());
}

/** Reads an exported purchase, PDF or Excel: told apart by how the file starts, not by its name. */
export function parsePurchase(bytes: Uint8Array): PurchaseImport {
  const start = String.fromCharCode(...bytes.subarray(0, 4));
  try {
    if (start === '%PDF') return parsePdf(readPdfText(bytes));
    if (start === 'PK\u0003\u0004') return parseSheets(readXlsx(bytes));
  } catch (error) {
    if (error instanceof ImportError) throw error;
    // Damaged, or written in a way the readers do not know: not one of the app's files.
  }
  throw new ImportError(NOT_A_PURCHASE);
}

/** Trimmed, with single spaces; null when there is nothing left. */
const clean = (text: string) => text.replace(/\s+/g, ' ').trim() || null;

/** "11/12/2026 às 17:18" -> timestamp; null when it is not a date. */
function parseDateTime(text: string): number | null {
  const match = /^(\d{1,2})\/(\d{1,2})\/(\d{4})(?:\s+(?:às\s+)?(\d{1,2}):(\d{2}))?/.exec(text.trim());
  if (!match) return null;
  const [day, month, year, hours, minutes] = match.slice(1).map((part) => Number(part ?? 0));
  const date = new Date(year, month - 1, day, hours, minutes);
  // Dates such as 31/02 roll over to another day.
  return date.getDate() === day && date.getMonth() === month - 1 ? date.getTime() : null;
}

/** "R$ 1.234,56", "1234,56" or "1234.56" -> 123456; null when it is not a price. */
function parseCents(text: string): number | null {
  let digits = text.replace(/R\$|\s/g, '');
  if (digits.includes(',') || /^\d{1,3}(\.\d{3})+$/.test(digits)) {
    digits = digits.replace(/\./g, '').replace(',', '.');
  }
  return /^\d+(\.\d+)?$/.test(digits) ? Math.round(Number(digits) * 100) : null;
}

// ---------------------------------------------------------------------------------------- Excel

/** Excel may have turned the date into its own: days since 1899-12-30, with no time zone. */
function fromExcelDate(days: number): number {
  const utc = new Date(Math.round((days - 25569) * 24 * 60) * 60 * 1000);
  return new Date(
    utc.getUTCFullYear(),
    utc.getUTCMonth(),
    utc.getUTCDate(),
    utc.getUTCHours(),
    utc.getUTCMinutes(),
  ).getTime();
}

/**
 * Reads the sheet of `purchaseXlsx`. It may have been edited since: the columns are found by their
 * titles, and what cannot be understood is pointed out by its row instead of being left out.
 */
function parseSheets(sheets: CellValue[][][]): PurchaseImport {
  const textAt = (row: CellValue[] | undefined, column: number) => clean(String(row?.[column] ?? ''));

  for (const sheet of sheets) {
    const rows = Array.from(sheet, (row) => row ?? []);
    const header = rows.findIndex(
      (row) => row.includes('Descrição') && row.includes('Preço unitário'),
    );
    if (header < 0) continue;

    const details = rows.slice(0, header);
    const detail = (label: string) => details.find((row) => textAt(row, 0) === label);
    const date = detail('Data')?.[1] ?? null;
    const purchasedAt =
      typeof date === 'number' ? fromExcelDate(date) : date === null ? null : parseDateTime(date);
    if (purchasedAt === null || !Number.isFinite(purchasedAt)) {
      throw new ImportError('A data da compra não está no formato dia/mês/ano às hora:minuto.');
    }

    const descriptionColumn = rows[header].indexOf('Descrição');
    const quantityColumn = rows[header].indexOf('Quantidade');
    const priceColumn = rows[header].indexOf('Preço unitário');
    const items: NewItemFields[] = [];
    for (let r = header + 1; r < rows.length; r++) {
      const row = rows[r];
      const description = textAt(row, descriptionColumn);
      const price = row[priceColumn] ?? null;
      const quantity = row[quantityColumn] ?? null;
      const noPrice = price === null || price === '';
      const noQuantity = quantity === null || quantity === '';
      // The total has neither, unlike an item described as "Total".
      if (description === 'Total' && noPrice && noQuantity) break;
      if (description === null && noPrice && noQuantity) continue;

      const cents = noPrice
        ? 0
        : typeof price === 'number'
          ? Math.round(price * 100)
          : parseCents(price);
      if (cents === null || cents < 0) {
        throw new ImportError(`O preço na linha ${r + 1} da planilha não é um valor válido.`);
      }
      if (noQuantity) {
        // "Sem quantidade": the price is the total paid.
        items.push({ description, priceCents: cents, quantity: 1, byWeight: true });
        continue;
      }
      const count = typeof quantity === 'number' ? quantity : Number(quantity.replace(',', '.'));
      if (!(count > 0)) {
        throw new ImportError(`A quantidade na linha ${r + 1} da planilha não é um número válido.`);
      }
      items.push(
        Number.isInteger(count)
          ? { description, priceCents: cents, quantity: count }
          : // Part of a unit, typed in the sheet (0,5 kg): the app only keeps what was paid.
            { description, priceCents: Math.round(cents * count), quantity: 1, byWeight: true },
      );
    }
    return {
      name: textAt(detail('Compra'), 1),
      place: textAt(detail('Local'), 1),
      // Missing in files exported before there were categories.
      category: textAt(detail('Categoria'), 1),
      purchasedAt,
      items,
    };
  }
  throw new ImportError(NOT_A_PURCHASE);
}

// ------------------------------------------------------------------------------------------ PDF

type Line = { y: number; size: number; texts: PdfText[] };

/** How far apart, in points, the baselines of one line may be: emoji push theirs down a little. */
const LINE_TOLERANCE = 4;

/** Groups the texts by line, from top to bottom, each still in the order it was drawn. */
function groupLines(texts: PdfText[]): Line[] {
  const lines: Line[] = [];
  for (const text of texts) {
    const line = lines.find((l) => Math.abs(l.y - text.y) <= LINE_TOLERANCE);
    if (line) {
      line.texts.push(text);
      line.size = Math.max(line.size, text.size);
    } else {
      lines.push({ y: text.y, size: text.size, texts: [text] });
    }
  }
  return lines.sort((a, b) => a.y - b.y);
}

const joinTexts = (texts: PdfText[]) => texts.map((t) => t.text).join('');

/** Puts back together a text wrapped over several lines: also broken after a hyphen or slash. */
const joinLines = (lines: string[]) =>
  clean(
    lines.reduce((text, line) => text + (/\S[-/]$/.test(text) ? '' : ' ') + line.trimStart(), ''),
  );

const PDF_HEADER = /^Descrição\s*Qtd\.\s*Preço\s*Subtotal$/;
const PDF_COUNT = /^(\d+) ite(?:m|ns)$/;
const MONEY = String.raw`R\$[\d.]+,\d{2}`;
/** Quantity, price and subtotal, without spaces; the first two are "—" in items with no quantity. */
const PDF_NUMBERS = new RegExp(`^(?:(\\d+)(${MONEY})|——)(${MONEY})$`);
const PDF_TOTAL = new RegExp(`^${MONEY}$`);

/**
 * Reads the page of `purchaseHtml`. The table is rebuilt from where its texts are: an item starts
 * at each line with numbers, and its description may go on for more lines, even on the next page.
 * The total and the number of items, also printed, then confirm that everything was read.
 */
function parsePdf(pages: PdfText[][]): PurchaseImport {
  type Row = { description: string[]; quantity: number | null; priceCents: number };
  const rows: Row[] = [];
  const heading: Line[] = [];
  let total: number | null = null;
  let count: number | null = null;
  /** Where the number columns start; what is left of it is a description. */
  let numbersX: number | null = null;

  for (const page of pages) {
    const lines = groupLines(page);
    const headerIndex = lines.findIndex((line) => PDF_HEADER.test(joinTexts(line.texts).trim()));
    if (headerIndex >= 0) {
      // The title "Qtd." may be drawn in pieces; its first one starts with the Q.
      const quantityTitle = lines[headerIndex].texts.find((t) => t.text.trimStart()[0] === 'Q');
      if (!quantityTitle) break;
      // A quantity of three digits is about as wide as its title; descriptions end further left.
      numbersX = quantityTitle.x - 3;
      if (rows.length === 0 && heading.length === 0) heading.push(...lines.slice(0, headerIndex));
    }
    if (numbersX === null) {
      heading.push(...lines);
      continue;
    }

    const isNumber = (t: PdfText) => t.x >= numbersX!;
    // Once the table's total shows up on the page, only the number of items can follow.
    let afterTotal = false;
    for (const line of lines.slice(headerIndex + 1)) {
      const description = joinTexts(line.texts.filter((t) => !isNumber(t)));
      const numbers = joinTexts(line.texts.filter(isNumber)).replace(/\s/g, '');

      const item = PDF_NUMBERS.exec(numbers);
      if (item) {
        const subtotal = parseCents(item[3])!;
        const quantity = item[1] ? Number(item[1]) : null;
        const priceCents = item[2] ? parseCents(item[2])! : subtotal;
        if (priceCents * (quantity ?? 1) !== subtotal) throw new ImportError(NOT_A_PURCHASE);
        rows.push({ description: [description], quantity, priceCents });
      } else if (PDF_TOTAL.test(numbers) && description.trim() === 'Total') {
        // Repeated at the bottom of every page.
        total = parseCents(numbers);
        afterTotal = true;
      } else if (numbers === '') {
        const printedCount = PDF_COUNT.exec(description.trim());
        // The number of items may be alone on the last page.
        if (printedCount && (afterTotal || (headerIndex < 0 && page === pages.at(-1)))) {
          count = Number(printedCount[1]);
        } else if (!afterTotal) {
          rows.at(-1)?.description.push(description);
        }
      } else {
        throw new ImportError(NOT_A_PURCHASE);
      }
    }
  }

  const sum = rows.reduce((cents, row) => cents + row.priceCents * (row.quantity ?? 1), 0);
  if (total !== sum || count !== rows.length) throw new ImportError(NOT_A_PURCHASE);

  // The name is the title, in larger letters; below it come the place, if any, the date and
  // the category, if any.
  const titleSize = Math.max(...heading.map((line) => line.size));
  const isTitle = (line: Line) => line.size > titleSize * 0.8;
  const textOf = (lines: Line[]) => joinLines(lines.map((line) => joinTexts(line.texts)));
  const name = textOf(heading.filter(isTitle));
  const details = /^(?:(.*) [·∙•] )?(\d{2}\/\d{2}\/\d{4} às \d{2}:\d{2})(?: [·∙•] Categoria: (.+))?$/.exec(
    textOf(heading.filter((line) => !isTitle(line))) ?? '',
  );
  const purchasedAt = details && parseDateTime(details[2]);
  if (!details || purchasedAt === null) throw new ImportError(NOT_A_PURCHASE);

  return {
    // What is printed when the purchase has no name, and the item no description.
    name: name === 'Compra' ? null : name,
    place: details[1] ?? null,
    category: details[3] ?? null,
    purchasedAt,
    items: rows.map(({ description, quantity, priceCents }) => {
      const text = joinLines(description);
      return {
        description: text === 'Sem descrição' ? null : text,
        priceCents,
        quantity: quantity ?? 1,
        byWeight: quantity === null,
      };
    }),
  };
}
