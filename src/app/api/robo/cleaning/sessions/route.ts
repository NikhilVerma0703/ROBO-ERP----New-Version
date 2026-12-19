import { roboGate } from "@/lib/rbac";
import { listSessions } from "@/lib/robo/cleaningDb";

/** GET /api/robo/cleaning/sessions?q=…: the cleaning records kept, last saved first (CR-011). */
export async function GET(req: Request) {
  const refused = await roboGate();
  if (refused) return refused;
  const q = new URL(req.url).searchParams.get("q") ?? "";
  return Response.json(await listSessions(q), { headers: { "Cache-Control": "no-store" } });
}
