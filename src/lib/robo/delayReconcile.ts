/**
 * Delay-log reconcile for one slab — what to keep, update and create from the
 * set the client sent back. Pure and alias-free so `node --test` can reach it;
 * the PATCH handler (api/robo/production/[id]/route.ts) does the database work
 * and this decides the shape of it.
 *
 * THE RULE. The payload is the whole delay list as the operator left it. A row
 * WITH an id that is one of THIS slab's rows is updated in place; a row without
 * an id is created; and a row of this slab whose id is absent from the payload
 * was removed on screen, so it is deleted (the caller's deleteMany, scoped to
 * the slab, with keepIds as the exclusion).
 *
 * An id the slab does not own — another slab's delay, or one already removed
 * by a second tab — is treated as a NEW row, not written through. Writing it
 * through would overwrite another slab's delay with this slab's values, and
 * updating a vanished row throws (P2025) and rolls the whole save back. Such an
 * id is also kept OUT of keepIds, so a foreign id in the payload can never
 * shield a row of this slab from deletion.
 */

export interface DelayPayloadItem {
  id?: string | null;
  delayCodeId?: string | null;
  machineId?: string | null;
  machineName?: string | null;
  durationMinutes?: number | string | null;
  startTime?: string | null;
  endTime?: string | null;
  remarks?: string | null;
}

export interface DelayFields {
  machineId: string | null;
  machineName: string | null;
  delayCodeId: string;
  durationMinutes: number;
  startTime: string | null;
  endTime: string | null;
  remarks: string | null;
}

export interface DelayReconcilePlan {
  /** Ids of this slab's rows the payload still carries — everything else of the slab is deleted. */
  keepIds: string[];
  updates: Array<{ id: string; fields: DelayFields }>;
  creates: DelayFields[];
}

export function delayFieldsOf(d: DelayPayloadItem): DelayFields {
  return {
    machineId:       d.machineId || null,
    machineName:     d.machineName || null,
    delayCodeId:     String(d.delayCodeId),
    durationMinutes: Number(d.durationMinutes) || 0,
    startTime:       d.startTime || null,
    endTime:         d.endTime || null,
    remarks:         d.remarks || null,
  };
}

/**
 * `ownedIds` is the set of delay ids that belong to the slab being edited, read
 * inside the same transaction so the plan reflects the rows that actually exist.
 *
 * A row with no delay code is an empty line the operator never filled — never
 * written (not updated, not created as a blank). An owned id on such a row is
 * still kept, as it always was: clearing the code on screen is not removing
 * the row.
 */
/**
 * CR-004 (30 Nov 2026): a delay row on the form that holds something but has
 * no code — the first one, or null.
 *
 * The form used to drop every row without a code on save, the empty trailing
 * row and a half-filled one alike. On an existing delay that meant clearing its
 * code (the ✕ beside it, there to pick another) and saving DELETED the delay,
 * because the row's id never reached the server. Now such a row is refused with
 * a sentence (uncodedDelayMessage): pick its code, or remove it on purpose with
 * ✕ Remove. Only the empty new row is still left out silently.
 */
export function uncodedDelayRow<R extends {
  id?: string; delayCodeId: string; startTime: string; endTime: string; remarks: string; machineNames: readonly string[];
}>(rows: readonly R[]): R | null {
  return rows.find((r) =>
    !r.delayCodeId && Boolean(r.id || r.startTime || r.endTime || r.remarks.trim() || r.machineNames.length > 0),
  ) ?? null;
}

/** The sentence the form shows for uncodedDelayRow's row. */
export function uncodedDelayMessage(r: { startTime: string; endTime: string }): string {
  const when = r.startTime && r.endTime ? ` (${r.startTime}–${r.endTime})` : r.startTime ? ` (from ${r.startTime})` : "";
  return `A delay${when} has no delay code. Pick its code, or remove it with ✕ Remove.`;
}

export function planDelayReconcile(
  items: readonly DelayPayloadItem[],
  ownedIds: Iterable<string>,
): DelayReconcilePlan {
  const owned = new Set(ownedIds);
  const plan: DelayReconcilePlan = { keepIds: [], updates: [], creates: [] };

  for (const d of items) {
    const id = typeof d.id === "string" && d.id.length > 0 && owned.has(d.id) ? d.id : null;
    if (id) plan.keepIds.push(id);
    if (!d.delayCodeId) continue;
    const fields = delayFieldsOf(d);
    if (id) plan.updates.push({ id, fields });
    else plan.creates.push(fields);
  }
  return plan;
}
