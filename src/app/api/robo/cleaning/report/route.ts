import { roboCleaningGate, roboGate } from "@/lib/rbac";
import { inScope, sessionProblem } from "@/lib/robo/cleaning";
import { readSession, savedSessions } from "@/lib/robo/cleaningDb";

const json = (body: unknown, status = 200) => Response.json(body, { status, headers: { "Cache-Control": "no-store" } });

/**
 * GET /api/robo/cleaning/report: Downloads → Cleaning Check Sheet (CR-012), the
 * incharge's. Without parameters, the Date + Production / Design Name of every
 * record kept; with `date` and `design`, that record whole.
 */
export async function GET(req: Request) {
  const refused = await roboGate();
  if (refused) return refused;
  const notYours = await roboCleaningGate();
  if (notYours) return notYours;
  const p = new URL(req.url).searchParams;
  const date = p.get("date"), design = p.get("design");
  if (date === null && design === null) return json({ sessions: await savedSessions() });
  const problem = sessionProblem(date, design);
  if (problem) return json({ error: problem }, 400);
  // The sections of its Cleaning Scope Selection only (CR-024).
  const session = inScope(await readSession(date!, design!));
  return session.startedAt ? json({ session }) : json({ error: "No cleaning record was saved for that date and name." }, 404);
}
