import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

import {
  BLANK_DRAFT,
  isEntryPage,
  lastSlabDate,
  mergeDraft,
  parseDraftPatch,
  restoreDraft,
  type EntryDraft,
} from "../src/lib/robo/entryDraft.ts";

// CR-006 (2 Dec 2026): Slab Entry and Trial Slab Entry keep the Production Date,
// S.No. and Slab Number on the server (RoboEntryDraft), so a refresh, a reload,
// another tablet or signing in again comes back to the values last set.

const src = (p: string) => readFileSync(new URL(`../${p}`, import.meta.url), "utf8").replace(/\r\n/g, "\n");

const patch = (body: unknown) => {
  const r = parseDraftPatch(body);
  if (!r.ok) throw new Error(r.error);
  return r.patch;
};
/** The server's side of a sequence of writes, as the PUT route applies them. */
const apply = (...bodies: unknown[]) => bodies.reduce<EntryDraft | null>((d, b) => mergeDraft(d, patch(b)), null);

/* ── The scenario in the request ───────────────────────────────────────── */

test("a batch moved to 2 Dec after midnight opens on 2 Dec after a refresh", () => {
  const d = apply({ setupId: "b1", productionDate: "2026-12-02", productionDateManual: true });
  const kept = restoreDraft(d, "b1");
  assert.equal(kept.productionDate, "2026-12-02");
  assert.equal(kept.productionDateManual, true);
});

test("changed back to 1 Dec by mistake, then corrected to 2 Dec: the correction is what comes back", () => {
  const d = apply(
    { setupId: "b1", productionDate: "2026-12-02", productionDateManual: true },
    { setupId: "b1", productionDate: "2026-12-01", productionDateManual: true },
    { setupId: "b1", productionDate: "2026-12-02", productionDateManual: true },
  );
  assert.equal(restoreDraft(d, "b1").productionDate, "2026-12-02");
});

test("the day stays after slabs are saved on it, until someone changes it", () => {
  const d = apply(
    { setupId: "b1", productionDate: "2026-12-02", productionDateManual: true },
    // slab 81 saved on 2 Dec, then slab 82
    { setupId: "b1", productionDate: "2026-12-02", productionDateManual: false, serialNumber: null, slabNumber: null },
    { setupId: "b1", productionDate: "2026-12-02", productionDateManual: false, serialNumber: null, slabNumber: null },
  );
  const kept = restoreDraft(d, "b1");
  assert.equal(kept.productionDate, "2026-12-02");
  assert.equal(kept.productionDateManual, false, "a saved slab hands the next one back to the plant's day, as before");
});

test("a hand-typed S.No. and Slab Number come back until the slab is saved", () => {
  const typed = apply({ setupId: "b1", serialNumber: "90" }, { setupId: "b1", slabNumber: "150690" });
  assert.equal(restoreDraft(typed, "b1").serialNumber, "90");
  assert.equal(restoreDraft(typed, "b1").slabNumber, "150690");
  const saved = mergeDraft(typed, patch({ setupId: "b1", productionDate: "2026-12-01", productionDateManual: false, serialNumber: null, slabNumber: null }));
  assert.equal(restoreDraft(saved, "b1").serialNumber, null, "the next S.No. is suggested again");
  assert.equal(restoreDraft(saved, "b1").slabNumber, null);
});

test("a write changes only the fields it names", () => {
  const d = apply(
    { setupId: "b1", productionDate: "2026-12-02", productionDateManual: true },
    { setupId: "b1", serialNumber: "81" },
    { setupId: "b1", slabNumber: "150681" },
  );
  assert.deepEqual(d, { setupId: "b1", productionDate: "2026-12-02", productionDateManual: true, serialNumber: "81", slabNumber: "150681" });
});

/* ── A draft belongs to one running setup ──────────────────────────────── */

test("a new batch starts from its own setup's day: another setup's draft is not restored", () => {
  const d = apply({ setupId: "b1", productionDate: "2026-12-02", productionDateManual: true, serialNumber: "5" });
  assert.deepEqual(restoreDraft(d, "b2"), BLANK_DRAFT);
  assert.deepEqual(restoreDraft(d, null), BLANK_DRAFT, "no batch running");
  assert.deepEqual(restoreDraft(null, "b1"), BLANK_DRAFT, "nothing kept yet");
});

test("a write for another setup starts a fresh draft", () => {
  const d = apply(
    { setupId: "b1", productionDate: "2026-12-02", productionDateManual: true, serialNumber: "5", slabNumber: "150605" },
    { setupId: "b2", serialNumber: "1" },
  );
  assert.deepEqual(d, { setupId: "b2", productionDate: null, productionDateManual: false, serialNumber: "1", slabNumber: null });
});

/* ── What the server accepts ───────────────────────────────────────────── */

test("bad values are refused, blanks clear a field", () => {
  assert.equal(parseDraftPatch({ productionDate: "2026-12-02" }).ok, false, "setupId is required");
  assert.equal(parseDraftPatch({ setupId: "b1", productionDate: "02/12/2026" }).ok, false);
  assert.equal(parseDraftPatch({ setupId: "b1", productionDate: "2026-02-30" }).ok, false, "not a real day");
  assert.equal(parseDraftPatch({ setupId: "b1", serialNumber: "1a" }).ok, false);
  assert.equal(parseDraftPatch({ setupId: "b1", slabNumber: "x".repeat(41) }).ok, false);
  assert.equal(parseDraftPatch({ setupId: "b1", productionDateManual: "yes" }).ok, false);
  assert.deepEqual(patch({ setupId: "b1", serialNumber: "", slabNumber: "  " }), { setupId: "b1", serialNumber: null, slabNumber: null });
  assert.deepEqual(patch({ setupId: "b1", serialNumber: 12 }), { setupId: "b1", serialNumber: "12" });
  assert.deepEqual(patch({ setupId: "b1", slabNumber: " 140748-A " }), { setupId: "b1", slabNumber: "140748-A" });
  assert.equal(mergeDraft(null, patch({ setupId: "b1", productionDate: null, productionDateManual: true })).productionDateManual, false,
    "a cleared date is not 'set by hand'");
  assert.ok(isEntryPage("REGULAR") && isEntryPage("TRIAL") && !isEntryPage("regular") && !isEntryPage(null));
});

/* ── Both pages use it the same way ────────────────────────────────────── */

for (const [file, page] of [
  ["src/components/robo/RoboEntryForm.tsx", "REGULAR"],
  ["src/components/robo/trial/TrialEntryForm.tsx", "TRIAL"],
] as const) {
  test(`${page}: the form keeps and restores Production Date, S.No. and Slab Number`, () => {
    const s = src(file);
    assert.ok(s.includes(`useEntryDraft("${page}", !isPageEdit && !isSetupEdit)`), "on the entry page only, never the edit screens");
    assert.ok(s.includes("entryDraft.load(),"), "read before the page stops loading");
    assert.ok(s.includes("const kept = restoreDraft(entryDraft.draft.current, bid);"), "restored for the running setup");
    assert.ok(s.includes("const seed = kept.productionDate || lastSlabDate(shift?.productionRecords ?? [], bid) || latestBatch?.productionDate?.trim() || localDate();"),
      "the kept day wins; then the newest saved slab's day; only then the setup's own");
    assert.ok(s.includes("keepDraft({ productionDate: v || null, productionDateManual: true }, true);"), "a date picked is kept at once");
    assert.ok(s.includes("if (!editingId) keepDraft({ serialNumber: v.trim() || null });"), "a typed S.No. is kept");
    assert.ok(s.includes("if (!editingId) keepDraft({ slabNumber: v.trim() || null });"), "a typed Slab Number is kept");
    assert.ok(s.includes("if (!wasEdit) keepDraft({ productionDate: workingDate.current || null, productionDateManual: false, serialNumber: null, slabNumber: null }, true);"),
      "a saved slab keeps its day and clears the typed numbers");
    // The midnight behaviour itself is untouched: the working day still follows
    // the slab just saved, and a date picked for a new slab still moves it.
    assert.ok(s.includes("if (!wasEdit && slab.productionDate) workingDate.current = slab.productionDate;"));
    assert.ok(s.includes("if (!editingId) {\n                      workingDate.current = v;"));
  });
}

test("the route reads and writes one draft per page, merged by the shared rules", () => {
  const s = src("src/app/api/robo/entry-draft/route.ts");
  assert.ok(s.includes("await roboGate()"));
  assert.ok(s.includes("mergeDraft(draftView(existing), parsed.patch)"));
  assert.ok(s.includes("upsert({ where: { page }"));
  const migration = src("prisma/migrations/0004_entry_draft/migration.sql");
  assert.ok(migration.includes(`CREATE TABLE "RoboEntryDraft"`));
  assert.ok(!/DROP|ALTER TABLE "Robo(?!EntryDraft)/.test(migration), "additive only");
});

/* ── Follow-up: the day of the newest slab saved, when nothing is kept ───── */

test("the reported case: 2 slabs on 2 Dec, 1 on 3 Dec, refresh: 3 Dec, even with no draft", () => {
  const records = [
    // newest first, as /api/robo/shifts/active returns them
    { batchRecipeId: "b1", productionDate: "2026-12-03", createdAt: "2026-12-03T00:10:00Z" },
    { batchRecipeId: "b1", productionDate: "2026-12-02", createdAt: "2026-12-02T23:40:00Z" },
    { batchRecipeId: "b1", productionDate: "2026-12-02", createdAt: "2026-12-02T23:10:00Z" },
  ];
  assert.equal(lastSlabDate(records, "b1"), "2026-12-03");
  // In any order: the newest ENTERED slab decides, not the list position.
  assert.equal(lastSlabDate([...records].reverse(), "b1"), "2026-12-03");
  const seed = restoreDraft(null, "b1").productionDate || lastSlabDate(records, "b1") || "2026-12-02";
  assert.equal(seed, "2026-12-03", "not back to the setup's 2 Dec");
});

test("only the running setup's slabs count; a slab with no own date, or none at all, falls through", () => {
  const records = [
    { batchRecipeId: "other", productionDate: "2026-12-05", createdAt: "2026-12-05T08:00:00Z" },
    { batchRecipeId: "b1", productionDate: null, createdAt: "2026-12-03T08:00:00Z" },
    { batchRecipeId: "b1", productionDate: "2026-12-02", createdAt: "2026-12-02T08:00:00Z" },
  ];
  assert.equal(lastSlabDate(records, "b1"), null, "newest b1 slab reads its setup's day");
  assert.equal(lastSlabDate(records, "b2"), null, "a new batch with no slabs yet: its setup's day");
  assert.equal(lastSlabDate(records, null), null);
  assert.equal(lastSlabDate([{ batchRecipeId: "b1", productionDate: "junk", createdAt: "2026-12-02T08:00:00Z" }], "b1"), null);
});

test("a kept day still wins over the last slab's (changed by hand after it was saved)", () => {
  const d = apply({ setupId: "b1", productionDate: "2026-12-04", productionDateManual: true });
  const records = [{ batchRecipeId: "b1", productionDate: "2026-12-03", createdAt: "2026-12-03T00:10:00Z" }];
  assert.equal(restoreDraft(d, "b1").productionDate || lastSlabDate(records, "b1"), "2026-12-04");
});

test("a server that cannot keep the draft says so in the console, once", () => {
  const s = src("src/components/robo/useEntryDraft.ts");
  assert.ok(s.includes("if (!res.ok) warnUnavailable(res.status);"));
  assert.ok(s.includes("if (!res?.ok) warnUnavailable(res?.status ?? \"offline\");"));
});
