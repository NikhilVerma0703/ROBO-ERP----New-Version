import { roboGate } from "@/lib/rbac";
import { slabDesignNames } from "@/lib/robo/slabDesignsDb";

/** GET /api/robo/production/design-names: { regular, trial }, the two design dropdowns of Slab Records (CR-013). */
export async function GET() {
  const refused = await roboGate();
  if (refused) return refused;
  return Response.json(await slabDesignNames(), { headers: { "Cache-Control": "no-store" } });
}
