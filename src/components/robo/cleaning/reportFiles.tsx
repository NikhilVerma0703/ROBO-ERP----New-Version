"use client";
/** The Cleaning report's files: how one is fetched and saved, and the two buttons inside a remarks view (CR-014). */
import { useState } from "react";
import type { RemarkReportId } from "@/lib/robo/cleaningRemarks";

export const UNREACHABLE = "The server could not be reached. Check the connection and try again.";
export const fileButton = "rounded-lg px-5 py-2.5 text-sm font-semibold tracking-wide text-white transition disabled:cursor-not-allowed disabled:opacity-50";
export const reportQuery = (date: string, design: string) => new URLSearchParams({ date, design }).toString();
export type ReportFormat = "excel" | "pdf";

/** Saves a file of the record. Answers with what went wrong, or "". */
export async function saveReport(date: string, design: string, format: ReportFormat, remarks?: RemarkReportId): Promise<string> {
  try {
    const res = await fetch(`/api/robo/exports/cleaning?${reportQuery(date, design)}&format=${format}${remarks ? `&remarks=${remarks}` : ""}`, { cache: "no-store" });
    if (!res.ok) return (await res.json().catch(() => ({}))).error || "The file could not be made. Try again.";
    const url = URL.createObjectURL(await res.blob());
    const a = document.createElement("a");
    a.href = url;
    a.download = /filename="([^"]+)"/.exec(res.headers.get("Content-Disposition") ?? "")?.[1] ?? "";
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 60_000);
    return "";
  } catch { return UNREACHABLE; }
}

const PREPARING = "Preparing…";

/**
 * Download Excel and Download PDF of a record, or of one kind of its remarks.
 * Each button is busy on its own: pressing one leaves the other as it is
 * (CR-022), and a button keeps its width while it says it is preparing, so
 * its neighbour never moves under the pointer.
 */
export function FileButtons({ date, design, remarks, none = false, onError }: {
  date: string; design: string; remarks?: RemarkReportId;
  /** Nothing to put in the files: both greyed out. */
  none?: boolean;
  onError: (problem: string) => void;
}) {
  const [making, setMaking] = useState<readonly ReportFormat[]>([]);
  const download = async (format: ReportFormat) => {
    setMaking((m) => [...m, format]);
    onError("");
    const problem = await saveReport(date, design, format, remarks);
    if (problem) onError(problem);
    setMaking((m) => m.filter((f) => f !== format));
  };
  const button = (format: ReportFormat, label: string, color: string) => {
    const busy = making.includes(format);
    return (
      <button type="button" onClick={() => void download(format)} disabled={none || busy} aria-busy={busy} className={`${fileButton} ${color} grid justify-items-center`}>
        {/* The longer of the two texts holds the width; the one shown stands over it. */}
        {[label, PREPARING].map((t) => <span key={t} aria-hidden className="invisible col-start-1 row-start-1">{t}</span>)}
        <span className="col-start-1 row-start-1">{busy ? PREPARING : label}</span>
      </button>
    );
  };
  return (
    <>
      {button("excel", "Download Excel", "bg-green-600 hover:bg-green-700")}
      {button("pdf", "Download PDF", "bg-red-600 hover:bg-red-700")}
    </>
  );
}

/** Download Excel and Download PDF of one kind of remark, above its records. */
export function RemarksDownloads({ date, design, remarks, none }: { date: string; design: string; remarks: RemarkReportId; none: boolean }) {
  const [error, setError] = useState("");
  return (
    <div className="mb-4">
      <div className="flex flex-wrap gap-2 sm:justify-end">
        <FileButtons date={date} design={design} remarks={remarks} none={none} onError={setError} />
      </div>
      {error && <p role="alert" className="mt-3 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p>}
    </div>
  );
}
