/**
 * Downloads → Cleaning Check Sheet - After Production (CR-012): what the Excel
 * and the PDF have in common. Both are the Cleaning page on paper: the same
 * figures, sections, columns and colours, without the Action column.
 */
import { COMPLETED, ONGOING, PENDING, cleaningKpis, type PointStatus, type PointView, type SessionView } from "./cleaning.ts";

export const REPORT_TITLE = "CLEANING CHECK SHEET - AFTER PRODUCTION";

/** The sheet's nine columns, in the page's order. */
export const REPORT_COLUMNS = [
  "S.No.", "Cleaning / Inspection Point", "Current Status", "Operator Name", "Shift", "Date & Time",
  "Remarks for Maintenance", "Remarks for Production", "Reference Photo",
] as const;

/** A reference photo made ready for a file. */
export interface ReportPhoto { jpeg: Uint8Array; width: number; height: number }
/** By photo id. One that could not be read is not in it. */
export type ReportPhotos = ReadonlyMap<string, ReportPhoto>;

/** The page's colours, as hex. */
export const INK = {
  brand: "0F4C5C", white: "FFFFFF", black: "111827", text: "1F2937", muted: "6B7280", line: "D1D5DB", head: "F3F4F6",
} as const;
export const STATUS_COLORS: Record<PointStatus, { fill: string; text: string; row: string }> = {
  [PENDING]: { fill: "FEF2F2", text: "B91C1C", row: "FFFFFF" },
  [ONGOING]: { fill: "FDE047", text: "422006", row: "FEFCE8" },
  [COMPLETED]: { fill: "16A34A", text: "FFFFFF", row: "F0FDF4" },
};
/** The status word beside the names of an update, dark enough to read on the row. */
export const STATUS_WORD: Record<PointStatus, string> = { [PENDING]: "B91C1C", [ONGOING]: "854D0E", [COMPLETED]: "15803D" };
export const STATUS_NAME: Record<PointStatus, string> = { [PENDING]: "Pending", [ONGOING]: "Ongoing", [COMPLETED]: "Completed" };

export interface ReportKpi { label: string; value: number | string; bar: string; number: string; fill: string }

/** The seven cards with their values, in the page's order and colours. */
export function reportKpis(points: readonly PointView[]): ReportKpi[] {
  const k = cleaningKpis(points), fill = INK.white;
  return [
    { label: "Total Points", value: k.total, bar: "000000", number: "000000", fill },
    { label: "Pending", value: k.pending, bar: "DC2626", number: "DC2626", fill },
    { label: "Ongoing", value: k.ongoing, bar: "FACC15", number: "A16207", fill: "FEFCE8" },
    { label: "Completed", value: k.completed, bar: "16A34A", number: "16A34A", fill },
    { label: "Completion Percentage", value: `${k.percent}%`, bar: INK.brand, number: INK.brand, fill },
    { label: "Remarks for Maintenance", value: k.maintenance, bar: "9CA3AF", number: INK.black, fill },
    { label: "Remarks for Production", value: k.production, bar: "9CA3AF", number: INK.black, fill },
  ];
}

/** "Cleaning-Check-Sheet_2026-12-02_GLENCOE.pdf" */
export function reportFileName(s: Pick<SessionView, "date" | "designName">, extension: string, report = "Cleaning-Check-Sheet"): string {
  const design = s.designName.normalize("NFKD").replace(/[^A-Za-z0-9]+/g, "-").replace(/^-+|-+$/g, "") || "record";
  return `${report}_${s.date}_${design}.${extension}`;
}

/** Width and height that fit a box, never larger than the box, the photo's shape kept. */
export function fitBox(photo: { width: number; height: number }, w: number, h: number): { w: number; h: number } {
  const k = Math.min(w / photo.width, h / photo.height);
  return { w: photo.width * k, h: photo.height * k };
}

/** Said in place of photos a file cannot carry (a HEIC that was never edited). */
export const missingPhotos = (n: number) => (n ? `${n} photo${n === 1 ? "" : "s"} to be viewed in the ERP` : "");
