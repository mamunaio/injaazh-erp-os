'use client';

import { RECEIPT_MAX_BYTES, fileSize, photoSize, receiptName, receiptType, type ExpenseReceipt } from './receipts';

/** A photo that is small already stays as it is. */
const SMALL_ENOUGH = 500 * 1024;
/** Above this a phone can run out of memory while reading the photo. */
const MAX_PHOTO_BYTES = 40 * 1024 * 1024;

/** Checks the chosen file and makes a photo smaller. The message of an error is for the person. */
export async function prepareReceipt(file: File): Promise<File> {
  if (!file.size) throw new Error('This file is empty.');
  const type = receiptType(new Uint8Array(await file.slice(0, 16).arrayBuffer()));

  if (type === 'application/pdf') {
    if (file.size > RECEIPT_MAX_BYTES) throw new Error(`This PDF is ${fileSize(file.size)}. It can be up to 5 MB.`);
    return new File([file], receiptName(file.name, type), { type });
  }
  // Some phones save photos in a format of their own (HEIC). Where the browser can read it, it becomes a JPG.
  if (!type && !/^image\/(heic|heif|avif)$/.test(file.type)) throw new Error('This file cannot be used. Choose a JPG, PNG, WebP or PDF.');
  if (file.size > MAX_PHOTO_BYTES) throw new Error(`This photo is ${fileSize(file.size)}. It can be up to 40 MB.`);

  let photo: ImageBitmap;
  try {
    photo = await createImageBitmap(file);
  } catch {
    throw new Error('This photo cannot be opened. Choose a JPG, PNG, WebP or PDF.');
  }
  const { width, height } = photoSize(photo.width, photo.height);
  if (type && file.size <= SMALL_ENOUGH && width === photo.width) {
    photo.close();
    return new File([file], receiptName(file.name, type), { type });
  }

  const canvas = document.createElement('canvas');
  [canvas.width, canvas.height] = [width, height];
  const ctx = canvas.getContext('2d');
  if (ctx) {
    // A see-through picture would get a black background in a JPG.
    ctx.fillStyle = '#fff';
    ctx.fillRect(0, 0, width, height);
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(photo, 0, 0, width, height);
  }
  photo.close();
  const small = ctx && (await new Promise<Blob | null>((done) => canvas.toBlob(done, 'image/jpeg', 0.8)));
  if (!small || small.size > RECEIPT_MAX_BYTES) throw new Error('This photo could not be made smaller. Try another one.');
  return new File([small], receiptName(file.name, 'image/jpeg'), { type: 'image/jpeg' });
}

type Answer = { success: true; receipt: ExpenseReceipt | null } | { success: false; error: string };

async function send(expenseId: string, init: RequestInit): Promise<Answer> {
  try {
    const res = await fetch(`/api/expenses/${expenseId}/receipt`, init);
    const answer = await res.json().catch(() => null);
    if (res.ok && answer?.success) return { success: true, receipt: answer.receipt ?? null };
    return { success: false, error: answer?.error || 'The server did not take the receipt.' };
  } catch {
    return { success: false, error: 'No connection to the server.' };
  }
}

export function saveReceipt(expenseId: string, file: File): Promise<Answer> {
  const body = new FormData();
  body.set('file', file);
  return send(expenseId, { method: 'PUT', body });
}

export const removeReceipt = (expenseId: string): Promise<Answer> => send(expenseId, { method: 'DELETE' });
