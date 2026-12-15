/**
 * Reads the text of a PDF, with where each piece is on the page. Just what the PDFs the app exports
 * need — they are printed by the system (Chromium on Android, Quartz on iOS): objects listed one
 * by one, Flate streams, and fonts with a ToUnicode table or the Mac Roman encoding. Other PDFs may
 * give no text at all. The text is exact, as written in the file: nothing is recognized from pixels.
 */

import { strFromU8, strToU8, unzlibSync } from 'fflate';

/** A piece of text, in points from the top left of the page; `y` is its baseline. */
export type PdfText = { text: string; x: number; y: number; size: number };

class Name {
  constructor(readonly value: string) {}
}
class Ref {
  constructor(readonly id: number) {}
}
/** A bare word: an operator of a page's content, or a keyword such as `stream`. */
class Keyword {
  constructor(readonly value: string) {}
}
type Dict = { [key: string]: Value };
type Value = null | boolean | number | string | Name | Ref | Keyword | Dict | Value[];
type PdfObject = { value: Value; stream?: string };

const END = new Keyword('');

const isDict = (value: Value | undefined): value is Dict =>
  typeof value === 'object' &&
  value !== null &&
  !Array.isArray(value) &&
  !(value instanceof Name || value instanceof Ref || value instanceof Keyword);

const ESCAPES: Record<string, string> = { n: '\n', r: '\r', t: '\t', b: '\b', f: '\f' };

/** Reads PDF values one after the other. Works on a string with one character per byte. */
class Reader {
  constructor(
    readonly source: string,
    public pos = 0,
  ) {}

  /** The next value, `END` after the last one. */
  next(): Value {
    const { source } = this;
    const skip = /(?:[\0\t\n\f\r ]+|%[^\r\n]*)*/y;
    skip.lastIndex = this.pos;
    skip.exec(source);
    this.pos = skip.lastIndex;
    if (this.pos >= source.length) return END;

    const char = source[this.pos];
    if (char === '(') return this.literalString();
    if (source.startsWith('<<', this.pos)) return this.dict();
    if (char === '<') {
      const end = source.indexOf('>', this.pos);
      const hex = source.slice(this.pos + 1, end < 0 ? undefined : end).replace(/[^\da-f]/gi, '');
      this.pos = end < 0 ? source.length : end + 1;
      return hexToBytes(hex);
    }
    if (char === '[') {
      this.pos++;
      const list: Value[] = [];
      for (let v = this.next(); v !== END && !isKeyword(v, ']'); v = this.next()) list.push(v);
      return list;
    }
    if (source.startsWith('>>', this.pos)) {
      this.pos += 2;
      return new Keyword('>>');
    }
    if (/[\]{})>]/.test(char)) {
      this.pos++;
      return new Keyword(char);
    }

    const word = /\/?[^\0\t\n\f\r ()<>[\]{}/%]*/y;
    word.lastIndex = this.pos;
    const token = word.exec(source)![0];
    this.pos += token.length;
    if (token[0] === '/') {
      return new Name(
        token.slice(1).replace(/#([\da-f]{2})/gi, (_, h) => String.fromCharCode(parseInt(h, 16))),
      );
    }
    if (/^[+-]?(?:\d+\.?\d*|\.\d+)$/.test(token)) {
      const ref = /[\0\t\n\f\r ]+\d+[\0\t\n\f\r ]+R(?![^\0\t\n\f\r ()<>[\]{}/%])/y;
      ref.lastIndex = this.pos;
      if (/^\d+$/.test(token) && ref.test(source)) {
        this.pos = ref.lastIndex;
        return new Ref(Number(token));
      }
      return Number(token);
    }
    if (token === 'true' || token === 'false') return token === 'true';
    if (token === 'null') return null;
    return new Keyword(token);
  }

  private dict(): Dict {
    this.pos += 2;
    const dict: Dict = {};
    for (;;) {
      const key = this.next();
      if (key === END || isKeyword(key, '>>')) return dict;
      if (key instanceof Name) dict[key.value] = this.next();
    }
  }

  private literalString(): string {
    const { source } = this;
    let text = '';
    let depth = 0;
    while (this.pos < source.length) {
      const char = source[this.pos++];
      if (char === '\\') {
        const octal = /[0-7]{1,3}/y;
        octal.lastIndex = this.pos;
        const code = octal.exec(source)?.[0];
        if (code) {
          this.pos += code.length;
          text += String.fromCharCode(parseInt(code, 8) & 0xff);
          continue;
        }
        const escaped = source[this.pos++];
        if (escaped === '\r' || escaped === '\n') {
          // An escaped line break only splits the string in the file.
          if (escaped === '\r' && source[this.pos] === '\n') this.pos++;
          continue;
        }
        text += ESCAPES[escaped] ?? escaped;
        continue;
      }
      if (char === '(' && depth++ === 0) continue;
      if (char === ')' && --depth === 0) break;
      text += char;
    }
    return text;
  }
}

const isKeyword = (value: Value, word: string) => value instanceof Keyword && value.value === word;

function hexToBytes(hex: string): string {
  let bytes = '';
  for (let i = 0; i < hex.length; i += 2) {
    bytes += String.fromCharCode(parseInt(hex.slice(i, i + 2).padEnd(2, '0'), 16));
  }
  return bytes;
}

/** Every object of the file, by number. A later version of an object replaces the earlier one. */
function readObjects(source: string): Map<number, PdfObject> {
  const objects = new Map<number, PdfObject>();
  const header = /(\d+)\s+\d+\s+obj\b/g;
  for (let match = header.exec(source); match; match = header.exec(source)) {
    const reader = new Reader(source, header.lastIndex);
    const object: PdfObject = { value: reader.next() };
    header.lastIndex = reader.pos;

    const start = /\s*stream\r?\n/y;
    start.lastIndex = reader.pos;
    if (isDict(object.value) && start.test(source)) {
      const from = start.lastIndex;
      // The length may be missing, wrong, or in an object not read yet.
      const { Length: length } = object.value;
      const end =
        typeof length === 'number' && /^\s*endstream/.test(source.substr(from + length, 16))
          ? from + length
          : source.indexOf('endstream', from);
      if (end < 0) break;
      object.stream = source.slice(from, end);
      header.lastIndex = end;
    }
    objects.set(Number(match[1]), object);
  }
  return objects;
}

/** Characters 128–255 of the Mac Roman encoding. */
const MAC_ROMAN =
  'ÄÅÇÉÑÖÜáàâäãåçéèêëíìîïñóòôöõúùûü†°¢£§•¶ß®©™´¨≠ÆØ∞±≤≥¥µ∂∑∏π∫ªºΩæø¿¡¬√ƒ≈∆«»… ÀÃÕŒœ–—“”‘’÷◊ÿŸ⁄€‹›ﬁﬂ‡·‚„‰ÂÊÁËÈÍÎÏÌÓÔÒÚÛÙıˆ˜¯˘˙˚¸˝˛ˇ';

const LIGATURES: Record<string, string> = { ﬀ: 'ff', ﬁ: 'fi', ﬂ: 'fl', ﬃ: 'ffi', ﬄ: 'ffl' };

/**
 * A font maps one glyph to one character, so characters drawn alike may come back as each other:
 * the hyphen as a soft hyphen, a space as a no-break one. These are turned into the plain ones.
 */
const plainText = (text: string) =>
  text
    .replace(/[ﬀ-ﬄ]/g, (c) => LIGATURES[c])
    .replace(/[­‐‑]/g, '-')
    .replace(/ /g, ' ');

/** Turns the bytes of a string shown with a font into text. */
type Decode = (bytes: string) => string;

const decodeMacRoman: Decode = (bytes) =>
  bytes.replace(/[\x80-\xff]/g, (c) => MAC_ROMAN[c.charCodeAt(0) - 128]);

/** Reads a ToUnicode table: which text each character code stands for. */
function readToUnicode(cmap: string): Decode {
  const texts = new Map<string, string>();
  let codeLength = 1;

  const utf16 = (bytes: string) => {
    let text = '';
    for (let i = 0; i + 1 < bytes.length; i += 2) {
      text += String.fromCharCode(bytes.charCodeAt(i) * 256 + bytes.charCodeAt(i + 1));
    }
    return text;
  };
  const number = (bytes: string) =>
    [...bytes].reduce((total, c) => total * 256 + c.charCodeAt(0), 0);
  const code = (n: number, length: number) =>
    String.fromCharCode(
      ...Array.from({ length }, (_, i) => Math.floor(n / 256 ** (length - 1 - i)) % 256),
    );

  const reader = new Reader(cmap);
  let operands: Value[] = [];
  for (let value = reader.next(); value !== END; value = reader.next()) {
    if (!(value instanceof Keyword)) {
      operands.push(value);
      continue;
    }
    if (value.value === 'endcodespacerange' && typeof operands[0] === 'string') {
      codeLength = operands[0].length || 1;
    } else if (value.value === 'endbfchar') {
      for (let i = 0; i + 1 < operands.length; i += 2) {
        const [from, to] = [operands[i], operands[i + 1]];
        if (typeof from === 'string' && typeof to === 'string') texts.set(from, utf16(to));
      }
    } else if (value.value === 'endbfrange') {
      for (let i = 0; i + 2 < operands.length; i += 3) {
        const [first, last, to] = [operands[i], operands[i + 1], operands[i + 2]];
        if (typeof first !== 'string' || typeof last !== 'string') continue;
        const start = number(first);
        const count = Math.min(number(last) - start, 0xffff);
        for (let n = 0; n <= count; n++) {
          if (Array.isArray(to)) {
            const item = to[n];
            if (typeof item === 'string') texts.set(code(start + n, first.length), utf16(item));
          } else if (typeof to === 'string' && to.length >= 2) {
            // Only the last character goes up along the range.
            const text = utf16(to);
            const lastChar = String.fromCharCode(text.charCodeAt(text.length - 1) + n);
            texts.set(code(start + n, first.length), text.slice(0, -1) + lastChar);
          }
        }
      }
    }
    operands = [];
  }

  return (bytes) => {
    let text = '';
    for (let i = 0; i < bytes.length; i += codeLength) {
      text += texts.get(bytes.slice(i, i + codeLength)) ?? '';
    }
    return text;
  };
}

/** [a b c d e f], as in PDF: x' = ax + cy + e, y' = bx + dy + f. */
type Matrix = [number, number, number, number, number, number];

/** Applies `m` first, then `n`. */
const multiply = (m: Matrix, n: Matrix): Matrix => [
  m[0] * n[0] + m[1] * n[2],
  m[0] * n[1] + m[1] * n[3],
  m[2] * n[0] + m[3] * n[2],
  m[2] * n[1] + m[3] * n[3],
  m[4] * n[0] + m[5] * n[2] + n[4],
  m[4] * n[1] + m[5] * n[3] + n[5],
];

const IDENTITY: Matrix = [1, 0, 0, 1, 0, 0];

/** Runs the content of a page, keeping only the text it shows. */
function readContent(content: string, pageTop: number, fonts: Map<string, Decode>): PdfText[] {
  const texts: PdfText[] = [];
  type State = { matrix: Matrix; decode?: Decode; fontSize: number; leading: number };
  let state: State = { matrix: IDENTITY, fontSize: 1, leading: 0 };
  const stack: State[] = [];
  let line: Matrix = IDENTITY;

  const moveLine = (x: number, y: number) => {
    line = multiply([1, 0, 0, 1, x, y], line);
  };
  // Where text goes after a piece already shown is not tracked: the system's PDFs position every
  // piece, and one that follows another directly is right after it anyway.
  const show = (value: Value) => {
    const parts = Array.isArray(value) ? value : [value];
    const bytes = parts.filter((part) => typeof part === 'string').join('');
    const text = plainText(state.decode?.(bytes) ?? '');
    if (text === '') return;
    const m = multiply(line, state.matrix);
    texts.push({
      text,
      x: m[4],
      y: pageTop - m[5],
      size: state.fontSize * Math.hypot(m[2], m[3]),
    });
  };

  const reader = new Reader(content);
  let operands: Value[] = [];
  for (let value = reader.next(); value !== END; value = reader.next()) {
    if (!(value instanceof Keyword)) {
      operands.push(value);
      continue;
    }
    const numbers = operands.map((operand) => (typeof operand === 'number' ? operand : 0));
    switch (value.value) {
      case 'q':
        stack.push({ ...state });
        break;
      case 'Q':
        state = stack.pop() ?? state;
        break;
      case 'cm':
        if (numbers.length === 6) state.matrix = multiply(numbers as Matrix, state.matrix);
        break;
      case 'BT':
        line = IDENTITY;
        break;
      case 'Tf': {
        const name = operands[0];
        state.decode = name instanceof Name ? fonts.get(name.value) : undefined;
        state.fontSize = numbers[1] ?? 1;
        break;
      }
      case 'Tm':
        if (numbers.length === 6) line = numbers as Matrix;
        break;
      case 'TL':
        state.leading = numbers[0] ?? 0;
        break;
      case 'TD':
        state.leading = -(numbers[1] ?? 0);
        moveLine(numbers[0] ?? 0, numbers[1] ?? 0);
        break;
      case 'Td':
        moveLine(numbers[0] ?? 0, numbers[1] ?? 0);
        break;
      case 'T*':
        moveLine(0, -state.leading);
        break;
      case 'Tj':
      case 'TJ':
        show(operands[0] ?? null);
        break;
      case "'":
      case '"':
        moveLine(0, -state.leading);
        show(operands.at(-1) ?? null);
        break;
    }
    operands = [];
  }
  return texts;
}

/** The text of each page, in the order it is drawn. Throws if the file cannot be read. */
export function readPdfText(bytes: Uint8Array): PdfText[][] {
  const objects = readObjects(strFromU8(bytes, true));
  const resolve = (value: Value | undefined): Value =>
    value instanceof Ref ? (objects.get(value.id)?.value ?? null) : (value ?? null);
  const dict = (value: Value | undefined): Dict => {
    const resolved = resolve(value);
    return isDict(resolved) ? resolved : {};
  };

  const streamOf = (value: Value | undefined): string => {
    const object = value instanceof Ref ? objects.get(value.id) : undefined;
    if (object?.stream === undefined || !isDict(object.value)) return '';
    const filter = resolve(object.value.Filter);
    const filters = (Array.isArray(filter) ? filter : filter === null ? [] : [filter]).map(resolve);
    return filters.reduce<string>((data, f) => {
      if (f instanceof Name && f.value === 'FlateDecode') {
        return strFromU8(unzlibSync(strToU8(data, true)), true);
      }
      throw new Error('Unsupported PDF stream filter');
    }, object.stream);
  };

  const decoders = new Map<Value, Decode>();
  const decoderOf = (font: Value): Decode => {
    const known = decoders.get(font);
    if (known) return known;
    const { ToUnicode: toUnicode } = dict(font);
    const decode = toUnicode instanceof Ref ? readToUnicode(streamOf(toUnicode)) : decodeMacRoman;
    decoders.set(font, decode);
    return decode;
  };

  const pages: PdfText[][] = [];
  // Resources and page size may be given once, for all the pages under a node of the tree.
  const visit = (node: Value | undefined, inherited: Dict, depth: number) => {
    const page: Dict = { ...inherited, ...dict(node) };
    const kids = resolve(page.Kids);
    if (Array.isArray(kids)) {
      if (depth > 50) return;
      const { Resources, MediaBox } = page;
      for (const kid of kids) visit(kid, { Resources, MediaBox }, depth + 1);
      return;
    }
    const fonts = new Map(
      Object.entries(dict(dict(page.Resources).Font)).map(([name, font]) => [
        name,
        decoderOf(font),
      ]),
    );
    const box = resolve(page.MediaBox);
    const pageTop = Array.isArray(box) ? Number(resolve(box[3])) || 0 : 0;
    const contents = resolve(page.Contents);
    const content = (Array.isArray(contents) ? contents : [page.Contents]).map(streamOf).join('\n');
    pages.push(readContent(content, pageTop, fonts));
  };

  for (const { value } of objects.values()) {
    if (!isDict(value)) continue;
    const { Type: type, Pages: root } = value;
    if (type instanceof Name && type.value === 'Catalog') visit(root, {}, 0);
  }
  return pages;
}
