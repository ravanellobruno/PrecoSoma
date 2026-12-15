/**
 * Writes and reads Excel workbooks (.xlsx): a zip of a few XML files. Just what exporting and
 * importing a purchase need — one sheet with text, numbers shown as R$, bold rows, a formula and
 * column widths when writing; the plain values of the cells when reading.
 */

import { strFromU8, strToU8, unzipSync, zipSync } from 'fflate';

export type Cell =
  | null
  | { text: string; bold?: boolean }
  /** `currency` shows it as R$ (in the spreadsheet's locale: "R$ 1.234,56" in Portuguese). */
  | { number: number; currency?: boolean; bold?: boolean }
  /** `value` is shown until the spreadsheet recalculates. */
  | { formula: string; value: number; currency?: boolean; bold?: boolean };

export type Sheet = {
  name: string;
  rows: Cell[][];
  /** Width of each column, in characters. */
  columnWidths?: number[];
};

// Indexes into `cellXfs` in STYLES.
const STYLE_TEXT = 0;
const STYLE_BOLD = 1;
const STYLE_CURRENCY = 2;
const STYLE_BOLD_CURRENCY = 3;

const STYLES = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
<numFmts count="1"><numFmt numFmtId="164" formatCode="&quot;R$&quot;\\ #,##0.00"/></numFmts>
<fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><name val="Calibri"/></font></fonts>
<fills count="2"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill></fills>
<borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders>
<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>
<cellXfs count="4">
<xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>
<xf numFmtId="0" fontId="1" fillId="0" borderId="0" xfId="0" applyFont="1"/>
<xf numFmtId="164" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/>
<xf numFmtId="164" fontId="1" fillId="0" borderId="0" xfId="0" applyNumberFormat="1" applyFont="1"/>
</cellXfs>
<cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles>
</styleSheet>`;

const CONTENT_TYPES = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
<Default Extension="xml" ContentType="application/xml"/>
<Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>
<Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>
<Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>
</Types>`;

const ROOT_RELS = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/>
</Relationships>`;

const WORKBOOK_RELS = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/>
<Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>
</Relationships>`;

function escapeXml(value: string): string {
  return (
    value
      // Control characters are not allowed in XML at all.
      .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
  );
}

/** 0 -> "A", 25 -> "Z", 26 -> "AA". */
export function columnName(index: number): string {
  let name = '';
  for (let n = index + 1; n > 0; n = Math.floor((n - 1) / 26)) {
    name = String.fromCharCode(65 + ((n - 1) % 26)) + name;
  }
  return name;
}

function cellXml(cell: Cell, ref: string): string {
  // Empty cells are still written: some viewers (Quick Look, for one) stop reading the sheet at a
  // row whose first cell is missing.
  if (cell === null) return `<c r="${ref}"/>`;
  if ('text' in cell) {
    if (cell.text === '') return `<c r="${ref}"/>`;
    const style = cell.bold ? ` s="${STYLE_BOLD}"` : '';
    // Inline strings: no shared strings table needed.
    return `<c r="${ref}" t="inlineStr"${style}><is><t xml:space="preserve">${escapeXml(cell.text)}</t></is></c>`;
  }
  const style = cell.currency
    ? cell.bold
      ? STYLE_BOLD_CURRENCY
      : STYLE_CURRENCY
    : cell.bold
      ? STYLE_BOLD
      : STYLE_TEXT;
  const s = style === STYLE_TEXT ? '' : ` s="${style}"`;
  if ('formula' in cell) {
    return `<c r="${ref}"${s}><f>${escapeXml(cell.formula)}</f><v>${cell.value}</v></c>`;
  }
  return `<c r="${ref}"${s}><v>${cell.number}</v></c>`;
}

function sheetXml(sheet: Sheet): string {
  const cols = sheet.columnWidths?.length
    ? `<cols>${sheet.columnWidths
        .map((w, i) => `<col min="${i + 1}" max="${i + 1}" width="${w}" customWidth="1"/>`)
        .join('')}</cols>`
    : '';
  const rows = sheet.rows
    .map((row, r) =>
      row.length === 0
        ? ''
        : `<row r="${r + 1}">${row.map((cell, c) => cellXml(cell, `${columnName(c)}${r + 1}`)).join('')}</row>`,
    )
    .join('');
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">${cols}<sheetData>${rows}</sheetData></worksheet>`;
}

/** The workbook's bytes, ready to be written to a .xlsx file. */
export function buildXlsx(sheet: Sheet): Uint8Array {
  // Sheet names: at most 31 characters, none of : \ / ? * [ ].
  const name = escapeXml(sheet.name.replace(/[:\\/?*[\]]/g, ' ').slice(0, 31) || 'Planilha');
  const workbook = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets><sheet name="${name}" sheetId="1" r:id="rId1"/></sheets></workbook>`;

  return zipSync({
    '[Content_Types].xml': strToU8(CONTENT_TYPES),
    '_rels/.rels': strToU8(ROOT_RELS),
    'xl/workbook.xml': strToU8(workbook),
    'xl/_rels/workbook.xml.rels': strToU8(WORKBOOK_RELS),
    'xl/styles.xml': strToU8(STYLES),
    'xl/worksheets/sheet1.xml': strToU8(sheetXml(sheet)),
  });
}

/** What a cell holds: the result, for a formula; null when empty (or an error). */
export type CellValue = string | number | null;

/** A sheet larger than this, uncompressed, is not read: no purchase comes close. */
const MAX_XML_BYTES = 20 * 1024 * 1024;

const XML_ENTITIES: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" };

function unescapeXml(value: string): string {
  return value.replace(/&(?:#x([\da-f]+)|#(\d+)|(\w+));/gi, (entity, hex, decimal, name) => {
    if (name) return XML_ENTITIES[name] ?? entity;
    const code = hex ? parseInt(hex, 16) : Number(decimal);
    return code <= 0x10ffff ? String.fromCodePoint(code) : entity;
  });
}

/** The text in an element: its `<t>` parts together, without the phonetic guides (`<rPh>`). */
function textOf(xml: string): string {
  const parts = xml
    .replace(/<rPh\b[\s\S]*?<\/rPh>/g, '')
    .matchAll(/<t\b[^>]*?(?:\/>|>([\s\S]*?)<\/t>)/g);
  return unescapeXml([...parts].map((part) => part[1] ?? '').join(''));
}

const attribute = (attributes: string, name: string) =>
  new RegExp(`(?:^|\\s)${name}="([^"]*)"`).exec(attributes)?.[1];

/** "A" -> 0, "Z" -> 25, "AA" -> 26. */
const columnIndex = (name: string) =>
  [...name].reduce((index, letter) => index * 26 + letter.charCodeAt(0) - 64, 0) - 1;

function readCell(attributes: string, xml: string, sharedStrings: string[]): CellValue {
  const type = attribute(attributes, 't');
  if (type === 'inlineStr') return textOf(xml);
  const value = /<v\b[^>]*>([\s\S]*?)<\/v>/.exec(xml)?.[1];
  if (value === undefined || type === 'e') return null;
  if (type === 's') return sharedStrings[Number(value)] ?? null;
  if (type === 'str') return unescapeXml(value);
  const number = Number(value);
  return Number.isFinite(number) ? number : null;
}

/**
 * The cells of each sheet, by row and column, whichever program saved the file. Rows and cells left
 * out of the file are holes or null. Throws if it is not a workbook.
 */
export function readXlsx(bytes: Uint8Array): CellValue[][][] {
  const files = unzipSync(bytes, {
    filter: ({ name, originalSize }) =>
      originalSize <= MAX_XML_BYTES &&
      (name === 'xl/sharedStrings.xml' || /^xl\/worksheets\/[^/]+\.xml$/.test(name)),
  });
  const shared = files['xl/sharedStrings.xml'];
  const sharedStrings = shared
    ? [...strFromU8(shared).matchAll(/<si\b[^>]*?(?:\/>|>([\s\S]*?)<\/si>)/g)].map((match) =>
        textOf(match[1] ?? ''),
      )
    : [];
  const sheets = Object.keys(files).filter((name) => name !== 'xl/sharedStrings.xml');
  if (sheets.length === 0) throw new Error('Not an Excel workbook');

  return sheets.sort().map((name) => {
    const rows: CellValue[][] = [];
    const xml = strFromU8(files[name]);
    for (const row of xml.matchAll(/<row\b([^>]*?)(?:\/>|>([\s\S]*?)<\/row>)/g)) {
      const cells: CellValue[] = [];
      for (const cell of (row[2] ?? '').matchAll(/<c\b([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g)) {
        // Positions are optional: without one, it is right after the previous.
        const column = /^[A-Z]+/.exec(attribute(cell[1], 'r') ?? '')?.[0];
        cells[column ? columnIndex(column) : cells.length] = readCell(
          cell[1],
          cell[2] ?? '',
          sharedStrings,
        );
      }
      rows[Number(attribute(row[1], 'r') ?? rows.length + 1) - 1] = cells;
    }
    return rows;
  });
}
