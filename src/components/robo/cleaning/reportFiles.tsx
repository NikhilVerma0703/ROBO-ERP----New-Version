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

/** Download Excel and Download PDF of one kind of remark, above its records. */
export function RemarksDownloads({ date, design, remarks, none }: { date: string; design: string; remarks: RemarkReportId; none: boolean }) {
  const [busy, setBusy] = useState<ReportFormat | null>(null);
  const [error, setError] = useState("");
  const download = async (format: ReportFormat) => {
    setBusy(format); setError("");
    setError(await saveReport(date, design, format, remarks));
    setBusy(null);
  };
  return (
    <div className="mb-4">
      <div className="flex flex-wrap gap-2 sm:justify-end">
        <button type="button" onClick={() => void download("excel")} disabled={none || busy !== null} className={`${fileButton} bg-green-600 hover:bg-green-700`}>{busy === "excel" ? "Preparing…" : "Download Excel"}</button>
        <button type="button" onClick={() => void download("pdf")} disabled={none || busy !== null} className={`${fileButton} bg-red-600 hover:bg-red-700`}>{busy === "pdf" ? "Preparing…" : "Download PDF"}</button>
      </div>
      {error && <p role="alert" className="mt-3 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p>}
    </div>
  );
}
