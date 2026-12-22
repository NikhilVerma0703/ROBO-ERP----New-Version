/** One kind of remark of a Cleaning record as a PDF, A4 landscape (CR-014), each row with its point's reference photos (CR-022). */
import type { SessionView } from "./cleaning.ts";
import { FLOOR, LINE, PAD, PAGE, finishPdf, photoPieces, startPdf, type Piece } from "./cleaningPdf.ts";
import { LEFT_COLUMNS, REMARK_REPORTS, remarkColumns, remarkRows, type RemarkReportId } from "./cleaningRemarks.ts";
import { INK, missingPhotos, type ReportPhotos } from "./cleaningReport.ts";

/* Millimetres; together the width between the page's margins. The photos' column is the complete report's. */
const WIDTHS = [11, 23, 30, 29, 32, 32, 12, 23, 48, 37];
const LEFT = WIDTHS.map((_, i) => PAGE.side + WIDTHS.slice(0, i).reduce((a, b) => a + b, 0));
const PHOTO = WIDTHS.length - 1;
const HEAD = 9.5;
const SIZE = 8.5;

export function cleaningRemarksPdf(session: SessionView, id: RemarkReportId, photos: ReportPhotos): Uint8Array {
  const { doc, type, rect, frame, wrap, line, top } = startPdf(session, REMARK_REPORTS[id].title);
  let y = top;
  const bold = (i: number) => i === 0 || i === 4;
  const height = (c: readonly Piece[]) => c.reduce((a, b) => a + b.h, 0);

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

  /** A text as pieces of column i, one line each. */
  const text = (t: string, i: number, size = SIZE, ink?: string): Piece[] => {
    const side = LEFT_COLUMNS.has(i) && t !== "-";
    return wrap(t, WIDTHS[i] - 2 * PAD, size, bold(i)).map((x) => ({
      h: LINE,
      draw: (at) => {
        type(size, ink ?? (bold(i) ? INK.black : INK.text), bold(i));
        line(x, side ? LEFT[i] + PAD : LEFT[i] + WIDTHS[i] / 2, at, LINE, side ? "left" : "center");
      },
    }));
  };

  heading();
  for (const { cells, photoIds } of remarkRows(session, id)) {
    const pics = photoIds.flatMap((x) => photos.get(x) ?? []);
    const missing = missingPhotos(photoIds.length - pics.length);
    // As in the complete report: the photos, then a line for any that could not be put in.
    const album = [...photoPieces(doc, pics, LEFT[PHOTO]), ...(missing ? text(missing, PHOTO, 7.5, INK.muted) : [])];
    const columns = [...cells.map((t, i) => text(t, i)), album.length ? album : text("-", PHOTO)];
    const tall = (h: number) => Math.max(2 * LINE, h) + 2 * PAD;
    const whole = tall(Math.max(...columns.map(height)));
    // A row is cut only when it would not fit on a page of its own.
    if (y + whole > FLOOR && (PAGE.top + HEAD + whole <= FLOOR || y + tall(4 * LINE) > FLOOR)) turn();
    while (columns.some((c) => c.length)) {
      const room = FLOOR - y - 2 * PAD, fresh = y === PAGE.top + HEAD;
      const now = columns.map((c) => {
        let used = 0, n = 0;
        // On a page of its own, the first piece goes in whatever its size.
        while (n < c.length && (used + c[n].h <= room || (fresh && n === 0))) used += c[n++].h;
        return c.splice(0, n);
      });
      if (now.every((c) => !c.length)) { turn(); continue; }
      const h = tall(Math.max(...now.map(height)));
      now.forEach((c, i) => {
        frame(LEFT[i], y, WIDTHS[i], h);
        let at = y + (h - height(c)) / 2;
        for (const x of c) { x.draw(at); at += x.h; }
      });
      y += h;
      if (columns.some((c) => c.length)) turn();
    }
  }
  return finishPdf(doc, session);
}
