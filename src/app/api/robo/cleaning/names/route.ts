import { roboGate } from "@/lib/rbac";
import { usedDesignNames } from "@/lib/robo/cleaningDb";

/** GET /api/robo/cleaning/names: every Production / Design Name entered before, last used first (CR-012). */
export async function GET() {
  const refused = await roboGate();
  if (refused) return refused;
  return Response.json({ names: await usedDesignNames() }, { headers: { "Cache-Control": "no-store" } });
}
