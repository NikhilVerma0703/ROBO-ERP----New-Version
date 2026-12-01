import type { Prisma } from "@prisma/client";
import { canonBatchNo } from "./batchNo.ts";
import { registerGroupKey, sequenceNumbersById } from "./slabSequence.ts";

/**
 * CR-005 (30 Nov 2026): the S.No. of shown slabs, read from their WHOLE batch —
 * the database half of slabSequence.ts's registerGroupKey, shared by Slab
 * Records, Complete Details, the Excel download and the next S.No. offered, so
 * the four can never disagree.
 *
 * A slab's S.No. is its 1…N position by slab number among every slab of its
 * batch number, regular and trial alike, on whichever setup or shift they sit.
 * It must not depend on the filter: a date search that returns one day of a
 * batch still shows that day's slabs at their places in the whole batch. So the
 * batches present are read in full and ranked, and each shown slab looked up.
 *
 * Only reads, and only through the two tables it names, so `node --test` can
 * drive it with a stand-in.
 */
export type SequenceDb = Pick<Prisma.TransactionClient, "roboBatchRecipe" | "roboProductionRecord">;

/** A shown slab, as much as the lookup needs. */
export interface SequencedSlab {
  id: string;
  batchRecipeId: string | null;
  batchRecipe?: { batchNo: string | null } | null;
}

/** The setups whose slabs share a sequence with these: every setup of each batch number, and each no-batch setup itself. */
async function setupsInGroups(db: SequenceDb, slabs: readonly SequencedSlab[]): Promise<string[]> {
  const canons = new Set<string>();
  const loneSetups = new Set<string>();
  for (const s of slabs) {
    const canon = canonBatchNo(s.batchRecipe?.batchNo);
    if (canon) canons.add(canon);
    else if (s.batchRecipeId) loneSetups.add(s.batchRecipeId);
  }
  const ids = new Set(loneSetups);
  if (canons.size > 0) {
    // Batch numbers are matched in memory (canonical form), as the batch filter does.
    const setups = await db.roboBatchRecipe.findMany({ where: { batchNo: { not: null } }, select: { id: true, batchNo: true } });
    for (const r of setups) if (canons.has(canonBatchNo(r.batchNo))) ids.add(r.id);
  }
  return [...ids];
}

/** Every slab of the given slabs' batches, ready to rank. */
export async function batchMates(db: SequenceDb, slabs: readonly SequencedSlab[]) {
  const ids = await setupsInGroups(db, slabs);
  if (ids.length === 0) return [];
  const mates = await db.roboProductionRecord.findMany({
    where: { batchRecipeId: { in: ids } },
    select: { id: true, slabNumber: true, createdAt: true, batchRecipeId: true, batchRecipe: { select: { batchNo: true, isTrial: true } } },
  });
  return mates.map((m) => ({
    id: m.id,
    slabNumber: m.slabNumber,
    createdAtMs: m.createdAt.getTime(),
    isTrial: Boolean(m.batchRecipe?.isTrial),
    group: registerGroupKey(m.batchRecipeId, m.batchRecipe?.batchNo),
  }));
}

/** S.No. by slab id for the given slabs (absent for a slab with no setup). */
export async function registerSequenceById(db: SequenceDb, slabs: readonly SequencedSlab[]): Promise<Map<string, number>> {
  const mates = await batchMates(db, slabs);
  return sequenceNumbersById(
    mates.filter((m): m is typeof m & { group: string } => m.group !== null),
    (m) => m.group,
  );
}

/** The slabs the batch of this setup already holds — its number's whole sequence, regular and trial. */
export async function slabsInBatchOf(db: SequenceDb, setup: { id: string; batchNo: string | null }) {
  return batchMates(db, [{ id: "", batchRecipeId: setup.id, batchRecipe: { batchNo: setup.batchNo } }]);
}

/**
 * CR-005: the S.No. to offer for the next slab of a batch — the place it takes
 * in the batch's sequence, i.e. the slabs the batch already holds plus one.
 * Trial Slab Entry offers this for its running setup (the 37th slab of D-1506
 * reads 37 there, as in Slab Records; a trial batch of its own starts at 1).
 */
export function nextInBatch(slabsHeld: number): number {
  return slabsHeld + 1;
}

/**
 * CR-005: the regular Slab Entry's suggestion, moved past the trial slabs of its
 * batch. Its own rule (the last S.No. entered, plus one) knows nothing of a trial
 * slab saved from the other page, so after regular 1–36 and trial 37 it offered
 * 37 again. When the running batch holds trial slabs, the offer is at least the
 * batch's next place; otherwise it is exactly what it was.
 */
export function regularNextSerial(fromLastEntered: number, batch: readonly { isTrial: boolean }[]): number {
  if (!batch.some((s) => s.isTrial)) return fromLastEntered;
  return Math.max(fromLastEntered, nextInBatch(batch.length));
}
