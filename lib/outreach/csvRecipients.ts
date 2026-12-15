/**
 * Parses pasted CSV / spreadsheet text into campaign recipients.
 *
 * - RFC 4180 quoting: "Acme, Inc." and doubled quotes ("") inside quoted cells
 * - Delimiter auto-detected: comma, semicolon or tab (paste from Excel/Sheets)
 * - Header row optional: if the first row names an email column, columns are
 *   mapped by name and every extra column becomes a merge variable ({{column}});
 *   without a header the legacy order is used: email, name, company, city
 * - Invalid and duplicate emails are skipped and reported with their line number
 *
 * Client-safe: no Node imports.
 */

export interface CsvRecipient {
  sourceType: 'csv_import';
  email: string;
  name: string;
  company: string;
  variables: Record<string, string>;
}

export interface CsvSkip {
  line: number;
  value: string;
  reason: 'invalid_email' | 'duplicate' | 'empty';
}

export interface CsvParseResult {
  recipients: CsvRecipient[];
  skipped: CsvSkip[];
  /** Column names when a header row was detected, else null. */
  headers: string[] | null;
  delimiter: ',' | ';' | '\t';
}

const EMAIL_RE = /^[^\s@<>()",;:]+@[^\s@<>()",;:]+\.[^\s@<>()",;:]{2,}$/;

const MAX_ROWS = 10_000;

/** Header aliases → canonical field. */
const HEADER_ALIASES: Record<string, 'email' | 'name' | 'firstName' | 'lastName' | 'company' | 'city' | 'state' | 'website'> = {
  email: 'email',
  'e-mail': 'email',
  emailaddress: 'email',
  businessemail: 'email',
  workemail: 'email',
  mail: 'email',
  name: 'name',
  fullname: 'name',
  contactname: 'name',
  contact: 'name',
  firstname: 'firstName',
  first: 'firstName',
  lastname: 'lastName',
  last: 'lastName',
  surname: 'lastName',
  company: 'company',
  companyname: 'company',
  business: 'company',
  businessname: 'company',
  organization: 'company',
  organisation: 'company',
  city: 'city',
  town: 'city',
  state: 'state',
  region: 'state',
  website: 'website',
  url: 'website',
  site: 'website',
  domain: 'website',
};

const squash = (h: string) => h.toLowerCase().replace(/[^a-z0-9-]/g, '');

/** "Maps Rank" → "mapsRank"; safe for {{variable}} names. */
export function toVariableName(header: string): string {
  const words = header
    .trim()
    .replace(/[^A-Za-z0-9]+/g, ' ')
    .trim()
    .split(' ')
    .filter(Boolean);
  if (words.length === 0) return '';
  const name = words
    .map((w, i) => (i === 0 ? w.charAt(0).toLowerCase() + w.slice(1) : w.charAt(0).toUpperCase() + w.slice(1)))
    .join('');
  return /^[0-9]/.test(name) ? `col${name}` : name;
}

function detectDelimiter(text: string): ',' | ';' | '\t' {
  const firstLine = text.split(/\r?\n/).find((l) => l.trim()) || '';
  const count = (ch: string) => {
    let n = 0;
    let inQuotes = false;
    for (const c of firstLine) {
      if (c === '"') inQuotes = !inQuotes;
      else if (c === ch && !inQuotes) n++;
    }
    return n;
  };
  const scores: [',' | ';' | '\t', number][] = [
    ['\t', count('\t')],
    [';', count(';')],
    [',', count(',')],
  ];
  const best = scores.sort((a, b) => b[1] - a[1])[0];
  return best[1] > 0 ? best[0] : ',';
}

/** Splits text into rows of cells, honouring quotes (which may span lines). Each row keeps its 1-based start line. */
export function parseCsvRows(text: string, delimiter: string): { line: number; cells: string[] }[] {
  const rows: { line: number; cells: string[] }[] = [];
  let cells: string[] = [];
  let cell = '';
  let inQuotes = false;
  let line = 1;
  let rowStart = 1;

  const endCell = () => {
    cells.push(cell.trim());
    cell = '';
  };
  const endRow = () => {
    endCell();
    if (cells.some((c) => c !== '')) rows.push({ line: rowStart, cells });
    cells = [];
  };

  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (inQuotes) {
      if (c === '"') {
        if (text[i + 1] === '"') {
          cell += '"';
          i++;
        } else {
          inQuotes = false;
        }
      } else {
        if (c === '\n') line++;
        cell += c;
      }
      continue;
    }
    if (c === '"' && cell.trim() === '') {
      cell = '';
      inQuotes = true;
    } else if (c === delimiter) {
      endCell();
    } else if (c === '\n' || c === '\r') {
      if (c === '\r' && text[i + 1] === '\n') i++;
      endRow();
      line++;
      rowStart = line;
    } else {
      cell += c;
    }
  }
  if (cell !== '' || cells.length) endRow();
  return rows;
}

const clean = (v: string | undefined) => (v || '').replace(/\s+/g, ' ').trim();
const cleanEmail = (v: string | undefined) =>
  clean(v)
    .replace(/^mailto:/i, '')
    .replace(/^.*<([^>]+)>$/, '$1') // "John <john@x.com>"
    .toLowerCase();

export function parseRecipientCsv(text: string): CsvParseResult {
  const delimiter = detectDelimiter(text || '');
  const rows = parseCsvRows(text || '', delimiter).slice(0, MAX_ROWS + 1);
  const result: CsvParseResult = { recipients: [], skipped: [], headers: null, delimiter };
  if (rows.length === 0) return result;

  // Header detection: a row whose cells include an email-like column name and no actual email.
  const first = rows[0].cells;
  const firstHasEmail = first.some((c) => EMAIL_RE.test(cleanEmail(c)));
  const emailHeaderIdx = first.findIndex((c) => HEADER_ALIASES[squash(c)] === 'email');
  const hasHeader = !firstHasEmail && emailHeaderIdx >= 0;

  type Field = 'email' | 'name' | 'firstName' | 'lastName' | 'company' | 'city' | 'state' | 'website';
  let columns: { field: Field | null; variable: string }[];
  if (hasHeader) {
    result.headers = first;
    const used = new Set<Field>();
    columns = first.map((h) => {
      const field = HEADER_ALIASES[squash(h)];
      if (field && !used.has(field)) {
        used.add(field);
        return { field, variable: field };
      }
      return { field: null, variable: toVariableName(h) };
    });
  } else {
    const legacy: Field[] = ['email', 'name', 'company', 'city'];
    columns = legacy.map((field) => ({ field, variable: field }));
  }

  const seen = new Set<string>();
  for (const row of hasHeader ? rows.slice(1) : rows) {
    if (result.recipients.length >= MAX_ROWS) break;
    const fields: Partial<Record<Field, string>> = {};
    const extra: Record<string, string> = {};
    columns.forEach((col, i) => {
      const value = clean(row.cells[i]);
      if (col.field) fields[col.field] = value;
      else if (col.variable && value) extra[col.variable] = value;
    });

    const rawEmail = fields.email || '';
    const email = cleanEmail(rawEmail);
    if (!email) {
      result.skipped.push({ line: row.line, value: row.cells.join(delimiter === '\t' ? ' ' : delimiter), reason: 'empty' });
      continue;
    }
    if (!EMAIL_RE.test(email)) {
      result.skipped.push({ line: row.line, value: rawEmail, reason: 'invalid_email' });
      continue;
    }
    if (seen.has(email)) {
      result.skipped.push({ line: row.line, value: email, reason: 'duplicate' });
      continue;
    }
    seen.add(email);

    const name = fields.name || [fields.firstName, fields.lastName].filter(Boolean).join(' ');
    const variables: Record<string, string> = {
      ...extra,
      name,
      company: fields.company || '',
      city: fields.city || '',
    };
    if (fields.firstName) variables.firstName = fields.firstName;
    if (fields.state) variables.state = fields.state;
    if (fields.website) variables.website = fields.website;

    result.recipients.push({
      sourceType: 'csv_import',
      email,
      name,
      company: fields.company || '',
      variables,
    });
  }
  return result;
}
