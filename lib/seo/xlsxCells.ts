import { inflateRawSync } from 'node:zlib';

/**
 * Reads the words, numbers and links out of an .xlsx file. An .xlsx is a zip of XML files.
 * It reads values only: no styles, no charts, and a formula gives the result Excel or Google saved.
 */

export interface Cell {
  text: string;
  link: string;
}
export interface Sheet {
  name: string;
  /** Rows as they stand in the sheet. An empty cell is { text: '', link: '' }. */
  rows: Cell[][];
}

/** A tracker is well under this. It stops a small file that unpacks into something huge. */
const MAX_UNPACKED = 40 * 1024 * 1024;
const MAX_ROWS = 5000;
const MAX_COLUMNS = 60;

export class NotASpreadsheet extends Error {
  constructor() {
    super('This file could not be read as an Excel file (.xlsx).');
  }
}

function unzip(file: Buffer): (name: string) => string {
  // The list of files stands at the end of a zip, before an optional comment of up to 64 KB.
  let end = file.length - 22;
  const stop = Math.max(0, end - 65536);
  while (end >= stop && file.readUInt32LE(end) !== 0x06054b50) end--;
  if (end < stop || end < 0) throw new NotASpreadsheet();

  const entries = new Map<string, { at: number; size: number; method: number }>();
  let at = file.readUInt32LE(end + 16);
  for (let i = file.readUInt16LE(end + 10); i > 0; i--) {
    if (at + 46 > file.length || file.readUInt32LE(at) !== 0x02014b50) throw new NotASpreadsheet();
    const nameLength = file.readUInt16LE(at + 28);
    const name = file.toString('utf8', at + 46, at + 46 + nameLength);
    entries.set(name, { at: file.readUInt32LE(at + 42), size: file.readUInt32LE(at + 20), method: file.readUInt16LE(at + 10) });
    at += 46 + nameLength + file.readUInt16LE(at + 30) + file.readUInt16LE(at + 32);
  }

  let left = MAX_UNPACKED;
  return (name) => {
    const entry = entries.get(name);
    if (!entry) return '';
    const start = entry.at + 30 + file.readUInt16LE(entry.at + 26) + file.readUInt16LE(entry.at + 28);
    const packed = file.subarray(start, start + entry.size);
    const data = entry.method === 0 ? packed : inflateRawSync(packed, { maxOutputLength: Math.max(1, left) });
    left -= data.length;
    if (left < 0) throw new NotASpreadsheet();
    return data.toString('utf8');
  };
}

const ENTITIES: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" };
const decode = (s: string) =>
  s.replace(/&(#x[\da-f]+|#\d+|\w+);/gi, (all, code: string) => {
    if (code[0] !== '#') return ENTITIES[code] ?? all;
    const n = code[1].toLowerCase() === 'x' ? parseInt(code.slice(2), 16) : Number(code.slice(1));
    return n > 0 && n <= 0x10ffff ? String.fromCodePoint(n) : '';
  });
const attribute = (tag: string, name: string) => decode(tag.match(new RegExp(`(?:^|\\s)${name}="([^"]*)"`))?.[1] ?? '');
/** All <t> of a cell or shared string: text with several styles comes in pieces. The reading aid for Japanese is left out. */
const words = (xml: string) =>
  decode([...xml.replace(/<rPh[\s\S]*?<\/rPh>/g, '').matchAll(/<t(?:\s[^>]*)?>([\s\S]*?)<\/t>/g)].map((m) => m[1]).join(''));

/** "C12" is column 2, row 11. */
function place(ref: string): [number, number] | null {
  const m = ref.match(/^([A-Z]{1,3})(\d+)$/);
  if (!m) return null;
  return [[...m[1]].reduce((n, c) => n * 26 + c.charCodeAt(0) - 64, 0) - 1, Number(m[2]) - 1];
}

const relations = (xml: string) => new Map([...xml.matchAll(/<Relationship\s[^>]*>/g)].map((m) => [attribute(m[0], 'Id'), attribute(m[0], 'Target')]));

export function readXlsx(file: Buffer): Sheet[] {
  try {
    return read(file);
  } catch {
    // Cut off, protected with a password, or not a spreadsheet at all: the person can do the same about each.
    throw new NotASpreadsheet();
  }
}

function read(file: Buffer): Sheet[] {
  const open = unzip(file);
  const targets = relations(open('xl/_rels/workbook.xml.rels'));
  const sheets = [...open('xl/workbook.xml').matchAll(/<sheet\s[^>]*>/g)].map((m) => ({ name: attribute(m[0], 'name'), target: targets.get(attribute(m[0], 'r:id')) || '' }));
  if (sheets.length === 0) throw new NotASpreadsheet();
  const shared = [...open('xl/sharedStrings.xml').matchAll(/<si>([\s\S]*?)<\/si>|<si\/>/g)].map((m) => words(m[1] || ''));

  return sheets.map(({ name, target }) => {
    const path = target.startsWith('/') ? target.slice(1) : `xl/${target}`;
    const xml = open(path);
    const rows: Cell[][] = [];
    const put = (ref: string, value: Partial<Cell>) => {
      const at = place(ref);
      if (!at || at[1] >= MAX_ROWS || at[0] >= MAX_COLUMNS) return;
      const row = (rows[at[1]] ??= []);
      row[at[0]] = { ...(row[at[0]] || { text: '', link: '' }), ...value };
    };

    for (const [, tag, body = ''] of xml.matchAll(/<c(\s[^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g)) {
      const type = attribute(tag, 't');
      const value = body.match(/<v(?:\s[^>]*)?>([\s\S]*?)<\/v>/)?.[1] ?? '';
      const link = decode(body.match(/<f[^>]*>([\s\S]*?)<\/f>/)?.[1] ?? '').match(/^HYPERLINK\(\s*"([^"]+)"/i)?.[1] ?? '';
      const cell = type === 's' ? shared[Number(value)] ?? '' : type === 'inlineStr' ? words(body) : type === 'e' ? '' : decode(value);
      if (cell || link) put(attribute(tag, 'r'), { text: cell.trim(), link });
    }

    const slash = path.lastIndexOf('/');
    const links = relations(open(`${path.slice(0, slash)}/_rels${path.slice(slash)}.rels`));
    for (const [tag] of xml.matchAll(/<hyperlink\s[^>]*>/g)) {
      const link = links.get(attribute(tag, 'r:id'));
      if (link) put(attribute(tag, 'ref').split(':')[0], { link });
    }

    for (let r = 0; r < rows.length; r++) rows[r] = Array.from(rows[r] || [], (c) => c || { text: '', link: '' });
    return { name, rows };
  });
}
