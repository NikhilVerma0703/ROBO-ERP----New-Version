import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

import { formatSlabRemarks } from "../src/lib/robo/utils.ts";
import { delayCodeLookup, machineLookup, parseRemarkDelay, splitRemarkDelays } from "../src/lib/robo/remarkDelays.ts";
import { joinsEarlierRun, slabOwnValues } from "../src/lib/robo/registerImport.ts";
import { uncodedDelayMessage, uncodedDelayRow } from "../src/lib/robo/delayReconcile.ts";
import { ownProductionDate, productionDateOf, slabDateToRelease } from "../src/lib/robo/productionDate.ts";
import { isReparent, joinTargetId, sameBatchIdentity } from "../src/lib/robo/batchSplit.ts";
import { entriesNewToSetup, keepsDesign } from "../src/lib/robo/setupMasters.ts";

// CR-004 (30 Nov 2026): the data issues found in the analysis of 30 Nov —
// import round trip (per-slab date, thickness, delays, past-midnight setups),
// a cleared delay code deleting the delay, a refused edit blanking the slab
// number, new slabs pinning a copy of the setup's date, batch split matching,
// and the program delete guard / deleted master names coming back.

const src = (p: string) => readFileSync(new URL(`../${p}`, import.meta.url), "utf8").replace(/\r\n/g, "\n");

const CODES = delayCodeLookup([
  { id: "c1", code: "C1" }, { id: "l3", code: "L3" }, { id: "rm10", code: "RM10" },
]);
const MACHINES = machineLookup([{ name: "Roycut-1" }, { name: "Roymix" }, { name: "Roycut-2" }, { name: "Roycut-3" }]);

/* ── 1. Delays read back from Remarks ───────────────────────────────────── */

test("a download's Remarks cell round-trips: delays back as delays, the note back as the note", () => {
  const delays = [
    { durationMinutes: 5, startTime: "10:00", endTime: "10:05", remarks: "bowl wiped", machineName: "Roycut-1", delayCode: { code: "C1", description: "x" } },
    { durationMinutes: 12, startTime: null, endTime: null, remarks: null, machineName: null, delayCode: { code: "L3", description: "y" } },
    { durationMinutes: 7, startTime: "23:58", endTime: "00:05", remarks: null, machineName: "Roycut-1, Roymix", delayCode: { code: "RM10", description: "z" } },
  ];
  const cell = formatSlabRemarks("second body poured late", delays);
  assert.equal(cell, "C1 Robo1 5m [10:00-10:05] - bowl wiped · L3 12m · RM10 Robo1 + Robo2 7m [23:58-00:05] · second body poured late");

  const back = splitRemarkDelays(cell, CODES, MACHINES);
  assert.equal(back.remarks, "second body poured late");
  assert.deepEqual(back.delays.map((d) => [d.delayCodeId, d.machineName, d.durationMinutes, d.startTime, d.endTime, d.remarks]), [
    ["c1", "Roycut-1", 5, "10:00", "10:05", "bowl wiped"],
    ["l3", null, 12, null, null, null],
    ["rm10", "Roycut-1, Roymix", 7, "23:58", "00:05", null],
  ]);
  // And formatted again it is the same cell.
  const again = formatSlabRemarks(back.remarks, back.delays.map((d) => ({ ...d, delayCode: { code: d.code, description: "" } })));
  assert.equal(again, cell);
});

test("only delays go: a cell of delays alone has no note, a plain note stays whole", () => {
  assert.deepEqual(splitRemarkDelays("L3 12m", CODES, MACHINES).remarks, null);
  assert.equal(splitRemarkDelays("L3 12m", CODES, MACHINES).delays.length, 1);
  const plain = splitRemarkDelays("crack on the left edge · re-polished", CODES, MACHINES);
  assert.equal(plain.delays.length, 0);
  assert.equal(plain.remarks, "crack on the left edge · re-polished");
  assert.deepEqual(splitRemarkDelays("-", CODES, MACHINES), { delays: [], remarks: null });
  assert.deepEqual(splitRemarkDelays(null, CODES, MACHINES), { delays: [], remarks: null });
});

test("nothing is guessed: an unknown code or machine keeps the text in the note", () => {
  assert.equal(parseRemarkDelay("X9 5m", CODES, MACHINES), null, "not a delay code");
  assert.equal(parseRemarkDelay("C1 Robo9 5m", CODES, MACHINES), null, "not a Robo");
  assert.equal(parseRemarkDelay("Shift change 5m late", CODES, MACHINES), null);
  const mixed = splitRemarkDelays("C1 5m · X9 5m · note", CODES, MACHINES);
  assert.equal(mixed.delays.length, 1);
  assert.equal(mixed.remarks, "X9 5m · note", "everything from the first non-delay part is the note");
  // Case is folded on the code and the machine, the stored spelling kept.
  const d = parseRemarkDelay("c1 robo1 5m", CODES, MACHINES);
  assert.equal(d?.code, "C1");
  assert.equal(d?.machineName, "Roycut-1");
  // A stored-shaped machine name is read too.
  assert.equal(parseRemarkDelay("C1 Roycut-2 3m", CODES, MACHINES)?.machineName, "Roycut-2");
});

/* ── 1. Per-slab date and thickness on import ───────────────────────────── */

test("an imported slab stores its own date and thickness only where they differ from its setup's", () => {
  const setup = { date: "2026-09-01", thickness: 2 };
  assert.deepEqual(slabOwnValues({ date: "2026-09-01", thickness: 2 }, setup, "2026-09-01"), { productionDate: null, thickness: null });
  assert.deepEqual(slabOwnValues({ date: "2026-09-02", thickness: 2 }, setup, "2026-09-02"), { productionDate: "2026-09-02", thickness: null }, "past midnight");
  assert.deepEqual(slabOwnValues({ date: "2026-09-01", thickness: 3 }, setup, "2026-09-01"), { productionDate: null, thickness: 3 }, "thickness changed mid-run");
  assert.deepEqual(slabOwnValues({ date: "2026-09-01", thickness: null }, setup, "2026-09-01"), { productionDate: null, thickness: null });
  // No setup: the date is the shift's, the thickness has nowhere else to live.
  assert.deepEqual(slabOwnValues({ date: "2026-09-01", thickness: 2 }, undefined, "2026-09-01"), { productionDate: null, thickness: 2 });
});

test("a later-day slab of a batch joins the batch's setup unless the setup sheet lists that day", () => {
  const run = { date: "2026-09-01" };
  assert.equal(joinsEarlierRun(run, "2026-09-02", 0), true, "past midnight, no setup rows for the 2nd");
  assert.equal(joinsEarlierRun(run, "2026-09-02", 4), false, "the sheet has a setup of its own for the 2nd");
  assert.equal(joinsEarlierRun(run, "2026-09-01", 0), false, "same day: the shift's own setups decide, as before");
  assert.equal(joinsEarlierRun(undefined, "2026-09-02", 0), false);
});

test("the import route writes the slab's own values, its delays, and joins the earlier run", () => {
  const route = src("src/app/api/robo/imports/route.ts");
  assert.match(route, /const own = slabOwnValues\(row, batchRecipeId \? setupFacts\.get\(batchRecipeId\) : undefined, date\);/);
  assert.match(route, /productionDate:\s+own\.productionDate,\s*thickness:\s+own\.thickness,/);
  assert.match(route, /remarks:\s+remark\.remarks,/);
  assert.match(route, /await tx\.roboDelayLog\.createMany\(\{ data: delayData \}\);/);
  assert.match(route, /if \(run && joinsEarlierRun\(run, row\.date, sheetRows\)\) recipeId = run\.id;/);
  const preview = src("src/app/api/robo/imports/preview/route.ts");
  assert.match(preview, /splitRemarkDelays\(r\.remarks, codeOf, machineOf\)\.delays\.length/);
});

/* ── 2. A cleared delay code no longer deletes the delay ────────────────── */

const row = (o: Partial<{ id: string; delayCodeId: string; startTime: string; endTime: string; remarks: string; machineNames: string[] }>) =>
  ({ delayCodeId: "", startTime: "", endTime: "", remarks: "", machineNames: [], ...o });

test("a row with something in it but no code is refused; the empty new row is not", () => {
  assert.equal(uncodedDelayRow([row({})]), null, "the blank row the form keeps at the bottom");
  assert.equal(uncodedDelayRow([row({ delayCodeId: "c1", startTime: "10:00" }), row({})]), null);
  const saved = row({ id: "d1", startTime: "10:00", endTime: "10:05" });
  assert.equal(uncodedDelayRow([saved, row({})]), saved, "an existing delay whose code was cleared");
  assert.equal(uncodedDelayRow([row({ id: "d2" })])?.id, "d2", "even when everything on it was cleared");
  assert.ok(uncodedDelayRow([row({ remarks: "belt" })]), "a half-filled new row");
  assert.equal(uncodedDelayMessage(saved), "A delay (10:00–10:05) has no delay code. Pick its code, or remove it with ✕ Remove.");
  assert.equal(uncodedDelayMessage(row({})), "A delay has no delay code. Pick its code, or remove it with ✕ Remove.");
});

test("both entry forms refuse such a row, keep a refused correction's number, and can remove any saved delay", () => {
  for (const file of ["src/components/robo/RoboEntryForm.tsx", "src/components/robo/trial/TrialEntryForm.tsx"]) {
    const form = src(file);
    assert.match(form, /const uncoded = uncodedDelayRow\(delayRows\);\n\s+if \(uncoded\) \{ setSlabError\(uncodedDelayMessage\(uncoded\)\); setSlabSaving\(false\); return; \}/, file);
    // CR-006: the refused number also leaves the kept draft (keepDraft line).
    assert.match(form, /if \(!editingId\) \{\n\s+setSlab\(\(p\) => \(\{ \.\.\.p, slabNumber: "" \}\)\);\n\s+keepDraft\(\{ slabNumber: null \}, true\);[^\n]*\n\s+setRegisterVersion\(\(v\) => v \+ 1\);\n\s+\}/, file);
    assert.match(form, /\{\(!rowIsBlank\(row\) \|\| row\.id\) && \(/, file);
  }
});

/* ── 3. New slabs follow their setup's date ─────────────────────────────── */

test("a new slab stores the date sent only where it differs from its setup's (else its shift's)", () => {
  assert.equal(ownProductionDate("2026-09-01", "2026-09-01", "2026-09-05"), null, "the setup's own date");
  assert.equal(ownProductionDate("2026-09-02", "2026-09-01", "2026-09-05"), "2026-09-02", "past midnight");
  assert.equal(ownProductionDate("2026-09-05", null, "2026-09-05"), null, "no setup date: the shift's");
  assert.equal(ownProductionDate("2026-09-05", "", "2026-09-05"), null);
  assert.equal(ownProductionDate(" ", "2026-09-01", "2026-09-05"), null);
  assert.equal(ownProductionDate(undefined, "2026-09-01", "2026-09-05"), null);
  // What it reads is unchanged either way.
  const setup = { productionDate: "2026-09-01" };
  assert.equal(productionDateOf({ productionDate: ownProductionDate("2026-09-01", "2026-09-01", "x"), batchRecipe: setup }), "2026-09-01");
  assert.equal(productionDateOf({ productionDate: ownProductionDate("2026-09-02", "2026-09-01", "x"), batchRecipe: setup }), "2026-09-02");
});

test("correcting a setup's date releases the slabs that stored the old one", () => {
  assert.equal(slabDateToRelease("2026-09-01", "2026-08-31"), "2026-09-01");
  assert.equal(slabDateToRelease("2026-09-01", "2026-09-01"), null, "unchanged");
  assert.equal(slabDateToRelease("", "2026-09-01"), null);
  const post = src("src/app/api/robo/production/route.ts");
  assert.match(post, /const ownDate = ownProductionDate\(body\.productionDate, trialSetup\?\.productionDate, slabShift\?\.date\);/);
  assert.match(post, /productionDate:\s+ownDate,/);
  for (const file of ["src/app/api/robo/batch-recipes/[id]/route.ts", "src/app/api/robo/trial/setups/[id]/route.ts"]) {
    assert.match(src(file), /updateMany\(\{ where: \{ batchRecipeId: id, productionDate: release \}, data: \{ productionDate: null \} \}\)/, file);
  }
});

/* ── 4. Batch split matches the batch however it is spelt ───────────────── */

test("retyping the batch's own number differently is not a split; a different prefix is", () => {
  const cur = { batchNo: "D-1404", designName: "Bellagio green", targetSlabs: 80 };
  assert.equal(sameBatchIdentity(cur, { ...cur, batchNo: "d1404" }), true);
  assert.equal(isReparent(cur, { ...cur, batchNo: "D 1404" }), false);
  assert.equal(isReparent(cur, { ...cur, batchNo: "A-1404" }), true);
  assert.equal(isReparent(cur, { ...cur, batchNo: "1405" }), true);
});

test("a split run joins the shift's setup of the same batch however it is spelt", () => {
  const candidates = [
    { id: "a", batchNo: "A-1404", designName: "Crystallo" },
    { id: "d", batchNo: "D-1404", designName: "Crystallo" },
  ];
  assert.equal(joinTargetId(candidates, { batchNo: "d1404", designName: "crystallo", targetSlabs: null }), "d");
  assert.equal(joinTargetId(candidates, { batchNo: "D-1405", designName: "Crystallo", targetSlabs: null }), null);
  const patch = src("src/app/api/robo/production/[id]/route.ts");
  assert.match(patch, /const existingId = joinTargetId\(candidates, target\);/);
  assert.match(patch, /if \(applyDesignForward && !newDesignName\) \{/);
});

/* ── 5. Master lists ───────────────────────────────────────────────────── */

test("a setup edit files only the names it introduces, and keeps an unchanged design's link", () => {
  const stored = [{ programName: "P-1", toolName: "BOAT 120", liquidName: "L-A", powderName: null }];
  const sent = [
    { machineId: "m1", programName: "P-1", toolName: "BOAT 120", liquidName: "L-B", powderName: "P-X" },
    { machineId: "m2", programName: "P-2", toolName: " BOAT 120 ", liquidName: "L-A" },
  ];
  assert.deepEqual(entriesNewToSetup(sent, stored), [
    { machineId: "m1", programName: undefined, toolName: undefined, liquidName: "L-B", powderName: "P-X" },
    { machineId: "m2", programName: "P-2", toolName: undefined, liquidName: undefined, powderName: undefined },
  ]);
  assert.equal(keepsDesign("Calacatta Gold", " calacatta gold "), true);
  assert.equal(keepsDesign("Calacatta Gold", "Banyan"), false);
  assert.equal(keepsDesign("", ""), false);
  for (const file of ["src/app/api/robo/batch-recipes/[id]/route.ts", "src/app/api/robo/trial/setups/[id]/route.ts"]) {
    assert.match(src(file), /await registerTypedMasters\(entriesNewToSetup\(entries, (before|current)\.entries\), designId\);/, file);
  }
});

test("a program named on a setup's machine rows cannot be deleted while slabs were made under it", () => {
  const route = src("src/app/api/robo/programs/[id]/route.ts");
  assert.match(route, /\{ entries: \{ some: \{ programName: \{ equals: program\.name\.trim\(\), mode: "insensitive" \} \} \} \}/);
  assert.match(route, /where: \{ batchRecipeId: \{ in: usedBy \} \}/);
});
