import { roboGate } from "@/lib/rbac";
import { cleanDesignName, parseUpdateStatus, sessionProblem, type PointSave } from "@/lib/robo/cleaning";
import { CleaningRefused, cleaningAnswer, latestSession, readSession, savePoint } from "@/lib/robo/cleaningDb";

const json = (body: unknown, status = 200) => Response.json(body, { status, headers: { "Cache-Control": "no-store" } });

/**
 * GET /api/robo/cleaning?date=yyyy-mm-dd&design=NAME: the cleaning record of
 * that Date + Production / Design Name (CR-011), saved or still empty. Without
 * the two, the record saved to last, or null when there is none yet.
 *
 * Always with the operators on the Attendance roster now, and the server's
 * clock, which is the one a save is stamped by. For an operator on a record
 * not started yet, `blocked` lists the unfinished ones to complete first.
 */
export async function GET(req: Request) {
  const refused = await roboGate();
  if (refused) return refused;
  const p = new URL(req.url).searchParams;
  const date = p.get("date"), design = p.get("design");
  if (date !== null || design !== null) {
    const problem = sessionProblem(date, design);
    if (problem) return json({ error: problem }, 400);
  }
  return json(await cleaningAnswer(date !== null && design !== null ? await readSession(date, design) : await latestSession()));
}

/**
 * POST /api/robo/cleaning: save one row of the sheet.
 *
 * { date, designName, pointKey, version, status?, operatorIds?, maintenance?, production? }
 *
 * The Shift and the Date & Time are never sent: the server reads them from its
 * clock in IST. Answers with the whole record, so every figure on the page is
 * counted again from what is saved. 409 when the row was saved by someone else
 * first, also with the record as it is now; and when an operator would start a
 * record while an earlier one is unfinished (CR-012).
 */
export async function POST(req: Request) {
  const refused = await roboGate();
  if (refused) return refused;
  const b = (await req.json().catch(() => ({}))) as Record<string, unknown>;
  const problem = sessionProblem(b.date, b.designName);
  if (problem) return json({ error: problem }, 400);
  const date = b.date as string, designName = cleanDesignName(b.designName);
  if (b.status && !parseUpdateStatus(b.status)) return json({ error: "The status is either Ongoing or Completed." }, 400);

  const input: PointSave = {
    status: parseUpdateStatus(b.status),
    operatorIds: Array.isArray(b.operatorIds) ? [...new Set(b.operatorIds.filter((x): x is string => typeof x === "string" && x !== ""))] : [],
    maintenance: typeof b.maintenance === "string" ? b.maintenance : undefined,
    production: typeof b.production === "string" ? b.production : undefined,
  };
  const answer = async (extra: object, status: number) => json({ ...extra, ...(await cleaningAnswer(await readSession(date, designName))) }, status);
  try {
    await savePoint({ date, designName, pointKey: String(b.pointKey ?? "") }, Number.isInteger(b.version) ? (b.version as number) : -1, input);
  } catch (e) {
    if (e instanceof CleaningRefused) return answer({ error: e.message }, e.status);
    throw e;
  }
  return answer({}, 200);
}
