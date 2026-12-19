import type { NextRequest } from "next/server";
import { dailyActivitiesApi } from "@/lib/daily-activities/server";
import { roboGate } from "@/lib/rbac";

export const dynamic = "force-dynamic";

/**
 * /api/robo/daily-activities/… — the Robo line's door onto the ONE Daily
 * Activities record (CR-015, 19 Dec 2026), the twin of
 * /api/chromia/daily-activities/…. Same handler, same tables, as with
 * Attendance: see lib/daily-activities/server.ts.
 */
async function handle(req: NextRequest, ctx: { params: Promise<{ path?: string[] }> }) {
  const refused = await roboGate();
  if (refused) return refused;
  const { path } = await ctx.params;
  return dailyActivitiesApi(req, path ?? []);
}

export const GET = handle;
export const PUT = handle;
