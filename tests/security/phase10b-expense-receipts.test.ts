/**
 * Phase 10B: receipts of daily expenses
 *
 * Verifies:
 * 1. A file is known by its content, not by its name.
 * 2. The saved name is safe and keeps the person's own words.
 * 3. A photo is made smaller, but a long shop receipt stays wide enough to read.
 *
 * Who may open a receipt is checked in tests/e2e/expense-receipts.spec.ts.
 * Run via: npx tsx tests/security/phase10b-expense-receipts.test.ts
 */
import { photoSize, receiptName, receiptType } from '../../lib/receipts';

let passed = 0;
let failed = 0;
function test(name: string, fn: () => void) {
  try {
    fn();
    console.log(`  ✅ PASS: ${name}`);
    passed++;
  } catch (error: any) {
    console.error(`  ❌ FAIL: ${name}\n     Error: ${error.message}\n`);
    failed++;
  }
}
function eq(actual: unknown, expected: unknown, label: string) {
  const a = JSON.stringify(actual);
  const e = JSON.stringify(expected);
  if (a !== e) throw new Error(`${label}\n       expected: ${e}\n       actual:   ${a}`);
}
const bytes = (text: string) => Uint8Array.from(Buffer.from(text, 'latin1'));

console.log('\nPhase 10B: Expense receipts\n');

test('1.1: the four allowed types', () => {
  eq(receiptType(bytes('\xff\xd8\xff\xe0')), 'image/jpeg', 'jpg');
  eq(receiptType(bytes('\x89PNG\r\n\x1a\n')), 'image/png', 'png');
  eq(receiptType(bytes('RIFF\x00\x00\x00\x00WEBPVP8 ')), 'image/webp', 'webp');
  eq(receiptType(bytes('%PDF-1.7')), 'application/pdf', 'pdf');
});

test('1.2: anything else is refused, also when it is too short', () => {
  for (const text of ['', '\xff\xd8', '<svg xmlns="http://www.w3.org/2000/svg">', '<html>', 'GIF89a', 'PK\x03\x04', 'RIFF\x00\x00\x00\x00WAVE', ' %PDF-1.7'])
    eq(receiptType(bytes(text)), null, JSON.stringify(text));
});

test('2.1: the ending follows the content', () => {
  eq(receiptName('IMG 20.HEIC', 'image/jpeg'), 'IMG 20.jpg', 'phone photo');
  eq(receiptName('invoice.pdf.html', 'application/pdf'), 'invoice.pdf.pdf', 'double ending');
  eq(receiptName('চায়ের রসিদ.png', 'image/png'), 'চায়ের রসিদ.png', 'Bangla');
  eq(receiptName('.jpg', 'image/jpeg'), 'receipt.jpg', 'no name');
});

test('2.2: nothing in the name can break a header or a path', () => {
  eq(receiptName('../..\\a\r\nX: 1\u202e.png', 'image/png'), '....aX: 1.png', 'control characters');
  eq(receiptName(`${'র'.repeat(300)}.pdf`, 'application/pdf').length, 84, 'length');
  encodeURIComponent(receiptName('half \ud83d emoji.png', 'image/png'));
});

test('3.1: small photos stay, big ones become 4 million pixels', () => {
  eq(photoSize(1200, 900), { width: 1200, height: 900 }, 'small');
  const phone = photoSize(4000, 3000);
  eq(phone, { width: 2309, height: 1732 }, 'phone photo');
});

test('3.2: a long receipt keeps its width', () => {
  eq(photoSize(900, 4000), { width: 900, height: 4000 }, 'long receipt');
  eq(photoSize(1, 100_000), { width: 1, height: 8000 }, 'odd shape');
});

console.log(`\nResults: ${passed} passed, ${failed} failed out of ${passed + failed} tests.\n`);
process.exit(failed > 0 ? 1 : 0);
