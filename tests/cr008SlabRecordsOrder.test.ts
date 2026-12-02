import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

import { registerOrder, type RegisterRow } from "../src/lib/robo/slabSequence.ts";

// CR-008 (2 Dec 2026): Slab Records lists the unfiltered "Latest 25 records"
// view latest first (S.No. 112, 111 … 88), and any search in the register
// sequence (S.No. 1, 2, 3 … 112). Display order only; S.No. is not changed.

const src = (p: string) => readFileSync(new URL(`../${p}`, import.meta.url), "utf8").replace(/\r\n/g, "\n");

const row = (id: string, group: string | null, seqNo: number | null, readsOn: string, createdAtMs: number): RegisterRow =>
  ({ id, group, seqNo, readsOn, createdAtMs });

/** D-1526: S.No. n entered at time n, all on 2 Dec. */
const batch = (from: number, to: number) => {
  const rows: RegisterRow[] = [];
  for (let n = from; n <= to; n++) rows.push(row(`s${n}`, "batch|D1526", n, "2026-12-02", n));
  return rows;
};
const seqs = (rows: RegisterRow[]) => rows.map((r) => r.seqNo);

test("Latest 25: S.No. 112 down to 88, newest first", () => {
  const latest25 = batch(88, 112);
  const shown = registerOrder(latest25, { latestFirst: true });
  assert.equal(shown.length, 25);
  assert.deepEqual(seqs(shown), Array.from({ length: 25 }, (_, i) => 112 - i));
});

test("a search (Batch No. 1526) lists the register sequence: 1, 2, 3 … 112", () => {
  const all = batch(1, 112).reverse(); // read from the database newest entered first
  assert.deepEqual(seqs(registerOrder(all)), Array.from({ length: 112 }, (_, i) => i + 1));
});

test("the default is still the register sequence (CR-005 callers unchanged)", () => {
  assert.deepEqual(seqs(registerOrder(batch(1, 5))), [1, 2, 3, 4, 5]);
  assert.deepEqual(seqs(registerOrder(batch(1, 5), {})), [1, 2, 3, 4, 5]);
});

test("Latest 25 across two batches: the newer batch on top, each latest first", () => {
  const rows = [
    ...batch(108, 112),
    row("t1", "batch|T7", 1, "2026-12-02", 200),
    row("t2", "batch|T7", 2, "2026-12-02", 201),
  ];
  assert.deepEqual(registerOrder(rows, { latestFirst: true }).map((r) => r.id), ["t2", "t1", "s112", "s111", "s110", "s109", "s108"]);
  // The same rows searched: same batch order, each ascending.
  assert.deepEqual(registerOrder(rows).map((r) => r.id), ["t1", "t2", "s108", "s109", "s110", "s111", "s112"]);
});

test("a missing slab entered late still sits in its place, either way round", () => {
  // S.No. 100 was entered last; it is not pulled to the top of the latest view.
  const rows = batch(95, 105).map((r) => (r.seqNo === 100 ? { ...r, createdAtMs: 999 } : r));
  assert.deepEqual(seqs(registerOrder(rows, { latestFirst: true })), [105, 104, 103, 102, 101, 100, 99, 98, 97, 96, 95]);
  assert.deepEqual(seqs(registerOrder(rows)), [95, 96, 97, 98, 99, 100, 101, 102, 103, 104, 105]);
});

test("the order never changes a row's S.No.", () => {
  const rows = batch(88, 112);
  const before = new Map(rows.map((r) => [r.id, r.seqNo]));
  for (const r of registerOrder(rows, { latestFirst: true })) assert.equal(r.seqNo, before.get(r.id));
});

test("the route picks latest-first only when nothing is filtered", () => {
  const s = src("src/app/api/robo/production/route.ts");
  assert.ok(s.includes("{ latestFirst: !hasFilters }"));
  // The rows read are unchanged: the latest 25 by entry time when unfiltered.
  assert.ok(s.includes(`orderBy: { createdAt: "desc" },\n    take,`));
});
