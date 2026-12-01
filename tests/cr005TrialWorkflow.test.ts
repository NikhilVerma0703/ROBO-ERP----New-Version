import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

import { registerGroupKey, registerOrder, sequenceNumbersById } from "../src/lib/robo/slabSequence.ts";
import { nextInBatch, regularNextSerial, registerSequenceById, type SequenceDb } from "../src/lib/robo/slabSequenceDb.ts";
import { canCopyFromPrevious, runningTrialSetup } from "../src/lib/robo/trial.ts";
import { assembleByBatch, assembleContinuous, type ExportRecord } from "../src/lib/robo/productionGrouping.ts";

// CR-005 (30 Nov 2026): Trial Slab Entry works like Slab Entry (Edit setup,
// Close Batch, New trial setup; a trial setup takes any number of slabs), and
// every slab of a batch number — regular and trial — is ONE S.No. sequence,
// in slab-number order, in Slab Records, Complete Details, the next S.No.
// offered and the Excel download.

const src = (p: string) => readFileSync(new URL(`../${p}`, import.meta.url), "utf8").replace(/\r\n/g, "\n");

/* A batch D-1506 on the line: slab numbers rise in production order. */
type S = { id: string; slabNumber: string; createdAtMs: number; setup: string; batchNo: string | null; trial?: boolean };
const slab = (n: number, setup: string, batchNo: string | null, createdAtMs: number, trial = false): S =>
  ({ id: `s${n}`, slabNumber: String(150600 + n), createdAtMs, setup, batchNo, trial });
const seq = (slabs: S[]) => sequenceNumbersById(
  slabs.map((s) => ({ ...s, group: registerGroupKey(s.setup, s.batchNo) as string })),
  (s) => s.group,
);

/* ── One sequence per batch number ──────────────────────────────────────── */

test("the group is the batch number, regular and trial alike; a setup with no number is its own", () => {
  assert.equal(registerGroupKey("r1", "D-1506"), "batch|D1506");
  assert.equal(registerGroupKey("t1", "d1506"), "batch|D1506", "a trial setup of the same batch");
  assert.equal(registerGroupKey("t2", " D 1506 "), "batch|D1506");
  assert.notEqual(registerGroupKey("a1", "A-1506"), registerGroupKey("d1", "D-1506"), "a different series is a different batch");
  assert.equal(registerGroupKey("t3", null), "setup|t3");
  assert.equal(registerGroupKey(null, null), null);
});

test("Scenario A: a trial slab made 37th keeps S.No. 37; regular slabs carry on from 38", () => {
  const slabs: S[] = [];
  for (let n = 1; n <= 36; n++) slabs.push(slab(n, "reg", "D-1506", n));
  slabs.push(slab(37, "trial", "D-1506", 37, true)); // entered on Trial Slab Entry
  for (let n = 38; n <= 50; n++) slabs.push(slab(n, "reg", "D-1506", n));
  const s = seq(slabs);
  assert.equal(s.get("s36"), 36);
  assert.equal(s.get("s37"), 37, "the trial slab");
  assert.equal(s.get("s38"), 38);
  assert.equal(s.get("s50"), 50);
});

test("Scenario B: six trial slabs after 50 regular ones read 51–56, whatever S.No. was typed for them", () => {
  const slabs: S[] = [];
  for (let n = 1; n <= 50; n++) slabs.push(slab(n, "reg", "D-1506", n));
  for (let n = 51; n <= 56; n++) slabs.push(slab(n, `trial${n}`, "1506".length ? "D-1506" : null, 100 + n, true));
  const s = seq(slabs);
  assert.deepEqual([51, 52, 53, 54, 55, 56].map((n) => s.get(`s${n}`)), [51, 52, 53, 54, 55, 56]);
});

test("a missing slab entered later takes its place: S.No. 67 sits after 66, the ones after it move up", () => {
  const slabs: S[] = [];
  for (let n = 1; n <= 80; n++) if (n !== 67) slabs.push(slab(n, "reg", "D-1506", n));
  const before = seq(slabs);
  assert.equal(before.get("s68"), 67, "until it is entered, the batch has 79 slabs");
  slabs.push(slab(67, "reg", "D-1506", 9_999)); // entered days later
  const after = seq(slabs);
  assert.equal(after.get("s66"), 66);
  assert.equal(after.get("s67"), 67);
  assert.equal(after.get("s68"), 68);
  assert.equal(after.get("s80"), 80);
});

test("Slab Records lists batch by batch, each in S.No. order — a late entry is not at the top", () => {
  const rows = [
    { id: "late67", group: "batch|X", seqNo: 67, readsOn: "2026-11-20", createdAtMs: 9_999 },
    { id: "x66", group: "batch|X", seqNo: 66, readsOn: "2026-11-20", createdAtMs: 66 },
    { id: "x68", group: "batch|X", seqNo: 68, readsOn: "2026-11-20", createdAtMs: 68 },
    { id: "y1", group: "batch|Y", seqNo: 1, readsOn: "2026-11-25", createdAtMs: 500 },
    { id: "y2", group: "batch|Y", seqNo: 2, readsOn: "2026-11-25", createdAtMs: 501 },
    { id: "none", group: null, seqNo: null, readsOn: "2026-11-22", createdAtMs: 300 },
  ];
  assert.deepEqual(registerOrder(rows).map((r) => r.id), ["y1", "y2", "none", "x66", "late67", "x68"],
    "newest batch first; inside a batch S.No. ascending; the old batch does not jump up for its late slab");
});

/* ── The S.No. offered ──────────────────────────────────────────────────── */

test("Trial Slab Entry offers the slab's place in its batch; Slab Entry moves past trial slabs only", () => {
  assert.equal(nextInBatch(36), 37, "Scenario A on the trial page");
  assert.equal(nextInBatch(50), 51, "Scenario B");
  assert.equal(nextInBatch(0), 1, "a trial batch of its own starts at 1");
  const regular36 = Array.from({ length: 36 }, () => ({ isTrial: false }));
  assert.equal(regularNextSerial(37, regular36), 37, "no trial slab in the batch: exactly as before");
  assert.equal(regularNextSerial(37, [...regular36, { isTrial: true }]), 38, "Scenario A: carries on from 38");
  assert.equal(regularNextSerial(90, [...regular36, { isTrial: true }]), 90, "never below its own rule");
});

/* ── Whole-batch S.No. read from the database ───────────────────────────── */

function standIn(setups: { id: string; batchNo: string | null; isTrial: boolean }[], slabs: { id: string; slabNumber: string; batchRecipeId: string; at: number }[]): SequenceDb {
  return {
    roboBatchRecipe: {
      findMany: async () => setups.filter((s) => s.batchNo !== null).map(({ id, batchNo }) => ({ id, batchNo })),
    },
    roboProductionRecord: {
      findMany: async (args: { where: { batchRecipeId: { in: string[] } } }) =>
        slabs.filter((s) => args.where.batchRecipeId.in.includes(s.batchRecipeId)).map((s) => {
          const setup = setups.find((x) => x.id === s.batchRecipeId)!;
          return { id: s.id, slabNumber: s.slabNumber, createdAt: new Date(s.at), batchRecipeId: s.batchRecipeId, batchRecipe: { batchNo: setup.batchNo, isTrial: setup.isTrial } };
        }),
    },
  } as unknown as SequenceDb;
}

test("a date search showing only the trial slabs still numbers them in their whole batch (51–56)", async () => {
  const setups = [
    { id: "reg", batchNo: "D-1506", isTrial: false },
    { id: "t1", batchNo: "D-1506", isTrial: true },
    { id: "t2", batchNo: "d1506", isTrial: true },
    { id: "other", batchNo: "A-1506", isTrial: false },
  ];
  const slabs = [
    ...Array.from({ length: 50 }, (_, i) => ({ id: `r${i + 1}`, slabNumber: String(150601 + i), batchRecipeId: "reg", at: i })),
    ...Array.from({ length: 3 }, (_, i) => ({ id: `a${i + 1}`, slabNumber: String(140001 + i), batchRecipeId: "other", at: 900 + i })),
    ...Array.from({ length: 3 }, (_, i) => ({ id: `t${i + 1}`, slabNumber: String(150651 + i), batchRecipeId: "t1", at: 100 + i })),
    ...Array.from({ length: 3 }, (_, i) => ({ id: `t${i + 4}`, slabNumber: String(150654 + i), batchRecipeId: "t2", at: 200 + i })),
  ];
  const shown = ["t1", "t2", "t3", "t4", "t5", "t6"].map((id) => {
    const s = slabs.find((x) => x.id === id)!;
    return { id, batchRecipeId: s.batchRecipeId, batchRecipe: { batchNo: setups.find((x) => x.id === s.batchRecipeId)!.batchNo } };
  });
  const map = await registerSequenceById(standIn(setups, slabs), shown);
  assert.deepEqual(shown.map((s) => map.get(s.id)), [51, 52, 53, 54, 55, 56]);
  const a = await registerSequenceById(standIn(setups, slabs), [{ id: "a1", batchRecipeId: "other", batchRecipe: { batchNo: "A-1506" } }]);
  assert.equal(a.get("a1"), 1, "A-1506 is its own batch");
});

/* ── The Excel download ─────────────────────────────────────────────────── */

const rec = (slabNumber: string, batchNo: string, batchSeqNo: number | null, isTrial = false): ExportRecord => ({
  serialNumber: null, productionDate: "2026-11-30", designName: "D", thickness: null, batchNo, slabNumber,
  productionShift: "A", roymixBodyWeight: null, roymixCycleTime: null, inTime: null, outTime: null, remarks: "-",
  createdAtMs: Number(slabNumber), isTrial, batchSeqNo,
});

test("the download prints each slab's S.No. in its whole batch, in register order", () => {
  const day = [rec("150653", "D-1506", 53, true), rec("150651", "D-1506", 51, true), rec("150652", "D-1506", 52, true)];
  assert.deepEqual(assembleContinuous(day).slice(0, 3).map((r) => [r["S.No."], r["Slab No."], r["Batch No."]]), [
    [51, "150651", "D-1506 (Trial Slab)"], [52, "150652", "D-1506 (Trial Slab)"], [53, "150653", "D-1506 (Trial Slab)"],
  ]);
  const grouped = assembleByBatch(day).filter((r) => typeof r["S.No."] === "number").map((r) => r["S.No."]);
  assert.deepEqual(grouped, [51, 52, 53]);
  // Without it (a slab with no batch number), the sheet numbers its rows 1…N as before.
  assert.deepEqual(assembleContinuous([rec("9", "", null), rec("8", "", null)]).slice(0, 2).map((r) => r["S.No."]), [1, 2]);
});

/* ── The trial batch ────────────────────────────────────────────────────── */

test("the running trial setup is the newest open one; none once the batch is closed", () => {
  assert.equal(runningTrialSetup([]), null);
  assert.equal(runningTrialSetup([{ id: "a" }, { id: "b" }])?.id, "b");
  assert.equal(runningTrialSetup([{ id: "a" }, { id: "b", closedAt: "2026-11-30T10:00:00Z" }])?.id, "a");
  assert.equal(runningTrialSetup([{ id: "a", closedAt: new Date() }]), null);
});

test("Copy from previous record is offered only for a new setup inside an open trial batch", () => {
  assert.equal(canCopyFromPrevious({ id: "running" }, false), true);
  assert.equal(canCopyFromPrevious(null, false), false, "after Close Batch, a new setup starts blank");
  assert.equal(canCopyFromPrevious({ id: "running" }, true), false, "not while correcting a setup");
});

/* ── Wiring ─────────────────────────────────────────────────────────────── */

test("the schema change is additive, and CR-003's finished trial setups are closed by it", () => {
  const sql = src("prisma/migrations/0003_trial_batch_close/migration.sql");
  assert.match(sql, /ALTER TABLE "RoboBatchRecipe" ADD COLUMN\s+"closedAt" TIMESTAMP\(3\);/);
  assert.match(sql, /WHERE b\."isTrial" = true\s+AND EXISTS \(SELECT 1 FROM "RoboProductionRecord" r WHERE r\."batchRecipeId" = b\."id"\);/);
  assert.doesNotMatch(sql, /DROP |ALTER COLUMN|DELETE /);
  assert.match(src("prisma/schema.prisma"), /\n  closedAt          DateTime\?\n\}/);
});

test("the trial routes: open setups are the batch, Close Batch closes them, Copy reads the running one", () => {
  assert.match(src("src/app/api/robo/trial/active/route.ts"), /where: \{ shiftId: shift\.id, isTrial: true, closedAt: null \}/);
  const close = src("src/app/api/robo/trial/close/route.ts");
  assert.match(close, /const refused = await roboGate\(\);/);
  assert.match(close, /updateMany\(\{\s*where: \{ isTrial: true, closedAt: null \},\s*data: \{ closedAt: new Date\(\) \},/);
  assert.match(src("src/app/api/robo/trial/setups/latest/route.ts"), /where: \{ shiftId: shift\.id, isTrial: true, closedAt: null \},\s*orderBy: \{ createdAt: "desc" \}/);
  const post = src("src/app/api/robo/production/route.ts");
  assert.doesNotMatch(post, /TrialSetupUsedError/, "a trial setup takes more than one slab");
  assert.match(post, /This trial batch has been closed\./);
});

test("Trial Slab Entry has Edit setup, Close Batch and New trial setup, and copies only on request", () => {
  const form = src("src/components/robo/trial/TrialEntryForm.tsx");
  assert.match(form, /onClick=\{startEditBatch\}>Edit setup<\/button>/);
  assert.match(form, /onClick=\{closeBatch\} disabled=\{closingBatch\}/);
  assert.match(form, /onClick=\{startNewBatch\}>New trial setup<\/button>/);
  assert.match(form, /fetch\("\/api\/robo\/trial\/close", \{ method: "POST" \}\)/);
  assert.match(form, /canCopyFromPrevious\(runningBatch, Boolean\(editingBatchId\)\)/);
  assert.match(form, /const latestBatch = runningTrialSetup\(shift\?\.batchRecipes \?\? \[\]\);/);
  assert.match(form, /`&setupId=\$\{encodeURIComponent\(runningBatch\.id\)\}`/);
  assert.doesNotMatch(form, /setBatchClosed|seedBlankBatch\(\);\n\s+setBatchOpen\(true\);\n\s+\}\n\s+say\(wasEdit/, "no fresh setup forced after every slab");
  assert.match(form, /onlySlabId: setupEdit!\.slabId/);
  assert.match(src("src/app/robo/slabs/[id]/edit/page.tsx"), /slabId: id,\s*\n\s*slabNumber: record\.slabNumber,/);
});

test("editing one trial slab never rewrites the setup other trial slabs keep", () => {
  const patch = src("src/app/api/robo/trial/setups/[id]/route.ts");
  assert.match(patch, /if \(others > 0\) ownSetupFor = onlySlabId;/);
  assert.match(patch, /await tx\.roboProductionRecord\.update\(\{ where: \{ id: ownSetupFor \}, data: \{ batchRecipeId: recipe\.id \} \}\);/);
  const slabPatch = src("src/app/api/robo/production/[id]/route.ts");
  assert.match(slabPatch, /if \(moveIds\.length >= trialSlabs\.length\) \{/);
  assert.match(slabPatch, /const copyId = await cloneTrialSetup\(tx, currentRecipe\.id, fields\);/);
  const q = /const trialSlabs = await tx\.roboProductionRecord\.findMany\(\{([\s\S]*?)\n\s*\}\);/.exec(slabPatch)?.[1] ?? "";
  assert.match(q, /slabNumber: true/);
  assert.match(q, /createdAt: true/);
  assert.doesNotMatch(q, /orderBy/, "the run is ordered by forwardRunIds (slab number), not the query");
});

test("Slab Records, Complete Details, the download and next-number all use the one sequence", () => {
  const list = src("src/app/api/robo/production/route.ts");
  assert.match(list, /const seqById = await registerSequenceById\(prisma, data\);/);
  assert.match(list, /const withSeq = registerOrder\(data\.map/);
  assert.match(src("src/app/robo/slabs/[id]/page.tsx"), /await registerSequenceById\(prisma, \[record\]\)/);
  const exp = src("src/app/api/robo/exports/production/route.ts");
  assert.match(exp, /batchSeqNo:\s+canonBatchNo\(r\.batchRecipe\?\.batchNo\) \? seqById\.get\(r\.id\) \?\? null : null,/);
  const next = src("src/app/api/robo/production/next-number/route.ts");
  assert.match(next, /if \(setup\) serialNumber = nextInBatch\(\(await slabsInBatchOf\(prisma, setup\)\)\.length\);/);
  assert.match(next, /serialNumber = regularNextSerial\(serialNumber, await slabsInBatchOf\(prisma, running\)\);/);
});
