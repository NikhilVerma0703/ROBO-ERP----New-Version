import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { roboGate } from "@/lib/rbac";
import { TRIAL_SETUP_INCLUDE, trialSetupView } from "@/lib/robo/trialDb";

export const dynamic = "force-dynamic";

/**
 * GET /api/robo/trial/setups/latest — the setup "Copy from previous record"
 * copies from.
 *
 * CR-005: the RUNNING setup of the trial batch in progress — the newest open
 * trial setup of the running shift — with the number of its latest slab, when
 * it has one, so the page can say which. Null when no trial batch is open (none
 * started, or Close Batch was pressed): a closed batch, or another day's trials,
 * is never copied. (Under CR-003 it was the setup of the latest trial slab
 * anywhere.) Reading it changes nothing; the copy is saved as a new setup, and
 * its photos as new copies, only when the new trial setup is saved.
 */
export async function GET() {
  const refused = await roboGate();
  if (refused) return refused;
  const none = () => NextResponse.json(null, { headers: { "Cache-Control": "no-store" } });
  const shift = await prisma.roboShift.findFirst({ where: { status: "ACTIVE" }, select: { id: true } });
  if (!shift) return none();
  const setup = await prisma.roboBatchRecipe.findFirst({
    where: { shiftId: shift.id, isTrial: true, closedAt: null },
    orderBy: { createdAt: "desc" },
    include: TRIAL_SETUP_INCLUDE,
  });
  if (!setup) return none();
  const last = await prisma.roboProductionRecord.findFirst({
    where: { batchRecipeId: setup.id },
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    select: { slabNumber: true },
  });
  return NextResponse.json(
    { slabNumber: last?.slabNumber ?? null, setup: trialSetupView(setup) },
    { headers: { "Cache-Control": "no-store" } },
  );
}
