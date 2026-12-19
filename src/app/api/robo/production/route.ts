import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { resolveBatchRecipeIds } from "@/lib/robo/batchFilter";
import { latestSerialNumber, nextSerialNumber } from "@/lib/robo/nextNumbers";
import { parseShiftCode } from "@/lib/robo/productionShift";
import { ownProductionDate, productionDateOf } from "@/lib/robo/productionDate";
import { lastEnteredRows } from "@/lib/robo/registerOrderDb";
import { slabThicknessFromPlant } from "@/lib/robo/plantSlabThickness";
import { registerGroupKey, registerOrder } from "@/lib/robo/slabSequence";
import { registerSequenceById } from "@/lib/robo/slabSequenceDb";
import { resolveSlabDesigns } from "@/lib/robo/slabDesignsDb";
import { slabSearchWhere, slabListTake } from "@/lib/robo/slabSearch";
import { SLAB_COMPLETED, SLAB_IN_PROCESSING } from "@/lib/robo/utils";
import { roboGate } from "@/lib/rbac";

/**
 * GET /api/robo/production
 * Filters (all optional, combinable):
 *   shiftId, date (the production date on the setup, falling back to the
 *   shift's own date — see lib/robo/productionDate.ts), slabNumber,
 *   designName (regular slabs only) and trialDesignName (trial slabs only), see
 *   lib/robo/slabDesigns.ts,
 *   batchNo (the batch number on the setup the slab was logged against)
 * With no filters the latest 25 records are returned.
 *
 * `batchNo` matches loosely: "D-1372", "d1372" and a bare "1372" all find the
 * batch stored as "D1372", while "A-1248" stays distinct from "D-1248". The
 * typed number is resolved to the matching setup ids here (batchFilter.ts) and
 * the where itself is built in lib/robo/slabSearch.ts — see those files.
 */
export async function GET(req: NextRequest) {
  const refused = await roboGate();
  if (refused) return refused;
  const sp = req.nextUrl.searchParams;
  const limitParam = Number(sp.get("limit"));

  const batchRecipeIds = await resolveBatchRecipeIds(sp.get("batchNo"));
  const { design, trialDesign } = await resolveSlabDesigns(sp.get("designName"), sp.get("trialDesignName"));
  const { where, hasFilters, bounded } = slabSearchWhere({
    shiftId: sp.get("shiftId"),
    date: sp.get("date"),
    slabNumber: sp.get("slabNumber"),
    design,
    trialDesign,
    batchRecipeIds,
  });

  // A bounded search (batch, date, shift) returns EVERY match (take ===
  // undefined), not a truncated window — the whole batch or day, the same
  // complete set Reports and Downloads already return. Unfiltered browsing stays
  // capped at the latest 25, a substring-only search at 500; an explicit ?limit=
  // wins, capped at 500. See slabListTake for the full rule and the bug it fixes
  // (batch 1423: 200 shown here vs 301 everywhere else).
  const take = slabListTake(limitParam, hasFilters, bounded);

  const data = await prisma.roboProductionRecord.findMany({
    where,
    include: {
      batchRecipe: true,
      shift: true,
      delayLogs: { include: { delayCode: true }, orderBy: { createdAt: "asc" } },
    },
    orderBy: { createdAt: "desc" },
    take,
  });

  /* S.No. — the slab's 1..N position in its batch by physical slab number, the
     authoritative order (change #3); the stored serialNumber was mistyped on old
     runs and is not shown.

     It must be correct under ANY filter or search, so it is computed over each
     slab's WHOLE batch, never over the filtered subset: a Production Date search
     (or any filter) can return only part of a batch, and ranking within that
     slice would renumber it wrongly or drop it. So we take the batches present in
     the result, read each one's full slab list, rank them by slab number, and map
     every shown slab to its position — the same 1..N whether the list is the whole
     batch, one day of it, or a single searched slab. A slab with no batch has no
     in-batch position and shows "-". */
  /* CR-005: one sequence per batch NUMBER, regular and trial slabs together
     (registerGroupKey) — a trial slab made as the batch's 37th reads 37, and
     trial slabs made after its 50 regular ones read 51, 52 … The whole batch is
     read whatever the filter (slabSequenceDb). */
  const seqById = await registerSequenceById(prisma, data);

  /* CR-005: and listed in register order — batch by batch, each batch S.No. 1,
     2, 3 … — not newest-entered first, so a missing slab entered late sits
     after the one before it instead of at the top. The rows read are still the
     same ones (`take` above picks them by entry time).
     CR-008: the unfiltered "Latest 25 records" view lists each batch latest
     first (S.No. 112, 111 … 88); any search keeps the register sequence,
     ascending (1, 2, 3 … 112). Display order only — S.No. is unchanged. */
  const withSeq = registerOrder(data.map((d) => ({
    ...d,
    seqNo: seqById.get(d.id) ?? null,
    group: registerGroupKey(d.batchRecipeId, d.batchRecipe?.batchNo),
    readsOn: productionDateOf(d),
    createdAtMs: d.createdAt.getTime(),
  })), { latestFirst: !hasFilters }).map(({ group: _group, readsOn: _on, createdAtMs: _at, ...row }) => row);
  return NextResponse.json(withSeq);
}

/** Thrown inside the create transaction so the clash rolls the whole thing
 *  back; caught below and turned into the 409 the form expects. */
class DuplicateSlabError extends Error {}
/** CR-005: the trial setup belongs to a trial batch that was closed. */
class TrialBatchClosedError extends Error {}

/**
 * POST /api/robo/production — create a slab record.
 * S.No. is assigned automatically from the whole register when not supplied.
 * A slab without an Out Time stays In-Processing.
 */
export async function POST(req: Request) {
  const refused = await roboGate();
  if (refused) return refused;
  const body = await req.json();

  // The slab number is how a slab is found again — on the Slabs Records
  // screen, in the Excel export, and by anyone holding the paper register.
  // Two records sharing one makes every one of those ambiguous, so the rule
  // is enforced on the server: the form's on-blur check is the friendlier
  // half of it, not the control. Trimmed first, because a trailing space
  // would otherwise create a second, invisible "140748".
  const slabNumber = String(body.slabNumber ?? "").trim();
  if (!slabNumber) return NextResponse.json({ error: "Slab number is required." }, { status: 400 });

  // The slab's own thickness, from the plant (owner, 17 Nov 2026): a batch can
  // change thickness partway, and the one number on its setup was wrong for
  // about 340 of 775 slabs. Stored only when it differs from the setup's
  // (NULL keeps meaning "the setup's"). Read before the transaction, and never
  // in the way of the save: no plant answer is the old behaviour.
  const ownThickness = await slabThicknessFromPlant(slabNumber, body.batchRecipeId || null);

  // One transaction end to end: the duplicate check, the serial lookup, the
  // slab record and its delay logs land together or not at all. The
  // auto-serial MUST live inside it - findFirst-then-create outside a
  // transaction hands two operators saving at once the same S.No.
  //
  // The clash check narrows the window rather than closing it: read-committed
  // still lets two simultaneous saves both see "free". Only a unique index on
  // slab_number would make it airtight, and that is a Neon DDL change this
  // working copy cannot make safely (see CLAUDE.md on db push) — so the check
  // is written to be replaced by one, not to stand in for it forever.
  // CR-005: a trial setup takes any number of trial slabs (it held exactly one
  // under CR-003), but none once its trial batch has been closed (Close Batch).
  const trialSetup = body.batchRecipeId
    ? await prisma.roboBatchRecipe.findUnique({ where: { id: String(body.batchRecipeId) }, select: { isTrial: true, productionDate: true, closedAt: true } })
    : null;
  const isTrial = Boolean(trialSetup?.isTrial);
  // CR-004: the slab stores its own production date only where it differs from
  // its setup's (else its shift's) — see ownProductionDate.
  const slabShift = body.shiftId
    ? await prisma.roboShift.findUnique({ where: { id: String(body.shiftId) }, select: { date: true } })
    : null;
  const ownDate = ownProductionDate(body.productionDate, trialSetup?.productionDate, slabShift?.date);

  const record = await prisma.$transaction(async (tx) => {
    const clash = await tx.roboProductionRecord.findFirst({ where: { slabNumber }, select: { id: true } });
    if (clash) throw new DuplicateSlabError();
    if (isTrial && trialSetup?.closedAt) throw new TrialBatchClosedError();

    // The S.No. the form sent, when it sent a usable one. Number("") is 0 and
    // Number("x") is NaN; neither is a row number, so both fall through to the
    // count rather than being written.
    const sent = Number(body.serialNumber);
    let serialNumber = Number.isFinite(sent) && sent > 0 ? Math.trunc(sent) : null;
    if (!serialNumber) {
      // One past the S.No. on the last row saved, matching what the form is
      // offered by /api/robo/production/next-number — the two must agree, or a
      // save with the field cleared lands somewhere the operator was never
      // shown.
      //
      // Two earlier versions of this were wrong. `where: { shiftId }` with
      // `orderBy: { serialNumber: "desc" }` restarted the count every morning,
      // because a shift row is created silently once per day, and serial_number
      // is nullable so Postgres' DESC NULLS FIRST pinned the answer at 1 for
      // good. `max(serial_number) + 1` fixed both and introduced a third: a
      // maximum is not a position in a register, and the imported historical
      // rows carry the old paper register's own S.No. column, so a line sitting
      // at 19 was handed 241.
      //
      // lastEnteredRows is the shared answer to "which slab is last": the
      // newest one saved on the running shift — the same rows next-number
      // reads, so the two cannot disagree. (It was "the highest S.No. on the
      // newest shift date", which an earlier batch on the same shift won; see
      // lib/robo/registerOrderDb.ts.) The walk past rows with no S.No. is what
      // makes a nullable column safe.
      const recent = isTrial ? await lastEnteredRows(tx, undefined, true) : await lastEnteredRows(tx);
      serialNumber = nextSerialNumber(latestSerialNumber(recent.map((r) => r.serialNumber)));
    }

    const status: string = body.status || (body.outTime ? SLAB_COMPLETED : SLAB_IN_PROCESSING);

    const rec = await tx.roboProductionRecord.create({
      data: {
        serialNumber,
        slabNumber,
        shiftId:          body.shiftId,
        batchRecipeId:    body.batchRecipeId || null,
        // The slab's own production date, when the operator set one for it — a
        // batch running past midnight has later slabs on a later day. Stored as
        // a real yyyy-mm-dd or NULL, never "" (the where-builders' invariant):
        // an untouched field falls back to the setup/shift exactly as before.
        // CR-004: and the setup's own date, sent back, is NULL too, so a later
        // correction of the setup's date reaches this slab.
        productionDate:   ownDate,
        // The shift the operator picked: "A", "B", "C" or NULL, never anything
        // else and never "" — parseShiftCode is the only way in, so a reader
        // can trust the column. NULL means "not recorded", and every screen
        // then reads the shift off the slab's own In Time instead.
        productionShift:  parseShiftCode(body.productionShift),
        inTime:           body.inTime || null,
        outTime:          body.outTime || null,
        roymixCycleTime:  body.roymixCycleTime ? Number(body.roymixCycleTime) : null,
        roymixBodyWeight: body.roymixBodyWeight ? Number(body.roymixBodyWeight) : null,
        thickness:        ownThickness,
        status,
        remarks:          body.remarks || null,
      },
      include: { batchRecipe: true, shift: true },
    });
    if (Array.isArray(body.delays) && body.delays.length > 0) {
      await tx.roboDelayLog.createMany({
        data: body.delays.map((d: { delayCodeId: string; machineId?: string; machineName?: string; durationMinutes: number; startTime?: string; endTime?: string; remarks?: string }) => ({
          shiftId:            body.shiftId,
          productionRecordId: rec.id,
          machineId:          d.machineId || null,
          machineName:        d.machineName || null,
          delayCodeId:        d.delayCodeId,
          durationMinutes:    Number(d.durationMinutes),
          startTime:          d.startTime || null,
          endTime:            d.endTime || null,
          remarks:            d.remarks || null,
        })),
      });
    }
    return rec;
  }).catch((e: unknown) => {
    if (e instanceof DuplicateSlabError) return null;
    if (e instanceof TrialBatchClosedError) return "trial-closed" as const;
    throw e;
  });

  if (record === "trial-closed") {
    return NextResponse.json(
      { error: "This trial batch has been closed. Start a New trial setup for the next trial slab." },
      // 422, not 409: the form reads a 409 as "slab number taken" and clears it.
      { status: 422 },
    );
  }
  if (!record) {
    return NextResponse.json(
      { error: "Duplicate Slab No. — this slab number already exists." },
      { status: 409 },
    );
  }

  return NextResponse.json(record, { status: 201 });
}
