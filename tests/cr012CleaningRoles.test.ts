import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import ExcelJS from "exceljs";

import { INCHARGE_ONLY, plantRightsOfUser, roboAudience } from "../src/lib/plantAccess.ts";
import { ROLE_LABEL } from "../src/lib/roles.ts";
import {
  CLEANING_SECTIONS, COMPLETED, FINISH_FIRST, MAINTENANCE, NEED_DATE, NEED_OPERATOR, NEED_POINT, NEED_SECTION, NEED_STATUS,
  ONGOING, PENDING, correctionProblem, designKeyOf, emptySession, followMaster, freshPoint, hasRecord, masterPointProblem,
  placeLines, sheetPoints, stampOf, statusOf,
  type CorrectionLine, type PointView, type SessionView, type UpdateStatus,
} from "../src/lib/robo/cleaning.ts";
import { REPORT_COLUMNS, REPORT_TITLE, fitBox, missingPhotos, reportFileName, reportKpis, type ReportPhotos } from "../src/lib/robo/cleaningReport.ts";
import { cleaningExcel } from "../src/lib/robo/cleaningExcel.ts";
import { cleaningPdf, pdfText } from "../src/lib/robo/cleaningPdf.ts";
import { MASTER, MASTER_KEYS } from "./fixtures/cleaningMaster.ts";

// CR-012 (19 Dec 2026): the cleaning points as a Master List, the incharge's
// Edit and Clear, one unfinished record at a time for an operator, and the
// Cleaning Check Sheet report in Downloads.

const ROOT = fileURLToPath(new URL("..", import.meta.url));
const src = (p: string) => readFileSync(join(ROOT, p), "utf8").replace(/\r\n/g, "\n");
const ist = (s: string) => new Date(`${s}:00+05:30`);
const update = (status: UpdateStatus, at: string, ...names: string[]) => ({
  id: `${status}-${at}`, status, ...stampOf(ist(at)), operators: names.map((name, i) => ({ id: `op${i}`, name })),
});
const follow = (kept: PointView[], master = MASTER) => followMaster(kept, master, hasRecord, freshPoint);
const started = () => emptySession("2026-12-02", "GLENCOE", MASTER).points.map((p) =>
  p.pointKey === "roymix-bowl" ? { ...p, version: 1, updates: [update(ONGOING, "2026-12-02T08:00", "Kiran")] } : p);

/* ── The Master List ───────────────────────────────────────────────── */

test("migration 0007 fills the list with the 31 points and touches no saved row's content", () => {
  assert.equal(MASTER.length, 31);
  assert.deepEqual(CLEANING_SECTIONS.map((s) => MASTER.filter((m) => m.sectionKey === s.key).length), [7, 7, 7, 7, 3]);
  assert.deepEqual(MASTER_KEYS, MASTER.map((m) => designKeyOf(m.name)), "the stored key is the one the code folds");
  const sql = src("prisma/migrations/0007_cleaning_points_master/migration.sql");
  assert.doesNotMatch(sql, /\bDROP\b|^(DELETE|TRUNCATE)\b/m);
  assert.deepEqual([...sql.matchAll(/^UPDATE "(\w+)"/gm)].map((m) => m[1]), ["RoboCleaningSession"]);
  for (const m of sql.matchAll(/ALTER TABLE "(\w+)"/g)) assert.match(m[1], /^RoboCleaning/);
});

test("no list of points is left in the code: the page and the records read the Master List", () => {
  for (const f of ["src/lib/robo/cleaning.ts", "src/lib/robo/cleaningDb.ts", "src/components/robo/cleaning/CleaningClient.tsx", "src/components/robo/cleaning/CleaningSection.tsx"]) {
    assert.doesNotMatch(src(f), /Belt Cleaning|Powder Unloading|CLEANING_POINTS/, f);
  }
  assert.match(src("src/app/robo/cleaning/page.tsx"), /masterPoints\(\)/);
});

test("an unfinished record follows the list: a new point joins, a renamed or moved one follows, an unused deleted one goes", () => {
  const list = [
    ...MASTER.filter((m) => m.id !== "roycut1-belt").map((m) => (m.id === "roycut1-frame" ? { ...m, name: "Frame & Gantry Cleaning" } : m.id === "roymix-bowl" ? { ...m, sectionKey: "pigment", position: 4 } : m)),
    { id: "new1", sectionKey: "roycut1", name: "Camera Cleaning", position: 8 },
  ];
  const points = follow(started(), list);
  assert.equal(points.length, 31);
  const one = points.filter((p) => p.sectionKey === "roycut1");
  assert.deepEqual(one.map((p) => `${p.serialNo} ${p.pointName}`), [
    "1 Frame & Gantry Cleaning", "2 Powder Unloading", "3 Floor Cleaning", "4 Nozzle Cleaning", "5 Tool Magazine Cleaning", "6 All Tools Condition", "7 Camera Cleaning",
  ]);
  assert.equal(statusOf(one[6]), PENDING);
  const bowl = points.find((p) => p.pointKey === "roymix-bowl")!;
  assert.deepEqual([bowl.sectionName, bowl.serialNo, statusOf(bowl)], ["PIGMENT ROOM", 4, ONGOING], "moved with its work");
  assert.deepEqual(points.map((p) => p.position), points.map((_, i) => i + 1));
});

test("a point deleted from the list stays on a record that has work on it", () => {
  const points = follow(started(), MASTER.filter((m) => m.id !== "roymix-bowl" && m.id !== "roymix-belt"));
  const roymix = points.filter((p) => p.sectionKey === "roymix");
  assert.deepEqual(roymix.map((p) => p.pointName), ["Frame Cleaning", "Material Unloading", "Bowl & Spindle Condition", "Floor Cleaning", "Nozzle Cleaning", "Bowl Cleaning"]);
  assert.equal(statusOf(roymix[5]), ONGOING);
  assert.equal(points.length, 30);
});

test("a finished record keeps its own list", () => {
  const db = src("src/lib/robo/cleaningDb.ts");
  assert.match(db, /points: s\.listFixedAt \? kept : followMaster\(/);
  assert.match(db, /return s\.listFixedAt \? kept : followMaster\(/);
  assert.match(db, /if \(s\.listFixedAt\) return;/);
});

test("a point needs a name and one of the five sections", () => {
  assert.equal(masterPointProblem("roymix", "Bowl Cleaning"), null);
  assert.equal(masterPointProblem("roymix", ""), NEED_POINT);
  assert.equal(masterPointProblem("robo9", "Bowl Cleaning"), NEED_SECTION);
  assert.match(masterPointProblem("roymix", "x".repeat(121))!, /under 120/);
});

test("the tab stands right of Delay Codes, and only those two are drawn large", () => {
  const nav = src("src/components/robo/masters/MastersNav.tsx");
  assert.deepEqual([...nav.matchAll(/label: "([^"]+)"/g)].map((m) => m[1]), ["Designs", "Programs", "Tools", "Liquids", "Powders", "Delay Codes", "Cleaning Inspection/Points"]);
  assert.equal((nav.match(/\bon: "/g) ?? []).length, 2);
  assert.match(nav, /px-4 py-2 text-sm font-bold/);
  assert.match(nav, /px-3\.5 py-1\.5 text-xs font-medium/, "the others as they were");
});

/* ── Roles ─────────────────────────────────────────────────────────── */

test("the incharge's part of Cleaning is the Robo Incharge's and above, never the Robo Operator's", () => {
  const may = (role: string) => plantRightsOfUser({ role }).cleaning;
  assert.deepEqual(["ROBO_INCHARGE", "PLANT_INCHARGE", "ADMIN", "ROBO", "CHROMIA", "OPERATOR"].map(may), [true, true, true, false, false, false]);
  assert.equal(ROLE_LABEL.ROBO_INCHARGE, "Robo Incharge");
  assert.equal(roboAudience("ROBO_INCHARGE"), true);
  assert.equal(roboAudience("CHROMIA_INCHARGE"), false, "the Chromia Incharge has no door into Robo");
});

test("every route of the incharge's is gated on the server", () => {
  assert.match(src("src/lib/rbac.ts"), /if \(await mayManageCleaning\(\)\) return null;\n\s+return Response\.json\(\{ error: INCHARGE_ONLY \}, \{ status: 403 \}\);/);
  const gates = (p: string) => (src(p).match(/const notYours = await roboCleaningGate\(\);\n\s+if \(notYours\) return notYours;/g) ?? []).length;
  const api = "src/app/api/robo/";
  assert.deepEqual(["cleaning/row/route.ts", "cleaning/report/route.ts", "exports/cleaning/route.ts", "cleaning-points/route.ts", "cleaning-points/[id]/route.ts"].map((p) => gates(api + p)), [2, 1, 1, 1, 2]);
  assert.ok(INCHARGE_ONLY.endsWith("."));
});

test("the Action column is the tenth, the incharge's, and never in the report or a file", () => {
  const section = src("src/components/robo/cleaning/CleaningSection.tsx");
  assert.match(section, /const columns = actions\.onEdit \? \[\.\.\.COLUMNS, ACTION\] : COLUMNS;/);
  assert.match(section, /<Photos \{\.\.\.r\} \/><\/td>\n\s+\{r\.onEdit && <td/, "right after the Reference Photo");
  assert.match(src("src/components/robo/cleaning/CleaningClient.tsx"), /\.\.\.\(incharge \? \{ onEdit: onAct\("edit"\), onClear: onAct\("clear"\) \} : \{\}\)/);
  assert.doesNotMatch(section.slice(section.indexOf("export const readOnlyActions"), section.indexOf("});")), /onEdit|onClear/);
  assert.deepEqual([...REPORT_COLUMNS], [...section.slice(section.indexOf("const COLUMNS"), section.indexOf("/** The incharge's tenth")).matchAll(/label: "([^"]+)"/g)].map((m) => m[1]));
});

test("an operator's new record waits for the unfinished ones, in the write itself", () => {
  const db = src("src/lib/robo/cleaningDb.ts");
  const claim = db.slice(db.indexOf("async function claimPoint"), db.indexOf("async function claimVersion"));
  assert.match(claim, /if \(!kept\?\.points\.length && !incharge\) \{\n.*pg_advisory_xact_lock.*\n.*throw new CleaningRefused\(FINISH_FIRST, 409\);/);
  // Both ways a record can be started ask with the login's own right.
  assert.equal((db.match(/claimPoint\(tx, ref, at, by, incharge\)/g) ?? []).length, 2);
  assert.equal(FINISH_FIRST, "Please complete the previous cleaning session first.");
});

/* ── The incharge's Edit ───────────────────────────────────────────── */

const now = stampOf(ist("2026-12-19T12:30"));
const good: CorrectionLine = { id: "a", status: COMPLETED, operatorIds: ["op1"], date: "2026-12-02", time: "15:10", shift: "B" };

test("a corrected update is whole, and not in the future", () => {
  const p = (c: Partial<CorrectionLine>) => correctionProblem([good, { ...good, ...c }], now);
  assert.equal(p({}), null);
  assert.equal(p({ shift: "A" }), null, "the shift is the incharge's to correct on its own");
  assert.equal(p({ status: null }), NEED_STATUS);
  assert.equal(p({ operatorIds: [] }), NEED_OPERATOR);
  assert.equal(p({ date: "2026-02-31" }), NEED_DATE);
  for (const time of ["", "24:00", "7:5"]) assert.match(p({ time })!, /time/i, time);
  assert.match(p({ shift: "D" })!, /A, B or C/);
  assert.equal(p({ date: "2026-12-19", time: "12:30" }), null);
  assert.match(p({ date: "2026-12-19", time: "12:31" })!, /future/);
});

test("corrected updates are stored in the order they happened; an untouched one keeps its own second", () => {
  const was = new Date("2026-12-02T03:10:45.500Z"); // 08:40:45 IST
  const lines = [
    { n: "completed", date: "2026-12-02", time: "08:40", at: null },
    { n: "ongoing", date: "2026-12-02", time: "07:15", at: null },
    { n: "untouched", date: "2026-12-02", time: "08:40", at: was },
    { n: "after it", date: "2026-12-02", time: "08:40", at: null },
  ];
  const placed = placeLines(lines);
  assert.deepEqual(placed.map((x) => x.line.n), ["ongoing", "completed", "untouched", "after it"]);
  assert.deepEqual(placed.map((x) => stampOf(x.at).time), ["07:15", "08:40", "08:40", "08:40"]);
  assert.equal(placed[2].at.getTime(), was.getTime());
  assert.ok(placed[3].at > placed[2].at, "a later line in the same minute stays later");
});

test("an edit keeps what was there before in the action log; a clear marks and never deletes", () => {
  const db = src("src/lib/robo/cleaningDb.ts");
  const correct = db.slice(db.indexOf("export async function correctRow"), db.indexOf("export async function clearRow"));
  assert.match(correct, /logActionTx\(tx, \{\n\s+kind: "edit", model: "RoboCleaningUpdate"/);
  assert.match(correct, /before\.some\(\(u\) => !sent\.includes\(u\.id\)\)\) throw new CleaningRefused\(ROW_CHANGED, 409\)/, "no update can be left out");
  const clear = db.slice(db.indexOf("export async function clearRow"), db.indexOf("export interface PhotoInput"));
  assert.match(clear, /clearedAt: at, clearedBy: by/);
  assert.doesNotMatch(clear, /\.delete/);
});

test("a row takes any number of photos, and Gallery several at once", () => {
  const page = src("src/components/robo/cleaning/CleaningClient.tsx");
  assert.match(page, /<input ref=\{gallery\} type="file" accept="image\/\*" multiple /);
  assert.match(page, /if \(files\.length > 1\) \{/);
  assert.match(src("src/components/robo/cleaning/CleaningSection.tsx"), /Add more photos/);
});

/* ── The report ────────────────────────────────────────────────────── */

/** A real 4 x 3 JPEG. */
const JPEG = new Uint8Array(Buffer.from("/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAAYEBQYFBAYGBQYHBwYIChAKCgkJChQODwwQFxQYGBcUFhYaHSUfGhsjHBYWICwgIyYnKSopGR8tMC0oMCUoKSj/2wBDAQcHBwoIChMKChMoGhYaKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCj/wAARCAADAAQDASIAAhEBAxEB/8QAFQABAQAAAAAAAAAAAAAAAAAAAAf/xAAUEAEAAAAAAAAAAAAAAAAAAAAA/8QAFAEBAAAAAAAAAAAAAAAAAAAAAP/EABQRAQAAAAAAAAAAAAAAAAAAAAD/2gAMAwEAAhEDEQA/AJUAB//Z", "base64"));

const sheet = (): SessionView => {
  const s = emptySession("2026-12-02", "GLENCOE & CO", MASTER);
  s.points = s.points.map((p): PointView => {
    if (p.pointKey === "roycut1-frame") return {
      ...p, updates: [update(ONGOING, "2026-12-02T08:40", "Rajesh", "Kiran"), update(COMPLETED, "2026-12-03T15:05", "Mani Bharathi")],
      remarks: [{ id: "r1", kind: MAINTENANCE, text: "Loose bolt", ...stampOf(ist("2026-12-02T09:00")) }, { id: "r2", kind: MAINTENANCE, text: "Bolt replaced", ...stampOf(ist("2026-12-03T09:00")) }],
      photos: ["f1", "f2", "f3", "lost"].map((id) => ({ id, hasEdited: false, notes: null, edits: null, ...stampOf(ist("2026-12-02T09:00")) })),
    };
    if (p.pointKey === "pigment-tank") return { ...p, updates: [update(ONGOING, "2026-12-02T23:10", "Sabi")] };
    return p;
  });
  return s;
};
const photos: ReportPhotos = new Map(["f1", "f2", "f3"].map((id) => [id, { jpeg: JPEG, width: 4, height: 3 }]));

test("the seven figures of the files are the page's", () => {
  assert.equal(REPORT_TITLE, "CLEANING CHECK SHEET - AFTER PRODUCTION");
  assert.deepEqual(reportKpis(sheet().points).map((k) => [k.label, k.value]), [
    ["Total Points", 31], ["Pending", 29], ["Ongoing", 1], ["Completed", 1], ["Completion Percentage", "3.2%"], ["Remarks for Maintenance", 1], ["Remarks for Production", 0],
  ]);
  const kpis = src("src/components/robo/cleaning/CleaningKpis.tsx");
  for (const k of reportKpis([])) assert.ok(kpis.includes(`label: "${k.label}"`), k.label);
});

test("the Excel holds the whole sheet: figures, sections, every point, colours and photos", async () => {
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.load(Buffer.from(await cleaningExcel(sheet(), photos)) as unknown as ExcelJS.Buffer);
  const ws = wb.worksheets[0];
  const text: string[][] = [];
  ws.eachRow({ includeEmpty: true }, (row) => { text.push(Array.from({ length: 9 }, (_, i) => (row.getCell(i + 1).value === null ? "" : row.getCell(i + 1).text))); });
  assert.equal(ws.columnCount, 9, "no Action column");
  assert.equal(text[0][0], REPORT_TITLE);
  assert.ok(text[1].includes("02 Dec 2026") && text[1].includes("GLENCOE & CO"));
  assert.equal(text.filter((r) => r[0] === "S.No.").length, 5);
  for (const s of CLEANING_SECTIONS) assert.ok(text.some((r) => r[0].endsWith(s.name)), s.name);
  for (const p of sheetPoints(MASTER)) assert.ok(text.some((r) => r[1] === p.pointName && r[0] === String(p.serialNo)), p.pointKey);

  const at = text.findIndex((r) => r[1] === "Frame Cleaning") + 1;
  const cells = (n: number) => Array.from({ length: 9 }, (_, i) => ws.getRow(n).getCell(i + 1));
  const [first, second] = [cells(at), cells(at + 1)];
  assert.deepEqual([first[3].text, first[4].text, first[5].text], ["Ongoing\nRajesh, Kiran", "A", "02 Dec 2026\n08:40"]);
  assert.deepEqual([second[3].text, second[4].text, second[5].text], ["Completed\nMani Bharathi", "B", "03 Dec 2026\n15:05"]);
  assert.match(first[2].text, /^Completed/);
  assert.equal((first[2].fill as ExcelJS.FillPattern).fgColor?.argb, "FF16A34A");
  assert.equal(first[6].text, "Bolt replaced");
  assert.equal(first[8].text, "1 photo to be viewed in the ERP");
  assert.equal(ws.getImages().length, 3);
  // Every photo lies in the last column, beside its own point.
  for (const i of ws.getImages()) {
    assert.equal(i.range.tl.nativeCol, 8);
    assert.ok(i.range.tl.nativeRow >= at - 1 && i.range.tl.nativeRow <= at);
  }
});

test("the PDF is made for an empty, a usual and a very full record", () => {
  const pages = (b: Uint8Array) => (Buffer.from(b).toString("latin1").match(/\/Type \/Page\b/g) ?? []).length;
  const full = sheet();
  full.points = full.points.map((p, i) => (i === 3 ? {
    ...p,
    updates: Array.from({ length: 40 }, (_, n) => ({ ...update(ONGOING, "2026-12-02T08:40", "Rajesh", "Kiran", "Aaquib Arafat"), id: `u${n}` })),
    remarks: [{ id: "r", kind: MAINTENANCE, text: "Very long remark. ".repeat(55), ...stampOf(ist("2026-12-02T09:00")) }],
    photos: Array.from({ length: 24 }, () => ({ id: "f1", hasEdited: false, notes: null, edits: null, ...stampOf(ist("2026-12-02T09:00")) })),
  } : p));
  for (const [s, least, most] of [[emptySession("2026-12-02", "X", MASTER), 2, 4], [sheet(), 2, 4], [full, 5, 9]] as const) {
    const b = cleaningPdf(s, photos);
    assert.equal(Buffer.from(b.subarray(0, 5)).toString(), "%PDF-");
    assert.ok(pages(b) >= least && pages(b) <= most, `${pages(b)} pages`);
  }
});

test("text the PDF font lacks is put in plain letters, never dropped in silence", () => {
  assert.equal(pdfText("“Pump” – 2 bar… ₹500"), '"Pump" - 2 bar... Rs.500');
  assert.equal(pdfText("Café №1"), "Café No1");
  assert.equal(pdfText("टैंक").replace(/\?/g, ""), "");
  assert.ok(pdfText("टैंक").length > 0);
});

test("file names, photo boxes and the missing photo's sentence", () => {
  assert.equal(reportFileName({ date: "2026-12-02", designName: "COSTA (MILAN) / 2" }, "pdf"), "Cleaning-Check-Sheet_2026-12-02_COSTA-MILAN-2.pdf");
  assert.equal(reportFileName({ date: "2026-12-02", designName: "///" }, "xlsx"), "Cleaning-Check-Sheet_2026-12-02_record.xlsx");
  assert.deepEqual(fitBox({ width: 400, height: 300 }, 100, 100), { w: 100, h: 75 });
  assert.equal(missingPhotos(0), "");
});

test("the Downloads page: Slab Records, the Cleaning report, Reference Sheet, QC Rejection Analysis", () => {
  const d = src("src/components/robo/DownloadsClient.tsx");
  const at = [`title="Download Slab Records"`, `title={REPORT_TITLE}`, `title="Reference Sheet"`, `title="QC Rejection Analysis"`].map((t) => d.indexOf(t));
  assert.ok(at.every((x, i) => x > 0 && (i === 0 || x > at[i - 1])), String(at));
  assert.match(d, /\{cleaningReport && \(\n\s+<section/);
  assert.match(src("src/app/robo/downloads/page.tsx"), /cleaningReport=\{cleaning\}/);
});
