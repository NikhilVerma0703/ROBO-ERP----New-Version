import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import ExcelJS from "exceljs";

import { COMPLETED, MAINTENANCE, ONGOING, PRODUCTION, cleaningKpis, emptySession, stampOf, type RemarkKind, type SessionView, type UpdateStatus } from "../src/lib/robo/cleaning.ts";
import { REMARK_REPORTS, isRemarkReport, operatorsAt, remarkColumns, remarkRows, type RemarkReportId } from "../src/lib/robo/cleaningRemarks.ts";
import { cleaningRemarksExcel } from "../src/lib/robo/cleaningRemarksExcel.ts";
import { cleaningRemarksPdf } from "../src/lib/robo/cleaningRemarksPdf.ts";
import { reportFileName } from "../src/lib/robo/cleaningReport.ts";
import { MASTER } from "./fixtures/cleaningMaster.ts";

// CR-014 (19 Dec 2026): in Downloads → Cleaning Check Sheet, the remarks for
// maintenance and those for production each download as Excel and PDF.

const src = (p: string) => readFileSync(join(fileURLToPath(new URL("..", import.meta.url)), p), "utf8").replace(/\r\n/g, "\n");
const at = (s: string) => stampOf(new Date(`${s}:00+05:30`));
const update = (status: UpdateStatus, when: string, ...names: string[]) => ({ id: when, status, ...at(when), operators: names.map((name) => ({ id: name, name })) });
const remark = (kind: RemarkKind, when: string, text: string) => ({ id: `${kind}${when}`, kind, text, ...at(when) });

/** Remarks on four points: one of each kind, one corrected since, one cleared since, one written before any status. */
function sheet(): SessionView {
  const s = emptySession("2026-12-02", "GLENCOE & CO", MASTER);
  const on = (i: number, part: Partial<SessionView["points"][number]>) => { s.points[i] = { ...s.points[i], ...part }; };
  on(0, {
    updates: [update(ONGOING, "2026-12-02T08:40", "Rajesh", "Kiran"), update(COMPLETED, "2026-12-03T15:05", "Mani Bharathi")],
    remarks: [remark(MAINTENANCE, "2026-12-02T08:40", "Bolt loose"), remark(PRODUCTION, "2026-12-03T15:05", "Line restarted"), remark(MAINTENANCE, "2026-12-02T09:10", "Bolt replaced")],
  });
  on(8, { updates: [update(ONGOING, "2026-12-02T10:00", "Sabi")], remarks: [remark(MAINTENANCE, "2026-12-02T10:00", "Noise"), remark(MAINTENANCE, "2026-12-02T11:00", "")] });
  on(15, { updates: [update(ONGOING, "2026-12-02T23:30", "Sebul")], remarks: [remark(MAINTENANCE, "2026-12-02T22:15", "Belt worn")] });
  on(30, { remarks: [remark(PRODUCTION, "2026-12-03T07:00", "Pigment spilled")] });
  return s;
}
const ids: RemarkReportId[] = ["maintenance", "production"];

test("each file holds its own kind of remark only, as many as its card counts", () => {
  const s = sheet(), k = cleaningKpis(s.points);
  for (const id of ids) assert.equal(remarkRows(s, id).length, k[id]);
  assert.deepEqual(remarkRows(s, "maintenance").map((r) => r.cells[8]), ["Bolt replaced", "Belt worn"], "as corrected; a cleared one is out");
  assert.deepEqual(remarkRows(s, "production").map((r) => r.cells[8]), ["Line restarted", "Pigment spilled"]);
  assert.deepEqual(remarkRows(emptySession("2026-12-02", "X", MASTER), "maintenance"), []);
});

test("a row has the columns asked for, with the remark's own shift, date and time", () => {
  // The nine of CR-014, then the reference photos (CR-022).
  assert.deepEqual(remarkColumns("production"), ["S.No.", "Date", "Production / Design Name", "Robo / Section Name", "Cleaning / Inspection Point", "Operator Name", "Shift", "Date & Time", "Remarks for Production", "Reference Photo"]);
  const s = sheet(), p = s.points[0];
  assert.deepEqual(remarkRows(s, "production")[0].cells, ["1", "02 Dec 2026", "GLENCOE & CO", p.sectionName, p.pointName, "Mani Bharathi", "B", "03 Dec 2026\n15:05", "Line restarted"]);
  assert.deepEqual(remarkRows(s, "maintenance").map((r) => r.cells[0]), ["1", "2"]);
});

test("the operators are the ones on the point when the remark was written", () => {
  const s = sheet();
  assert.equal(remarkRows(s, "maintenance")[0].cells[5], "Rajesh, Kiran", "not the ones who completed it the next day");
  assert.equal(remarkRows(s, "maintenance")[1].cells[5], "Sebul", "written before any status: the first update after it");
  assert.equal(operatorsAt({ updates: [] }, at("2026-12-02T08:00")), "-");
});

test("the Excel: title, Date, Design Name, bold headings kept in sight, one row per remark", async () => {
  for (const id of ids) {
    const s = sheet();
    s.points[0].remarks.push(remark(REMARK_REPORTS[id].kind, "2026-12-03T16:00", "=1+1\n".repeat(150).trim()));
    const wb = new ExcelJS.Workbook();
    await wb.xlsx.load(Buffer.from(await cleaningRemarksExcel(s, id, new Map())) as unknown as ExcelJS.Buffer);
    const ws = wb.worksheets[0], text = (r: number) => Array.from({ length: 10 }, (_, i) => ws.getRow(r).getCell(i + 1).text);
    assert.equal(wb.worksheets.length, 1);
    assert.equal(ws.columnCount, 10);
    assert.equal(text(1)[0], REMARK_REPORTS[id].title);
    assert.ok(text(2).includes("02 Dec 2026") && text(2).includes("GLENCOE & CO"));
    assert.deepEqual(text(4), remarkColumns(id));
    assert.ok(ws.getRow(4).getCell(9).font.bold && ws.getRow(4).getCell(10).font.bold);
    assert.equal((ws.views[0] as ExcelJS.WorksheetViewFrozen).ySplit, 4);
    const rows = remarkRows(s, id);
    assert.equal(typeof ws.getCell(5, 9).value, "string", "a remark is text, never a formula");
    const tops = [...Array(ws.rowCount - 4).keys()].map((i) => i + 5).filter((r) => ws.getCell(r, 1).master.address === ws.getCell(r, 1).address);
    assert.deepEqual(tops.map(text), rows.map((x) => [...x.cells, "-"]), "no photo on these points: a dash");
    for (let r = 5; r <= ws.rowCount; r++) assert.ok(ws.getRow(r).height <= 409);
  }
});

test("the PDF is made for a short list, every point and the longest remark", () => {
  const pages = (b: Uint8Array) => (Buffer.from(b).toString("latin1").match(/\/Type \/Page\b/g) ?? []).length;
  const all = sheet(), long = sheet();
  all.points = all.points.map((p) => ({ ...p, remarks: [remark(MAINTENANCE, "2026-12-02T09:00", "Checked and cleaned. ".repeat(8))] }));
  long.points[0].remarks = [remark(MAINTENANCE, "2026-12-02T09:00", "a\n".repeat(499) + "a")];
  // The photos' column (CR-022) narrowed the remark's: a long remark takes more lines than it did.
  for (const [s, least, most] of [[sheet(), 1, 1], [all, 2, 7], [long, 10, 14]] as const) {
    const b = cleaningRemarksPdf(s, "maintenance", new Map());
    assert.equal(Buffer.from(b.subarray(0, 5)).toString(), "%PDF-");
    assert.ok(pages(b) >= least && pages(b) <= most, `${pages(b)} pages`);
  }
});

test("the file names say which remarks", () => {
  const s = { date: "2026-12-02", designName: "GLENCOE" };
  assert.equal(reportFileName(s, "xlsx", REMARK_REPORTS.maintenance.file), "Cleaning-Maintenance-Remarks_2026-12-02_GLENCOE.xlsx");
  assert.equal(reportFileName(s, "pdf", REMARK_REPORTS.production.file), "Cleaning-Production-Remarks_2026-12-02_GLENCOE.pdf");
  assert.equal(reportFileName(s, "pdf"), "Cleaning-Check-Sheet_2026-12-02_GLENCOE.pdf");
});

test("the buttons stand in the report's two remarks views only, and the route stays the incharge's", () => {
  assert.match(src("src/components/robo/cleaning/CleaningReport.tsx"), /remarksTools=\{/);
  assert.doesNotMatch(src("src/components/robo/cleaning/CleaningClient.tsx"), /remarksTools|RemarksDownloads/);
  const route = src("src/app/api/robo/exports/cleaning/route.ts");
  assert.ok(route.indexOf("roboCleaningGate()") < route.indexOf("req.url"), "refused before anything is read");
  for (const v of ["", "MAINTENANCE", "toString", "all", null]) assert.equal(isRemarkReport(v), false);
});
