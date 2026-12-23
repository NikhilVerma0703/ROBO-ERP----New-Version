import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import ExcelJS from "exceljs";

import {
  ALL_SECTIONS, CLEANING_SECTIONS, COMPLETED, NEED_SCOPE, ONGOING, bySection, cleaningKpis, emptySession, inScope, pointsOfKpi,
  scopeOf, scopeProblem, scopedPoints, stampOf, storedScope, type PointView, type SessionView, type UpdateStatus,
} from "../src/lib/robo/cleaning.ts";
import { cleaningExcel } from "../src/lib/robo/cleaningExcel.ts";
import { MASTER } from "./fixtures/cleaningMaster.ts";

// CR-024 (23 Dec 2026), the Cleaning page: Cleaning Scope Selection. A small
// subsection between Production Information and Cleaning Status ticks which of
// the five sections a record covers, the Robos and areas used in that
// production. Only their points are shown and counted; the others are kept.
// Saved with the Date + Production / Design Name record, for every role.

const src = (p: string) => readFileSync(join(fileURLToPath(new URL("..", import.meta.url)), p), "utf8").replace(/\r\n/g, "\n");
const at = (s: string) => stampOf(new Date(`${s}:00+05:30`));
const update = (status: UpdateStatus, when: string) => ({ id: `u-${when}`, status, ...at(when), operators: [{ id: "o1", name: "Kiran" }] });

/** A record of the owner's 31 points with a few of them filled in. */
function record(sections: string[], changes: Record<string, UpdateStatus>): SessionView {
  const s = emptySession("2026-12-23", "TRIAL", MASTER);
  const points: PointView[] = s.points.map((p) => (changes[p.pointKey] ? { ...p, updates: [update(changes[p.pointKey], "2026-12-23T09:00")] } : p));
  return { ...s, sections, points };
}
const inSection = (key: string) => MASTER.filter((p) => p.sectionKey === key).map((p) => p.id);

test("a record covers all five sections until some are unticked; all five are stored as none, as before CR-024", () => {
  assert.deepEqual(ALL_SECTIONS, ["roycut1", "roymix", "roycut2", "roycut3", "pigment"]);
  assert.deepEqual(CLEANING_SECTIONS.map((s) => s.name), ["ROYCUT 1 (ROBO 1)", "ROYMIX (ROBO 2)", "ROYCUT 2 (ROBO 3)", "ROYCUT 3 (ROBO 4)", "PIGMENT ROOM"]);
  assert.deepEqual(emptySession("2026-12-23", "X", MASTER).sections, ALL_SECTIONS, "a new record: all five ticked");
  assert.deepEqual(scopeOf([]), ALL_SECTIONS, "every record before CR-024");
  assert.deepEqual(scopeOf(["pigment", "roycut1"]), ["roycut1", "pigment"], "always in the sheet's order");
  assert.deepEqual(storedScope(["roycut2", "roycut1"]), ["roycut1", "roycut2"]);
  assert.deepEqual(storedScope([...ALL_SECTIONS].reverse()), [], "all five: stored as none, so a record keeps every section");
});

test("a scope sent to be saved: at least one section, each on the sheet, none twice", () => {
  assert.equal(scopeProblem(["roycut1"]), null);
  assert.equal(scopeProblem(ALL_SECTIONS), null);
  for (const bad of [[], undefined, null, "roycut1", {}]) assert.equal(scopeProblem(bad), NEED_SCOPE, String(bad));
  for (const bad of [["roycut9"], ["roycut1", "roycut1"], [1]]) assert.match(scopeProblem(bad) ?? "", /not on the cleaning sheet/);
});

test("the owner's example: only ROYCUT 1 ticked shows its 7 points, and the other four sections not at all", () => {
  const s = record(["roycut1"], {});
  const shown = scopedPoints(s.points, s.sections);
  assert.equal(shown.length, 7);
  assert.deepEqual(bySection(shown).map((x) => x.name), ["ROYCUT 1 (ROBO 1)"]);
  assert.deepEqual(cleaningKpis(shown), { total: 7, pending: 7, ongoing: 0, completed: 0, percent: 0, maintenance: 0, production: 0 });
});

test("ROYCUT 1 and ROYCUT 2 ticked: Total Points 14, and every other KPI counted from those 14 only", () => {
  const [a1, a2, a3] = inSection("roycut1"), [c1] = inSection("roycut2"), [b1] = inSection("roymix"), [e1] = inSection("pigment");
  // Work recorded outside the scope too: it is kept, and counts for nothing here.
  const s = record(["roycut1", "roycut2"], { [a1]: COMPLETED, [a2]: COMPLETED, [a3]: ONGOING, [c1]: COMPLETED, [b1]: COMPLETED, [e1]: ONGOING });
  const shown = scopedPoints(s.points, s.sections);
  assert.deepEqual(cleaningKpis(shown), { total: 14, pending: 10, ongoing: 1, completed: 3, percent: 21.4, maintenance: 0, production: 0 });
  assert.deepEqual(bySection(shown).map((x) => x.key), ["roycut1", "roycut2"]);
  assert.deepEqual(pointsOfKpi(shown, "completed").map((p) => p.pointKey), [a1, a2, c1], "a card opens the scope's points only");
  // Ticking ROYMIX again brings its saved row back, as it was.
  const more = scopedPoints(s.points, ["roycut1", "roymix", "roycut2"]);
  assert.equal(cleaningKpis(more).total, 14 + inSection("roymix").length);
  assert.equal(more.find((p) => p.pointKey === b1)?.updates[0].status, COMPLETED);
  assert.equal(s.points.length, 31, "nothing is taken off the record");
});

test("the report and its files show the record's scope only", async () => {
  const s = record(["roycut3"], { [inSection("roycut3")[0]]: COMPLETED });
  assert.deepEqual(inScope(s).points.map((p) => p.sectionKey), inSection("roycut3").map(() => "roycut3"));
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.load((await cleaningExcel(inScope(s), new Map())) as never);
  const text: string[] = [];
  wb.worksheets[0].eachRow((row) => row.eachCell((c) => { if (typeof c.value === "string") text.push(c.value); }));
  assert.ok(text.some((t) => t.includes("ROYCUT 3 (ROBO 4)")));
  for (const other of ["ROYCUT 1 (ROBO 1)", "ROYMIX (ROBO 2)", "ROYCUT 2 (ROBO 3)", "PIGMENT ROOM"]) assert.ok(!text.some((t) => t.includes(other)), other);

  for (const route of ["src/app/api/robo/cleaning/report/route.ts", "src/app/api/robo/exports/cleaning/route.ts"]) {
    assert.match(src(route), /const session = inScope\(await readSession\(date!, design!\)\);/, route);
  }
});

test("saved with the record, for every role: the route asks for Robo only, not the incharge", () => {
  const route = src("src/app/api/robo/cleaning/scope/route.ts");
  assert.match(route, /export async function PATCH/);
  assert.match(route, /const refused = await roboGate\(\);/);
  assert.doesNotMatch(route, /roboCleaningGate|mayManageCleaning/, "not an access-level feature");
  assert.match(route, /await saveScope\(ref, b\.sections\);/);

  const db = src("src/lib/robo/cleaningDb.ts");
  const save = db.slice(db.indexOf("export async function saveScope"), db.indexOf("export interface PhotoInput"));
  assert.match(save, /const problem = scopeProblem\(picked\);/);
  assert.match(save, /if \(!was\) throw new CleaningRefused\(SCOPE_UNSAVED, 404\);/, "never writes a record: its first save does");
  assert.doesNotMatch(save, /\.create\(/);
  assert.match(save, /await tx\.roboCleaningSession\.update\(\{ where: \{ id: was\.id \}, data: \{ sections \} \}\);/, "only the scope is written");
  assert.match(save, /logActionTx\(tx,/);
  assert.match(save, /await settle\(tx, was\.id\);/, "finished or not, for the new scope");
  assert.doesNotMatch(save, /\.delete(Many)?\(|roboCleaningPoint|roboCleaningUpdate|roboCleaningRemark|roboCleaningPhoto/, "nothing on the record is touched");

  const migration = src("prisma/migrations/0009_cleaning_scope/migration.sql");
  assert.match(migration, /ALTER TABLE "RoboCleaningSession" ADD COLUMN "sections" TEXT\[\] DEFAULT ARRAY\[\]::TEXT\[\];/);
  assert.match(migration, /ALTER COLUMN "sections" SET NOT NULL;/);
  assert.doesNotMatch(migration, /DROP|DELETE/i);
  assert.match(src("prisma/schema.prisma"), /sections {4}String\[\] {2}@default\(\[\]\)/);
});

test("the server counts the scope only: finished, the operator's unfinished records, the saved records list", () => {
  const db = src("src/lib/robo/cleaningDb.ts");
  assert.match(db, /sections: scopeOf\(s\.sections\),\n\s+points: s\.listFixedAt/, "the page gets the record's scope");
  const settle = db.slice(db.indexOf("async function settle"), db.indexOf("export async function settleUnfinished"));
  assert.match(settle, /const points = scopedPoints\(s\.points, scopeOf\(s\.sections\)\);\n\s+const finished = points\.length > 0 && points\.every/);
  assert.match(db, /id: true, date: true, designName: true, updatedAt: true, listFixedAt: true, sections: true,/);
  assert.equal(db.match(/const points = scopedPoints\(lightPoints\(s, master\), scopeOf\(s\.sections\)\);/g)?.length, 2, "unfinishedSessions and listSessions");
});

test("the page: the subsection between Production Information and Cleaning Status, every section a checkbox", () => {
  const page = src("src/components/robo/cleaning/CleaningClient.tsx");
  const info = page.indexOf(">Production Information<"), scope = page.indexOf(">Cleaning Scope Selection<"), kpis = page.indexOf(">Cleaning Status<");
  assert.ok(info > 0 && info < scope && scope < kpis, "in between the two");
  assert.match(page, /\{CLEANING_SECTIONS\.map\(\(s\) => \{\n\s+const on = scope\.includes\(s\.key\), last = on && scope\.length === 1;/);
  assert.match(page, /<input type="checkbox" checked=\{on\} disabled=\{scopeOff \|\| last\} onChange=\{\(\) => toggleSection\(s\.key\)\}/, "the last one ticked stays ticked");
  // For every role: nothing about the incharge decides it.
  assert.match(page, /const scopeOff = !session \|\| loading \|\| blocked\.length > 0 \|\| renaming !== null;/);
  // Only the scope's points are drawn and counted, and the KPIs follow every tick at once.
  assert.match(page, /const scope = ticked \?\? view\.sections;\n\s+const shown = scopedPoints\(view\.points, scope\);/);
  assert.match(page, /const sections = bySection\(shown\);/);
  assert.match(page, /<CleaningKpis points=\{shown\}/);
  assert.match(page, /fetch\("\/api\/robo\/cleaning\/scope", \{\n\s+method: "PATCH",/);
  // Sent only for a record in the database; a record with nothing saved yet keeps its ticks until its first save.
  assert.match(page, /if \(!session\?\.id \|\| !openKey \|\| !ticked \|\| scopeBusy\) return;/);
  assert.match(page, /keepScope\(d, openKey\);/, "kept over a reload until saved");
  const open = page.slice(page.indexOf("const open = useCallback"), page.indexOf("const open = useCallback") + 500);
  assert.match(open, /setScopeDraft\(readScope\(nextDate, nextDesign\)\);/, "another record shows its own scope");
});
