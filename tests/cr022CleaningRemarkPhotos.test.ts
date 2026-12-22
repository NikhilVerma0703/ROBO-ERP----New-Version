import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { inflateSync } from "node:zlib";
import ExcelJS from "exceljs";

import {
  MAINTENANCE, NEED_DATE, NEED_DESIGN, ONGOING, PRODUCTION, RECORD_SAME, emptySession, moveProblem, recordTaken, stampOf,
  type RemarkKind, type SessionView,
} from "../src/lib/robo/cleaning.ts";
import { REMARK_PHOTO_COLUMN, remarkColumns, remarkPoints, remarkRows, type RemarkReportId } from "../src/lib/robo/cleaningRemarks.ts";
import { cleaningRemarksExcel } from "../src/lib/robo/cleaningRemarksExcel.ts";
import { cleaningRemarksPdf } from "../src/lib/robo/cleaningRemarksPdf.ts";
import type { ReportPhotos } from "../src/lib/robo/cleaningReport.ts";
import { MASTER } from "./fixtures/cleaningMaster.ts";

// CR-022 (22 Dec 2026), the Cleaning section:
// 1. The remarks downloads (maintenance and production, Excel and PDF) end with a
//    Reference Photo column holding the photos of each row's point.
// 2. "Edit in Cleaning page" from Downloads also lets the incharge correct the
//    record's own Date and Production / Design Name.
// Asked the same day: Saved records stands out; pressing Download Excel leaves
// Download PDF as it is (and the other way round); and a row saves itself once
// it is filled in and left, so no button has to be pressed to keep it.

const src = (p: string) => readFileSync(join(fileURLToPath(new URL("..", import.meta.url)), p), "utf8").replace(/\r\n/g, "\n");
const at = (s: string) => stampOf(new Date(`${s}:00+05:30`));
const JPEG = new Uint8Array(Buffer.from("/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAAYEBQYFBAYGBQYHBwYIChAKCgkJChQODwwQFxQYGBcUFhYaHSUfGhsjHBYWICwgIyYnKSopGR8tMC0oMCUoKSj/2wBDAQcHBwoIChMKChMoGhYaKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCj/wAARCAADAAQDASIAAhEBAxEB/8QAFQABAQAAAAAAAAAAAAAAAAAAAAf/xAAUEAEAAAAAAAAAAAAAAAAAAAAA/8QAFAEBAAAAAAAAAAAAAAAAAAAAAP/EABQRAQAAAAAAAAAAAAAAAAAAAAD/2gAMAwEAAhEDEQA/AJUAB//Z", "base64"));
/** "heic" stands for a photo this server could not open: it is not in the map. */
const photos: ReportPhotos = new Map(["f1", "f2", "f3", "f4", "f5"].map((id) => [id, { jpeg: JPEG, width: 4, height: 3 }]));
const photo = (id: string) => ({ id, hasEdited: false, notes: null, edits: null, ...at("2026-12-02T09:00") });
const remark = (kind: RemarkKind, text: string) => ({ id: `${kind}${text}`, kind, text, ...at("2026-12-02T09:00") });

/** Maintenance remarks on three points (one photo, four of which one unreadable, none); a production remark on a fourth. */
function sheet(): SessionView {
  const s = emptySession("2026-12-02", "GLENCOE & CO", MASTER);
  const on = (i: number, part: Partial<SessionView["points"][number]>) => {
    s.points[i] = { ...s.points[i], updates: [{ id: `u${i}`, status: ONGOING, ...at("2026-12-02T08:40"), operators: [{ id: "o", name: "Rajesh" }] }], ...part };
  };
  on(0, { remarks: [remark(MAINTENANCE, "Bolt loose")], photos: [photo("f1")] });
  on(8, { remarks: [remark(MAINTENANCE, "Noise")], photos: ["f2", "f3", "f4", "heic"].map(photo) });
  on(15, { remarks: [remark(MAINTENANCE, "Belt worn")] });
  on(20, { remarks: [remark(PRODUCTION, "Pigment spilled")], photos: [photo("f5")] });
  return s;
}
const ids: RemarkReportId[] = ["maintenance", "production"];

/* ── 1. The Reference Photo column ─────────────────────────────────── */

test("each row carries the photos of its own point, in the page's order, and the column comes last", () => {
  const s = sheet();
  for (const id of ids) assert.equal(remarkColumns(id).at(-1), REMARK_PHOTO_COLUMN);
  assert.equal(REMARK_PHOTO_COLUMN, "Reference Photo");
  assert.deepEqual(remarkRows(s, "maintenance").map((r) => r.photoIds), [["f1"], ["f2", "f3", "f4", "heic"], []]);
  assert.deepEqual(remarkRows(s, "production").map((r) => r.photoIds), [["f5"]], "a point's photos appear in the file of the remark it has");
  assert.deepEqual(remarkPoints(s, "maintenance").map((p) => p.pointKey), [s.points[0], s.points[8], s.points[15]].map((p) => p.pointKey));
});

/** The rows that start a remark's row, merged over one or more. */
const rowsOf = (ws: ExcelJS.Worksheet) => {
  const tops = [...Array(ws.rowCount - 4).keys()].map((i) => i + 5).filter((r) => ws.getCell(r, 1).master.address === ws.getCell(r, 1).address);
  return tops.map((top, i) => ({ top, end: (tops[i + 1] ?? ws.rowCount + 1) - 1 }));
};

test("the Excel puts each row's photos in its Reference Photo cell, tall enough for them", async () => {
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.load(Buffer.from(await cleaningRemarksExcel(sheet(), "maintenance", photos)) as unknown as ExcelJS.Buffer);
  const ws = wb.worksheets[0];
  assert.equal(ws.columnCount, 10);
  assert.equal(ws.getCell(4, 10).text, "Reference Photo");
  assert.equal(ws.getColumn(10).width, 34, "as wide as the complete report's photo column");
  const rows = rowsOf(ws);
  assert.equal(rows.length, 3);
  const images = ws.getImages();
  assert.equal(images.length, 4, "1 + 3; the unreadable one is said in words");
  for (const i of images) assert.equal(i.range.tl.nativeCol, 9, "in the last column");
  const inRow = (n: number) => images.filter((i) => i.range.tl.nativeRow >= rows[n].top - 1 && i.range.tl.nativeRow <= rows[n].end - 1).length;
  assert.deepEqual([inRow(0), inRow(1), inRow(2)], [1, 3, 0], "each beside its own remark");
  assert.equal(ws.getCell(rows[1].top, 10).text, "1 photo to be viewed in the ERP");
  assert.equal(ws.getCell(rows[2].top, 10).text, "-");
  // One photo is 130 px tall with 6 px above and below, at 0.75 points a pixel.
  assert.ok(ws.getRow(rows[0].top).height >= 106.5, `${ws.getRow(rows[0].top).height} pt`);
  assert.equal(ws.getCell(rows[0].top, 9).text, "Bolt loose", "the remark keeps its place");

  const prod = new ExcelJS.Workbook();
  await prod.xlsx.load(Buffer.from(await cleaningRemarksExcel(sheet(), "production", photos)) as unknown as ExcelJS.Buffer);
  assert.equal(prod.worksheets[0].getImages().length, 1);
  assert.equal(prod.worksheets[0].getCell(4, 10).text, "Reference Photo");
});

test("a row with many photos becomes several merged rows, every photo inside them", async () => {
  const s = sheet();
  s.points[0].photos = Array.from({ length: 30 }, (_, n) => ({ ...photo("f1"), id: n % 2 ? "f1" : "f2" }));
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.load(Buffer.from(await cleaningRemarksExcel(s, "maintenance", photos)) as unknown as ExcelJS.Buffer);
  const ws = wb.worksheets[0], [first] = rowsOf(ws);
  assert.ok(first.end > first.top, "taller than Excel allows one row");
  for (let r = 5; r <= ws.rowCount; r++) assert.ok(ws.getRow(r).height <= 409);
  const mine = ws.getImages().filter((i) => i.range.tl.nativeRow <= first.end - 1);
  assert.equal(mine.length, 30);
  for (const i of mine) {
    assert.ok(i.range.tl.nativeRow >= first.top - 1);
    const offset = (i.range.tl as unknown as { nativeRowOff: number }).nativeRowOff / 9525 * 0.75;
    assert.ok(offset <= ws.getRow(i.range.tl.nativeRow + 1).height, "starts inside the row it is held by");
  }
});

test("the PDF draws each row's photos in its last column, across pages when there are many", () => {
  // The pages are drawn in compressed streams: each photo drawn is one "Do" in them.
  const drawing = (b: Uint8Array) => {
    const all = Buffer.from(b), out: string[] = [];
    for (const m of all.toString("latin1").matchAll(/stream\r?\n/g)) {
      const from = m.index + m[0].length, to = all.indexOf("endstream", from);
      try { out.push(inflateSync(all.subarray(from, to)).toString("latin1")); } catch { /* a photo's own bytes */ }
    }
    return out.join("\n");
  };
  const draws = (b: Uint8Array) => (drawing(b).match(/\/I\d+ Do/g) ?? []).length;
  const pages = (b: Uint8Array) => (Buffer.from(b).toString("latin1").match(/\/Type \/Page\b/g) ?? []).length;
  const b = cleaningRemarksPdf(sheet(), "maintenance", photos), text = drawing(b);
  assert.equal(Buffer.from(b.subarray(0, 5)).toString(), "%PDF-");
  assert.equal(draws(b), 4);
  assert.ok(text.includes("(Reference Photo)"));
  assert.ok(text.includes("(1 photo to be viewed in the") && text.includes("(ERP)"), "on two lines, as in the complete report");
  assert.equal(pages(b), 1);
  assert.equal(draws(cleaningRemarksPdf(sheet(), "production", photos)), 1);

  const many = sheet();
  many.points[0].photos = Array.from({ length: 40 }, (_, n) => ({ ...photo("f1"), id: n % 2 ? "f1" : "f2" }));
  const big = cleaningRemarksPdf(many, "maintenance", photos);
  assert.equal(draws(big), 40 + 3, "none lost where the row goes on to the next page");
  assert.ok(pages(big) >= 2 && pages(big) <= 4, `${pages(big)} pages`);
  // Without photos the files are as before, a dash in the last column.
  assert.equal(draws(cleaningRemarksPdf(sheet(), "maintenance", new Map())), 0);
});

test("the route gives each remarks file the photos of its own rows only", () => {
  const route = src("src/app/api/robo/exports/cleaning/route.ts");
  assert.match(route, /const photos = await reportPhotos\(\{ \.\.\.session, points \}\);/);
  assert.match(route, /cleaningRemarksPdf\(session, remarks, photos\)/);
  assert.match(route, /cleaningRemarksExcel\(session, remarks, photos\)/);
  assert.ok(route.indexOf("roboCleaningGate()") < route.indexOf("req.url"), "still the incharge's");
});

/* ── 2. The record's own Date and Name ─────────────────────────────── */

test("moving a record: a valid new Date or Name, and a change", () => {
  const from = { date: "2026-12-02", designName: "GLENCOE" };
  assert.equal(moveProblem(from, { date: "2026-12-02", designName: "GLENCOE" }), RECORD_SAME);
  assert.equal(moveProblem(from, { date: "2026-12-02", designName: "  GLENCOE " }), RECORD_SAME, "spacing at the ends is no change");
  assert.equal(moveProblem(from, { date: "2026-12-02", designName: "Glencoe" }), null, "a name put right in its case is the same record's");
  assert.equal(moveProblem(from, { date: "2026-12-01", designName: "GLENCOE" }), null);
  assert.equal(moveProblem(from, { date: "2026-12-02", designName: "COSTA" }), null);
  assert.equal(moveProblem(from, { date: "", designName: "GLENCOE" }), NEED_DATE);
  assert.equal(moveProblem(from, { date: "2026-02-30", designName: "GLENCOE" }), NEED_DATE);
  assert.equal(moveProblem(from, { date: "2026-12-02", designName: "   " }), NEED_DESIGN);
  assert.equal(moveProblem(from, { date: undefined, designName: undefined }), NEED_DATE);
  assert.match(moveProblem(from, { date: "2026-12-02", designName: "x".repeat(500) }) ?? "", /under \d+ characters/);
  assert.match(recordTaken({ date: "2026-12-03", designName: "COSTA" }), /03 Dec 2026, COSTA is saved already/);
});

test("only the incharge corrects them, and the server says so, not the page alone", () => {
  const route = src("src/app/api/robo/cleaning/record/route.ts");
  assert.match(route, /export async function PATCH/);
  assert.ok(route.indexOf("roboCleaningGate()") > 0 && route.indexOf("roboCleaningGate()") < route.indexOf("req.json"), "refused before anything is read");
  assert.match(route, /moveRecord\(from,/);

  const db = src("src/lib/robo/cleaningDb.ts");
  const move = db.slice(db.indexOf("export async function moveRecord"), db.indexOf("export interface PhotoInput"));
  assert.match(move, /moveProblem\(from, to\)/, "the same rule as the page");
  assert.match(move, /RECORD_GONE, 404/);
  assert.match(move, /other && other\.id !== s\.id/, "never onto another record: two are not merged");
  assert.match(move, /isUniqueViolation\(e\)/, "nor when one takes the pair at the same moment");
  assert.match(move, /logActionTx\(tx,/, "written to the action log");
  assert.doesNotMatch(move, /\.delete(Many)?\(/, "nothing is deleted");
});

test("the Cleaning page: Edit Date & Name for the incharge on a saved record, the two boxes then correcting it", () => {
  const page = src("src/components/robo/cleaning/CleaningClient.tsx");
  assert.match(page, /\{incharge && session\?\.startedAt && !loading && !renaming && \(/);
  assert.match(page, />Edit Date &amp; Name</);
  assert.match(page, /value=\{renaming \? renaming\.date : date\}/);
  assert.match(page, /value=\{renaming \? renaming\.designName : design\}/);
  assert.match(page, /if \(renaming\) \{ setRenameError\(""\); setRenaming\(\{ \.\.\.renaming, date: e\.target\.value \}\); \} else void open\(e\.target\.value, design\);/);
  assert.match(page, /fetch\("\/api\/robo\/cleaning\/record"/);
  // Opening any record ends the correction: the boxes go back to opening records.
  const open = page.slice(page.indexOf("const open = useCallback"), page.indexOf("const open = useCallback") + 600);
  assert.match(open, /setRenaming\(null\);/);
  // Downloads still opens the record on the Cleaning page as before.
  assert.match(src("src/components/robo/cleaning/CleaningReport.tsx"), /href=\{`\/robo\/cleaning\?\$\{query\(sheet\.date, sheet\.designName\)\}`\}/);
});

test("Download Excel and Download PDF: pressing one leaves the other as it is", () => {
  const files = src("src/components/robo/cleaning/reportFiles.tsx");
  const buttons = files.slice(files.indexOf("export function FileButtons"), files.indexOf("export function RemarksDownloads"));
  assert.match(buttons, /const busy = making\.includes\(format\);/, "each button is busy on its own");
  assert.match(buttons, /disabled=\{none \|\| busy\}/);
  assert.match(buttons, /\{busy \? PREPARING : label\}/, "only the pressed one says Preparing…");
  assert.match(buttons, /bg-green-600 hover:bg-green-700/);
  assert.match(buttons, /bg-red-600 hover:bg-red-700/);
  // The remarks views and the whole record's pair are the same buttons.
  assert.match(files, /<FileButtons date=\{date\} design=\{design\} remarks=\{remarks\} none=\{none\} onError=\{setError\} \/>/);
  const report = src("src/components/robo/cleaning/CleaningReport.tsx");
  assert.match(report, /<FileButtons date=\{sheet\.date\} design=\{sheet\.designName\} onError=\{setError\} \/>/);
  for (const s of [files, report]) assert.doesNotMatch(s, /busy !== null\} className=\{`\$\{(btn|fileButton)\} bg-(green|red)/, "no shared busy flag on a download");
});

test("a row saves itself once it is filled in and left; the bar says so, or what it still needs", () => {
  const page = src("src/components/robo/cleaning/CleaningClient.tsx");
  const auto = page.slice(page.indexOf("autoSave.current = async"), page.indexOf("const onBusy"));
  assert.match(auto, /if \(!draft \|\| draft\.error \|\| !current \|\| loading \|\| blocked\.length \|\| renaming\) return;/, "a refused save waits for a change; nothing while a record is blocked or renamed");
  assert.match(auto, /if \(pointSaveProblem\(draft\)\) return;/, "never sent half filled in");
  assert.match(auto, /if \(open\?\.has\("operators"\)\) return;/, "not while the operator list is open");
  assert.match(auto, /if \(quiet < TYPING_MS\)/, "nor while a remark is being typed");
  assert.match(auto, /await onSave\(p\)/, "the same save as the button");
  assert.match(page, /lastChange\.current\.set\(p\.pointKey, Date\.now\(\)\);\n    later\(p\.pointKey,/, "every change waits for the next pause");
  assert.match(page, /if \(!on\) later\(p\.pointKey, AUTOSAVE_MS\);/, "closing the list or leaving the box saves it");
  assert.match(page, /onCancel: \(p\) => \{ clearTimeout\(timers\.current\.get\(p\.pointKey\)\);/, "Cancel stops the waiting save");
  const open = page.slice(page.indexOf("const open = useCallback"), page.indexOf("const open = useCallback") + 300);
  assert.match(open, /stopTimers\(\);/, "nothing of one record is saved into another");

  const section = src("src/components/robo/cleaning/CleaningSection.tsx");
  assert.match(section, /onOpenChange=\{\(open\) => onBusy\?\.\(p, "operators", open\)\}/);
  assert.match(section, /onFocus=\{\(\) => onBusy\?\.\(p, "remark", true\)\} onBlur=\{\(\) => onBusy\?\.\(p, "remark", false\)\}/);
  assert.match(section, /The row then saves on its own\./);
  assert.match(section, /Saves on its own when you finish this row/);
  assert.match(section, /"Saving…" : "Save now"/);
  assert.match(src("src/components/robo/cleaning/OperatorPicker.tsx"), /useEffect\(\(\) => \(\) => \{ if \(was\.current\) tell\.current\?\.\(false\); \}, \[\]\);/);
});
