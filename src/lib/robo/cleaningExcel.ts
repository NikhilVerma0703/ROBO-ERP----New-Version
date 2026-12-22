/** The Cleaning Check Sheet as an Excel file (CR-012). */
import ExcelJS from "exceljs";
import { MAINTENANCE, PRODUCTION, bySection, cleaningKpis, remarkOf, showDate, statusOf, type PointView, type SessionView } from "./cleaning.ts";
import {
  INK, REPORT_COLUMNS, REPORT_TITLE, STATUS_COLORS, STATUS_NAME, STATUS_WORD, fitBox, missingPhotos, reportKpis, type ReportPhoto, type ReportPhotos,
} from "./cleaningReport.ts";

/** In characters, the unit Excel sets a column by. */
const WIDTHS = [7, 27, 16, 34, 8, 14, 30, 30, 34];
/** Photos in the last column, in pixels: one alone takes its width, more stand two by two. */
const GAP = 6;
const photoBox = (n: number) => (n === 1 ? { w: 230, h: 130, perLine: 1 } : { w: 112, h: 84, perLine: 2 });
const PT = 0.75; // points in a pixel
const EMU = 9525; // Excel's drawing unit, in a pixel
export const MAX_ROW = 400; // points; Excel allows 409

export const fill = (argb: string): ExcelJS.Fill => ({ type: "pattern", pattern: "solid", fgColor: { argb: `FF${argb}` } });
const ink = (argb: string) => ({ argb: `FF${argb}` });
const thin = { style: "thin" as const, color: ink(INK.line) };
export const BOX: Partial<ExcelJS.Borders> = { top: thin, bottom: thin, left: thin, right: thin };
export const font = (size: number, color: string = INK.text, bold = false): Partial<ExcelJS.Font> => ({ name: "Calibri", size, bold, color: ink(color) });

/** How many lines a text takes in a column, wrapped the way Excel will. */
export const linesOf = (text: string, width: number) => text.split("\n").reduce((n, l) => n + Math.max(1, Math.ceil((l.length * 1.12) / (width - 2))), 0);

/** A sheet with its heading, Date and Production / Design Name, and `next`, the first row under them (also CR-014's). */
export function startSheet(session: SessionView, title: string, name: string, widths: readonly number[]) {
  const N = widths.length;
  const wb = new ExcelJS.Workbook();
  wb.creator = "Pacific ERP";
  const ws = wb.addWorksheet(name, {
    views: [{ showGridLines: false }],
    pageSetup: {
      paperSize: 9, orientation: "landscape", fitToPage: true, fitToWidth: 1, fitToHeight: 0, horizontalCentered: true,
      margins: { left: 0.3, right: 0.3, top: 0.4, bottom: 0.5, header: 0.2, footer: 0.2 },
    },
    headerFooter: { oddFooter: `&L${showDate(session.date)}, ${session.designName.replace(/&/g, "&&")}&RPage &P of &N` },
  });
  widths.forEach((w, i) => { ws.getColumn(i + 1).width = w; });

  let r = 1;
  /** Merges a range and styles every cell of it, so the borders close. */
  const block = (r1: number, c1: number, r2: number, c2: number, value: ExcelJS.CellValue, style: Partial<ExcelJS.Style>) => {
    for (let y = r1; y <= r2; y++) for (let x = c1; x <= c2; x++) ws.getCell(y, x).style = style;
    if (r2 > r1 || c2 > c1) ws.mergeCells(r1, c1, r2, c2);
    ws.getCell(r1, c1).value = value;
  };
  const middle: Partial<ExcelJS.Alignment> = { vertical: "middle", wrapText: true };
  const side: Partial<ExcelJS.Alignment> = { ...middle, horizontal: "left", indent: 1 };

  /* ── Heading, Date and Production / Design Name ── */
  block(r, 1, r, N, title, { font: font(20, INK.black, true), alignment: { horizontal: "center", vertical: "middle" } });
  ws.getRow(r++).height = 36;
  const key = { font: font(11, INK.white, true), fill: fill(INK.brand), border: BOX, alignment: { ...middle, horizontal: "center" as const } };
  const value = { font: font(12, INK.black, true), border: BOX, alignment: side };
  block(r, 1, r, 1, "Date", key);
  block(r, 2, r, 2, showDate(session.date), value);
  block(r, 3, r, 4, "PRODUCTION / DESIGN NAME", key);
  block(r, 5, r, N, session.designName, value);
  ws.getRow(r++).height = 24;
  ws.getRow(r++).height = 8;
  return { wb, ws, block, next: r };
}

/** The height photos need in their cell, in points, with the line saying how many could not be put in (also CR-022's). */
export function photosHeight(count: number, missing: string): number {
  const photo = photoBox(count);
  return (Math.ceil(count / photo.perLine) * (photo.h + GAP) + GAP) * PT + (missing ? 18 : 0);
}

/**
 * Puts photos in column `col`, in the cell that starts at row `top` and is
 * merged over rows `heights` points tall (also CR-022's).
 */
export function placePhotos(wb: ExcelJS.Workbook, ws: ExcelJS.Worksheet, pics: readonly ReportPhoto[], col: number, top: number, heights: readonly number[]): void {
  const photo = photoBox(pics.length);
  pics.forEach((f, i) => {
    const box = fitBox(f, photo.w, photo.h);
    const x = GAP + (i % photo.perLine) * (photo.w + GAP) + (photo.w - box.w) / 2;
    let y = GAP + Math.floor(i / photo.perLine) * (photo.h + GAP) + (photo.h - box.h) / 2;
    // A drawing is held by a row and an offset inside it: the row this y falls in.
    let row = 0;
    while (row < heights.length - 1 && y * PT >= heights[row]) y -= heights[row++] / PT;
    const tl = { nativeCol: col - 1, nativeColOff: Math.round(x * EMU), nativeRow: top - 1 + row, nativeRowOff: Math.round(y * EMU) };
    ws.addImage(wb.addImage({ buffer: Buffer.from(f.jpeg) as unknown as ExcelJS.Buffer, extension: "jpeg" }), { tl: tl as unknown as ExcelJS.Anchor, ext: { width: box.w, height: box.h }, editAs: "oneCell" });
  });
}

export const bytesOf = async (wb: ExcelJS.Workbook): Promise<Uint8Array> => new Uint8Array(await wb.xlsx.writeBuffer());

export async function cleaningExcel(session: SessionView, photos: ReportPhotos): Promise<Uint8Array> {
  const { wb, ws, block, next } = startSheet(session, REPORT_TITLE, "Cleaning Check Sheet", WIDTHS);
  const N = WIDTHS.length, middle: Partial<ExcelJS.Alignment> = { vertical: "middle", wrapText: true };
  let r = next;

  /* ── The seven cards ── */
  const at = [[1, 2], [3, 3], [4, 4], [5, 6], [7, 7], [8, 8], [9, 9]];
  reportKpis(session.points).forEach((k, i) => {
    const [a, b] = at[i];
    const sides = { left: thin, right: thin };
    block(r, a, r, b, null, { fill: fill(k.bar) });
    block(r + 1, a, r + 1, b, k.label, { font: font(11, INK.muted, true), fill: fill(k.fill), border: sides, alignment: { horizontal: "center", vertical: "middle", wrapText: true } });
    block(r + 2, a, r + 2, b, k.value, { font: font(22, k.number, true), fill: fill(k.fill), border: { ...sides, bottom: thin }, alignment: { horizontal: "center", vertical: "middle" } });
  });
  ws.getRow(r).height = 6;
  ws.getRow(r + 1).height = 20;
  ws.getRow(r + 2).height = 34;
  r += 4;

  /* ── The sections ── */
  bySection(session.points).forEach((s, i) => {
    const k = cleaningKpis(s.points);
    const band = (horizontal: "left" | "right"): Partial<ExcelJS.Style> => ({ font: font(13, INK.white, true), fill: fill(INK.brand), alignment: { horizontal, vertical: "middle", indent: 1 } });
    block(r, 1, r, N - 2, `${String.fromCharCode(65 + i)}. ${s.name}`, band("left"));
    block(r, N - 1, r, N, `${k.completed} of ${k.total} completed`, band("right"));
    ws.getRow(r++).height = 24;
    REPORT_COLUMNS.forEach((c, x) => block(r, x + 1, r, x + 1, c, { font: font(11, INK.black, true), fill: fill(INK.head), border: BOX, alignment: { ...middle, horizontal: "center" } }));
    ws.getRow(r++).height = 32;
    for (const p of s.points) r = pointRows(p, r);
    ws.getRow(r++).height = 12;
  });

  /** One point: a row per status update, the other columns merged beside them. */
  function pointRows(p: PointView, top: number): number {
    const status = statusOf(p), tint = fill(STATUS_COLORS[status].row);
    const remarks = [remarkOf(p, MAINTENANCE)?.text ?? "", remarkOf(p, PRODUCTION)?.text ?? ""];
    const pics = p.photos.flatMap((f) => photos.get(f.id) ?? []);
    const missing = missingPhotos(p.photos.length - pics.length);

    const heights = p.updates.length
      ? p.updates.map((u) => Math.max(34, (1 + linesOf(u.operators.map((o) => o.name).join(", "), WIDTHS[3])) * 15 + 6))
      : [26];
    const need = Math.max(
      linesOf(p.pointName, WIDTHS[1]) * 15 + 8,
      ...remarks.map((t, i) => linesOf(t, WIDTHS[6 + i]) * 15 + 8),
      photosHeight(pics.length, missing),
    );
    // What the merged columns need beyond the updates goes below the last one.
    let left = need - heights.reduce((a, b) => a + b, 0);
    if (left > 0) {
      const last = Math.min(left, MAX_ROW - heights[heights.length - 1]);
      heights[heights.length - 1] += last;
      for (left -= last; left > 0; left -= MAX_ROW) heights.push(Math.min(left, MAX_ROW));
    }
    const end = top + heights.length - 1;
    heights.forEach((h, i) => { ws.getRow(top + i).height = h; });

    const cell = (horizontal: "left" | "center", bold = false): Partial<ExcelJS.Style> => ({ font: font(11, INK.text, bold), fill: tint, border: BOX, alignment: { horizontal, vertical: "middle", wrapText: true, indent: horizontal === "left" ? 1 : 0 } });
    block(top, 1, end, 1, p.serialNo, cell("center", true));
    block(top, 2, end, 2, p.pointName, cell("left", true));
    block(top, 3, end, 3, status === "COMPLETED" ? "Completed \u2714" : STATUS_NAME[status], {
      font: font(11, STATUS_COLORS[status].text, true), fill: fill(STATUS_COLORS[status].fill), border: BOX, alignment: { horizontal: "center", vertical: "middle", wrapText: true },
    });
    const updates = Math.max(1, p.updates.length);
    for (let i = 0; i < updates; i++) {
      const u = p.updates[i], a = top + i, b = i === updates - 1 ? end : a;
      block(a, 4, b, 4, u ? { richText: [
        { text: `${STATUS_NAME[u.status]}\n`, font: font(10, STATUS_WORD[u.status], true) },
        { text: u.operators.map((o) => o.name).join(", "), font: font(11) },
      ] } : "-", cell(u ? "left" : "center"));
      block(a, 5, b, 5, u?.shift ?? "-", cell("center", true));
      block(a, 6, b, 6, u ? `${showDate(u.date)}\n${u.time}` : "-", cell("center"));
    }
    remarks.forEach((t, i) => block(top, 7 + i, end, 7 + i, t || "-", cell(t ? "left" : "center")));
    block(top, N, end, N, missing || (pics.length ? null : "-"), { ...cell("center"), alignment: { horizontal: "center", vertical: pics.length ? "bottom" : "middle", wrapText: true } });
    placePhotos(wb, ws, pics, N, top, heights);
    return end + 1;
  }

  return bytesOf(wb);
}
