import { paginate, type PageBlock } from './document';

/**
 * Turns a rendered document (requirements, SEO report) into an A4 PDF.
 *
 * Each page is a picture of the sheet, so Bangla and every other script looks exactly as it does
 * on screen. Over the picture lies an invisible layer of the same words, so they can be searched
 * and copied. The built-in PDF fonts only know Latin letters, so other scripts stay picture-only.
 */

export const SHEET_WIDTH = 794; // A4 at 96 dpi
const SHEET_HEIGHT = 1123;
const MARGIN_TOP = 48;
const MARGIN_BOTTOM = 64;
const MM = 210 / SHEET_WIDTH;
const PT = 72 / 96;

interface TextLine {
  text: string;
  x: number;
  top: number;
  width: number;
  height: number;
  fontSize: number;
}

/** Characters the built-in PDF fonts can write. */
const LATIN_ONLY = /^[\x20-\x7e\u00a0-\u00ff\u2013\u2014\u2018\u2019\u201c\u201d\u2022\u2026\u20ac\u2122]+$/;

function readTextLines(sheet: HTMLElement): TextLine[] {
  const origin = sheet.getBoundingClientRect();
  const lines: TextLine[] = [];
  const walker = document.createTreeWalker(sheet, NodeFilter.SHOW_TEXT);
  const range = document.createRange();

  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    const text = node.textContent || '';
    if (!text.trim() || !node.parentElement) continue;
    const fontSize = parseFloat(getComputedStyle(node.parentElement).fontSize) || 14;
    let line: TextLine | null = null;

    for (const word of text.matchAll(/\S+/g)) {
      range.setStart(node, word.index);
      range.setEnd(node, word.index + word[0].length);
      const r = range.getBoundingClientRect();
      if (r.width === 0 || r.height === 0) continue;
      const top = r.top - origin.top;
      const x = r.left - origin.left;
      if (line && Math.abs(line.top - top) < 3) {
        line.text += ` ${word[0]}`;
        line.width = x + r.width - line.x;
      } else {
        line = { text: word[0], x, top, width: r.width, height: r.height, fontSize };
        lines.push(line);
      }
    }
  }
  return lines;
}

function readBlocks(sheet: HTMLElement): PageBlock[] {
  const origin = sheet.getBoundingClientRect().top;
  return Array.from(sheet.querySelectorAll<HTMLElement>('[data-block]'))
    .map((el) => {
      const r = el.getBoundingClientRect();
      return { top: r.top - origin, bottom: r.bottom - origin, keepWithNext: el.hasAttribute('data-keep') };
    })
    .filter((b) => b.bottom > b.top);
}

/** `sheet` must be laid out at SHEET_WIDTH. Returns the number of pages saved. */
export async function saveRequirementPdf(sheet: HTMLElement, doc: { docNumber?: string; version?: string; title?: string; fileName?: string }) {
  const [{ jsPDF }, { default: html2canvas }] = await Promise.all([import('jspdf'), import('html2canvas-pro')]);
  await document.fonts?.ready;

  const lines = readTextLines(sheet);
  const lineBreaks = lines.map((l) => l.top + l.height + 1);
  const pages = paginate(readBlocks(sheet), SHEET_HEIGHT - MARGIN_TOP - MARGIN_BOTTOM, lineBreaks);
  const origin = sheet.getBoundingClientRect();
  // A long link can run over two lines, and each line is a place to press.
  const links = Array.from(sheet.querySelectorAll<HTMLAnchorElement>('a[href^="http"]')).flatMap((a) =>
    Array.from(a.getClientRects(), (r) => ({ url: a.href, x: r.left - origin.left, top: r.top - origin.top, width: r.width, height: r.height }))
  );
  const pdf = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4', compress: true });
  const label = [doc.docNumber, doc.version].filter(Boolean).join(', ');

  for (const [i, page] of pages.entries()) {
    if (i > 0) pdf.addPage();
    // One canvas per page keeps long documents inside the canvas limits of phones.
    const canvas = await html2canvas(sheet, {
      scale: 2,
      logging: false,
      backgroundColor: '#ffffff',
      x: 0,
      y: Math.floor(page.start),
      width: SHEET_WIDTH,
      height: Math.ceil(page.end - page.start) + 1,
    });
    const heightPx = canvas.height / 2;
    pdf.addImage(canvas.toDataURL('image/jpeg', 0.92), 'JPEG', 0, MARGIN_TOP * MM, 210, heightPx * MM, undefined, 'FAST');

    pdf.setFont('helvetica', 'normal');
    for (const l of lines) {
      const middle = l.top + l.height / 2;
      if (middle < page.start || middle >= page.end || !LATIN_ONLY.test(l.text)) continue;
      pdf.setFontSize(l.fontSize * PT);
      const natural = pdf.getTextWidth(l.text);
      if (!natural) continue;
      const baseline = MARGIN_TOP + middle - page.start + l.fontSize * 0.35;
      pdf.text(l.text, l.x * MM, baseline * MM, {
        renderingMode: 'invisible',
        horizontalScale: (l.width * MM) / natural,
      });
    }

    for (const l of links) {
      const middle = l.top + l.height / 2;
      if (middle < page.start || middle >= page.end) continue;
      pdf.link(l.x * MM, (MARGIN_TOP + l.top - page.start) * MM, l.width * MM, l.height * MM, { url: l.url });
    }

    pdf.setDrawColor(203, 213, 225);
    pdf.setLineWidth(0.2);
    pdf.line(56 * MM, 284, 210 - 56 * MM, 284);
    pdf.setFontSize(9);
    pdf.setTextColor(71, 85, 105);
    if (LATIN_ONLY.test(label)) pdf.text(label, 56 * MM, 289, { renderingMode: 'fill', horizontalScale: 1 });
    pdf.text(`Page ${i + 1} of ${pages.length}`, 210 - 56 * MM, 289, { align: 'right', renderingMode: 'fill', horizontalScale: 1 });
  }

  if (doc.title) pdf.setProperties({ title: doc.title });
  pdf.save(`${doc.fileName || `Requirements_${(doc.docNumber || 'draft').replace(/[^\w-]+/g, '_')}`}.pdf`);
  return pages.length;
}
