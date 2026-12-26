/** Receipts of daily expenses: what is allowed, for the browser and the server alike. */

export interface ExpenseReceipt {
  fileId: string;
  name: string;
  type: string;
  size: number;
}

/** What is stored. The photo itself may be bigger, it is made smaller first (lib/receiptFile.ts). */
export const RECEIPT_MAX_BYTES = 5 * 1024 * 1024;
export const RECEIPT_RULES = 'JPG, PNG, WebP or PDF. Photos are made smaller for you, a PDF can be up to 5 MB.';

const EXTENSIONS: Record<string, string> = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
  'application/pdf': 'pdf',
};
export const RECEIPT_ACCEPT = Object.keys(EXTENSIONS).join(',');

/** The type by the first bytes of the file. Its name and what the browser calls it can be wrong. */
export function receiptType(bytes: Uint8Array): string | null {
  const has = (at: number, ...expected: number[]) => expected.every((b, i) => bytes[at + i] === b);
  if (has(0, 0xff, 0xd8, 0xff)) return 'image/jpeg';
  if (has(0, 0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a)) return 'image/png';
  if (has(0, 0x52, 0x49, 0x46, 0x46) && has(8, 0x57, 0x45, 0x42, 0x50)) return 'image/webp';
  if (has(0, 0x25, 0x50, 0x44, 0x46)) return 'application/pdf';
  return null;
}

/** The person's own name for the file, with the ending of what it really is. */
export function receiptName(name: string, type: string): string {
  const base = name
    // Bengali needs the joiners U+200C and U+200D, so those two stay.
    .replace(/[\p{Cc}\p{Cs}\u200b\u200e\u200f\u202a-\u202e\u2066-\u2069\/\\]/gu, '')
    .replace(/\.[a-z0-9]{1,5}$/i, '')
    .trim();
  return `${Array.from(base).slice(0, 80).join('') || 'receipt'}.${EXTENSIONS[type]}`;
}

/**
 * The size to save a photo in. 4 million pixels keep small print readable. It goes by the area and
 * not by the longest side, because a long shop receipt would become too narrow to read.
 */
export function photoSize(width: number, height: number): { width: number; height: number } {
  const scale = Math.min(1, Math.sqrt(4_000_000 / (width * height)), 8000 / Math.max(width, height));
  return { width: Math.max(1, Math.round(width * scale)), height: Math.max(1, Math.round(height * scale)) };
}

export const fileSize = (bytes: number) =>
  bytes < 1024 * 1024 ? `${Math.max(1, Math.round(bytes / 1024))} KB` : `${(bytes / 1024 / 1024).toFixed(1)} MB`;

/** fileId is only there so that a replaced receipt is not mixed up with the old one. */
export const receiptUrl = (expenseId: string, receipt: ExpenseReceipt, open = false) =>
  `/api/expenses/${expenseId}/receipt?v=${receipt.fileId}${open ? '&open=1' : ''}`;
