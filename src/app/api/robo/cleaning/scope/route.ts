import { roboGate } from "@/lib/rbac";
import { cleanDesignName, sessionProblem } from "@/lib/robo/cleaning";
import { CleaningRefused, cleaningAnswer, readSession, saveScope } from "@/lib/robo/cleaningDb";

const json = (body: unknown, status = 200) => Response.json(body, { status, headers: { "Cache-Control": "no-store" } });

/**
 * PATCH /api/robo/cleaning/scope: Cleaning Scope Selection (CR-024), the
 * sections a record covers. Every role of Robo's, the operator included: it is
 * not an incharge's right.
 *
 * { date, designName, sections: ["roycut1", …] }
 *
 * Answers with the record as it is now, its new scope in it.
 */
export async function PATCH(req: Request) {
  const refused = await roboGate();
  if (refused) return refused;
  const b = (await req.json().catch(() => ({}))) as Record<string, unknown>;
  const problem = sessionProblem(b.date, b.designName);
  if (problem) return json({ error: problem }, 400);
  const ref = { date: b.date as string, designName: cleanDesignName(b.designName) };
  try {
    await saveScope(ref, b.sections);
  } catch (e) {
    if (e instanceof CleaningRefused) return json({ error: e.message }, e.status);
    throw e;
  }
  return json(await cleaningAnswer(await readSession(ref.date, ref.designName)));
}
