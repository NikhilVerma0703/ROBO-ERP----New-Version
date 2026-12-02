import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { currentUser, roboGate } from "@/lib/rbac";
import { draftView, isEntryPage, mergeDraft, parseDraftPatch } from "@/lib/robo/entryDraft";

export const dynamic = "force-dynamic";

/**
 * /api/robo/entry-draft?page=REGULAR|TRIAL — CR-006.
 *
 * What Slab Entry (REGULAR) or Trial Slab Entry (TRIAL) holds for the next
 * slab: the working Production Date and an S.No. / Slab Number typed by hand.
 * Kept on the server, so a refresh, a reload, another tablet or signing in
 * again opens on the same values. The rules are lib/robo/entryDraft.ts.
 *
 *   GET → the draft, or null when there is none.
 *   PUT → { setupId, productionDate?, productionDateManual?, serialNumber?, slabNumber? }
 *         changes only the fields sent; a different setupId starts a new draft.
 */
function pageOf(req: Request) {
  const page = new URL(req.url).searchParams.get("page");
  return isEntryPage(page) ? page : null;
}

export async function GET(req: Request) {
  const refused = await roboGate();
  if (refused) return refused;
  const page = pageOf(req);
  if (!page) return NextResponse.json({ error: "page must be REGULAR or TRIAL." }, { status: 400 });
  const row = await prisma.roboEntryDraft.findUnique({ where: { page } });
  return NextResponse.json(draftView(row), { headers: { "Cache-Control": "no-store" } });
}

export async function PUT(req: Request) {
  const refused = await roboGate();
  if (refused) return refused;
  const page = pageOf(req);
  if (!page) return NextResponse.json({ error: "page must be REGULAR or TRIAL." }, { status: 400 });
  const parsed = parseDraftPatch(await req.json().catch(() => null));
  if (!parsed.ok) return NextResponse.json({ error: parsed.error }, { status: 400 });
  const user = await currentUser();
  const saved = await prisma.$transaction(async (tx) => {
    const existing = await tx.roboEntryDraft.findUnique({ where: { page } });
    const next = mergeDraft(draftView(existing), parsed.patch);
    const data = { ...next, updatedBy: user.name };
    return tx.roboEntryDraft.upsert({ where: { page }, create: { page, ...data }, update: data });
  });
  return NextResponse.json(draftView(saved), { headers: { "Cache-Control": "no-store" } });
}
