import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { roboGate, roboMasterListsGate } from "@/lib/rbac";
export async function DELETE(_: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const refused = await roboGate();
  if (refused) return refused;
  const notYours = await roboMasterListsGate();
  if (notYours) return notYours;
  const { id } = await params;
  await prisma.roboLiquid.delete({ where: { id } });
  return NextResponse.json({ ok: true });
}
