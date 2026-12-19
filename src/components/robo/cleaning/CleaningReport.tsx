"use client";
/**
 * Downloads → Cleaning Check Sheet - After Production (CR-012), the incharge's:
 * find a saved record by its Date and Production / Design Name, read the whole
 * sheet, take it as Excel or PDF, or open it on the Cleaning page to correct it.
 */
import { useEffect, useMemo, useState, type ReactNode } from "react";
import { Card } from "@/components/ui";
import { bySection, designKeyOf, showDate, stampOf, type CleaningPhotoView, type PointView, type SessionView } from "@/lib/robo/cleaning";
import { CleaningKpis } from "./CleaningKpis";
import { CleaningSection, readOnlyActions } from "./CleaningSection";
import { DesignNameField } from "./DesignNameField";
import { PhotoDialog } from "./dialogs";
import { stampText } from "./parts";

const UNREACHABLE = "The server could not be reached. Check the connection and try again.";
const label = "mb-1 block text-sm font-medium text-gray-700";
const box = "w-full rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm focus:border-brand focus:outline-none";
const btn = "rounded-lg px-5 py-2.5 text-sm font-semibold tracking-wide text-white transition disabled:cursor-not-allowed disabled:opacity-50";
const query = (date: string, design: string) => new URLSearchParams({ date, design }).toString();

export function CleaningReport({ heading }: { heading: ReactNode }) {
  const [saved, setSaved] = useState<{ date: string; designName: string }[] | null>(null);
  const [date, setDate] = useState("");
  const [design, setDesign] = useState("");
  const [sheet, setSheet] = useState<SessionView | null>(null);
  const [busy, setBusy] = useState<"search" | "excel" | "pdf" | null>(null);
  const [error, setError] = useState("");
  const [photo, setPhoto] = useState<{ point: PointView; photo: CleaningPhotoView } | null>(null);

  useEffect(() => {
    fetch("/api/robo/cleaning/report", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error("failed"))))
      .then((d) => setSaved(d.sessions))
      .catch(() => { setSaved([]); setError("The saved cleaning records could not be loaded. Reload the page to try again."); });
  }, []);

  /* Each box narrows the other: a date lists the names saved on it, a name puts
     its own dates first. One record left is filled in. */
  const all = useMemo(() => saved ?? [], [saved]);
  const same = (a: string, b: string) => designKeyOf(a) === designKeyOf(b);
  const names = useMemo(() => {
    const out = new Map<string, string>();
    for (const s of all) if ((!date || s.date === date) && !out.has(designKeyOf(s.designName))) out.set(designKeyOf(s.designName), s.designName);
    return [...out.values()];
  }, [all, date]);
  const dates = useMemo(() => [...new Set(all.map((s) => s.date))], [all]);
  const own = design ? dates.filter((d) => all.some((s) => s.date === d && same(s.designName, design))) : [];
  const other = dates.filter((d) => !own.includes(d));

  const pickDate = (d: string) => {
    const there = all.filter((s) => s.date === d);
    setDate(d);
    setSheet(null); setError("");
    if (d && !there.some((s) => same(s.designName, design))) setDesign(there.length === 1 ? there[0].designName : "");
  };
  const pickDesign = (n: string) => {
    const there = all.filter((s) => same(s.designName, n));
    setDesign(n);
    setSheet(null); setError("");
    if (!there.some((s) => s.date === date)) setDate(there.length === 1 ? there[0].date : "");
  };

  const search = async () => {
    setBusy("search"); setError(""); setSheet(null);
    try {
      const res = await fetch(`/api/robo/cleaning/report?${query(date, design)}`, { cache: "no-store" });
      const data = await res.json();
      if (res.ok) setSheet(data.session);
      else setError(data.error);
    } catch { setError(UNREACHABLE); }
    setBusy(null);
  };

  const download = async (format: "excel" | "pdf") => {
    if (!sheet) return;
    setBusy(format); setError("");
    try {
      const res = await fetch(`/api/robo/exports/cleaning?${query(sheet.date, sheet.designName)}&format=${format}`, { cache: "no-store" });
      if (!res.ok) throw new Error((await res.json().catch(() => ({}))).error || "The file could not be made. Try again.");
      const url = URL.createObjectURL(await res.blob());
      const a = document.createElement("a");
      a.href = url;
      a.download = /filename="([^"]+)"/.exec(res.headers.get("Content-Disposition") ?? "")?.[1] ?? "";
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 60_000);
    } catch (e) { setError(e instanceof TypeError ? UNREACHABLE : (e as Error).message); }
    setBusy(null);
  };

  const actions = readOnlyActions((point, p) => setPhoto({ point, photo: p }));
  const option = (d: string) => <option key={d} value={d}>{showDate(d)}</option>;

  return (
    <>
      <div className="max-w-3xl">
        {heading}
        <Card className="flex flex-col">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
            <div className="sm:w-48">
              <label htmlFor="report-date" className={label}>Date</label>
              <select id="report-date" value={date} disabled={!saved} onChange={(e) => pickDate(e.target.value)} className={box}>
                <option value="">{saved ? "Select the date" : "Loading…"}</option>
                {own.length > 0 && other.length > 0
                  ? <><optgroup label={design}>{own.map(option)}</optgroup><optgroup label="Other dates">{other.map(option)}</optgroup></>
                  : dates.map(option)}
              </select>
            </div>
            <div className="min-w-0 flex-1">
              <label htmlFor="report-design" className={label}>PRODUCTION / DESIGN NAME</label>
              <DesignNameField id="report-design" value={design} recent={names} names={[]} addNew={false} className={box}
                placeholder="Search a saved production / design name" onCommit={pickDesign} />
            </div>
            <button type="button" onClick={() => void search()} disabled={!date || !design || busy !== null} className={`${btn} bg-brand hover:bg-brand/90`}>
              {busy === "search" ? "Searching…" : "🔍 Search"}
            </button>
          </div>
          {saved?.length === 0 && !error && <p className="mt-4 text-sm text-gray-500">No cleaning record has been saved yet.</p>}
          {error && <p role="alert" className="mt-4 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p>}
        </Card>
      </div>

      {sheet && (
        <div className="mt-6 space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-gray-200 bg-white p-4 shadow-sm">
            <div className="min-w-0">
              <p className="break-words text-base font-semibold text-gray-900">{showDate(sheet.date)}, {sheet.designName}</p>
              {sheet.startedAt && sheet.lastSavedAt && <p className="mt-0.5 text-sm text-gray-600">Started {stampText(sheet.startedAt)}; last saved {stampText(sheet.lastSavedAt)}.</p>}
            </div>
            <div className="flex flex-wrap gap-2">
              <a href={`/robo/cleaning?${query(sheet.date, sheet.designName)}`} className="rounded-lg border border-gray-300 bg-white px-5 py-2.5 text-sm font-semibold text-gray-700 transition hover:bg-gray-50">Edit in Cleaning page</a>
              <button type="button" onClick={() => void download("excel")} disabled={busy !== null} className={`${btn} bg-green-600 hover:bg-green-700`}>{busy === "excel" ? "Preparing…" : "Download Excel"}</button>
              <button type="button" onClick={() => void download("pdf")} disabled={busy !== null} className={`${btn} bg-red-600 hover:bg-red-700`}>{busy === "pdf" ? "Preparing…" : "Download PDF"}</button>
            </div>
          </div>
          {/* In a div of its own: its full-screen list must not take the stack's margin. */}
          <div>
            <CleaningKpis points={sheet.points} record={`${showDate(sheet.date)}, ${sheet.designName}`}
              onGoTo={(key) => requestAnimationFrame(() => document.getElementById(`cleaning-${key}`)?.scrollIntoView({ behavior: "smooth", block: "center" }))} />
          </div>
          {bySection(sheet.points).map((s, i) => (
            <CleaningSection key={s.key} readOnly letter={String.fromCharCode(65 + i)} name={s.name} points={s.points} operators={[]} drafts={{}}
              now={stampOf(new Date())} disabled saving={null} flash={null} actions={actions} />
          ))}
        </div>
      )}
      {photo && <PhotoDialog point={photo.point} photo={photo.photo} onClose={() => setPhoto(null)} />}
    </>
  );
}
