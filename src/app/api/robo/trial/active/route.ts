import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { roboGate } from "@/lib/rbac";
import { TRIAL_SETUP_INCLUDE, trialSetupView } from "@/lib/robo/trialDb";

export const dynamic = "force-dynamic";

/**
 * GET /api/robo/trial/active — what Trial Slab Entry opens on (CR-003, CR-005).
 *
 * The same shape as /api/robo/shifts/active, so the page reads it the same way:
 *   * the running shift's own fields (the setup is saved onto it, like a
 *     regular one; all null when no shift is running yet);
 *   * batchRecipes — CR-005: the trial batch in progress, i.e. the OPEN trial
 *     setups of that shift (closedAt null), oldest first. The newest is the one
 *     slabs are logged to; it takes any number of trial slabs, like a regular
 *     setup. Close Batch closes them all, and the list is then empty until the
 *     next New trial setup is saved. (Under CR-003 a setup left this list once
 *     its one slab was saved.)
 *   * productionRecords — the latest trial slabs, newest first (Recent Slabs),
 *     with their batch number so the table can show it ("--" when none).
 */
export async function GET() {
  const refused = await roboGate();
  if (refused) return refused;
  const shift = await prisma.roboShift.findFirst({ where: { status: "ACTIVE" } });
  const [setups, records] = await Promise.all([
    shift
      ? prisma.roboBatchRecipe.findMany({
          where: { shiftId: shift.id, isTrial: true, closedAt: null },
          include: { ...TRIAL_SETUP_INCLUDE, _count: { select: { productionRecords: true } } },
          orderBy: { createdAt: "asc" },
        })
      : Promise.resolve([]),
    prisma.roboProductionRecord.findMany({
      where: { batchRecipe: { isTrial: true } },
      orderBy: { createdAt: "desc" },
      take: 25,
      include: {
        delayLogs: { include: { delayCode: true }, orderBy: { createdAt: "asc" } },
        batchRecipe: { select: { id: true, batchNo: true, designName: true } },
      },
    }),
  ]);
  return NextResponse.json(
    {
      ...(shift ?? { id: null, date: null, status: null, shiftNumber: null }),
      batchRecipes: setups.map(({ _count, ...s }) => ({ ...trialSetupView(s), slabCount: _count.productionRecords })),
      productionRecords: records,
    },
    { headers: { "Cache-Control": "no-store" } },
  );
}
