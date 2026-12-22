import { roboCleaningGate, roboGate } from "@/lib/rbac";
import { cleanDesignName, sessionProblem } from "@/lib/robo/cleaning";
import { CleaningRefused, cleaningAnswer, moveRecord, readSession } from "@/lib/robo/cleaningDb";

const json = (body: unknown, status = 200) => Response.json(body, { status, headers: { "Cache-Control": "no-store" } });

/**
 * PATCH /api/robo/cleaning/record: the incharge corrects the Date and the
 * Production / Design Name of a saved record (CR-022).
 *
 * { date, designName, to: { date, designName } }
 *
 * Answers with the record under its new Date and Name. 409 when another record
 * holds them already; 404 when the record is not there any more.
 */
export async function PATCH(req: Request) {
  const refused = await roboGate();
  if (refused) return refused;
  const notYours = await roboCleaningGate();
  if (notYours) return notYours;
  const b = (await req.json().catch(() => ({}))) as Record<string, unknown>;
  const problem = sessionProblem(b.date, b.designName);
  if (problem) return json({ error: problem }, 400);
  const to = (b.to && typeof b.to === "object" ? b.to : {}) as Record<string, unknown>;
  const from = { date: b.date as string, designName: cleanDesignName(b.designName) };
  try {
    await moveRecord(from, { date: typeof to.date === "string" ? to.date : "", designName: cleanDesignName(to.designName) });
  } catch (e) {
    if (e instanceof CleaningRefused) return json({ error: e.message }, e.status);
    throw e;
  }
  return json(await cleaningAnswer(await readSession(to.date as string, cleanDesignName(to.designName))));
}
