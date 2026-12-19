/**
 * Master Lists → Cleaning Inspection/Points (CR-012): the writes. The reads are
 * cleaningDb.masterPoints, which is also what the Cleaning page is drawn from.
 */
import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { isUniqueViolation } from "@/lib/robo/masterNames";
import { CleaningRefused, settleUnfinished } from "@/lib/robo/cleaningDb";
import { CLEANING_SECTIONS, cleanDesignName, designKeyOf, masterPointProblem } from "@/lib/robo/cleaning";

const GONE = "That cleaning point is no longer on the list. Reload the page.";

/** The name as stored, checked with its section. */
function checked(body: { name?: unknown; sectionKey?: unknown }): { name: string; sectionKey: string } {
  const name = cleanDesignName(body.name);
  const problem = masterPointProblem(body.sectionKey, name);
  if (problem) throw new CleaningRefused(problem);
  return { name, sectionKey: body.sectionKey as string };
}

const lastIn = async (tx: Prisma.TransactionClient, sectionKey: string) =>
  ((await tx.roboCleaningMasterPoint.aggregate({ where: { sectionKey }, _max: { position: true } }))._max.position ?? 0) + 1;

/** Runs a write; a name the section has already is refused with a sentence. */
async function unlessTaken<T>(p: { name: string; sectionKey: string }, work: (tx: Prisma.TransactionClient) => Promise<T>): Promise<T> {
  try {
    return await prisma.$transaction(work);
  } catch (e) {
    if (!isUniqueViolation(e)) throw e;
    throw new CleaningRefused(`"${p.name}" is already in ${CLEANING_SECTIONS.find((s) => s.key === p.sectionKey)!.name}.`, 409);
  }
}

/** Adds a point at the end of its section. */
export async function addMasterPoint(body: { name?: unknown; sectionKey?: unknown }) {
  const p = checked(body);
  return unlessTaken(p, async (tx) => tx.roboCleaningMasterPoint.create({ data: { ...p, nameKey: designKeyOf(p.name), position: await lastIn(tx, p.sectionKey) } }));
}

/** Renames a point, moves it to the end of another section, or both. */
export async function editMasterPoint(id: string, body: { name?: unknown; sectionKey?: unknown }) {
  const p = checked(body);
  return unlessTaken(p, async (tx) => {
    const was = await tx.roboCleaningMasterPoint.findUnique({ where: { id } });
    if (!was) throw new CleaningRefused(GONE, 404);
    const position = was.sectionKey === p.sectionKey ? was.position : await lastIn(tx, p.sectionKey);
    return tx.roboCleaningMasterPoint.update({ where: { id }, data: { ...p, nameKey: designKeyOf(p.name), position } });
  });
}

/** Takes a point off the list. The records hold their own copy, so no recorded work goes with it. */
export async function deleteMasterPoint(id: string): Promise<void> {
  await prisma.$transaction(async (tx) => {
    if (!(await tx.roboCleaningMasterPoint.deleteMany({ where: { id } })).count) throw new CleaningRefused(GONE, 404);
    await settleUnfinished(tx);
  }, { timeout: 20_000 });
}
