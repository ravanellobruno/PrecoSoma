import * as Clipboard from 'expo-clipboard';
import { File, Paths } from 'expo-file-system';
import * as Print from 'expo-print';
import * as Sharing from 'expo-sharing';

import { totalCents, type Item } from '@/db';
import { formatCents, formatDateTime, pluralize } from '@/lib/format';
import { buildXlsx, type Cell } from '@/lib/xlsx';

export type ExportFormat = 'pdf' | 'xlsx';

/** What is exported: the purchase as shown on screen, unsaved edits included. */
export type PurchaseExport = {
  name: string | null;
  place: string | null;
  category: string | null;
  purchasedAt: number;
  /** In the order shown on screen (newest first); exported in the order they were added. */
  items: Item[];
};

const pad = (n: number) => String(n).padStart(2, '0');

/** "compra-2026-12-11-1718", so exports of different purchases do not overwrite each other. */
function baseFileName(purchasedAt: number): string {
  const d = new Date(purchasedAt);
  return `compra-${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}-${pad(d.getHours())}${pad(d.getMinutes())}`;
}

/** Row of the table's titles: above it are "Compra", "Local", "Categoria", "Data" and a blank one. */
const TABLE_START_ROW = 6;

/**
 * One sheet: the name, place, category and date, then a table of the items with real numbers (prices shown
 * as R$), so the spreadsheet can sum and sort them; the total is a formula over the subtotals.
 */
export function purchaseXlsx(purchase: PurchaseExport): Uint8Array {
  const items = [...purchase.items].reverse();
  const firstItemRow = TABLE_START_ROW + 1;
  const lastItemRow = TABLE_START_ROW + items.length;
  const total = totalCents(purchase.items) / 100;

  const rows: Cell[][] = [
    [{ text: 'Compra', bold: true }, { text: purchase.name ?? '' }],
    [{ text: 'Local', bold: true }, { text: purchase.place ?? '' }],
    [{ text: 'Categoria', bold: true }, { text: purchase.category ?? '' }],
    [{ text: 'Data', bold: true }, { text: formatDateTime(purchase.purchasedAt) }],
    [],
    ['Descrição', 'Quantidade', 'Preço unitário', 'Subtotal'].map((text) => ({ text, bold: true })),
    ...items.map((item): Cell[] => [
      { text: item.description ?? '' },
      // "Sem quantidade": the price is the total paid, so the quantity is left blank.
      item.by_weight ? null : { number: item.quantity },
      { number: item.price_cents / 100, currency: true },
      { number: (item.price_cents * item.quantity) / 100, currency: true },
    ]),
    [],
    [
      { text: 'Total', bold: true },
      null,
      null,
      items.length > 0
        ? {
            formula: `SUM(D${firstItemRow}:D${lastItemRow})`,
            value: total,
            currency: true,
            bold: true,
          }
        : { number: 0, currency: true, bold: true },
    ],
  ];
  return buildXlsx({ name: 'Compra', rows, columnWidths: [40, 12, 16, 14] });
}

/**
 * The purchase as a message, to paste in a chat. The asterisks and dashes are WhatsApp's
 * formatting for bold and lists, and still read well elsewhere.
 */
export function purchaseText(purchase: PurchaseExport): string {
  const items = [...purchase.items].reverse().map((item) => {
    const subtotal = formatCents(item.price_cents * item.quantity);
    const price =
      item.by_weight || item.quantity === 1
        ? subtotal
        : `${item.quantity} x ${formatCents(item.price_cents)} = ${subtotal}`;
    return `- ${item.description ?? 'Sem descrição'}: ${price}`;
  });
  return [
    `*${purchase.name ?? 'Compra'}*`,
    ...(purchase.place ? [purchase.place] : []),
    ...(purchase.category ? [purchase.category] : []),
    formatDateTime(purchase.purchasedAt),
    '',
    ...items,
    '',
    `*Total: ${formatCents(totalCents(purchase.items))}* (${pluralize(items.length, 'item', 'itens')})`,
  ].join('\n');
}

export async function copyPurchaseText(purchase: PurchaseExport) {
  await Clipboard.setStringAsync(purchaseText(purchase));
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export function purchaseHtml(purchase: PurchaseExport): string {
  // The category goes last and labelled, so an import can tell it from the place.
  const details = [
    purchase.place,
    formatDateTime(purchase.purchasedAt),
    purchase.category && `Categoria: ${purchase.category}`,
  ]
    .filter((part): part is string => !!part)
    .map(escapeHtml)
    .join(' · ');
  const rows = [...purchase.items]
    .reverse()
    .map(
      (item) => `
        <tr>
          <td>${item.description ? escapeHtml(item.description) : '<span class="muted">Sem descrição</span>'}</td>
          <td class="num">${item.by_weight ? '—' : item.quantity}</td>
          <td class="num">${item.by_weight ? '—' : formatCents(item.price_cents)}</td>
          <td class="num">${formatCents(item.price_cents * item.quantity)}</td>
        </tr>`,
    )
    .join('');

  return `<!DOCTYPE html>
<html lang="pt-BR">
<head>
<meta charset="utf-8">
<style>
  @page { margin: 40px; }
  body { font-family: -apple-system, Roboto, 'Helvetica Neue', Arial, sans-serif; color: #1c1c1e; font-size: 12px; margin: 0; }
  h1 { font-size: 20px; margin: 0 0 4px; }
  .details { color: #6b6b70; margin: 0 0 20px; }
  table { width: 100%; border-collapse: collapse; }
  th { text-align: left; font-size: 11px; color: #6b6b70; font-weight: 600; border-bottom: 1px solid #c8c8cc; padding: 6px 4px; }
  td { border-bottom: 1px solid #ebebee; padding: 7px 4px; vertical-align: top; }
  th:first-child { width: 55%; }
  .num { text-align: right; white-space: nowrap; font-variant-numeric: tabular-nums; }
  th.num { text-align: right; }
  .muted { color: #9a9aa0; }
  tfoot td { border-bottom: none; border-top: 2px solid #1c1c1e; font-weight: 700; font-size: 14px; padding-top: 10px; }
  .count { color: #6b6b70; margin-top: 12px; }
</style>
</head>
<body>
  <h1>${escapeHtml(purchase.name ?? 'Compra')}</h1>
  <p class="details">${details}</p>
  <table>
    <thead>
      <tr><th>Descrição</th><th class="num">Qtd.</th><th class="num">Preço</th><th class="num">Subtotal</th></tr>
    </thead>
    <tbody>${rows}</tbody>
    <tfoot>
      <tr><td colspan="3">Total</td><td class="num">${formatCents(totalCents(purchase.items))}</td></tr>
    </tfoot>
  </table>
  <p class="count">${purchase.items.length} ${purchase.items.length === 1 ? 'item' : 'itens'}</p>
</body>
</html>`;
}

const SHARE_TYPES: Record<ExportFormat, { mimeType: string; UTI: string; dialogTitle: string }> = {
  pdf: { mimeType: 'application/pdf', UTI: 'com.adobe.pdf', dialogTitle: 'Compartilhar PDF' },
  xlsx: {
    mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    UTI: 'org.openxmlformats.spreadsheetml.sheet',
    dialogTitle: 'Compartilhar planilha',
  },
};

/** Writes the purchase as a PDF or Excel file and opens the system share sheet for it. */
export async function sharePurchase(purchase: PurchaseExport, format: ExportFormat) {
  const target = new File(Paths.cache, `${baseFileName(purchase.purchasedAt)}.${format}`);
  if (target.exists) target.delete();

  if (format === 'xlsx') {
    target.create();
    await target.write(purchaseXlsx(purchase));
  } else {
    // A4 at 72 PPI. The PDF is written under a random name; moved so it is shared with a clear one.
    const { uri } = await Print.printToFileAsync({
      html: purchaseHtml(purchase),
      width: 595,
      height: 842,
    });
    await new File(uri).move(target);
  }

  await Sharing.shareAsync(target.uri, SHARE_TYPES[format]);
}
