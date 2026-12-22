/**
 * Downloads → Cleaning Check Sheet, one kind of remark as a file of its own
 * (CR-014): what its Excel and its PDF have in common. The rows are the ones the
 * card "Remarks for Maintenance" or "Remarks for Production" opens on, no others.
 * Each row ends with the reference photos of its point (CR-022).
 */
import {
  MAINTENANCE, PRODUCTION, bySection, pointsOfKpi, remarkOf, showDate,
  type PointView, type RemarkKind, type SessionView, type Stamp,
} from "./cleaning.ts";

export interface RemarkReport { kind: RemarkKind; title: string; column: string; file: string }

/** By the word the address and the KPI card know them by. */
export const REMARK_REPORTS = {
  maintenance: { kind: MAINTENANCE, title: "MAINTENANCE REMARKS - CLEANING AFTER PRODUCTION", column: "Remarks for Maintenance", file: "Cleaning-Maintenance-Remarks" },
  production: { kind: PRODUCTION, title: "PRODUCTION REMARKS - CLEANING AFTER PRODUCTION", column: "Remarks for Production", file: "Cleaning-Production-Remarks" },
} as const satisfies Record<string, RemarkReport>;
export type RemarkReportId = keyof typeof REMARK_REPORTS;

export const isRemarkReport = (v: unknown): v is RemarkReportId => typeof v === "string" && Object.hasOwn(REMARK_REPORTS, v);

/** The ten headings: the nine of text, the ninth naming the kind of remark, then the photos (CR-022). */
export const remarkColumns = (id: RemarkReportId): string[] => [
  "S.No.", "Date", "Production / Design Name", "Robo / Section Name", "Cleaning / Inspection Point", "Operator Name", "Shift", "Date & Time",
  REMARK_REPORTS[id].column, REMARK_PHOTO_COLUMN,
];
export const REMARK_PHOTO_COLUMN = "Reference Photo";
/** The columns read from the left; the short ones stand in the middle. */
export const LEFT_COLUMNS: ReadonlySet<number> = new Set([2, 3, 4, 5, 8]);

/**
 * Who was on the point when a remark was written. A remark is saved without
 * operators of its own, so it is the status update it was saved with or after;
 * for one written before any status, the first update that followed.
 */
export function operatorsAt(p: Pick<PointView, "updates">, at: Pick<Stamp, "date" | "time">): string {
  const key = (s: Pick<Stamp, "date" | "time">) => `${s.date} ${s.time}`;
  const u = p.updates.filter((x) => key(x) <= key(at)).at(-1) ?? p.updates[0];
  return u ? u.operators.map((o) => o.name).join(", ") : "-";
}

/** The points with a remark of that kind, in the sheet's order: one row each. */
export const remarkPoints = (session: Pick<SessionView, "points">, id: RemarkReportId): PointView[] =>
  bySection(pointsOfKpi(session.points, id)).flatMap((s) => s.points);

/** One row per remark: its nine texts, then the ids of its point's reference photos, as the page shows them. */
export interface RemarkRow { cells: string[]; photoIds: string[] }

/** The rows of the file, in the sheet's order. The Shift and the Date & Time are the remark's own. */
export function remarkRows(session: Pick<SessionView, "date" | "designName" | "points">, id: RemarkReportId): RemarkRow[] {
  return remarkPoints(session, id).map((p, i) => {
    const r = remarkOf(p, REMARK_REPORTS[id].kind)!;
    return {
      cells: [
        String(i + 1), showDate(session.date), session.designName, p.sectionName, p.pointName, operatorsAt(p, r),
        r.shift, `${showDate(r.date)}\n${r.time}`, r.text,
      ],
      photoIds: p.photos.map((f) => f.id),
    };
  });
}
