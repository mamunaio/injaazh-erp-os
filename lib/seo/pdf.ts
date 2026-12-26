import { paginate } from '@/lib/requirements/document';
import { PAPER_MARGIN, PAPER_SCALE, paperPage, type Paper } from './paper';

/**
 * Turns the paper copy of an SEO report into a PDF with real text, so it is sharp at any size,
 * small, and can be searched and copied. The browser lays the sheet out, and this file draws what
 * it finds there: words, lines, icons and pictures. Words in a script the report's font does not
 * have (Bangla) are drawn by the browser and placed as a small picture.
 */

/** Millimetres and layout pixels to points. */
const MM = 72 / 25.4;
const PX = (72 / 96) * PAPER_SCALE;

interface Box {
  x: number;
  top: number;
  width: number;
  height: number;
}
interface Words extends Box {
  text: string;
  style: CSSStyleDeclaration;
  endsLine: boolean;
}

/** The words of one piece of text, line by line. A long address can break inside a word. */
function readWords(node: Node, boxOf: (r: DOMRect) => Box): Words[] {
  const text = node.textContent || '';
  const style = getComputedStyle(node.parentElement!);
  const range = document.createRange();
  const box = (from: number, to: number) => {
    range.setStart(node, from);
    range.setEnd(node, to);
    return range.getClientRects();
  };
  const words: Words[] = [];
  const add = (from: number, to: number) => {
    const r = box(from, to)[0];
    if (!r?.width || !r.height) return;
    const next = { ...boxOf(r), text: text.slice(from, to), style, endsLine: true };
    const last = words.at(-1);
    if (last && Math.abs(last.top - next.top) < 3) last.endsLine = false;
    words.push(next);
  };
  for (const w of text.matchAll(/\S+/g)) {
    const end = w.index + w[0].length;
    if (box(w.index, end).length < 2) {
      add(w.index, end);
      continue;
    }
    let from = w.index;
    for (let i = from + 1; i <= end; i++) {
      if (i < end && box(from, i + 1).length < 2) continue;
      add(from, i);
      from = i;
    }
  }
  return words;
}

/** The straight lines of a lucide icon: M, L, H and V, absolute or relative. */
function strokes(d: string): number[][][] {
  const lines: number[][][] = [];
  let [x, y] = [0, 0];
  for (const [, letter, rest] of d.matchAll(/([a-z])([^a-z]*)/gi)) {
    const n = (rest.match(/-?(?:\d+\.?\d*|\.\d+)/g) || []).map(Number);
    const relative = letter === letter.toLowerCase();
    const kind = letter.toUpperCase();
    const size = kind === 'H' || kind === 'V' ? 1 : 2;
    for (let i = 0; i + size <= n.length; i += size) {
      const dx = kind === 'V' ? (relative ? 0 : x) : n[i];
      const dy = kind === 'H' ? (relative ? 0 : y) : n[i + size - 1];
      [x, y] = relative ? [x + dx, y + dy] : [dx, dy];
      if (kind === 'M' && i === 0) lines.push([[x, y]]);
      else lines.at(-1)?.push([x, y]);
    }
  }
  return lines;
}

/** Any CSS colour as it looks on white paper. */
function colours() {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 1;
  const ctx = canvas.getContext('2d', { willReadFrequently: true })!;
  const known = new Map<string, [number, number, number]>();
  return (css: string) => {
    let rgb = known.get(css);
    if (!rgb) {
      ctx.fillStyle = '#fff';
      ctx.fillRect(0, 0, 1, 1);
      ctx.fillStyle = css;
      ctx.fillRect(0, 0, 1, 1);
      const [r, g, b] = ctx.getImageData(0, 0, 1, 1).data;
      rgb = [r, g, b];
      known.set(css, rgb);
    }
    return rgb;
  };
}

/** Half the difference between how far Geist reaches above and below its baseline. */
const BASELINE = 0.355;

/** `sheet` must be laid out at the content width of `paper`. Returns the number of pages. */
export async function saveReportPdf(sheet: HTMLElement, paper: Paper, doc: { reportId: string; title: string; author: string; fileName: string }) {
  const [{ jsPDF }, { REPORT_FONT, FONT_HAS }] = await Promise.all([import('jspdf'), import('./reportFont')]);
  await document.fonts?.ready;

  const { width, height, contentHeight } = paperPage(paper);
  const left = PAPER_MARGIN.side * MM;
  const top = PAPER_MARGIN.top * MM;
  const pdf = new jsPDF({ unit: 'pt', format: [width, height], compress: true, putOnlyUsedFonts: true, floatPrecision: 3 });
  for (const [weight, file] of Object.entries(REPORT_FONT)) {
    pdf.addFileToVFS(`Geist-${weight}.ttf`, file);
    pdf.addFont(`Geist-${weight}.ttf`, `Geist${weight}`, 'normal');
  }
  const colour = colours();

  const origin = sheet.getBoundingClientRect();
  const boxOf = (r: DOMRect): Box => ({ x: r.left - origin.left, top: r.top - origin.top, width: r.width, height: r.height });
  const blocks = Array.from(sheet.querySelectorAll<HTMLElement>('[data-block]'), (el) => {
    const b = boxOf(el.getBoundingClientRect());
    return { top: b.top, bottom: b.top + b.height, keepWithNext: el.hasAttribute('data-keep') };
  }).filter((b) => b.bottom > b.top);

  /** Everything on the sheet, each with the height that decides its page, drawn from `y` = top of that page. */
  const things: { at: number; draw: (y: (px: number) => number) => void }[] = [];
  const lineEnds: number[] = [];
  const x = (px: number) => left + px * PX;

  const drawWord = (w: Words) => (y: (px: number) => number) => {
    const size = parseFloat(w.style.fontSize);
    const weight = Number(w.style.fontWeight) || 400;
    pdf.setFont(`Geist${weight >= 700 ? 700 : weight >= 600 ? 600 : weight >= 500 ? 500 : 400}`, 'normal');
    pdf.setFontSize(size * PX);
    pdf.setTextColor(...colour(w.style.color));
    // The browser's own letter spacing and kerning, spread over the word so that it ends where it does on the page.
    const charSpace = (w.width * PX - pdf.getTextWidth(w.text)) / w.text.length;
    // The space after a word is for copying; the next word has its own place.
    pdf.text(w.endsLine ? w.text : `${w.text} `, x(w.x), y(w.top + w.height / 2 + size * BASELINE), { charSpace });
  };
  const drawPicture = (words: Words[]) => (y: (px: number) => number) => {
    const [first, last] = [words[0], words.at(-1)!];
    const box = { x: first.x, top: first.top - 4, width: last.x + last.width - first.x, height: first.height + 8 };
    const sharp = 4;
    const canvas = document.createElement('canvas');
    canvas.width = Math.ceil(box.width * sharp);
    canvas.height = Math.ceil(box.height * sharp);
    const ctx = canvas.getContext('2d')!;
    ctx.fillStyle = '#fff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.scale(sharp, sharp);
    ctx.font = `${first.style.fontWeight} ${first.style.fontSize} ${first.style.fontFamily}`;
    ctx.fillStyle = first.style.color;
    ctx.fillText(words.map((w) => w.text).join(' '), 0, box.height / 2 + parseFloat(first.style.fontSize) * BASELINE, box.width);
    pdf.addImage(canvas, 'PNG', x(box.x), y(box.top), box.width * PX, box.height * PX, undefined, 'FAST');
  };

  const walker = document.createTreeWalker(sheet, NodeFilter.SHOW_ELEMENT | NodeFilter.SHOW_TEXT);
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    if (node.nodeType === Node.TEXT_NODE) {
      // Words for screen readers only (`sr-only`) are clipped away on paper too.
      if (!node.textContent?.trim() || node.parentElement?.closest('.sr-only')) continue;
      const words = readWords(node, boxOf);
      lineEnds.push(...words.filter((w) => w.endsLine).map((w) => w.top + w.height + 1));
      let foreign: Words[] = [];
      for (const [i, w] of words.entries()) {
        const at = w.top + w.height / 2;
        if (FONT_HAS.test(w.text)) {
          things.push({ at, draw: drawWord(w) });
          continue;
        }
        foreign.push(w);
        if (!w.endsLine && !FONT_HAS.test(words[i + 1].text)) continue;
        things.push({ at, draw: drawPicture(foreign) });
        foreign = [];
      }
      continue;
    }

    const el = node as HTMLElement;
    const box = boxOf(el.getBoundingClientRect());
    if (!box.width && !box.height) continue;
    if (el instanceof HTMLImageElement) {
      things.push({ at: box.top + box.height / 2, draw: (y) => pdf.addImage(el, 'PNG', x(box.x), y(box.top), box.width * PX, box.height * PX, undefined, 'SLOW') });
      continue;
    }
    const style = getComputedStyle(el);
    if (node instanceof SVGPathElement) {
      const svg = node.ownerSVGElement!;
      const frame = boxOf(svg.getBoundingClientRect());
      const k = frame.width / svg.viewBox.baseVal.width;
      const lines = strokes(node.getAttribute('d') || '');
      things.push({
        at: frame.top + frame.height / 2,
        draw: (y) => {
          pdf.setDrawColor(...colour(style.stroke));
          pdf.setLineWidth(parseFloat(style.strokeWidth) * k * PX);
          pdf.setLineCap('round');
          pdf.setLineJoin('round');
          for (const [start, ...rest] of lines) {
            const steps = rest.map((p, i) => [(p[0] - (rest[i - 1] || start)[0]) * k * PX, (p[1] - (rest[i - 1] || start)[1]) * k * PX]);
            pdf.lines(steps, x(frame.x + start[0] * k), y(frame.top + start[1] * k), [1, 1], 'S');
          }
        },
      });
      continue;
    }
    if (node instanceof SVGElement) continue;
    for (const [w, css, tall] of [
      [parseFloat(style.borderTopWidth), style.borderTopColor, false],
      [parseFloat(style.borderLeftWidth), style.borderLeftColor, true],
    ] as const) {
      if (!w) continue;
      things.push({
        at: tall ? box.top + box.height / 2 : box.top + w,
        draw: (y) => {
          pdf.setFillColor(...colour(css));
          pdf.rect(x(box.x), y(box.top), (tall ? w : box.width) * PX, (tall ? box.height : w) * PX, 'F');
        },
      });
    }
    if (el instanceof HTMLAnchorElement && /^https?:/.test(el.href)) {
      for (const r of Array.from(el.getClientRects(), boxOf)) {
        things.push({ at: r.top + r.height / 2, draw: (y) => pdf.link(x(r.x), y(r.top), r.width * PX, r.height * PX, { url: el.href }) });
      }
    }
  }

  const pages = paginate(blocks, contentHeight, lineEnds);
  for (const [i, page] of pages.entries()) {
    if (i > 0) pdf.addPage();
    // What stands between two blocks belongs to the page before.
    const end = pages[i + 1]?.start ?? Infinity;
    for (const t of things) if (t.at >= (i ? page.start : -Infinity) && t.at < end) t.draw((px) => top + (px - page.start) * PX);

    pdf.setFont('Geist400', 'normal');
    pdf.setFontSize(8.5);
    pdf.setTextColor(71, 101, 106);
    const foot = height - (PAPER_MARGIN.bottom / 2) * MM + 3;
    pdf.text(doc.reportId, left, foot, { charSpace: 0 });
    pdf.text(`Page ${i + 1} of ${pages.length}`, width - left, foot, { align: 'right', charSpace: 0 });
  }

  pdf.setProperties({ title: doc.title, author: doc.author });
  pdf.setLanguage('en-US');
  pdf.save(`${doc.fileName}.pdf`);
  return pages.length;
}
