/**
 * The page an SEO report is printed on, shared by Print (CSS) and the PDF so that both break at the
 * same places. American clients get US Letter, everyone else A4.
 */
export type Paper = 'letter' | 'a4';

const SIZE_MM: Record<Paper, { width: number; height: number }> = {
  letter: { width: 215.9, height: 279.4 },
  a4: { width: 210, height: 297 },
};

/** Millimetres. Page numbers stand in the bottom margin. */
export const PAPER_MARGIN = { top: 15, side: 17, bottom: 18 };

/** Screen text is larger than print needs: 15px becomes 10pt on paper. */
export const PAPER_SCALE = 0.88;

const PX_PER_MM = 96 / 25.4;

export const paperFor = (location: string): Paper => (/\b(US|USA|U\.S\.|United States|Canada)(?!\w)/i.test(location) ? 'letter' : 'a4');

/** The page in points, and the room inside its margins in layout pixels. */
export function paperPage(paper: Paper) {
  const { width, height } = SIZE_MM[paper];
  const room = (mm: number) => (mm * PX_PER_MM) / PAPER_SCALE;
  return {
    width: (width * 72) / 25.4,
    height: (height * 72) / 25.4,
    contentWidth: room(width - 2 * PAPER_MARGIN.side),
    contentHeight: room(height - PAPER_MARGIN.top - PAPER_MARGIN.bottom),
  };
}

export function printCss(paper: Paper, reportId: string): string {
  const { top, side, bottom } = PAPER_MARGIN;
  const words = 'font: 8.5pt Geist, system-ui, sans-serif; color: #47656a;';
  return `
    @page {
      size: ${paper === 'a4' ? 'A4' : 'letter'} portrait;
      margin: ${top}mm ${side}mm ${bottom}mm;
      @bottom-left { content: "${reportId.replace(/[^\w -]/g, '')}"; ${words} }
      @bottom-right { content: "Page " counter(page) " of " counter(pages); ${words} }
    }
    @media print {
      html, body, .public-page { background: #fff !important; min-height: 0 !important; color-scheme: light !important; }
      .fixed, .sticky { display: none !important; }
      * { print-color-adjust: exact; -webkit-print-color-adjust: exact; }
    }
  `;
}
