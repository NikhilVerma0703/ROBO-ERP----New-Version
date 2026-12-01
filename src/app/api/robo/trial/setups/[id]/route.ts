import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { canEditRoboSetup, roboGate } from "@/lib/rbac";
import { entriesNewToSetup, keepsDesign, setupScalarData } from "@/lib/robo/setupMasters";
import { registerTypedMasters, resolveDesignId } from "@/lib/robo/setupMastersDb";
import { slabDateToRelease } from "@/lib/robo/productionDate";
import {
  PhotoPlanError, TRIAL_SETUP_INCLUDE, attachPhotos, readClaims, trialBatchNo, trialEntryCreateData, trialSaveProblem, trialSetupView,
  type TrialEntryInput,
} from "@/lib/robo/trialDb";

type Ctx = { params: Promise<{ id: string }> };

/** GET /api/robo/trial/setups/[id] — one trial setup with its photos (no bytes). */
export async function GET(_: NextRequest, { params }: Ctx) {
  const refused = await roboGate();
  if (refused) return refused;
  const { id } = await params;
  const setup = await prisma.roboBatchRecipe.findFirst({ where: { id, isTrial: true }, include: TRIAL_SETUP_INCLUDE });
  if (!setup) return NextResponse.json({ error: "This trial setup no longer exists." }, { status: 404 });
  return NextResponse.json(trialSetupView(setup));
}

/**
 * PATCH /api/robo/trial/setups/[id] — correct a trial setup (CR-003): from the
 * page while its batch is running, or from Slab Records → Edit setup
 * afterwards. Rebuilds the machine rows like the regular PATCH (keeping each
 * machine's notes), and re-attaches the photos: unchanged ones are kept, newly
 * edited ones replace them, ones no longer named are removed.
 *
 * CR-005: a trial setup can now hold several trial slabs. `onlySlabId` asks for
 * the correction to apply to THAT slab only: when the setup holds other slabs
 * too, the slab is given a setup of its own — a new trial setup with the edited
 * values and copies of the photos — and the setup the other slabs keep is not
 * changed. When the slab is the setup's only one, the setup is corrected in
 * place, exactly as without it.
 */
export async function PATCH(req: NextRequest, { params }: Ctx) {
  const refused = await roboGate();
  if (refused) return refused;
  const { id } = await params;
  if (!(await canEditRoboSetup())) {
    return NextResponse.json({ error: "You do not have permission to change a production setup." }, { status: 403 });
  }
  // CR-004: also its design link, the names it carries and the day its slabs follow.
  const current = await prisma.roboBatchRecipe.findFirst({
    where: { id, isTrial: true },
    select: {
      id: true, designId: true, designName: true, productionDate: true, shift: { select: { date: true } },
      entries: { select: { programName: true, toolName: true, liquidName: true, powderName: true } },
      shiftId: true, closedAt: true, // CR-005: for a slab given a setup of its own
    },
  });
  if (!current) return NextResponse.json({ error: "This trial setup no longer exists." }, { status: 404 });

  const body = await req.json().catch(() => null);
  if (!body) return NextResponse.json({ error: "Nothing to save." }, { status: 400 });
  if (!String(body.designName ?? "").trim()) return NextResponse.json({ error: "Design is required." }, { status: 400 });
  const entries: TrialEntryInput[] = Array.isArray(body.entries) ? body.entries : [];
  if (!entries.some((e) => e.machineId)) return NextResponse.json({ error: "At least one machine must be active." }, { status: 400 });
  const claims = readClaims(body.photos);
  const problem = await trialSaveProblem(entries, claims);
  if (problem) return NextResponse.json({ error: problem }, { status: 400 });

  // CR-005: "this slab only" — is the slab on this setup, and does it share it?
  const onlySlabId = typeof body.onlySlabId === "string" ? body.onlySlabId : "";
  let ownSetupFor = "";
  if (onlySlabId) {
    const slab = await prisma.roboProductionRecord.findFirst({ where: { id: onlySlabId, batchRecipeId: id }, select: { id: true } });
    if (!slab) return NextResponse.json({ error: "That slab is no longer on this trial setup — reload and try again." }, { status: 409 });
    const others = await prisma.roboProductionRecord.count({ where: { batchRecipeId: id, NOT: { id: onlySlabId } } });
    if (others > 0) ownSetupFor = onlySlabId;
  }

  try {
    // CR-004: an unchanged design keeps its link and only names new to this
    // setup are filed — see the regular setup PATCH (batch-recipes/[id]).
    const designId = keepsDesign(current.designName, body.designName) ? current.designId : await resolveDesignId(body.designName);
    await registerTypedMasters(entriesNewToSetup(entries, current.entries), designId);
    const batchNo = await trialBatchNo(body.batchNo); // see the POST route

    if (ownSetupFor) {
      // CR-005: the slab moves to a setup of its own with the corrected values;
      // the photos it names are COPIED onto it (attachPhotos), so the setup the
      // other slabs keep is left exactly as it was.
      const own = await prisma.$transaction(async (tx) => {
        const notes = await tx.roboBatchRecipeEntry.findMany({ where: { batchRecipeId: id }, select: { machineId: true, notes: true } });
        const notesByMachine = new Map(notes.map((e) => [e.machineId, e.notes]));
        const recipe = await tx.roboBatchRecipe.create({
          data: {
            shiftId: current.shiftId,
            designId,
            programName: "",
            isTrial: true,
            closedAt: current.closedAt,
            ...setupScalarData(body),
            batchNo,
            entries: { create: trialEntryCreateData(entries).map((r) => ({ ...r, notes: notesByMachine.get(r.machineId) ?? null })) },
          },
          select: { id: true },
        });
        await attachPhotos(tx, recipe.id, claims, entries);
        await tx.roboProductionRecord.update({ where: { id: ownSetupFor }, data: { batchRecipeId: recipe.id } });
        return tx.roboBatchRecipe.findUniqueOrThrow({ where: { id: recipe.id }, include: TRIAL_SETUP_INCLUDE });
      });
      return NextResponse.json({ ...trialSetupView(own), splitFrom: id });
    }

    const saved = await prisma.$transaction(async (tx) => {
      const existing = await tx.roboBatchRecipeEntry.findMany({ where: { batchRecipeId: id }, select: { machineId: true, notes: true } });
      const notesByMachine = new Map(existing.map((e) => [e.machineId, e.notes]));
      await tx.roboBatchRecipeEntry.deleteMany({ where: { batchRecipeId: id } });
      // CR-004: a corrected production date reaches the setup's slabs (see batch-recipes/[id]).
      const release = slabDateToRelease(
        current.productionDate?.trim() || current.shift.date,
        setupScalarData(body).productionDate || current.shift.date,
      );
      if (release) {
        await tx.roboProductionRecord.updateMany({ where: { batchRecipeId: id, productionDate: release }, data: { productionDate: null } });
      }
      await tx.roboBatchRecipe.update({
        where: { id },
        data: {
          designId,
          ...setupScalarData(body),
          batchNo,
          entries: { create: trialEntryCreateData(entries).map((r) => ({ ...r, notes: notesByMachine.get(r.machineId) ?? null })) },
        },
      });
      await attachPhotos(tx, id, claims, entries);
      return tx.roboBatchRecipe.findUniqueOrThrow({ where: { id }, include: TRIAL_SETUP_INCLUDE });
    });
    return NextResponse.json(trialSetupView(saved));
  } catch (err) {
    if (err instanceof PhotoPlanError) return NextResponse.json({ error: err.message }, { status: 400 });
    console.error("Trial setup PATCH error:", err);
    return NextResponse.json({ error: "Failed to update the trial setup." }, { status: 500 });
  }
}
