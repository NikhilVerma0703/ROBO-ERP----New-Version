"use client";
/** The Cleaning page's three other dialogs: a point's history, a photo, the records kept (CR-011). */
import { useEffect, useState } from "react";
import {
  MAINTENANCE, PRODUCTION, showDate,
  type CleaningPhotoView, type PointView, type RemarkKind, type Stamp,
} from "@/lib/robo/cleaning";
import { Dialog, ShiftMark, StatusBadge, namesOf, stampText } from "./parts";
import { photoUrl } from "./types";

/** Everything saved on one point, oldest first. Nothing here can be changed. */
export function HistoryDialog({ point, onClose }: { point: PointView; onClose: () => void }) {
  const block = (title: string, kind: RemarkKind) => {
    const remarks = point.remarks.filter((r) => r.kind === kind);
    return remarks.length > 0 && (
      <section>
        <h3 className="mb-2 text-sm font-semibold text-gray-900">{title}</h3>
        <ul className="space-y-2">
          {remarks.map((r) => (
            <li key={r.id} className="rounded-lg border border-gray-200 px-3 py-2">
              <p className={`whitespace-pre-wrap break-words text-sm ${r.text ? "text-gray-900" : "italic text-gray-500"}`}>{r.text || "Remark cleared"}</p>
              <p className="mt-0.5 text-xs text-gray-500">Shift {r.shift}, {stampText(r)}</p>
            </li>
          ))}
        </ul>
      </section>
    );
  };
  return (
    <Dialog title={`${point.pointName}: activity history`} sub={point.sectionName} onClose={onClose}>
      <div className="space-y-6">
        <section>
          <h3 className="mb-2 text-sm font-semibold text-gray-900">Status updates</h3>
          {point.updates.length === 0 ? <p className="text-sm text-gray-500">No status update yet.</p> : (
            <ol className="space-y-2">
              {point.updates.map((u) => (
                <li key={u.id} className="flex flex-wrap items-center gap-x-3 gap-y-1.5 rounded-lg border border-gray-200 px-3 py-2">
                  <StatusBadge status={u.status} />
                  <span className="min-w-0 flex-1 text-sm font-medium text-gray-900">{namesOf(u)}</span>
                  <span className="flex items-center gap-2 text-sm text-gray-600"><ShiftMark shift={u.shift} /> {stampText(u)}</span>
                </li>
              ))}
            </ol>
          )}
        </section>
        {block("Remarks for Maintenance", MAINTENANCE)}
        {block("Remarks for Production", PRODUCTION)}
      </div>
    </Dialog>
  );
}

/** One reference photo: the original and the edited image side by side. */
export function PhotoDialog({ point, photo, busy = false, error = "", onEdit, onRemove, onClose }: {
  point: PointView; photo: CleaningPhotoView; busy?: boolean; error?: string;
  /** Left out where the photo is only looked at, as in the report. */
  onEdit?: () => void; onRemove?: () => void; onClose: () => void;
}) {
  const [sure, setSure] = useState(false);
  const btn = "rounded-lg border border-gray-300 px-4 py-2 text-sm font-medium text-gray-700 transition hover:bg-gray-50 disabled:opacity-60";
  const views = photo.hasEdited ? (["original", "edited"] as const) : (["original"] as const);
  return (
    <Dialog title={`${point.pointName}: reference photo`} sub={`${point.sectionName}, ${stampText(photo)}, Shift ${photo.shift}`} onClose={onClose}>
      <div className={`grid gap-4 ${views.length > 1 ? "sm:grid-cols-2" : ""}`}>
        {views.map((v) => (
          <figure key={v}>
            <a href={photoUrl(photo.id, v)} target="_blank" rel="noreferrer" title="Open full size">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={photoUrl(photo.id, v)} alt={`${point.pointName}, ${v} photo`} className="max-h-[50dvh] w-full rounded-lg border border-gray-200 bg-gray-50 object-contain" />
            </a>
            <figcaption className="mt-1 text-center text-sm font-medium text-gray-700">{v === "original" ? "Original photo" : "Edited photo"}</figcaption>
          </figure>
        ))}
      </div>
      {photo.notes && <p className="mt-4 whitespace-pre-wrap break-words rounded-lg bg-gray-50 px-3 py-2 text-sm text-gray-800">{photo.notes}</p>}
      {error && <p role="alert" className="mt-3 text-sm text-red-600">{error}</p>}
      {onEdit && onRemove && <div className="mt-4 flex flex-wrap justify-end gap-2">
        {sure ? (
          <>
            <span className="self-center text-sm text-gray-700">Remove this photo from the record?</span>
            <button type="button" className={btn} disabled={busy} onClick={() => setSure(false)}>Keep it</button>
            <button type="button" disabled={busy} onClick={onRemove} className="rounded-lg bg-red-600 px-4 py-2 text-sm font-medium text-white transition hover:bg-red-700 disabled:opacity-60">{busy ? "Removing…" : "Remove"}</button>
          </>
        ) : (
          <>
            <button type="button" className={btn} onClick={() => setSure(true)}>Remove</button>
            <button type="button" className={btn} onClick={onEdit}>Edit photo</button>
          </>
        )}
      </div>}
    </Dialog>
  );
}

interface Summary { id: string; date: string; designName: string; total: number; ongoing: number; completed: number; lastSavedAt: Stamp }

/** The cleaning records kept, to open one again without remembering its date. */
export function RecordsDialog({ onOpen, onClose }: { onOpen: (date: string, designName: string) => void; onClose: () => void }) {
  const [q, setQ] = useState("");
  const [list, setList] = useState<{ sessions: Summary[]; more: boolean } | null>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    const stop = new AbortController();
    const t = setTimeout(() => {
      fetch(`/api/robo/cleaning/sessions?q=${encodeURIComponent(q)}`, { cache: "no-store", signal: stop.signal })
        .then((r) => (r.ok ? r.json() : Promise.reject(new Error("failed"))))
        .then((d) => { setList(d); setFailed(false); })
        .catch((e) => { if (e.name !== "AbortError") setFailed(true); });
    }, q ? 250 : 0);
    return () => { clearTimeout(t); stop.abort(); };
  }, [q]);
  return (
    <Dialog title="Saved cleaning records" sub="Last saved first. Open one to continue it." onClose={onClose}>
      <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search by production / design name or date (2026-12-02)" aria-label="Search saved cleaning records"
        className="mb-3 w-full rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm shadow-sm transition focus:border-brand focus:outline-none focus:ring-2 focus:ring-brand/20" />
      {failed ? <p className="py-4 text-center text-sm text-red-600">The records could not be loaded. Check the connection and try again.</p>
        : !list ? <p className="py-4 text-center text-sm text-gray-500">Loading…</p>
        : list.sessions.length === 0 ? <p className="py-4 text-center text-sm text-gray-500">{q ? "No saved record matches." : "No cleaning record has been saved yet."}</p>
        : (
          <ul className="divide-y divide-gray-100">
            {list.sessions.map((s) => (
              <li key={s.id}>
                <button type="button" onClick={() => onOpen(s.date, s.designName)} className="flex w-full flex-wrap items-center gap-x-4 gap-y-1 rounded-lg px-3 py-2.5 text-left transition hover:bg-gray-50">
                  <span className="w-24 shrink-0 text-sm tabular-nums text-gray-600">{showDate(s.date)}</span>
                  <span className="min-w-0 flex-1 break-words text-sm font-semibold text-gray-900">{s.designName}</span>
                  <span className="text-sm tabular-nums text-gray-700">{s.completed} of {s.total} completed{s.ongoing ? `, ${s.ongoing} ongoing` : ""}</span>
                  <span className="w-full text-xs text-gray-500 sm:w-auto">Saved {stampText(s.lastSavedAt)}</span>
                </button>
              </li>
            ))}
          </ul>
        )}
      {!failed && list?.more && <p className="mt-3 text-center text-sm text-gray-500">Showing the 50 saved last. Search to find an older one.</p>}
    </Dialog>
  );
}
