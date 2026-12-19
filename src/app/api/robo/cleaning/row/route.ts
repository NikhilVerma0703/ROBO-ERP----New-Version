import { roboCleaningGate, roboGate } from "@/lib/rbac";
import { cleanDesignName, parseUpdateStatus, sessionProblem, type CorrectionLine } from "@/lib/robo/cleaning";
import { CleaningRefused, cleaningAnswer, clearRow, correctRow, readSession, type PointRef } from "@/lib/robo/cleaningDb";

const json = (body: unknown, status = 200) => Response.json(body, { status, headers: { "Cache-Control": "no-store" } });
const text = (v: unknown) => (typeof v === "string" ? v : "");

/** Reads which row a request is for, runs the write, and answers with the whole record as it is after it. */
async function onRow(b: Record<string, unknown>, write: (ref: PointRef, version: number) => Promise<void>): Promise<Response> {
  const problem = sessionProblem(b.date, b.designName);
  if (problem) return json({ error: problem }, 400);
  const ref = { date: b.date as string, designName: cleanDesignName(b.designName), pointKey: text(b.pointKey) };
  let refusal: { error?: string } = {}, status = 200;
  try {
    await write(ref, Number.isInteger(b.version) ? (b.version as number) : -1);
  } catch (e) {
    if (!(e instanceof CleaningRefused)) throw e;
    refusal = { error: e.message };
    status = e.status;
  }
  return json({ ...refusal, ...(await cleaningAnswer(await readSession(ref.date, ref.designName))) }, status);
}

/**
 * PATCH /api/robo/cleaning/row: the incharge corrects one row (CR-012).
 *
 * { date, designName, pointKey, version, updates: [{ id, status, operatorIds, date, time, shift }], maintenance?, production? }
 *
 * `updates` is every status update of the row as it should read, `id` null for
 * one that is added. Here, and only here, the Shift and the Date & Time are the
 * ones sent: the operators' own saves are stamped by the server's clock.
 */
export async function PATCH(req: Request) {
  const refused = await roboGate();
  if (refused) return refused;
  const notYours = await roboCleaningGate();
  if (notYours) return notYours;
  const b = (await req.json().catch(() => ({}))) as Record<string, unknown>;
  const lines = (Array.isArray(b.updates) ? b.updates : []).map((u: Record<string, unknown> | null): CorrectionLine => ({
    id: text(u?.id) || null,
    status: parseUpdateStatus(u?.status),
    operatorIds: Array.isArray(u?.operatorIds) ? [...new Set(u.operatorIds.filter((x): x is string => typeof x === "string" && x !== ""))] : [],
    date: text(u?.date), time: text(u?.time), shift: text(u?.shift),
  }));
  return onRow(b, (ref, version) => correctRow(ref, version, lines, {
    maintenance: typeof b.maintenance === "string" ? b.maintenance : undefined,
    production: typeof b.production === "string" ? b.production : undefined,
  }));
}

/** DELETE { date, designName, pointKey, version }: the incharge clears one row back to Pending (CR-012). */
export async function DELETE(req: Request) {
  const refused = await roboGate();
  if (refused) return refused;
  const notYours = await roboCleaningGate();
  if (notYours) return notYours;
  return onRow((await req.json().catch(() => ({}))) as Record<string, unknown>, clearRow);
}
