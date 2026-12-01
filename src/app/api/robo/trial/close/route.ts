import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { roboGate } from "@/lib/rbac";

/**
 * POST /api/robo/trial/close — "Close Batch" on Trial Slab Entry (CR-005).
 *
 * Ends the trial batch in progress: every open trial setup is stamped closed,
 * so the page drops to "No trial batch running", nothing more can be logged to
 * those setups, and "Copy from previous record" is not offered from them again —
 * after a refresh too (Slab Entry's own Close Batch is session-only; a trial
 * batch is remembered because Copy from previous record depends on it). The
 * setups and their slabs are otherwise untouched and stay in every record.
 *
 * Open trial setups of earlier shifts are closed with them: there is one trial
 * batch in progress at a time.
 */
export async function POST() {
  const refused = await roboGate();
  if (refused) return refused;
  const { count } = await prisma.roboBatchRecipe.updateMany({
    where: { isTrial: true, closedAt: null },
    data: { closedAt: new Date() },
  });
  return NextResponse.json({ closed: count });
}
