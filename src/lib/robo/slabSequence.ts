/**
 * The S.No. shown for a slab — computed, not trusted.
 *
 * Pure and alias-free so `node --test` can reach it, the same split
 * productionDate.ts / slabSearch.ts use.
 *
 * ── WHY THIS EXISTS ────────────────────────────────────────────────────────
 * S.No. is the slab's position in its batch — 1, 2, 3, … up to the batch's slab
 * count. It was read straight off the stored `serialNumber`, the number the
 * operator typed on the tablet (or the old paper register's own column, on an
 * import). That column is not reliable: on old runs the numbers were mistyped —
 * a batch would go 1…36 and then start again at 24 — so the sheet showed
 * duplicates and appeared to stop short of the real slab count (a 92-slab batch
 * ending at S.No. 36). The Batch Numbers were mistyped alongside them, so the
 * S.No. cannot be repaired from the S.No.
 *
 * So S.No. is no longer stored-and-trusted; it is DERIVED from the one ordering
 * in the register that is authoritative: the physical SLAB NUMBER. Slabs are
 * numbered by the plant as they are produced (…148774, 148775, 148776…), so
 * within a batch, ascending slab number IS the production sequence. Rank the
 * batch's slabs by it and the S.No. is 1…N by construction — correct for the old
 * mistyped runs and for every run from here on, with no column to keep in step.
 *
 * `serialNumber` is left in the database untouched; it is simply no longer what
 * anyone is shown. Nothing here reads or writes it.
 *
 * ── ONE SEQUENCE PER BATCH NUMBER, REGULAR AND TRIAL TOGETHER (CR-005) ──────
 * A batch is its batch NUMBER, however many setups carry it: a run split across
 * shifts, and every trial setup of that batch. Slab Records numbered regular
 * slabs per setup and trial slabs among trial slabs only, so a trial slab made
 * as the 37th slab of D-1506 read "1", and six trial slabs made after the
 * batch's 50 regular ones read 1–6. Now every slab of the batch is ranked
 * together by slab number (registerGroupKey): the 37th reads 37, the six read
 * 51–56, and a missing slab entered days later drops into its place. Slab
 * Records, Complete Details, the next S.No. offered and the Excel download all
 * use this one rule. A setup with no batch number is a group of its own.
 */
import { canonBatchNo } from "./batchNo.ts";

/**
 * CR-005: the sequence a slab is numbered in — its batch number (canonical, so
 * "D-1506" and "d1506" are one), regular and trial slabs together; a slab whose
 * setup has no batch number is numbered within its setup; null for a slab with
 * no setup (it has no in-batch position).
 */
export function registerGroupKey(batchRecipeId: string | null | undefined, batchNo: string | null | undefined): string | null {
  const canon = canonBatchNo(batchNo);
  if (canon) return `batch|${canon}`;
  return batchRecipeId ? `setup|${batchRecipeId}` : null;
}

/** A shown slab, as the register order needs it. */
export interface RegisterRow {
  id: string;
  group: string | null;
  seqNo: number | null;
  /** The production date it reads (productionDateOf), yyyy-mm-dd. */
  readsOn: string;
  createdAtMs: number;
}

/**
 * CR-005: the order Slab Records lists slabs in — batch by batch, each batch in
 * its register sequence (S.No. 1, 2, 3 …). It listed them newest-entered first,
 * so a slab entered late (the missing S.No. 67 of a batch, typed in days after)
 * sat at the top of the list instead of after S.No. 66.
 *
 * Batches come newest first, by the latest production date among their shown
 * slabs (then the latest entry), so the batch being made is at the top and an
 * old batch does not jump up because a missing slab was added to it. Inside a
 * batch: S.No. ascending. A slab with no S.No. (no setup) comes after the
 * numbered ones of its date, newest entered first.
 *
 * CR-008 (2 Dec 2026): `latestFirst` is for the unfiltered "Latest 25 records"
 * view — the same batches in the same order, but each batch S.No. DESCENDING,
 * so the newest slab is at the top (112, 111, 110 … 88). A search (batch,
 * date, slab number…) keeps the register sequence, ascending (1, 2, 3 … 112).
 * Only the order of the rows changes; their S.No. is the same either way.
 */
export function registerOrder<T extends RegisterRow>(rows: readonly T[], opts: { latestFirst?: boolean } = {}): T[] {
  const dir = opts.latestFirst ? -1 : 1;
  const groupOf = (r: T) => r.group ?? `alone|${r.id}`;
  const rank = new Map<string, { date: string; at: number }>();
  for (const r of rows) {
    const g = groupOf(r);
    const cur = rank.get(g);
    if (!cur || r.readsOn > cur.date || (r.readsOn === cur.date && r.createdAtMs > cur.at)) {
      rank.set(g, { date: r.readsOn, at: r.createdAtMs });
    }
  }
  return [...rows].sort((a, b) => {
    const ga = groupOf(a), gb = groupOf(b);
    if (ga !== gb) {
      const ra = rank.get(ga)!, rb = rank.get(gb)!;
      if (ra.date !== rb.date) return ra.date < rb.date ? 1 : -1;
      if (ra.at !== rb.at) return rb.at - ra.at;
      return ga < gb ? -1 : 1;
    }
    if (a.seqNo != null && b.seqNo != null) return dir * (a.seqNo - b.seqNo);
    if (a.seqNo != null) return -1;
    if (b.seqNo != null) return 1;
    return b.createdAtMs - a.createdAtMs;
  });
}

/** A slab reduced to what the ordering needs. `slabNumber` is the plant's
 *  physical number (usually all digits); `createdAtMs`/`id` only ever break a
 *  tie, so the order is deterministic when two slabs share a number or a slab
 *  number carries no digits. */
export interface SeqSlab {
  slabNumber: string | null | undefined;
  /** createdAt as epoch ms — entry order, the tiebreak when slab numbers tie. */
  createdAtMs?: number | null;
  /** A stable final tiebreak so equal rows never reorder between runs. */
  id?: string | null;
}

/**
 * The numeric value of a slab number's leading digits, for ordering.
 *
 * The register is almost all plain numbers, and those must sort as numbers, not
 * as text — "9" before "10", "148775" before "148776" — so a bare string sort
 * (where "10" precedes "9") is wrong. Leading digits are read as an integer;
 * leading zeros are part of the value, not the ordering ("00042" → 42). A number
 * that does not start with a digit (the odd "A-12", or a blank) has no numeric
 * position, so it sorts AFTER every real number and is ordered among its kind by
 * the createdAt/id tiebreaks — it never jumps to the front of a batch.
 */
export function slabNumberValue(slabNumber: string | null | undefined): number {
  const m = /^\s*(\d+)/.exec((slabNumber ?? "").trim());
  return m ? Number(m[1]) : Number.MAX_SAFE_INTEGER;
}

/**
 * Order two slabs by the authoritative sequence: physical slab number ascending,
 * then entry order, then id. Total and deterministic.
 */
export function compareSlabOrder(a: SeqSlab, b: SeqSlab): number {
  const va = slabNumberValue(a.slabNumber);
  const vb = slabNumberValue(b.slabNumber);
  if (va !== vb) return va - vb;
  // Same numeric value (e.g. two non-numeric, or a genuine duplicate) — fall to
  // entry order, then the slab-number text, then id, so the result is stable.
  const ca = a.createdAtMs ?? 0;
  const cb = b.createdAtMs ?? 0;
  if (ca !== cb) return ca - cb;
  const sa = (a.slabNumber ?? "").trim();
  const sb = (b.slabNumber ?? "").trim();
  if (sa !== sb) return sa < sb ? -1 : 1;
  return (a.id ?? "").localeCompare(b.id ?? "");
}

/**
 * A batch's slabs in authoritative order, each paired with its S.No. (1…N).
 * The input is one batch's slabs; the caller groups by batch first.
 */
export function sequencedByBatch<T extends SeqSlab>(slabs: readonly T[]): { slab: T; seqNo: number }[] {
  return [...slabs].sort(compareSlabOrder).map((slab, i) => ({ slab, seqNo: i + 1 }));
}

/**
 * S.No. for every slab across several batches, keyed by id.
 *
 * Slabs are grouped by `batchKey` (the batch they belong to — normally the
 * batch-recipe id), each group is ranked on its own, and the result maps a
 * slab's id to its 1…N position in its batch. A caller that only has part of a
 * batch loaded would get a partial ranking, so this is used where a WHOLE batch
 * is in hand (an export of one batch, a batch-filtered list); a single slab's
 * S.No. is found the same way, over its batch's slabs.
 */
export function sequenceNumbersById<T extends SeqSlab & { id: string }>(
  slabs: readonly T[],
  batchKey: (slab: T) => string,
): Map<string, number> {
  const groups = new Map<string, T[]>();
  for (const s of slabs) {
    const k = batchKey(s);
    let g = groups.get(k);
    if (!g) { g = []; groups.set(k, g); }
    g.push(s);
  }
  const out = new Map<string, number>();
  for (const g of groups.values()) {
    for (const { slab, seqNo } of sequencedByBatch(g)) out.set(slab.id, seqNo);
  }
  return out;
}
