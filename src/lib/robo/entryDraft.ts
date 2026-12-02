// CR-006 (2 Dec 2026): the next slab's Production Date, S.No. and Slab Number,
// kept on the server for Slab Entry and Trial Slab Entry.
//
// Before CR-006 the working day lived in a ref in the browser. A batch that
// crossed midnight was moved to the 2nd by hand, and a refresh put it back on
// the setup's day (the 1st). An S.No. or Slab Number typed and not yet saved
// was replaced by the server's suggestion. The draft row (RoboEntryDraft) keeps
// all three, and these are its rules, pure so they can be tested on their own:
//
//   * A draft belongs to ONE running setup. Restored only while that setup is
//     still the one slabs are logged to; a new batch / new trial setup starts
//     from its own setup's date, exactly as before.
//   * Production Date is the working day: set by hand, or by saving a slab
//     (the day of the slab just saved, which the next one carries on with).
//     It stays until someone changes it.
//   * S.No. and Slab Number are kept only when typed by hand. Saving the slab
//     clears them, so the next pair is counted on / suggested as before.

export const ENTRY_PAGES = ["REGULAR", "TRIAL"] as const;
export type EntryPage = (typeof ENTRY_PAGES)[number];

export interface EntryDraft {
  setupId: string | null;
  productionDate: string | null;
  productionDateManual: boolean;
  serialNumber: string | null;
  slabNumber: string | null;
}

/** A write: always names the setup it is about, and any of the four fields. */
export type EntryDraftPatch = { setupId: string } & Partial<Omit<EntryDraft, "setupId">>;

export const BLANK_DRAFT: EntryDraft = {
  setupId: null,
  productionDate: null,
  productionDateManual: false,
  serialNumber: null,
  slabNumber: null,
};

export function isEntryPage(v: unknown): v is EntryPage {
  return typeof v === "string" && (ENTRY_PAGES as readonly string[]).includes(v);
}

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const SERIAL_RE = /^\d{1,6}$/;
/** Slab numbers are the plant's own text (140748-A); generous but bounded. */
const SLAB_MAX = 40;

function realDate(v: string): boolean {
  if (!DATE_RE.test(v)) return false;
  const d = new Date(`${v}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === v;
}

/**
 * Reads a PUT body into a patch, or says why not. Only the fields present are
 * in the patch; an empty string, like null, clears a field.
 */
export function parseDraftPatch(body: unknown): { ok: true; patch: EntryDraftPatch } | { ok: false; error: string } {
  if (!body || typeof body !== "object") return { ok: false, error: "Expected a JSON object." };
  const b = body as Record<string, unknown>;
  const setupId = typeof b.setupId === "string" ? b.setupId.trim() : "";
  if (!setupId || setupId.length > 64) return { ok: false, error: "setupId is required." };
  const patch: EntryDraftPatch = { setupId };

  const text = (k: string): string | null | undefined => {
    if (!(k in b)) return undefined;
    const v = b[k];
    if (v === null) return null;
    if (typeof v === "number" && Number.isFinite(v)) return String(v);
    if (typeof v !== "string") return undefined;
    return v.trim() || null;
  };

  const date = text("productionDate");
  if (date !== undefined) {
    if (date !== null && !realDate(date)) return { ok: false, error: "Production Date must be a date (yyyy-mm-dd)." };
    patch.productionDate = date;
  }
  if ("productionDateManual" in b) {
    if (typeof b.productionDateManual !== "boolean") return { ok: false, error: "productionDateManual must be true or false." };
    patch.productionDateManual = b.productionDateManual;
  }
  const serial = text("serialNumber");
  if (serial !== undefined) {
    if (serial !== null && !SERIAL_RE.test(serial)) return { ok: false, error: "S.No. must be a whole number." };
    patch.serialNumber = serial;
  }
  const slab = text("slabNumber");
  if (slab !== undefined) {
    if (slab !== null && slab.length > SLAB_MAX) return { ok: false, error: `Slab Number is longer than ${SLAB_MAX} characters.` };
    patch.slabNumber = slab;
  }
  return { ok: true, patch };
}

/**
 * The stored draft after a write. A patch for the same setup changes only the
 * fields it names; a patch for ANOTHER setup starts a fresh draft, because
 * nothing typed for the old run belongs to the new one.
 */
export function mergeDraft(existing: EntryDraft | null, patch: EntryDraftPatch): EntryDraft {
  const base = existing && existing.setupId === patch.setupId ? existing : { ...BLANK_DRAFT };
  const next: EntryDraft = { ...base, setupId: patch.setupId };
  if (patch.productionDate !== undefined) next.productionDate = patch.productionDate;
  if (patch.productionDateManual !== undefined) next.productionDateManual = patch.productionDateManual;
  if (patch.serialNumber !== undefined) next.serialNumber = patch.serialNumber;
  if (patch.slabNumber !== undefined) next.slabNumber = patch.slabNumber;
  // A cleared date cannot be "set by hand".
  if (!next.productionDate) next.productionDateManual = false;
  return next;
}

/** What a page restores for its running setup: nothing unless it is the same setup. */
export function restoreDraft(draft: EntryDraft | null | undefined, runningSetupId: string | null | undefined): EntryDraft {
  if (!draft || !runningSetupId || draft.setupId !== runningSetupId) return { ...BLANK_DRAFT };
  return mergeDraft(null, {
    setupId: runningSetupId,
    productionDate: draft.productionDate && realDate(draft.productionDate) ? draft.productionDate : null,
    productionDateManual: draft.productionDateManual,
    serialNumber: draft.serialNumber && SERIAL_RE.test(draft.serialNumber) ? draft.serialNumber : null,
    slabNumber: draft.slabNumber?.trim() || null,
  });
}

/**
 * CR-006 follow-up (2 Dec 2026): the day of the newest slab already saved on
 * the running setup — its own production date, when it has one.
 *
 * The page opens on this when nothing is kept for the setup (no draft, or the
 * draft could not be read or written — e.g. a database without the
 * RoboEntryDraft table). It is the same day the form carries on with right
 * after a save (workingDate follows the slab just saved), so a reload never
 * falls back past a slab already made on 3 Dec to the setup's 2 Dec.
 *
 * Only a slab's OWN date counts: a slab with none reads its setup's day, which
 * is the fallback after this one anyway.
 */
export function lastSlabDate(
  records: readonly { batchRecipeId?: string | null; productionDate?: string | null; createdAt: string | Date }[],
  setupId: string | null | undefined,
): string | null {
  if (!setupId) return null;
  const at = (r: { createdAt: string | Date }) => new Date(r.createdAt).getTime() || 0;
  const newest = records
    .filter((r) => r.batchRecipeId === setupId)
    .reduce<(typeof records)[number] | null>((best, r) => (!best || at(r) > at(best) ? r : best), null);
  const d = newest?.productionDate?.trim();
  return d && realDate(d) ? d : null;
}

/** The draft a row holds, in the shape the page reads. */
export function draftView(row: (EntryDraft & Record<string, unknown>) | null): EntryDraft | null {
  if (!row) return null;
  return {
    setupId: row.setupId ?? null,
    productionDate: row.productionDate ?? null,
    productionDateManual: Boolean(row.productionDateManual),
    serialNumber: row.serialNumber ?? null,
    slabNumber: row.slabNumber ?? null,
  };
}
