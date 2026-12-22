/** The Cleaning Check Sheet as a PDF, A4 landscape (CR-012). */
import { jsPDF } from "jspdf";
import { COMPLETED, MAINTENANCE, PRODUCTION, bySection, cleaningKpis, remarkOf, showDate, statusOf, type PointStatus, type PointView, type SessionView } from "./cleaning.ts";
import {
  INK, REPORT_COLUMNS, REPORT_TITLE, STATUS_COLORS, STATUS_NAME, STATUS_WORD, fitBox, missingPhotos, reportKpis, type ReportPhoto, type ReportPhotos,
} from "./cleaningReport.ts";

/* Millimetres. */
export const PAGE = { w: 297, h: 210, side: 10, top: 10, bottom: 14 };
const WIDTHS = [11, 38, 25, 48, 12, 24, 41, 41, 37];
const LEFT = WIDTHS.map((_, i) => PAGE.side + WIDTHS.slice(0, i).reduce((a, b) => a + b, 0));
const RIGHT = PAGE.w - PAGE.side;
export const FLOOR = PAGE.h - PAGE.bottom;
export const PAD = 1.8;
export const LINE = 3.9;
/** One photo alone takes the column's width, more stand two by two. */
const photoBox = (n: number) => (n === 1 ? { w: 33.4, h: 22, perLine: 1 } : { w: 15.9, h: 13, perLine: 2 });
const GAP = 1.6;
const BAND = 7.5, HEAD = 8.5;

/**
 * A text the PDF's own font can print. It holds the Western letters only: the
 * few signs a tablet keyboard adds are put in plain letters, any other script
 * comes out as "?". The Excel file carries every text as it was typed.
 */
export function pdfText(text: string): string {
  return text.normalize("NFC")
    .replace(/[\u2018\u2019]/g, "'").replace(/[\u201C\u201D]/g, '"').replace(/[\u2010-\u2015\u2212]/g, "-").replace(/\u2026/g, "...")
    .replace(/\u20B9/g, "Rs.").replace(/[\u00A0\u2000-\u200A\u202F]/g, " ").replace(/[\u200B-\u200F\uFE0E\uFE0F]/g, "")
    .replace(/[^\n\x20-\x7E\u00A0-\u00FF]/gu, (c) => c.normalize("NFKD").replace(/[^\x20-\x7E\u00A0-\u00FF]/g, "") || "?");
}

/** A file with its heading, Date and Production / Design Name, what it is drawn with, and `top`, where the rest begins (also CR-014's). */
export function startPdf(session: SessionView, title: string) {
  const doc = new jsPDF({ unit: "mm", format: "a4", orientation: "landscape", compress: true });
  doc.setProperties({ title: pdfText(`${title}, ${showDate(session.date)}, ${session.designName}`), creator: "Pacific ERP" });
  const color = (hex: string) => `#${hex}`;
  const type = (size: number, hex: string = INK.text, bold = false) => { doc.setFont("helvetica", bold ? "bold" : "normal"); doc.setFontSize(size); doc.setTextColor(color(hex)); };
  const rect = (x: number, y: number, w: number, h: number, hex: string) => { doc.setFillColor(color(hex)); doc.rect(x, y, w, h, "F"); };
  const frame = (x: number, y: number, w: number, h: number) => { doc.setDrawColor(color(INK.line)); doc.setLineWidth(0.2); doc.rect(x, y, w, h, "S"); };
  const wrap = (text: string, w: number, size: number, bold = false): string[] => { type(size, INK.text, bold); return doc.splitTextToSize(pdfText(text), w) as string[]; };
  /** One line of text, its baseline set so the line sits in the middle of `h`. */
  const line = (text: string, x: number, y: number, h: number, align: "left" | "center" | "right" = "left") => doc.text(text, x, y + h / 2, { align, baseline: "middle" });

  let y = PAGE.top;

  /* ── Heading, Date and Production / Design Name ── */
  type(18, INK.black, true);
  line(title, PAGE.w / 2, y, 9, "center");
  y += 11;
  const name = wrap(session.designName, RIGHT - PAGE.side - 100, 11, true);
  const h = Math.max(8, name.length * 5 + 3);
  rect(PAGE.side, y, 16, h, INK.brand); rect(PAGE.side + 46, y, 54, h, INK.brand);
  frame(PAGE.side, y, RIGHT - PAGE.side, h);
  type(9.5, INK.white, true);
  line("Date", PAGE.side + 8, y, h, "center");
  line("PRODUCTION / DESIGN NAME", PAGE.side + 73, y, h, "center");
  type(11, INK.black, true);
  line(showDate(session.date), PAGE.side + 31, y, h, "center");
  name.forEach((t, i) => line(t, PAGE.side + 103, y + (h - name.length * 5) / 2 + i * 5, 5));
  return { doc, color, type, rect, frame, wrap, line, top: y + h + 4 };
}

/** The foot of every page, and the file. */
export function finishPdf(doc: jsPDF, session: SessionView): Uint8Array {
  const pages = doc.getNumberOfPages();
  doc.setFont("helvetica", "normal"); doc.setFontSize(8); doc.setTextColor(`#${INK.muted}`);
  const foot = (doc.splitTextToSize(pdfText(`${showDate(session.date)}, ${session.designName}`), 200) as string[])[0];
  for (let i = 1; i <= pages; i++) {
    doc.setPage(i);
    doc.setFont("helvetica", "normal"); doc.setFontSize(8); doc.setTextColor(`#${INK.muted}`);
    doc.text(foot, PAGE.side, PAGE.h - 7.5, { align: "left", baseline: "middle" });
    doc.text(`Page ${i} of ${pages}`, RIGHT, PAGE.h - 7.5, { align: "right", baseline: "middle" });
  }
  return new Uint8Array(doc.output("arraybuffer"));
}

/** A piece of one column that is never cut in two. */
export interface Piece { h: number; draw: (y: number) => void }

/** Photos as pieces of the column that starts at `x`, one piece per line of them (also CR-022's). */
export function photoPieces(doc: jsPDF, pics: readonly ReportPhoto[], x: number): Piece[] {
  const album: Piece[] = [], photo = photoBox(pics.length);
  for (let i = 0; i < pics.length; i += photo.perLine) {
    album.push({
      h: photo.h + GAP,
      draw: (at) => pics.slice(i, i + photo.perLine).forEach((f, n) => {
        const box = fitBox(f, photo.w, photo.h);
        doc.addImage(f.jpeg, "JPEG", x + PAD + n * (photo.w + GAP) + (photo.w - box.w) / 2, at + (photo.h - box.h) / 2, box.w, box.h);
      }),
    });
  }
  return album;
}

export function cleaningPdf(session: SessionView, photos: ReportPhotos): Uint8Array {
  const { doc, color, type, rect, frame, wrap, line, top } = startPdf(session, REPORT_TITLE);
  const tick = (x: number, y: number, hex: string) => {
    doc.setDrawColor(color(hex)); doc.setLineWidth(0.55); doc.setLineCap("round");
    doc.line(x, y, x + 0.9, y + 1); doc.line(x + 0.9, y + 1, x + 2.6, y - 1.3);
  };
  let y = top;
  /** Where the row being drawn begins: an update first on a page has no rule above it. */
  let rowTop = 0;

  /* ── The seven cards ── */
  const gap = 3, w = (RIGHT - PAGE.side - 6 * gap) / 7;
  reportKpis(session.points).forEach((k, i) => {
    const x = PAGE.side + i * (w + gap);
    rect(x, y, w, 18, k.fill); frame(x, y, w, 18); rect(x, y, w, 1.6, k.bar);
    type(8, INK.muted, true); line(k.label, x + w / 2, y + 2.6, 5, "center");
    type(17, k.number, true); line(String(k.value), x + w / 2, y + 7.6, 9.4, "center");
  });
  y += 18 + 5;

  /* ── The sections ── */
  const heading = (title: string, done: string) => {
    rect(PAGE.side, y, RIGHT - PAGE.side, BAND, INK.brand);
    type(11, INK.white, true); line(title, PAGE.side + 3, y, BAND);
    type(9, INK.white, true); line(done, RIGHT - 3, y, BAND, "right");
    y += BAND;
    rect(PAGE.side, y, RIGHT - PAGE.side, HEAD, INK.head);
    REPORT_COLUMNS.forEach((c, i) => {
      frame(LEFT[i], y, WIDTHS[i], HEAD);
      const t = wrap(c, WIDTHS[i] - 2, 8, true);
      type(8, INK.black, true);
      t.forEach((x, n) => line(x, LEFT[i] + WIDTHS[i] / 2, y + (HEAD - t.length * 3.4) / 2 + n * 3.4, 3.4, "center"));
    });
    y += HEAD;
  };

  bySection(session.points).forEach((s, i) => {
    const k = cleaningKpis(s.points);
    const title = `${String.fromCharCode(65 + i)}. ${pdfText(s.name)}`, done = `${k.completed} of ${k.total} completed`;
    s.points.forEach((p, n) => {
      const columns = piecesOf(p), name = [...columns[0]];
      const whole = Math.max(...columns.map(heightOf)) + 2 * PAD;
      const next = () => { doc.addPage(); y = PAGE.top; heading(`${title} (continued)`, done); };
      // A heading is never left alone at the foot of a page, and a row is cut
      // only when it would not fit on a page of its own.
      const before = n === 0 ? BAND + HEAD : 0;
      if (y + before + Math.min(whole, 60) > FLOOR) {
        if (n === 0) { doc.addPage(); y = PAGE.top; heading(title, done); } else next();
      } else if (n === 0) heading(title, done);
      if (y + whole > FLOOR && PAGE.top + BAND + HEAD + whole <= FLOOR) next();
      for (let first = true; first || columns.some((c) => c.length); first = false) {
        if (!first) next();
        if (!first) columns[0] = [...name]; // named again where it goes on
        row(p, columns, first);
      }
    });
    y += 5;
  });

  function heightOf(c: readonly Piece[]): number { return c.reduce((a, b) => a + b.h, 0); }

  /** The four columns that can grow, as pieces: updates (three columns wide), the two remarks, photos. The point's name is a fifth. */
  function piecesOf(p: PointView): Piece[][] {
    const mid = (i: number) => LEFT[i] + WIDTHS[i] / 2;
    const dash = (i: number): Piece => ({ h: LINE, draw: (at) => { type(9, INK.muted); line("-", mid(i), at, LINE, "center"); } });
    const updates = p.updates.map((u, n): Piece => {
      const names = wrap(u.operators.map((o) => o.name).join(", "), WIDTHS[3] - 2 * PAD, 8.5);
      return {
        h: LINE * (1 + names.length) + (n ? 2 * PAD : 0),
        draw: (top) => {
          let at = top;
          if (n) {
            // The rule between two updates runs across their three columns only.
            doc.setDrawColor(color(INK.line)); doc.setLineWidth(0.2);
            if (top > rowTop + PAD) doc.line(LEFT[3], at + PAD, LEFT[6], at + PAD);
            at += 2 * PAD;
          }
          type(8, STATUS_WORD[u.status], true); line(STATUS_NAME[u.status], LEFT[3] + PAD, at, LINE);
          type(8.5); names.forEach((t, i) => line(t, LEFT[3] + PAD, at + LINE * (i + 1), LINE));
          type(9.5, INK.black, true); line(u.shift, mid(4), at, LINE * 2, "center");
          type(8.5); line(showDate(u.date), mid(5), at, LINE, "center"); line(u.time, mid(5), at + LINE, LINE, "center");
        },
      };
    });
    if (!updates.length) updates.push({ h: LINE, draw: (at) => [3, 4, 5].forEach((i) => dash(i).draw(at)) });
    const remark = (kind: typeof MAINTENANCE | typeof PRODUCTION, i: number): Piece[] => {
      const text = remarkOf(p, kind)?.text;
      return text ? wrap(text, WIDTHS[i] - 2 * PAD, 8.5).map((t) => ({ h: LINE, draw: (at) => { type(8.5); line(t, LEFT[i] + PAD, at, LINE); } })) : [dash(i)];
    };
    const pics = p.photos.flatMap((f) => photos.get(f.id) ?? []);
    const album = photoPieces(doc, pics, LEFT[8]);
    const missing = missingPhotos(p.photos.length - pics.length);
    if (missing) for (const t of wrap(missing, WIDTHS[8] - 2 * PAD, 7.5)) album.push({ h: LINE, draw: (at) => { type(7.5, INK.muted); line(t, mid(8), at, LINE, "center"); } });
    const point = wrap(p.pointName, WIDTHS[1] - 2 * PAD, 9, true).map((t): Piece => ({ h: LINE, draw: (at) => { type(9, INK.black, true); line(t, LEFT[1] + PAD, at, LINE); } }));
    return [point, updates, remark(MAINTENANCE, 6), remark(PRODUCTION, 7), album.length ? album : [dash(8)]];
  }

  /** Draws as much of a point as the page still holds, and takes it out of `columns`. */
  function row(p: PointView, columns: Piece[][], first: boolean): void {
    const room = FLOOR - y - 2 * PAD;
    const now = columns.map((c) => {
      let used = 0, n = 0;
      while (n < c.length && (used + c[n].h <= room || (n === 0 && !first && used === 0))) used += c[n++].h;
      return c.splice(0, n);
    });
    const tall = Math.max(2 * LINE, ...now.map(heightOf)) + 2 * PAD;
    const status: PointStatus = statusOf(p);
    rowTop = y;
    rect(PAGE.side, y, RIGHT - PAGE.side, tall, STATUS_COLORS[status].row);
    rect(LEFT[2] + 1.5, y + PAD - 0.4, WIDTHS[2] - 3, 5.6, STATUS_COLORS[status].fill);
    type(8.5, STATUS_COLORS[status].text, true);
    const middle = LEFT[2] + WIDTHS[2] / 2;
    line(STATUS_NAME[status], status === COMPLETED ? middle - 1.8 : middle, y + PAD - 0.4, 5.6, "center");
    if (status === COMPLETED) tick(middle + 7.2, y + PAD + 2.5, STATUS_COLORS[status].text);
    type(9, INK.text, true);
    line(String(p.serialNo), LEFT[0] + WIDTHS[0] / 2, y + PAD, LINE, "center");
    now.forEach((c) => { let at = y + PAD; for (const x of c) { x.draw(at); at += x.h; } });
    WIDTHS.forEach((cw, i) => frame(LEFT[i], y, cw, tall));
    y += tall;
  }

  return finishPdf(doc, session);
}
