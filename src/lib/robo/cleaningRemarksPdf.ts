/** One kind of remark of a Cleaning record as a PDF, A4 landscape (CR-014). */
import type { SessionView } from "./cleaning.ts";
import { FLOOR, LINE, PAD, PAGE, finishPdf, startPdf } from "./cleaningPdf.ts";
import { LEFT_COLUMNS, REMARK_REPORTS, remarkColumns, remarkRows, type RemarkReportId } from "./cleaningRemarks.ts";
import { INK } from "./cleaningReport.ts";

/* Millimetres; together the width between the page's margins. */
const WIDTHS = [11, 23, 34, 33, 36, 36, 12, 23, 69];
const LEFT = WIDTHS.map((_, i) => PAGE.side + WIDTHS.slice(0, i).reduce((a, b) => a + b, 0));
const HEAD = 9.5;
const SIZE = 8.5;

export function cleaningRemarksPdf(session: SessionView, id: RemarkReportId): Uint8Array {
  const { doc, type, rect, frame, wrap, line, top } = startPdf(session, REMARK_REPORTS[id].title);
  let y = top;
  const bold = (i: number) => i === 0 || i === 4;

  const heading = () => {
    remarkColumns(id).forEach((c, i) => {
      rect(LEFT[i], y, WIDTHS[i], HEAD, INK.brand); frame(LEFT[i], y, WIDTHS[i], HEAD);
      const t = wrap(c, WIDTHS[i] - 2, SIZE, true);
      type(SIZE, INK.white, true);
      t.forEach((x, n) => line(x, LEFT[i] + WIDTHS[i] / 2, y + (HEAD - t.length * 3.6) / 2 + n * 3.6, 3.6, "center"));
    });
    y += HEAD;
  };
  const turn = () => { doc.addPage(); y = PAGE.top; heading(); };

  heading();
  for (const cells of remarkRows(session, id)) {
    let left = cells.map((t, i) => wrap(t, WIDTHS[i] - 2 * PAD, SIZE, bold(i)));
    const tall = (n: number) => Math.max(2, n) * LINE + 2 * PAD;
    const most = () => Math.max(...left.map((c) => c.length));
    // A row is cut only when it would not fit on a page of its own.
    if (y + tall(most()) > FLOOR && (PAGE.top + HEAD + tall(most()) <= FLOOR || y + tall(4) > FLOOR)) turn();
    while (most() > 0) {
      const lines = Math.min(most(), Math.floor((FLOOR - y - 2 * PAD) / LINE)), h = tall(lines);
      left.forEach((c, i) => {
        frame(LEFT[i], y, WIDTHS[i], h);
        type(SIZE, bold(i) ? INK.black : INK.text, bold(i));
        const now = c.slice(0, lines), from = y + (h - now.length * LINE) / 2;
        const side = LEFT_COLUMNS.has(i) && cells[i] !== "-";
        now.forEach((t, n) => line(t, side ? LEFT[i] + PAD : LEFT[i] + WIDTHS[i] / 2, from + n * LINE, LINE, side ? "left" : "center"));
      });
      y += h;
      left = left.map((c) => c.slice(lines));
      if (most() > 0) turn();
    }
  }
  return finishPdf(doc, session);
}
