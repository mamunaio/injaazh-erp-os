import { crc32, deflateRawSync } from 'node:zlib';

/** Makes a small real .xlsx in memory, so no spreadsheet of a client is needed for a test. */
export type TestCell = string | number | { text: string; link: string } | null;

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const column = (n: number): string => (n >= 26 ? column(Math.floor(n / 26) - 1) : '') + String.fromCharCode(65 + (n % 26));

function zip(files: Record<string, string>): Buffer {
  const local: Buffer[] = [];
  const central: Buffer[] = [];
  let at = 0;
  for (const [name, body] of Object.entries(files)) {
    const data = Buffer.from(body);
    const packed = deflateRawSync(data);
    const head = Buffer.alloc(30);
    head.writeUInt32LE(0x04034b50, 0);
    head.writeUInt16LE(20, 4);
    head.writeUInt16LE(8, 8);
    head.writeUInt32LE(crc32(data), 14);
    head.writeUInt32LE(packed.length, 18);
    head.writeUInt32LE(data.length, 22);
    head.writeUInt16LE(name.length, 26);
    const entry = Buffer.alloc(46);
    entry.writeUInt32LE(0x02014b50, 0);
    head.copy(entry, 6, 4, 30);
    entry.writeUInt32LE(at, 42);
    local.push(head, Buffer.from(name), packed);
    central.push(entry, Buffer.from(name));
    at += 30 + name.length + packed.length;
  }
  const list = Buffer.concat(central);
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0);
  end.writeUInt16LE(Object.keys(files).length, 8);
  end.writeUInt16LE(Object.keys(files).length, 10);
  end.writeUInt32LE(list.length, 12);
  end.writeUInt32LE(at, 16);
  return Buffer.concat([...local, list, end]);
}

export function makeXlsx(sheets: Record<string, TestCell[][]>): Buffer {
  const rel = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';
  const files: Record<string, string> = {};
  const shared: string[] = [];
  Object.values(sheets).forEach((rows, s) => {
    const links: string[] = [];
    const refs: string[] = [];
    const body = rows
      .map((row, r) => {
        const cells = row.map((cell, c) => {
          const ref = `${column(c)}${r + 1}`;
          if (cell === null) return `<c r="${ref}" s="1"/>`;
          if (typeof cell === 'number') return `<c r="${ref}" s="2"><v>${cell}</v></c>`;
          const text = typeof cell === 'string' ? cell : cell.text;
          if (typeof cell === 'object') {
            links.push(`<Relationship Id="rId${links.length + 1}" Type="${rel}/hyperlink" Target="${esc(cell.link)}" TargetMode="External"/>`);
            refs.push(`<hyperlink r:id="rId${links.length}" ref="${ref}"/>`);
          }
          return `<c r="${ref}" t="s"><v>${shared.push(text) - 1}</v></c>`;
        });
        return `<row r="${r + 1}">${cells.join('')}</row>`;
      })
      .join('');
    files[`xl/worksheets/sheet${s + 1}.xml`] = `<worksheet xmlns:r="${rel}"><sheetData>${body}</sheetData>${refs.length ? `<hyperlinks>${refs.join('')}</hyperlinks>` : ''}</worksheet>`;
    if (links.length) files[`xl/worksheets/_rels/sheet${s + 1}.xml.rels`] = `<Relationships>${links.join('')}</Relationships>`;
  });
  const names = Object.keys(sheets);
  files['xl/workbook.xml'] = `<workbook xmlns:r="${rel}"><sheets>${names.map((n, i) => `<sheet name="${esc(n)}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`).join('')}</sheets></workbook>`;
  files['xl/_rels/workbook.xml.rels'] = `<Relationships>${names.map((_, i) => `<Relationship Id="rId${i + 1}" Type="${rel}/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`).join('')}</Relationships>`;
  // Text in two styles comes in pieces, as Excel writes it.
  files['xl/sharedStrings.xml'] = `<sst>${shared.map((t) => `<si><r><t xml:space="preserve">${esc(t.slice(0, 3))}</t></r><r><t xml:space="preserve">${esc(t.slice(3))}</t></r></si>`).join('')}</sst>`;
  return zip(files);
}

/** The tracker of an invented client, in the shape of the ones in use. 46014 is Dec 23, 2025. */
export const SAMPLE_TRACKER = makeXlsx({
  'Work list': [['Task ID', 'Task', 'Status', 'Date'], ['T1', 'Internal note nobody outside should read', 'Done', 46010]],
  'Project Status': [
    ['Sample Bakery | Website status'],
    [],
    ['Status', 'What', 'Details', 'Finished', 'See it'],
    ['QUESTIONS FOR YOU'],
    ['Need your answer', 'Opening hours', 'Are you open on Mondays?', null, null],
    ['Need your answer', 'Cake photos', 'May we use the photos from your Instagram?', null, null],
    ['In progress', 'Faster menu page', 'Making the photos lighter.', null, null],
    ['Next', 'Wedding cakes page', 'A draft for you to read.', null, null],
    ['Done', 'Order button on phones', 'It now stands at the top & stays there.', 46014, { text: 'Open page', link: 'https://bakery.example.test/' }],
    ['Done', 'Page titles', 'Wrote new titles for 9 pages.', 46012, 'Open page'],
    ['Done', 'Contact form', 'Fixed and tested.', 45992, null],
  ],
  Baseline: [
    ['Platform', 'Period / scope', 'Metric', 'Value', 'Unit'],
    ['GSC', 'Last 28 days / US', 'Organic clicks', 40, 'clicks'],
    ['PageSpeed', '2 Dec 2025 10:00 / Mobile', 'Performance', 41, 'score'],
    ['PageSpeed', 'Same test / Mobile', 'LCP', 9.80000001, 'seconds'],
    ['PageSpeed', 'Same test / Mobile', 'TBT', 700, 'ms'],
  ],
});
