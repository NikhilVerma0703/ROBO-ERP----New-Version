import { roboCleaningGate, roboGate, roboMasterListsGate } from "@/lib/rbac";
import { CleaningRefused, masterPoints } from "@/lib/robo/cleaningDb";
import { addMasterPoint } from "@/lib/robo/cleaningMasterDb";

/** GET /api/robo/cleaning-points: the Cleaning Inspection/Points master list (CR-012).
 *  Only that page reads it; the Cleaning page is given its points with the record. */
export async function GET() {
  const refused = await roboGate();
  if (refused) return refused;
  const notYours = await roboMasterListsGate();
  if (notYours) return notYours;
  return Response.json(await masterPoints(), { headers: { "Cache-Control": "no-store" } });
}

/** POST { name, sectionKey }: adds a point at the end of its section. The incharge's. */
export async function POST(req: Request) {
  const refused = await roboGate();
  if (refused) return refused;
  const notYours = await roboCleaningGate();
  if (notYours) return notYours;
  try {
    return Response.json(await addMasterPoint(await req.json().catch(() => ({}))), { status: 201 });
  } catch (e) {
    if (e instanceof CleaningRefused) return Response.json({ error: e.message }, { status: e.status });
    throw e;
  }
}
