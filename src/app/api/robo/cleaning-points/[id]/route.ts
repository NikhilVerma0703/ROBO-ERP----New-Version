import { roboCleaningGate, roboGate } from "@/lib/rbac";
import { CleaningRefused } from "@/lib/robo/cleaningDb";
import { deleteMasterPoint, editMasterPoint } from "@/lib/robo/cleaningMasterDb";

interface RouteContext { params: Promise<{ id: string }> }

const refusal = (e: unknown) => {
  if (e instanceof CleaningRefused) return Response.json({ error: e.message }, { status: e.status });
  throw e;
};

/** PATCH { name, sectionKey }: renames a cleaning point or moves it to another section (CR-012). */
export async function PATCH(req: Request, ctx: RouteContext) {
  const refused = await roboGate();
  if (refused) return refused;
  const notYours = await roboCleaningGate();
  if (notYours) return notYours;
  try {
    return Response.json(await editMasterPoint((await ctx.params).id, await req.json().catch(() => ({}))));
  } catch (e) { return refusal(e); }
}

/** DELETE: takes a cleaning point off the list. Records with work on it keep it. */
export async function DELETE(_req: Request, ctx: RouteContext) {
  const refused = await roboGate();
  if (refused) return refused;
  const notYours = await roboCleaningGate();
  if (notYours) return notYours;
  try {
    await deleteMasterPoint((await ctx.params).id);
    return Response.json({ ok: true });
  } catch (e) { return refusal(e); }
}
