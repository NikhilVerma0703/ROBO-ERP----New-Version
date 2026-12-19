import test from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

import { roboNav } from "../src/lib/navModel.ts";
import { shiftFromTime } from "../src/lib/robo/productionShift.ts";
import {
  CLEANING_HEADING, COMPLETED, MAINTENANCE, NEED_DATE, NEED_DESIGN,
  NEED_OPERATOR, NEED_STATUS, NOTHING_TO_SAVE, ONGOING, PENDING, PRODUCTION, STATUS_OPTIONS,
  bySection, cleanDesignName, cleanRemark, cleaningKpis, designKeyOf, emptySession, latestUpdate,
  parseUpdateStatus, pointSaveProblem, pointsOfKpi, remarkOf, sessionProblem, showDate, stampOf, statusOf,
  type PointView, type RemarkKind, type UpdateStatus,
} from "../src/lib/robo/cleaning.ts";
import { MASTER } from "./fixtures/cleaningMaster.ts";

// CR-011 (19 Dec 2026): the Cleaning section, "Cleaning Check Records - After
// Production". One record per Date + Production / Design Name, 31 points in
// five sections, an append-only history of who did what and when.

const ROOT = fileURLToPath(new URL("..", import.meta.url));
const src = (p: string) => readFileSync(join(ROOT, p), "utf8").replace(/\r\n/g, "\n");

/** The instant a plant (IST) wall clock names. */
const ist = (s: string) => new Date(`${s}:00+05:30`);

const update = (status: UpdateStatus, at: string, ...names: string[]) => ({
  id: `${status}-${at}`, status, ...stampOf(ist(at)), operators: names.map((name, i) => ({ id: `op${i}`, name })),
});
const remark = (kind: RemarkKind, text: string, at = "2026-12-02T09:00") => ({ id: `${kind}-${at}`, kind, text, ...stampOf(ist(at)) });
/** A fresh record with some of its points changed. */
const withPoints = (changes: Record<string, Partial<PointView>>) =>
  emptySession("2026-12-02", "GLENCOE", MASTER).points.map((p) => ({ ...p, ...changes[p.pointKey] }));

/* ── The check sheet ───────────────────────────────────────────────── */

test("five sections, 31 points, named and ordered as the owner gave them", () => {
  const roycut = ["Frame Cleaning", "Belt Cleaning", "Powder Unloading", "Floor Cleaning", "Nozzle Cleaning", "Tool Magazine Cleaning", "All Tools Condition"];
  // Since CR-012 they are the Master List's, as migration 0007 first filled it.
  const points = emptySession("2026-12-02", "X", MASTER).points;
  assert.deepEqual(bySection(points).map((s) => [s.name, s.points.map((p) => p.pointName)]), [
    ["ROYCUT 1 (ROBO 1)", roycut],
    ["ROYMIX (ROBO 2)", ["Frame Cleaning", "Belt Cleaning", "Material Unloading", "Bowl Cleaning", "Bowl & Spindle Condition", "Floor Cleaning", "Nozzle Cleaning"]],
    ["ROYCUT 2 (ROBO 3)", roycut],
    ["ROYCUT 3 (ROBO 4)", roycut],
    ["PIGMENT ROOM", ["Tank Unloading", "Tank / Pump Cleaning", "Floor Cleaning"]],
  ]);
  assert.equal(points.length, 31);
  assert.equal(new Set(points.map((p) => p.pointKey)).size, 31, "every point has a key of its own");
  assert.deepEqual(points.map((p) => p.position), Array.from({ length: 31 }, (_, i) => i + 1));
  // S.No. starts again in every section.
  assert.deepEqual(points.map((p) => p.serialNo), [7, 7, 7, 7, 3].flatMap((n) => Array.from({ length: n }, (_, i) => i + 1)));
});

test("the sections come back in the sheet's order, whatever order the rows arrive in", () => {
  const s = bySection([...emptySession("2026-12-02", "X", MASTER).points].reverse());
  assert.deepEqual(s.map((x) => [x.name, x.points.length]), [
    ["ROYCUT 1 (ROBO 1)", 7], ["ROYMIX (ROBO 2)", 7], ["ROYCUT 2 (ROBO 3)", 7], ["ROYCUT 3 (ROBO 4)", 7], ["PIGMENT ROOM", 3],
  ]);
  assert.equal(s[0].points[0].pointName, "Frame Cleaning");
});

/* ── Which record ──────────────────────────────────────────────────── */

test("a record is a Date and a Production / Design Name; both are needed", () => {
  assert.equal(sessionProblem("2026-12-02", "GLENCOE"), null);
  for (const d of ["", undefined, "02/12/2026", "2026-02-31", "0002-12-02"]) assert.equal(sessionProblem(d, "GLENCOE"), NEED_DATE, String(d));
  for (const n of ["", "   ", undefined, 7]) assert.equal(sessionProblem("2026-12-02", n), NEED_DESIGN, String(n));
  assert.match(sessionProblem("2026-12-02", "x".repeat(121))!, /under 120/);
});

test("case and spacing do not make a second record; a different name does", () => {
  for (const n of ["Glencoe", " GLENCOE ", "glen coe"]) assert.equal(designKeyOf(n), designKeyOf("GLENCOE"), n);
  for (const n of ["GLENCOE 2", "GLENCOE 2CM", "GLENCO"]) assert.notEqual(designKeyOf(n), designKeyOf("GLENCOE"), n);
  assert.equal(cleanDesignName("  Calacatta   Gold "), "Calacatta Gold");
});

/* ── Status and KPIs ───────────────────────────────────────────────── */

test("a new record has all 31 points Pending and nothing else", () => {
  const s = emptySession("2026-12-02", "GLENCOE", MASTER);
  assert.equal(s.id, null);
  assert.ok(s.points.every((p) => statusOf(p) === PENDING && p.version === 0 && !p.photos.length));
  assert.deepEqual(cleaningKpis(s.points), { total: 31, pending: 31, ongoing: 0, completed: 0, percent: 0, maintenance: 0, production: 0 });
});

test("the status dropdown holds exactly two options; Pending is not one of them", () => {
  assert.deepEqual(STATUS_OPTIONS.map((o) => [o.value, o.label]), [["ONGOING", "Ongoing"], ["COMPLETED", "Completed (\u2714\uFE0E)"]]);
  assert.equal(parseUpdateStatus("PENDING"), null);
  assert.equal(parseUpdateStatus("Ongoing"), null);
  assert.equal(parseUpdateStatus("ONGOING"), ONGOING);
});

test("Ongoing then Completed: the status is the latest, both updates keep their own operators, shift and time", () => {
  const p = withPoints({
    "roycut1-frame": { updates: [update(ONGOING, "2026-12-02T08:40", "Rajesh", "Kiran"), update(COMPLETED, "2026-12-03T15:05", "Mani Bharathi")] },
  })[0];
  assert.equal(statusOf(p), COMPLETED);
  assert.deepEqual(p.updates.map((u) => [u.status, u.operators.map((o) => o.name).join("+"), u.shift, u.date, u.time]), [
    ["ONGOING", "Rajesh+Kiran", "A", "2026-12-02", "08:40"],
    ["COMPLETED", "Mani Bharathi", "B", "2026-12-03", "15:05"],
  ]);
  assert.equal(latestUpdate(p)?.operators[0].name, "Mani Bharathi");
});

test("every figure is counted from the points, and each card opens exactly the points it counts", () => {
  const points = withPoints({
    "roycut1-frame": { updates: [update(ONGOING, "2026-12-02T08:40", "Rajesh"), update(COMPLETED, "2026-12-02T09:30", "Kiran")] },
    "roycut1-belt": { updates: [update(COMPLETED, "2026-12-02T09:35", "Kiran")], remarks: [remark(PRODUCTION, "Belt worn on the left")] },
    "roymix-bowl": { updates: [update(ONGOING, "2026-12-02T23:10", "Shiva")], remarks: [remark(MAINTENANCE, "Bowl bearing noisy"), remark(PRODUCTION, "Wait for the bearing")] },
    "pigment-tank": { remarks: [remark(MAINTENANCE, "Pump leak")] },
    "pigment-floor": { remarks: [remark(MAINTENANCE, "Drain blocked"), remark(MAINTENANCE, "", "2026-12-02T10:00")] },
  });
  const k = cleaningKpis(points);
  assert.deepEqual(k, { total: 31, pending: 28, ongoing: 1, completed: 2, percent: 6.5, maintenance: 2, production: 2 });
  assert.equal(k.pending + k.ongoing + k.completed, k.total);
  for (const id of ["total", "pending", "ongoing", "completed", "maintenance", "production"] as const) {
    assert.equal(pointsOfKpi(points, id).length, k[id], id);
  }
  assert.deepEqual(pointsOfKpi(points, "maintenance").map((p) => [p.sectionName, p.pointName, remarkOf(p, MAINTENANCE)?.text]), [
    ["ROYMIX (ROBO 2)", "Bowl Cleaning", "Bowl bearing noisy"],
    ["PIGMENT ROOM", "Tank Unloading", "Pump leak"],
  ]);
});

test("100% only when every point is completed", () => {
  const all = emptySession("2026-12-02", "X", MASTER).points.map((p) => ({ ...p, updates: [update(COMPLETED, "2026-12-02T09:00", "Kiran")] }));
  assert.equal(cleaningKpis(all).percent, 100);
  all[30] = { ...all[30], updates: [update(ONGOING, "2026-12-02T09:00", "Kiran")] };
  assert.equal(cleaningKpis(all).percent, 96.8);
});

test("the latest remark is the one shown; a cleared one counts as none but stays in the history", () => {
  const p = withPoints({ "roycut1-frame": { remarks: [remark(MAINTENANCE, "Loose bolt"), remark(MAINTENANCE, "Bolt replaced", "2026-12-03T09:00")] } })[0];
  assert.equal(remarkOf(p, MAINTENANCE)?.text, "Bolt replaced");
  assert.equal(remarkOf(p, PRODUCTION), null);
  const cleared = { ...p, remarks: [...p.remarks, remark(MAINTENANCE, "", "2026-12-03T10:00")] };
  assert.equal(remarkOf(cleared, MAINTENANCE), null);
  assert.equal(cleared.remarks.length, 3);
});

/* ── Shift, Date & Time ────────────────────────────────────────────── */

test("the shift is Slab Entry's own rule, on the Indian clock, whatever zone the server runs in", () => {
  for (const [at, shift, date, time] of [
    ["2026-12-02T05:59", "C", "2026-12-02", "05:59"],
    ["2026-12-02T06:00", "A", "2026-12-02", "06:00"],
    ["2026-12-02T13:59", "A", "2026-12-02", "13:59"],
    ["2026-12-02T14:00", "B", "2026-12-02", "14:00"],
    ["2026-12-02T21:59", "B", "2026-12-02", "21:59"],
    ["2026-12-02T22:00", "C", "2026-12-02", "22:00"],
    // 01:30 at night is 20:00 UTC of the day before: the actual Indian date is shown.
    ["2026-12-03T01:30", "C", "2026-12-03", "01:30"],
  ]) {
    assert.deepEqual(stampOf(ist(at)), { date, time, shift }, at);
    assert.equal(shiftFromTime(time), shift);
  }
  assert.match(src("src/lib/robo/cleaning.ts"), /import \{ SHIFT_CODES, shiftFromTime, type ShiftCode \} from "\.\/productionShift\.ts";/);
});

test("dates read dd Mon yyyy", () => {
  assert.equal(showDate("2026-12-02"), "02 Dec 2026");
  assert.equal(showDate(""), "");
});

/* ── Saving a row ──────────────────────────────────────────────────── */

test("a status needs an operator and an operator needs a status; remarks stand alone", () => {
  assert.equal(pointSaveProblem({ status: ONGOING, operatorIds: [] }), NEED_OPERATOR);
  assert.equal(pointSaveProblem({ status: null, operatorIds: ["a"] }), NEED_STATUS);
  assert.equal(pointSaveProblem({ status: null, operatorIds: [] }), NOTHING_TO_SAVE);
  assert.equal(pointSaveProblem({ status: COMPLETED, operatorIds: ["a", "b"] }), null);
  assert.equal(pointSaveProblem({ maintenance: "Leak" }), null);
  assert.equal(pointSaveProblem({ production: "" }), null, "clearing a remark is a change");
  assert.match(pointSaveProblem({ maintenance: "x".repeat(1001) })!, /Remarks for Maintenance under 1000/);
  assert.equal(cleanRemark("  a\r\nb  "), "a\nb");
});

/* ── The database and the routes ───────────────────────────────────── */

test("the migration only adds the six Cleaning tables", () => {
  const sql = src("prisma/migrations/0006_cleaning/migration.sql");
  const TABLES = ["Session", "Point", "Update", "UpdateOperator", "Remark", "Photo"].map((t) => `RoboCleaning${t}`);
  assert.deepEqual([...sql.matchAll(/^CREATE TABLE "(\w+)"/gm)].map((m) => m[1]), TABLES);
  assert.doesNotMatch(sql, /\bDROP\b|^(DELETE|TRUNCATE|INSERT|UPDATE)\b/m);
  for (const m of sql.matchAll(/ALTER TABLE "(\w+)"/g)) assert.ok(TABLES.includes(m[1]), m[1]);
  // History cannot go with a parent row.
  assert.equal((sql.match(/FOREIGN KEY/g) ?? []).length, 5);
  assert.equal((sql.match(/ON DELETE RESTRICT/g) ?? []).length, 5);
  assert.match(sql, /CREATE UNIQUE INDEX "RoboCleaningSession_date_designKey_key"/);
  const schema = src("prisma/schema.prisma");
  for (const t of TABLES) assert.match(schema, new RegExp(`^model ${t} \\{`, "m"));
});

test("history is append-only: no cleaning code deletes a row, and only the incharge's Edit and Clear touch one", () => {
  const db = src("src/lib/robo/cleaningDb.ts");
  assert.doesNotMatch(db, /\b(tx|prisma)\.\w+\.delete(Many)?\(/);
  const incharge = db.slice(db.indexOf("export async function correctRow"), db.indexOf("export interface PhotoInput"));
  assert.ok(incharge.includes("export async function clearRow"));
  assert.doesNotMatch(db.replace(incharge, ""), /roboCleaning(Update|UpdateOperator|Remark)\.(update|updateMany|upsert)\(/);
  for (const r of ["route.ts", "sessions/route.ts", "row/route.ts", "names/route.ts", "report/route.ts", "photos/route.ts", "photos/[id]/route.ts"]) {
    assert.doesNotMatch(src(`src/app/api/robo/cleaning/${r}`), /prisma\.\w+\.(create|update|delete|upsert)/, r);
  }
});

test("shift and time are stamped by the server; the request cannot set them", () => {
  const route = src("src/app/api/robo/cleaning/route.ts");
  assert.doesNotMatch(route, /b\.(shift|at|time)\b/);
  assert.match(src("src/lib/robo/cleaningDb.ts"), /const at = new Date\(\);\n\s+const \{ shift \} = stampOf\(at\);/);
});

test("operators are the live Attendance roster in its own order; no name is written in the code", () => {
  const db = src("src/lib/robo/cleaningDb.ts");
  assert.match(db, /attendanceOperator\.findMany\(\{\n\s+where: \{ isActive: true \},/);
  assert.match(db, /orderBy: \[\{ sortOrder: "asc" \}, \{ id: "asc" \}\]/);
  for (const f of ["src/lib/robo/cleaning.ts", "src/lib/robo/cleaningDb.ts", ...["CleaningClient", "CleaningSection", "OperatorPicker", "CleaningKpis", "dialogs", "parts"].map((c) => `src/components/robo/cleaning/${c}.tsx`)]) {
    assert.doesNotMatch(src(f), /Jagadeesh|Saravanan|Venkatraj|Aaquib|Yogender/, f);
  }
});

/* ── The page ──────────────────────────────────────────────────────── */

test("the sidebar has a Cleaning section of its own", () => {
  const nav = roboNav({ masterLists: true });
  assert.equal(nav.kind, "sections");
  if (nav.kind !== "sections") return;
  assert.deepEqual(nav.blocks.map((b) => b.label), ["Production", "Cleaning", "Reports", "Setup", "Attendance", "Daily Activities"]); // CR-015
  assert.deepEqual(nav.blocks[1].items.map((i) => [i.label, i.href]), [["Cleaning", "/robo/cleaning"]]);
  assert.ok(existsSync(join(ROOT, "src/app/robo/cleaning/page.tsx")));
});

test("the heading, the two fields and the nine columns", () => {
  assert.equal(CLEANING_HEADING, "CLEANING CHECK RECORDS - AFTER PRODUCTION");
  assert.match(src("src/app/robo/cleaning/page.tsx"), /text-center[^"]*font-extrabold uppercase[^>]*>\n\s+\{CLEANING_HEADING\}/);
  const section = src("src/components/robo/cleaning/CleaningSection.tsx");
  const columns = section.slice(section.indexOf("const COLUMNS"), section.indexOf("];", section.indexOf("const COLUMNS")));
  assert.deepEqual([...columns.matchAll(/label: "([^"]+)"/g)].map((m) => m[1]), [
    "S.No.", "Cleaning / Inspection Point", "Current Status", "Operator Name", "Shift", "Date & Time",
    "Remarks for Maintenance", "Remarks for Production", "Reference Photo",
  ]);
  const kpis = src("src/components/robo/cleaning/CleaningKpis.tsx");
  assert.equal((kpis.match(/\{ id: "\w+", label: /g) ?? []).length, 7);
  assert.match(kpis, /Click to View/);
});
