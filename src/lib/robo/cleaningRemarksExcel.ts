/** One kind of remark of a Cleaning record as an Excel file (CR-014). */
import type ExcelJS from "exceljs";
import type { SessionView } from "./cleaning.ts";
import { BOX, MAX_ROW, bytesOf, fill, font, linesOf, startSheet } from "./cleaningExcel.ts";
import { LEFT_COLUMNS, REMARK_REPORTS, remarkColumns, remarkRows, type RemarkReportId } from "./cleaningRemarks.ts";
import { INK } from "./cleaningReport.ts";

/** In characters, the unit Excel sets a column by. */
const WIDTHS = [7, 15, 26, 22, 27, 28, 8, 14, 58];

export async function cleaningRemarksExcel(session: SessionView, id: RemarkReportId): Promise<Uint8Array> {
  const report = REMARK_REPORTS[id];
  const { wb, ws, block, next } = startSheet(session, report.title, report.column, WIDTHS);
  let r = next;

  remarkColumns(id).forEach((c, i) => block(r, i + 1, r, i + 1, c, {
    font: font(11, INK.white, true), fill: fill(INK.brand), border: BOX, alignment: { horizontal: "center", vertical: "middle", wrapText: true },
  }));
  ws.getRow(r).height = 34;
  // The headings stay in sight while scrolling, and stand on every printed page.
  ws.views = [{ showGridLines: false, state: "frozen", xSplit: 0, ySplit: r }];
  ws.pageSetup.printTitlesRow = `${r}:${r}`;
  r++;

  for (const cells of remarkRows(session, id)) {
    let height = Math.max(34, ...cells.map((t, i) => linesOf(t, WIDTHS[i]) * 15 + 10));
    // Excel allows a row 409 points: a taller one is several rows, merged.
    const top = r;
    for (; height > 0; height -= MAX_ROW) ws.getRow(r++).height = Math.min(height, MAX_ROW);
    cells.forEach((t, i) => {
      const style: Partial<ExcelJS.Style> = {
        font: font(11, INK.text, i === 0 || i === 4), border: BOX,
        alignment: LEFT_COLUMNS.has(i) && t !== "-" ? { horizontal: "left", vertical: "middle", wrapText: true, indent: 1 } : { horizontal: "center", vertical: "middle", wrapText: true },
      };
      block(top, i + 1, r - 1, i + 1, i === 0 ? Number(t) : t, style);
    });
  }
  return bytesOf(wb);
}
