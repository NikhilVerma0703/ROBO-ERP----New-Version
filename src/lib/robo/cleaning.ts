/**
 * Cleaning Check Records, After Production (CR-011, 19 Dec 2026): the rules.
 *
 * The page behind the paper "Daily Cleaning Check Sheet - After Production"
 * (PESPL/REP/2026/005): five sections of cleaning points. One record is kept
 * per Date + Production / Design Name and stays open for as long as the
 * cleaning takes, often several days and several shifts.
 *
 * ── THE POINTS ARE A MASTER LIST (CR-012) ─────────────────────────────────
 * Master Lists → Cleaning Inspection/Points. A record that is not finished
 * follows the list as it is now; a finished one keeps the list it was finished
 * with, so a point added later cannot reopen it (followMaster).
 *
 * ── NOTHING IS OVERWRITTEN ────────────────────────────────────────────────
 * A point is often started by one operator and finished by another. So a status
 * is not a field that changes but a list of updates, each with its own
 * operators, shift and time; the latest one is the point's current status and
 * the earlier ones stay beside it. Remarks are kept the same way.
 *
 * Pure, with siblings imported by their full name, so `node --test` can reach
 * it. The database half is cleaningDb.ts.
 */
import { isPlantDayKey, plantInstant, toPlantDateInput, toPlantTimeInput } from "../chromia/plant-time.ts";
import { SHIFT_CODES, shiftFromTime, type ShiftCode } from "./productionShift.ts";

export const CLEANING_HEADING = "CLEANING CHECK RECORDS - AFTER PRODUCTION";

/* ── The check sheet ───────────────────────────────────────────────── */

/** The sheet's five sections, in the sheet's order. Their points are the Master List's. */
export const CLEANING_SECTIONS: readonly { key: string; name: string }[] = [
  { key: "roycut1", name: "ROYCUT 1 (ROBO 1)" },
  { key: "roymix", name: "ROYMIX (ROBO 2)" },
  { key: "roycut2", name: "ROYCUT 2 (ROBO 3)" },
  { key: "roycut3", name: "ROYCUT 3 (ROBO 4)" },
  { key: "pigment", name: "PIGMENT ROOM" },
];

/* ── Cleaning Scope Selection (CR-024) ─────────────────────────────────
   A record covers the sections ticked for it: the Robos and areas used in
   that production. Only their points are shown, counted and needed to
   finish; the other sections' rows are kept, hidden, as they are. */

/** Every section, in the sheet's order: what a new record covers. */
export const ALL_SECTIONS: readonly string[] = CLEANING_SECTIONS.map((s) => s.key);

export const NEED_SCOPE = "Tick at least one section.";

/** The sections a record covers, in the sheet's order. Nothing stored means all of them. */
export function scopeOf(stored: readonly string[]): string[] {
  const picked = ALL_SECTIONS.filter((k) => stored.includes(k));
  return picked.length ? picked : [...ALL_SECTIONS];
}

/** What is wrong with a scope sent to be saved, or null. */
export function scopeProblem(v: unknown): string | null {
  if (!Array.isArray(v) || !v.length) return NEED_SCOPE;
  if (v.some((k) => typeof k !== "string" || !ALL_SECTIONS.includes(k)) || new Set(v).size !== v.length) return "That section is not on the cleaning sheet. Reload the page.";
  return null;
}

/** As it is stored: all sections ticked is stored as none, the same as every record before CR-024. */
export const storedScope = (picked: readonly string[]): string[] => {
  const sections = scopeOf(picked);
  return sections.length === ALL_SECTIONS.length ? [] : sections;
};

/** The points of the sections ticked. */
export const scopedPoints = <T extends Pick<CleaningPointSeed, "sectionKey">>(points: readonly T[], sections: readonly string[]): T[] =>
  points.filter((p) => sections.includes(p.sectionKey));

/** A record with only the points of its scope: what the report and its files show. */
export const inScope = (s: SessionView): SessionView => ({ ...s, points: scopedPoints(s.points, s.sections) });

/** One row of the Master List. Its id is the `pointKey` the records hold. */
export interface MasterPoint {
  id: string;
  sectionKey: string;
  name: string;
  /** Order inside the section. */
  position: number;
}

/** One point as a record stores it. */
export interface CleaningPointSeed {
  pointKey: string;
  sectionKey: string;
  sectionName: string;
  pointName: string;
  serialNo: number;
  position: number;
}

const sectionRank = (key: string) => (CLEANING_SECTIONS.findIndex((s) => s.key === key) + 1) || CLEANING_SECTIONS.length + 1;

/** Section by section in the sheet's order, numbered inside the section and over the whole sheet. */
function numbered<T extends CleaningPointSeed>(points: readonly T[]): T[] {
  const serial = new Map<string, number>();
  return [...points].sort((a, b) => sectionRank(a.sectionKey) - sectionRank(b.sectionKey)).map((p, i) => {
    const serialNo = (serial.get(p.sectionKey) ?? 0) + 1;
    serial.set(p.sectionKey, serialNo);
    return { ...p, serialNo, position: i + 1 };
  });
}

/** The Master List as a check sheet. */
export function sheetPoints(master: readonly MasterPoint[]): CleaningPointSeed[] {
  return numbered([...master].sort((a, b) => a.position - b.position).map((m) => ({
    pointKey: m.id,
    sectionKey: m.sectionKey,
    sectionName: CLEANING_SECTIONS.find((s) => s.key === m.sectionKey)?.name ?? m.sectionKey,
    pointName: m.name,
    serialNo: 0,
    position: 0,
  })));
}

/**
 * The points of a record that is not finished, brought to the Master List as it
 * is now: a new point joins, a renamed or moved one follows, and a deleted one
 * goes, unless something is recorded on it already. That one stays, at the end
 * of its section: work done is never dropped by a change of the list.
 */
export function followMaster<T extends CleaningPointSeed>(
  kept: readonly T[], master: readonly MasterPoint[], recorded: (p: T) => boolean, fresh: (seed: CleaningPointSeed) => T,
): T[] {
  const left = new Map(kept.map((p) => [p.pointKey, p]));
  const listed = sheetPoints(master).map((seed) => {
    const p = left.get(seed.pointKey);
    left.delete(seed.pointKey);
    return p ? { ...p, ...seed } : fresh(seed);
  });
  return numbered([...listed, ...[...left.values()].filter(recorded)]);
}

const MAX_POINT = 120;
export const NEED_POINT = "Enter the cleaning inspection point.";
export const NEED_SECTION = "Select the section.";

/** Why a name and a section cannot be a Master List point, or null. */
export function masterPointProblem(sectionKey: unknown, name: string): string | null {
  if (!name) return NEED_POINT;
  if (name.length > MAX_POINT) return `Keep the cleaning inspection point under ${MAX_POINT} characters.`;
  if (!CLEANING_SECTIONS.some((s) => s.key === sectionKey)) return NEED_SECTION;
  return null;
}

/* ── Which session ─────────────────────────────────────────────────── */

const MAX_DESIGN = 120;

/** The design name as it is stored: trimmed, single spaces. */
export function cleanDesignName(value: unknown): string {
  return typeof value === "string" ? value.replace(/\s+/g, " ").trim() : "";
}

/**
 * What makes two typed names the same production: case and spacing are folded,
 * so "Glencoe", "GLENCOE " and "GLEN COE" reopen one record. Nothing else is:
 * a batch or a thickness in the name is a different production.
 */
export function designKeyOf(name: string): string {
  return name.replace(/\s+/g, "").toLowerCase();
}

export const NEED_DATE = "Pick the date.";
export const NEED_DESIGN = "Enter the Production / Design Name.";

/** Why a Date + Design Name cannot be a session, or null. */
export function sessionProblem(date: unknown, designName: unknown): string | null {
  if (typeof date !== "string" || !isPlantDayKey(date) || date < "2000-01-01" || date > "2099-12-31") return NEED_DATE;
  const name = cleanDesignName(designName);
  if (!name) return NEED_DESIGN;
  if (name.length > MAX_DESIGN) return `Keep the Production / Design Name under ${MAX_DESIGN} characters.`;
  return null;
}

/* ── Status ────────────────────────────────────────────────────────── */

export const ONGOING = "ONGOING";
export const COMPLETED = "COMPLETED";
export const PENDING = "PENDING";

/** What an update can say. */
export type UpdateStatus = typeof ONGOING | typeof COMPLETED;
/** What a point can be: no update yet is Pending. */
export type PointStatus = UpdateStatus | typeof PENDING;

/** The dropdown: exactly these two. Pending is the absence of an update, never an option. */
export const STATUS_OPTIONS: readonly { value: UpdateStatus; label: string }[] = [
  { value: ONGOING, label: "Ongoing" },
  // \uFE0E keeps the tick in the text's own colour: drawn as an emoji it is a
  // dark mark that cannot be read on the green.
  { value: COMPLETED, label: "Completed (\u2714\uFE0E)" },
];

export function statusLabel(s: PointStatus): string {
  return s === PENDING ? "Pending" : STATUS_OPTIONS.find((o) => o.value === s)!.label;
}

export function parseUpdateStatus(v: unknown): UpdateStatus | null {
  return v === ONGOING || v === COMPLETED ? v : null;
}

/* ── The stamp: plant date, time and shift, from the clock ─────────── */

export interface Stamp {
  /** yyyy-mm-dd, the calendar day in India. */
  date: string;
  /** HH:MM, the clock in India. */
  time: string;
  shift: ShiftCode;
}

/**
 * The Date, Time and Shift of a moment, on the plant's clock (IST) whatever
 * zone the server or the tablet is set to. The shift is Slab Entry's own rule
 * (productionShift.ts): A from 06:00, B from 14:00, C from 22:00 to 06:00. The
 * date is the actual calendar date, so 01:30 at night is the new day, shift C.
 */
export function stampOf(at: Date): Stamp {
  const time = toPlantTimeInput(at);
  return { date: toPlantDateInput(at), time, shift: shiftFromTime(time)! };
}

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

/** "02 Dec 2026" for "2026-12-02". */
export function showDate(date: string): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(date);
  return m ? `${m[3]} ${MONTHS[Number(m[2]) - 1] ?? m[2]} ${m[1]}` : date;
}

/* ── The record as the page reads it ───────────────────────────────── */

export interface OperatorRef {
  id: string;
  name: string;
}

export interface UpdateView extends Stamp {
  id: string;
  status: UpdateStatus;
  operators: OperatorRef[];
}

export const MAINTENANCE = "MAINTENANCE";
export const PRODUCTION = "PRODUCTION";
export type RemarkKind = typeof MAINTENANCE | typeof PRODUCTION;

export interface RemarkView extends Stamp {
  id: string;
  kind: RemarkKind;
  text: string;
}

export interface CleaningPhotoView extends Stamp {
  id: string;
  hasEdited: boolean;
  notes: string | null;
  edits: unknown;
}

export interface PointView extends CleaningPointSeed {
  version: number;
  /** Oldest first; the last one is the current status. */
  updates: UpdateView[];
  /** Every remark saved, oldest first; the last of a kind is the one shown. */
  remarks: RemarkView[];
  /** The photos on the point now, oldest first. */
  photos: CleaningPhotoView[];
}

export interface SessionView {
  /** null until the first save of this Date + Design Name. */
  id: string | null;
  date: string;
  designName: string;
  startedAt: Stamp | null;
  lastSavedAt: Stamp | null;
  /** The sections ticked in Cleaning Scope Selection, in the sheet's order (CR-024). */
  sections: string[];
  /** Every point of the record, the sections not ticked included: `scopedPoints` picks the ones shown. */
  points: PointView[];
}

export const freshPoint = (seed: CleaningPointSeed): PointView => ({ ...seed, version: 0, updates: [], remarks: [], photos: [] });

/** Whether anything is recorded on a point. */
export const hasRecord = (p: Pick<PointView, "updates" | "remarks" | "photos">): boolean => p.updates.length + p.remarks.length + p.photos.length > 0;

/** A fresh, empty record: every point of the Master List, Pending. */
export function emptySession(date: string, designName: string, master: readonly MasterPoint[]): SessionView {
  return {
    id: null,
    date,
    designName,
    startedAt: null,
    lastSavedAt: null,
    sections: [...ALL_SECTIONS],
    points: sheetPoints(master).map(freshPoint),
  };
}

export const latestUpdate = (p: Pick<PointView, "updates">): UpdateView | null => p.updates[p.updates.length - 1] ?? null;

export const statusOf = (p: Pick<PointView, "updates">): PointStatus => latestUpdate(p)?.status ?? PENDING;

/** The remark of a kind as it stands, or null when there is none or it was cleared. */
export function remarkOf(p: Pick<PointView, "remarks">, kind: RemarkKind): RemarkView | null {
  for (let i = p.remarks.length - 1; i >= 0; i--) {
    if (p.remarks[i].kind === kind) return p.remarks[i].text ? p.remarks[i] : null;
  }
  return null;
}

/** The points grouped into their sections, in the sheet's order. */
export function bySection(points: readonly PointView[]): { key: string; name: string; points: PointView[] }[] {
  const out: { key: string; name: string; points: PointView[] }[] = [];
  for (const p of [...points].sort((a, b) => a.position - b.position)) {
    const last = out.find((s) => s.key === p.sectionKey);
    if (last) last.points.push(p);
    else out.push({ key: p.sectionKey, name: p.sectionName, points: [p] });
  }
  return out;
}

/* ── The dashboard ─────────────────────────────────────────────────── */

export type KpiId = "total" | "pending" | "ongoing" | "completed" | "percent" | "maintenance" | "production";

export interface CleaningKpis {
  total: number;
  pending: number;
  ongoing: number;
  completed: number;
  /** Completed over total, 0 to 100, to one decimal. */
  percent: number;
  maintenance: number;
  production: number;
}

/** The seven figures, counted from the points themselves. */
export function cleaningKpis(points: readonly PointView[]): CleaningKpis {
  const count = (f: (p: PointView) => boolean) => points.filter(f).length;
  const total = points.length;
  const completed = count((p) => statusOf(p) === COMPLETED);
  return {
    total,
    pending: count((p) => statusOf(p) === PENDING),
    ongoing: count((p) => statusOf(p) === ONGOING),
    completed,
    percent: total ? Math.round((completed / total) * 1000) / 10 : 0,
    maintenance: count((p) => remarkOf(p, MAINTENANCE) !== null),
    production: count((p) => remarkOf(p, PRODUCTION) !== null),
  };
}

/** The points a card opens: the same test the card's figure is counted by. */
export function pointsOfKpi(points: readonly PointView[], kpi: KpiId): PointView[] {
  switch (kpi) {
    case "pending": return points.filter((p) => statusOf(p) === PENDING);
    case "ongoing": return points.filter((p) => statusOf(p) === ONGOING);
    case "completed": return points.filter((p) => statusOf(p) === COMPLETED);
    case "maintenance": return points.filter((p) => remarkOf(p, MAINTENANCE) !== null);
    case "production": return points.filter((p) => remarkOf(p, PRODUCTION) !== null);
    default: return [...points];
  }
}

/* ── Saving a row ──────────────────────────────────────────────────── */

export const MAX_REMARK = 1000;

/** A remark as it is stored: trimmed, its own line breaks kept. */
export function cleanRemark(value: unknown): string {
  return typeof value === "string" ? value.replace(/\r\n?/g, "\n").trim() : "";
}

/** What one save of a row carries. A field left undefined is not being changed. */
export interface PointSave {
  status?: UpdateStatus | null;
  operatorIds?: readonly string[];
  maintenance?: string;
  production?: string;
}

export const NEED_STATUS = "Select the Current Status: Ongoing or Completed.";
export const NEED_OPERATOR = "Select at least one operator.";
export const NOTHING_TO_SAVE = "Nothing to save on this row.";

/**
 * Why a row cannot be saved, or null. A status and its operators go together.
 * Remarks stand on their own: they can be saved on a point that has no status.
 */
export function pointSaveProblem(s: PointSave): string | null {
  const operators = s.operatorIds?.length ?? 0;
  if (s.status && !operators) return NEED_OPERATOR;
  if (!s.status && operators) return NEED_STATUS;
  if (!s.status && s.maintenance === undefined && s.production === undefined) return NOTHING_TO_SAVE;
  for (const [text, label] of [[s.maintenance, "Remarks for Maintenance"], [s.production, "Remarks for Production"]] as const) {
    if (text !== undefined && cleanRemark(text).length > MAX_REMARK) return `Keep ${label} under ${MAX_REMARK} characters.`;
  }
  return null;
}

/** The refusal when another tablet saved the same row first. */
export const ROW_CHANGED = "Another update was saved on this row while you were filling it. Check the row as it is now, then save again.";

/* ── An operator finishes one record before starting the next (CR-012) ─ */

/** A started record with points not Completed yet. */
export interface UnfinishedView {
  date: string;
  designName: string;
  total: number;
  pending: number;
  ongoing: number;
}

export const FINISH_FIRST = "Please complete the previous cleaning session first.";

/* ── The incharge's Edit (CR-012) ──────────────────────────────────── */

/** One status update as the incharge leaves it. `id` is null for one being added. */
export interface CorrectionLine {
  id: string | null;
  status: UpdateStatus | null;
  operatorIds: readonly string[];
  date: string;
  time: string;
  shift: string;
}

/** Why the status updates of a row cannot be corrected to these, or null. */
export function correctionProblem(lines: readonly CorrectionLine[], now: Stamp): string | null {
  for (const l of lines) {
    if (!parseUpdateStatus(l.status)) return NEED_STATUS;
    if (!l.operatorIds.length) return NEED_OPERATOR;
    if (sessionProblem(l.date, "x")) return NEED_DATE;
    if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(l.time)) return "Enter the time.";
    if (!SHIFT_CODES.includes(l.shift as ShiftCode)) return "Select the shift: A, B or C.";
    if (`${l.date} ${l.time}` > `${now.date} ${now.time}`) return "The date and time cannot be in the future.";
  }
  return null;
}

/**
 * The updates in the order they happened, each with the instant to store. The
 * latest is the point's status, so two in one minute keep the order they are
 * listed in, and one whose minute was not touched keeps its own seconds.
 */
export function placeLines<T extends { date: string; time: string; at: Date | null }>(lines: readonly T[]): { line: T; at: Date }[] {
  let last = -Infinity;
  return [...lines]
    .sort((a, b) => `${a.date} ${a.time}`.localeCompare(`${b.date} ${b.time}`))
    .map((line) => {
      const was = line.at && stampOf(line.at);
      const [y, m, d] = line.date.split("-").map(Number), [hh, mm] = line.time.split(":").map(Number);
      const at = was && was.date === line.date && was.time === line.time ? line.at! : plantInstant(y, m, d, hh, mm);
      last = Math.max(at.getTime(), last + 1);
      return { line, at: new Date(last) };
    });
}

export const NOTHING_TO_CLEAR = "Nothing is recorded on this row.";

/* ── The incharge's correction of a record's Date and Name (CR-022) ── */

/** Which record: its Date and Production / Design Name. */
export interface RecordRef { date: string; designName: string }

export const RECORD_SAME = "The Date and the Production / Design Name are as saved: nothing to change.";
export const RECORD_GONE = "This record was moved or cleared meanwhile. Reload the page.";
export const recordTaken = (to: RecordRef) =>
  `A cleaning record for ${showDate(to.date)}, ${to.designName} is saved already. Choose another date or name, or open that record from Saved records to correct it there.`;
export const RECORD_CLEARED_THERE = "That date and name belong to a record whose rows were all cleared, and they stay with it. Choose another date or name.";

/**
 * What is wrong with moving the record `from` to the Date and Name `to`, before
 * the database is asked. A name that differs in case or spacing only is the
 * same record's, so it can be put right too.
 */
export function moveProblem(from: RecordRef, to: { date: unknown; designName: unknown }): string | null {
  const problem = sessionProblem(to.date, to.designName);
  if (problem) return problem;
  return to.date === from.date && cleanDesignName(to.designName) === from.designName ? RECORD_SAME : null;
}
