"use client";
import { useState, useEffect, useCallback } from "react";
import dynamic from "next/dynamic";
import { Card } from "@/components/ui";
import { fmtDurationLong, formatDate, todayStr } from "@/lib/robo/utils";
import { reportQuery, type ReportMode } from "@/lib/robo/reportQuery";
import { robotDelayPie } from "@/lib/robo/referenceSheet";
import { RoboReportFilters, useRoboBatchOptions } from "@/components/robo/RoboReportFilters";
import { CleaningReport } from "@/components/robo/cleaning/CleaningReport";
import { REPORT_TITLE } from "@/lib/robo/cleaningReport";
import { Glyph, ICON, Notice, SearchButton, control, fieldLabel } from "@/components/robo/downloadsParts";

// The Robot Delay pie pulls in Recharts, so it loads only when a Reference Sheet
// result actually has robot delays — the same next/dynamic pattern the Reports
// charts use to keep the charting library out of this page's first load.
const RobotDelayPie = dynamic(
  () => import("@/components/robo/RobotDelayPie").then((m) => m.RobotDelayPie),
  { ssr: false, loading: () => <div className="h-[210px] animate-pulse rounded-lg bg-slate-50" /> },
);

interface Preview {
  totalSlabs: number;
  totalDelayMins: number;
  delayEvents: number;
}

/** The Reference Sheet — the latest run's summary the API returns. Shown on the
 *  page now rather than written to a file; see the section comment below. */
interface RefPreview {
  found: boolean;
  designName: string;
  batchNo: string | null;
  productionDate: string;
  thickness: number | null;
  totalSlabs: number;
  productionTimeMinutes: number | null;
  totalDelayMins: number;
  avgSlabsPerHour: number | null;
  programs: { robo: string; program: string }[];
  robotDelays: { code: string; description: string; robos: string[]; minutes: number; events: number }[];
}

/** QC Rejection Analysis — what QC rejected in a batch DUE TO THE ROBO LINE
 *  (Spillage and Pattern Problem in QC Line only; see lib/robo/qcRejection.ts). */
interface QcPreview {
  found: boolean;
  batchNo: string;
  produced: number;
  inspected: number;
  roboRejected: number;
  rejectionRatePct: number | null;
  reasons: { reason: string; slabs: number; pct: number }[];
}

function download(url: string) {
  const a = document.createElement("a");
  a.href = url;
  a.download = "";
  a.click();
}

/** One label/value pair in a summary grid. */
function Field({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <p className="text-xs uppercase tracking-wide text-gray-500">{label}</p>
      <p className="mt-0.5 font-semibold text-gray-800">{value}</p>
    </div>
  );
}

/**
 * A subsection's heading: its icon in a tinted tile, the title and a line on
 * what it is for, ruled off from the panel's contents. The same for all four
 * (CR-025), so they read as four parts of one page; `icon` is one of
 * downloadsParts' ICON paths.
 */
function SectionHead({ icon, title, blurb }: { icon: string; title: string; blurb: string }) {
  return (
    <div className="mb-5 flex items-start gap-3 border-b border-gray-200 pb-4">
      <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-brand/10 text-brand ring-1 ring-inset ring-brand/15">
        <Glyph d={icon} />
      </span>
      <div className="min-w-0">
        {/* Bold, in the brand teal, so the four names stand out (the owner's ask). */}
        <h2 className="text-lg font-bold leading-snug tracking-tight text-brand">{title}</h2>
        <p className="mt-0.5 text-sm text-gray-500">{blurb}</p>
      </div>
    </div>
  );
}

/**
 * A figure tile, the one Slab Records' counts and QC's batch figures share.
 * Label at the top, figure at the bottom, so a row of them lines up even
 * when a long label wraps.
 */
function Stat({ label, value, className = "" }: { label: string; value: string; className?: string }) {
  return (
    <div className={`flex flex-col justify-between rounded-xl border border-gray-200/80 bg-slate-50/70 px-4 py-3 ${className}`}>
      <p className="text-xs font-medium uppercase tracking-wide text-gray-500">{label}</p>
      <p className="mt-1.5 break-words text-xl font-semibold tracking-tight text-gray-900 tabular-nums">{value}</p>
    </div>
  );
}

const excelButton =
  "inline-flex h-10 w-full items-center justify-center gap-2 rounded-lg bg-green-700 px-5 text-sm font-semibold text-white shadow-sm transition hover:bg-green-800 disabled:cursor-not-allowed disabled:opacity-50";

/**
 * One of the two Excel files under the filters: what it is, the sheets the
 * workbook holds (as the export routes write them), and its button. The tile
 * tells the two apart at a glance; the buttons are Excel green, a shade
 * darker than the Cleaning sheet's so white on it reads (5:1, not 3.3:1). They
 * keep the browser's own focus ring, like every other button in the ERP.
 */
function ExportCard({ icon, tone, title, blurb, sheets, disabled, empty, onDownload }: {
  icon: string; tone: "brand" | "amber"; title: string; blurb: string; sheets: readonly string[];
  disabled: boolean;
  /** Said under the button while it is greyed out for want of records. Its
   *  line is kept when there is nothing to say, so the two buttons stay level
   *  and neither jumps while the counts reload. */
  empty: string | null;
  onDownload: () => void;
}) {
  const tile = tone === "amber" ? "bg-amber-50 text-amber-600 ring-amber-600/15" : "bg-brand/10 text-brand ring-brand/15";
  return (
    <Card className="flex flex-col">
      <div className="flex items-start gap-3">
        <span className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ring-1 ring-inset ${tile}`}>
          <Glyph d={icon} />
        </span>
        <div className="min-w-0">
          <h3 className="font-semibold text-gray-800">{title}</h3>
          <p className="mt-0.5 text-sm text-gray-500">{blurb}</p>
        </div>
      </div>
      <p className="mt-4 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-gray-500">
        <span className="rounded-md bg-green-50 px-1.5 py-0.5 font-semibold text-green-700 ring-1 ring-inset ring-green-600/20">XLSX</span>
        {sheets.join(" · ")}
      </p>
      <div className="mt-auto pt-5">
        <button onClick={onDownload} disabled={disabled} className={excelButton}>
          <Glyph d={ICON.download} className="h-4 w-4" />
          Download Excel
        </button>
        <p className="mt-2 min-h-4 text-center text-xs text-gray-500">{empty}</p>
      </div>
    </Card>
  );
}

/**
 * Each of the four subsections is a bordered panel of its own, so where one
 * ends and the next begins is plain (the owner's ask). Set once, on the page's
 * direct <section> children, so the sections themselves stay plain elements.
 */
const panels =
  "[&>section]:rounded-2xl [&>section]:border [&>section]:border-gray-300 [&>section]:bg-white [&>section]:p-4 [&>section]:shadow-sm sm:[&>section]:p-6";

/** A search box with its label above it, beside its Search button. */
const searchField = "flex-1 sm:min-w-[15rem] lg:max-w-xl";
const searchRow = "flex flex-wrap items-end gap-x-4 gap-y-3";
/** A heading inside a result: the Reference Sheet's and QC's tables. */
const subhead = "mb-2 text-sm font-semibold text-gray-800";
const tableBox = "overflow-x-auto rounded-lg border border-gray-200";
const tableHead = "border-b border-gray-200 bg-slate-50";
const th = "px-3 py-2 text-left text-xs font-semibold uppercase tracking-wide text-gray-500";
const td = "px-3 py-2 text-sm text-gray-700";

export function DownloadsClient({ slabExports = true, cleaningReport = false }: {
  /**
   * Is Download Slab Records this login's? Owner, 26 Oct 2026: the Robo
   * operator's Downloads page shows "only Reference Sheet and QC Rejection
   * Analysis. Completely hide and restrict Download Slab Records." The other
   * two cards are not conditional and are not meant to be.
   *
   * Read from the session on the server and handed down (app/robo/downloads),
   * because a client component that decided its own permissions would be
   * deciding them from something the browser can change. This hides a card;
   * the two export endpoints refuse the request themselves (roboSlabExportGate)
   * and the edge refuses the path before that (routeCaps.plantOperatorRefused).
   *
   * Defaulted to true so the prop is additive: every existing render of this
   * component — and there is one — keeps the page it had.
   */
  slabExports?: boolean;
  /** The Cleaning Check Sheet report (CR-012): the incharge's, hidden and
   *  refused for the tablet exactly as the card above it is. */
  cleaningReport?: boolean;
}) {
  const [mode, setMode] = useState<ReportMode>("ALL");
  const [date, setDate] = useState<string>(todayStr());
  const [from, setFrom] = useState<string>("");
  const [to, setTo] = useState<string>("");
  const [batch, setBatch] = useState<string>("");
  const batchOptions = useRoboBatchOptions(setBatch);
  const [preview, setPreview] = useState<Preview | null>(null);
  const [loading, setLoading] = useState(true);

  // ── Reference Sheet: a design-name lookup independent of the filters above ──
  const [refDesign, setRefDesign] = useState("");
  const [refLoading, setRefLoading] = useState(false);
  const [refResult, setRefResult] = useState<RefPreview | null>(null);
  const [refSearched, setRefSearched] = useState(false);

  const searchRef = useCallback(async () => {
    const q = refDesign.trim();
    if (!q) return;
    setRefLoading(true);
    setRefSearched(true);
    try {
      const res = await fetch(`/api/robo/reference/summary?design=${encodeURIComponent(q)}`);
      const data: RefPreview | null = res.ok ? await res.json() : null;
      setRefResult(data && data.found ? data : null);
    } catch {
      setRefResult(null);
    } finally {
      setRefLoading(false);
    }
  }, [refDesign]);

  // ── QC Rejection Analysis: a batch-number lookup into the QC module ─────────
  const [qcBatch, setQcBatch] = useState("");
  const [qcLoading, setQcLoading] = useState(false);
  const [qcResult, setQcResult] = useState<QcPreview | null>(null);
  const [qcSearched, setQcSearched] = useState(false);

  const searchQc = useCallback(async () => {
    const q = qcBatch.trim();
    if (!q) return;
    setQcLoading(true);
    setQcSearched(true);
    try {
      const res = await fetch(`/api/robo/qc-rejections?batch=${encodeURIComponent(q)}`);
      const data: QcPreview | null = res.ok ? await res.json() : null;
      setQcResult(data && data.found ? data : null);
    } catch {
      setQcResult(null);
    } finally {
      setQcLoading(false);
    }
  }, [qcBatch]);

  const loadPreview = useCallback(async (qs: string) => {
    // The counts belong to the card below; not fetched where it is not drawn.
    // /api/robo/reports/summary is the Reports page's endpoint too and is open
    // to the tablet — this is a pointless request, not a refused one.
    if (!slabExports) return;
    setLoading(true);
    const res = await fetch(`/api/robo/reports/summary${qs}`);
    const data: Preview | null = res.ok ? await res.json() : null;
    setPreview(data);
    setLoading(false);
  }, [slabExports]);

  const query = reportQuery({ mode, date, from, to, batch });
  useEffect(() => {
    const t = setTimeout(() => loadPreview(query), 250);
    return () => clearTimeout(t);
  }, [query, loadPreview]);

  const dateScope =
    mode === "ALL" ? "All production records to date"
    : mode === "DATE" ? `Records for ${formatDate(date)}`
    : `Records from ${from ? formatDate(from) : "the start"} to ${to ? formatDate(to) : "now"}`;
  const scopeLabel = batch.trim() ? `${dateScope} · Batch ${batch.trim()}` : dateScope;

  const hasProduction = (preview?.totalSlabs ?? 0) > 0;
  const hasDelays = (preview?.delayEvents ?? 0) > 0;

  return (
    // CR-025: every subsection is a bordered panel the page's width, and the
    // boxes inside keep to a readable width of their own, so a wide screen is
    // used without stretching a search box across it.
    <div className={`space-y-6 ${panels}`}>
      {/* ═══ 1. DOWNLOAD SLAB RECORDS ═══════════════════════════════════════ */}
      {/* Renamed only. The filters, the two exports and the query they share are
          untouched — the brief was explicit that this section keeps working
          exactly as it does.
          NOT DRAWN AT ALL for the line tablet (slabExports), rather than drawn
          with disabled buttons: the owner asked for it to be hidden, and a
          greyed-out card still tells the floor what it is missing. Its border
          is its own (no divider between panels), so nothing of it is left. */}
      {slabExports && (
      <section>
        <SectionHead
          icon={ICON.register}
          title="Download Slab Records"
          blurb="Export robo production and delay records to Excel for the selected filter."
        />

        <div className="space-y-5">
          <Card>
            <div className="mb-4 flex items-center gap-2">
              <Glyph d={ICON.filter} className="h-4 w-4 text-gray-400" />
              <h3 className="font-semibold text-gray-800">Filters</h3>
            </div>
            <RoboReportFilters
              layout="fields"
              mode={mode} setMode={setMode}
              date={date} setDate={setDate}
              from={from} setFrom={setFrom}
              to={to} setTo={setTo}
              batch={batch} setBatch={setBatch}
              batchOptions={batchOptions}
            />

            {/* What the filters select, and how much of it there is: the counts
                both files below are made from. */}
            <div className="-mx-5 mt-5 border-t border-gray-100 px-5 pt-4">
              <p className="flex items-center gap-1.5 text-xs text-gray-500">
                <Glyph d={ICON.calendar} className="h-3.5 w-3.5 text-gray-400" />
                {scopeLabel}
              </p>
              <div className="mt-3 grid grid-cols-2 gap-3 lg:grid-cols-3">
                {[
                  { label: "Production Records", value: loading ? "…" : String(preview?.totalSlabs ?? 0) },
                  { label: "Delay Records", value: loading ? "…" : String(preview?.delayEvents ?? 0) },
                  { label: "Total Delay Duration", value: loading ? "…" : fmtDurationLong(preview?.totalDelayMins ?? 0) },
                ].map((s, i) => (
                  // Two counts side by side and the duration under them on a
                  // narrow screen, so the long duration never squeezes into a third.
                  <Stat key={s.label} label={s.label} value={s.value} className={i === 2 ? "col-span-2 lg:col-span-1" : ""} />
                ))}
              </div>
            </div>
          </Card>

          <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
            <ExportCard
              icon={ICON.production}
              tone="brand"
              title="Complete Production"
              blurb="Every slab record for the selected filter, with the setup each one ran under."
              sheets={["Production Records", "Production Setup"]}
              onDownload={() => download(`/api/robo/exports/production${query}`)}
              disabled={loading || !hasProduction}
              empty={!loading && !hasProduction ? "No production records for this filter" : null}
            />
            <ExportCard
              icon={ICON.delays}
              tone="amber"
              title="Delay List"
              blurb="Every delay for the selected filter with its duration, and the totals for each date."
              sheets={["Delay List", "Date-wise Totals"]}
              onDownload={() => download(`/api/robo/exports/delays${query}`)}
              disabled={loading || !hasDelays}
              empty={!loading && !hasDelays ? "No delay records for this filter" : null}
            />
          </div>
        </div>
      </section>
      )}

      {/* ═══ 2. CLEANING CHECK SHEET - AFTER PRODUCTION (CR-012) ════════════ */}
      {cleaningReport && (
        <section>
          <CleaningReport heading={
            <SectionHead
              icon={ICON.cleaning}
              title={REPORT_TITLE}
              blurb="Find a saved cleaning record by its date and production / design name, view the complete check sheet and download it."
            />
          } />
        </section>
      )}

      {/* ═══ 3. REFERENCE SHEET ═════════════════════════════════════════════ */}
      {/* ON THE PAGE, NOT IN A FILE. This used to show four figures and put the
          rest — programs and robot delays — in an Excel download, so the two
          things an operator setting up a repeat run actually needs were the two
          they had to open a spreadsheet to read. Everything is here now and the
          download is gone. */}
      <section>
        <SectionHead
          icon={ICON.reference}
          title="Reference Sheet"
          blurb="Search a design to see its latest production run — setup, output and the robot delays that occurred."
        />

        <Card className="flex flex-col">
          <div className={searchRow}>
            <div className={searchField}>
              <label htmlFor="reference-design" className={`mb-1.5 block ${fieldLabel}`}>Design Name</label>
              <input
                id="reference-design"
                type="text"
                value={refDesign}
                onChange={(e) => { setRefDesign(e.target.value); setRefSearched(false); setRefResult(null); }}
                onKeyDown={(e) => { if (e.key === "Enter") searchRef(); }}
                placeholder="e.g. Costa"
                className={`${control} w-full`}
              />
            </div>
            <SearchButton onClick={searchRef} disabled={!refDesign.trim() || refLoading} busy={refLoading} />
          </div>

          {refSearched && !refLoading && !refResult && (
            <Notice>No previous production record found</Notice>
          )}

          {refResult && (
            <div className="mt-5 space-y-5">
              <div className="rounded-xl border border-gray-200/80 bg-slate-50/70 p-4">
                <p className="text-xs font-semibold uppercase tracking-wide text-gray-500">Latest production run</p>
                <div className="mt-3 grid grid-cols-2 gap-x-4 gap-y-3 text-sm sm:grid-cols-3 lg:grid-cols-4">
                  <Field label="Design" value={refResult.designName} />
                  <Field label="Batch No." value={refResult.batchNo ?? "-"} />
                  <Field label="Production Date" value={refResult.productionDate ? formatDate(refResult.productionDate) : "-"} />
                  <Field label="Thickness" value={refResult.thickness != null ? `${refResult.thickness} cm` : "-"} />
                  {/* These four are Reports' own figures for this batch
                      (lib/robo/reportSummary.ts), shown in Reports' own labels
                      and format, so the two screens read identically. */}
                  <Field label="Total Slabs Produced" value={String(refResult.totalSlabs)} />
                  <Field label="Total Production Time" value={refResult.productionTimeMinutes != null ? fmtDurationLong(refResult.productionTimeMinutes) : "—"} />
                  <Field label="Total Delays" value={fmtDurationLong(refResult.totalDelayMins)} />
                  <Field label="Avg Slabs/hour" value={refResult.avgSlabsPerHour != null ? String(refResult.avgSlabsPerHour) : "—"} />
                </div>
              </div>

              {/* Programs — what the Robos were set to for this run. */}
              <div>
                <p className={subhead}>Programs used</p>
                {refResult.programs.length === 0 ? (
                  <p className="text-sm text-gray-500">No program recorded for this run.</p>
                ) : (
                  <div className={tableBox}>
                    <table className="w-full">
                      <thead className={tableHead}><tr><th className={th}>Robo</th><th className={th}>Program</th></tr></thead>
                      <tbody className="divide-y divide-gray-100">
                        {refResult.programs.map((p, i) => (
                          <tr key={`${p.robo}-${p.program}-${i}`}>
                            <td className={`${td} font-medium text-gray-800`}>{p.robo}</td>
                            <td className={td}>{p.program}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>

              {/* Robot delays — every Section G code that occurred in the batch,
                  longest total duration first, then their share as a pie. */}
              <div>
                <p className={subhead}>
                  Robot delays in this batch — longest first{" "}
                  <span className="font-normal text-gray-500">(Delay Codes → Section G)</span>
                </p>
                {refResult.robotDelays.length === 0 ? (
                  <p className="text-sm text-gray-500">No robot delays were recorded for this batch.</p>
                ) : (
                  <>
                  <div className={tableBox}>
                    <table className="w-full">
                      <thead className={tableHead}>
                        <tr>
                          <th className={th}>Code</th><th className={th}>Delay</th><th className={th}>Robo</th>
                          <th className={`${th} text-right`}>Times</th><th className={`${th} text-right`}>Duration</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-gray-100">
                        {refResult.robotDelays.map((d) => (
                          <tr key={d.code}>
                            <td className={`${td} font-semibold text-gray-800`}>{d.code}</td>
                            <td className={td}>{d.description}</td>
                            <td className={`${td} text-gray-500`}>{d.robos.length ? d.robos.join(", ") : "-"}</td>
                            <td className={`${td} text-right`}>{d.events}</td>
                            <td className={`${td} text-right`}>{fmtDurationLong(d.minutes)}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                  {/* Their share of the batch's robot delay time: 1–3 slices, or the
                      top 3 by duration when there are more — the table above
                      still lists every one. */}
                  <div className="mt-5">
                    <p className={subhead}>Robot delay share</p>
                    <RobotDelayPie pie={robotDelayPie(refResult.robotDelays)} />
                  </div>
                  </>
                )}
              </div>
            </div>
          )}
        </Card>
      </section>

      {/* ═══ 4. QC REJECTION ANALYSIS ═══════════════════════════════════════ */}
      {/* Read-only, from the QC module. ROBO-LINE FAULTS ONLY: Spillage and
          Pattern Problem in QC Line are the only QC faults counted or shown
          here (owner's decision 2026-09-25) — every other fault is left out so
          nothing reads as caused by the Robo line when it was not. See
          lib/robo/qcRejection.ts for the matching rules. */}
      <section>
        <SectionHead
          icon={ICON.qc}
          title="QC Rejection Analysis"
          blurb="Search a batch number to see how many slabs QC rejected due to the Robo line — Spillage and Pattern Problem in QC Line only."
        />

        <Card className="flex flex-col">
          <div className={searchRow}>
            <div className={searchField}>
              <label htmlFor="qc-batch" className={`mb-1.5 block ${fieldLabel}`}>Batch Number</label>
              <input
                id="qc-batch"
                type="text"
                value={qcBatch}
                onChange={(e) => { setQcBatch(e.target.value); setQcSearched(false); setQcResult(null); }}
                onKeyDown={(e) => { if (e.key === "Enter") searchQc(); }}
                placeholder="e.g. D-1449 or 1449"
                className={`${control} w-full`}
              />
            </div>
            <SearchButton onClick={searchQc} disabled={!qcBatch.trim() || qcLoading} busy={qcLoading} />
          </div>

          {qcSearched && !qcLoading && !qcResult && (
            <Notice>No production or QC record found for that batch number</Notice>
          )}

          {qcResult && (
            <div className="mt-5 space-y-5">
              <div>
                <p className="mb-3 text-xs font-semibold uppercase tracking-wide text-gray-500">Batch {qcResult.batchNo}</p>
                {/* Four KPI tiles — the same tile Slab Records' counts use. Two
                    by two until the screen is wide enough for the long third
                    label to sit in a quarter of it. */}
                <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
                  {[
                    { label: "Total Slabs Produced", value: String(qcResult.produced) },
                    { label: "QC Inspected", value: String(qcResult.inspected) },
                    { label: "Total Rejected Slabs due to robots/robo line", value: String(qcResult.roboRejected) },
                    {
                      label: "Rejection Rate",
                      value: qcResult.rejectionRatePct != null ? `${qcResult.rejectionRatePct}%` : "-",
                    },
                  ].map((k) => (
                    <Stat key={k.label} label={k.label} value={k.value} />
                  ))}
                </div>
                {/* The rate is of every slab PRODUCED (the owner's formula). QC
                    lags the line, so while a batch is still being inspected the
                    rate can rise — said here rather than left to be read as final. */}
                {qcResult.inspected < qcResult.produced && (
                  <p className="mt-2 text-xs text-gray-500">
                    QC has inspected {qcResult.inspected} of the {qcResult.produced} slabs produced so far —{" "}
                    {qcResult.produced - qcResult.inspected} have not reached QC yet, so the rejection rate can still
                    rise.
                  </p>
                )}
              </div>

              <div>
                <p className={subhead}>Robo-line rejection reasons</p>
                <div className={tableBox}>
                  <table className="w-full">
                    <thead className={tableHead}>
                      <tr>
                        <th className={th}>Robo-line Rejection Reason</th>
                        <th className={`${th} text-right`}>No. of Slabs</th>
                        <th className={`${th} text-right`}>Percentage</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-gray-100">
                      {qcResult.reasons.map((r) => (
                        <tr key={r.reason}>
                          <td className={`${td} text-gray-800`}>{r.reason}</td>
                          <td className={`${td} text-right`}>{r.slabs}</td>
                          <td className={`${td} text-right`}>{r.pct}%</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                <p className="mt-2 text-xs text-gray-500">
                  {qcResult.roboRejected === 0 ? (
                    "No slabs in this batch were rejected for Spillage or Pattern Problem in QC Line."
                  ) : (
                    <>
                      Percentage is of the {qcResult.roboRejected} slab{qcResult.roboRejected === 1 ? "" : "s"}{" "}
                      rejected due to the Robo line.
                      {/* One slab can carry both faults, so the rows can sum past
                          the total — said only when it actually happens. */}
                      {qcResult.reasons.reduce((n, r) => n + r.slabs, 0) > qcResult.roboRejected &&
                        ` A slab can carry both faults, so the counts add up to more than ${qcResult.roboRejected}.`}
                    </>
                  )}
                </p>
              </div>
            </div>
          )}
        </Card>
      </section>
    </div>
  );
}
