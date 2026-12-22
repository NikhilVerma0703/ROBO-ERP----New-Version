"use client";
/**
 * Third subsection: one section of the check sheet (CR-011).
 *
 * A table with the sheet's nine columns. Operator, Shift and Date & Time carry
 * one line per status update, so an Ongoing update stays in view, lined up with
 * its own shift and time, above the Completed one.
 *
 * On a tablet held sideways the table scrolls across under a fixed S.No. and
 * point name. Held upright there is no room for nine columns, and the same
 * cells are laid out as one card per point.
 *
 * CR-022: a row saves itself once it is filled in and left; its bar says so,
 * or says what it still needs. Save now and Cancel stay.
 */
import { useEffect, useRef, useState, type ReactNode } from "react";
import {
  COMPLETED, MAINTENANCE, ONGOING, PENDING, PRODUCTION, STATUS_OPTIONS, hasRecord, latestUpdate, pointSaveProblem, remarkOf, showDate, statusLabel, statusOf,
  type CleaningPhotoView, type OperatorRef, type PointView, type RemarkKind, type Stamp, type UpdateStatus,
} from "@/lib/robo/cleaning";
import { OperatorPicker } from "./OperatorPicker";
import { RemarkBox, STATUS_ROW, STATUS_SOLID, ShiftMark, StatusBadge, namesOf } from "./parts";
import { photoUrl, type RowDraft } from "./types";

/** Narrower than this, the nine columns become cards. */
const TABLE_FROM = 820;
/** Status updates shown on the row itself; the rest are one press away in the history. */
const LINES = 3;

export interface RowActions {
  /** The incharge's Edit and Clear (CR-012). Left out, there is no Action column. */
  onEdit?: (p: PointView) => void;
  onClear?: (p: PointView) => void;
  onDraft: (p: PointView, change: Partial<RowDraft>) => void;
  onCancel: (p: PointView) => void;
  onSave: (p: PointView) => void;
  /** The operator list of a row opened or closed, its remark box entered or left: a row is saved once it is left (CR-022). */
  onBusy?: (p: PointView, what: "operators" | "remark", on: boolean) => void;
  onHistory: (p: PointView) => void;
  onPick: (p: PointView, from: "camera" | "gallery") => void;
  onPhoto: (p: PointView, photo: CleaningPhotoView) => void;
}

/** For a sheet that is only read: its photos open, nothing else answers. */
export const readOnlyActions = (onPhoto: RowActions["onPhoto"]): RowActions => ({
  onDraft: () => {}, onCancel: () => {}, onSave: () => {}, onHistory: () => {}, onPick: () => {}, onPhoto,
});

/** The two columns that stay put while the table scrolls across on a tablet. */
const SNO_W = 48;
const STICK = ["sticky left-0 z-[1]", "sticky left-12 z-[1]"];

const COLUMNS: { label: string; width: number }[] = [
  { label: "S.No.", width: SNO_W },
  { label: "Cleaning / Inspection Point", width: 134 },
  { label: "Current Status", width: 164 },
  { label: "Operator Name", width: 160 },
  { label: "Shift", width: 50 },
  { label: "Date & Time", width: 98 },
  { label: "Remarks for Maintenance", width: 120 },
  { label: "Remarks for Production", width: 120 },
  { label: "Reference Photo", width: 134 },
];
/** The incharge's tenth column, after the Reference Photo. */
const ACTION = { label: "Action", width: 84 };

export function CleaningSection({ letter, name, points, operators, drafts, now, disabled, saving, flash, actions, readOnly = false }: {
  letter: string;
  name: string;
  points: PointView[];
  operators: readonly OperatorRef[];
  drafts: Readonly<Record<string, RowDraft>>;
  /** The date, time and shift a save would be stamped with now. */
  now: Stamp;
  disabled: boolean;
  saving: string | null;
  flash: string | null;
  actions: RowActions;
  /** The sheet as a report: every update shown, nothing to fill in. */
  readOnly?: boolean;
}) {
  const box = useRef<HTMLElement>(null);
  const [wide, setWide] = useState(true);
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const read = () => setWide(el.clientWidth >= TABLE_FROM);
    const ro = new ResizeObserver(read);
    ro.observe(el);
    read();
    return () => ro.disconnect();
  }, []);

  const done = points.filter((p) => statusOf(p) === COMPLETED).length;
  const row = (p: PointView): RowProps => ({
    ...actions, p, draft: drafts[p.pointKey], operators, now, readOnly,
    disabled: disabled || saving === p.pointKey,
    saving: saving === p.pointKey,
    flash: flash === p.pointKey,
  });

  const columns = actions.onEdit ? [...COLUMNS, ACTION] : COLUMNS;

  return (
    <section ref={box} className="overflow-hidden rounded-xl border border-gray-300 bg-white shadow-sm">
      <header className="flex items-center justify-between gap-3 bg-brand px-4 py-2.5 text-white">
        <h3 className="text-base font-bold tracking-wide">{letter}. {name}</h3>
        <span className="shrink-0 text-sm tabular-nums">{done} of {points.length} completed</span>
      </header>
      {wide ? (
        <div className="overflow-x-auto">
          <table className={`w-full ${actions.onEdit ? "min-w-[1112px]" : "min-w-[1028px]"} table-fixed border-separate border-spacing-0 text-left`}>
            <colgroup>{columns.map((c) => <col key={c.label} style={{ width: c.width }} />)}</colgroup>
            <thead>
              <tr className="bg-gray-100 text-xs font-semibold text-gray-700">
                {columns.map((c, i) => <th key={c.label} scope="col" className={`border-r border-gray-300 bg-gray-100 px-2 py-2 last:border-r-0 ${STICK[i] ?? ""}`}>{c.label}</th>)}
              </tr>
            </thead>
            {points.map((p) => <TableRow key={p.pointKey} {...row(p)} />)}
          </table>
        </div>
      ) : (
        <div className="grid grid-cols-[repeat(auto-fill,minmax(min(100%,19rem),1fr))] gap-3 bg-gray-50 p-3">
          {points.map((p) => <PointCard key={p.pointKey} {...row(p)} />)}
        </div>
      )}
    </section>
  );
}

interface RowProps extends RowActions {
  p: PointView;
  draft: RowDraft | undefined;
  operators: readonly OperatorRef[];
  now: Stamp;
  disabled: boolean;
  saving: boolean;
  flash: boolean;
  readOnly: boolean;
}

/* ── The cells, shared by the table and the cards ──────────────────── */

const linkBtn = "text-left text-xs font-medium text-brand hover:underline disabled:opacity-50";

function StatusSelect({ p, draft, disabled, onDraft, readOnly }: RowProps) {
  const shown = draft?.status ?? latestUpdate(p)?.status ?? null;
  if (readOnly) return <span className={`block rounded-lg border px-2 py-1.5 text-sm font-semibold ${STATUS_SOLID[statusOf(p)]}`}>{statusLabel(statusOf(p))}</span>;
  return (
    <div className="relative">
      <select
        value={shown ?? ""} disabled={disabled} aria-label={`${p.pointName}: current status`}
        onChange={(e) => onDraft(p, { status: e.target.value as UpdateStatus })}
        className={`w-full cursor-pointer appearance-none rounded-lg border py-1.5 pl-2 pr-5 text-sm font-semibold transition focus:outline-none focus:ring-2 focus:ring-brand/40 disabled:cursor-default ${STATUS_SOLID[shown ?? PENDING]}`}
      >
        {/* Pending is what a point is before its first update, not a choice. */}
        {!shown && <option value="" disabled hidden>Pending</option>}
        {STATUS_OPTIONS.map((o) => (
          <option key={o.value} value={o.value} style={o.value === ONGOING ? { background: "#fde047", color: "#422006" } : { background: "#16a34a", color: "#ffffff" }}>{o.label}</option>
        ))}
      </select>
      <span aria-hidden className="pointer-events-none absolute right-1.5 top-1/2 -translate-y-1/2 text-[9px]">▼</span>
    </div>
  );
}

function Operators({ p, draft, operators, disabled, onDraft, onBusy }: RowProps) {
  return (
    <OperatorPicker operators={operators} value={draft?.operatorIds ?? []} disabled={disabled} label={`${p.pointName}: operator name`}
      onChange={(operatorIds) => onDraft(p, { operatorIds })} onOpenChange={(open) => onBusy?.(p, "operators", open)} />
  );
}

/** Whether a status update is being filled in on the row, not only a remark. */
const updating = (draft: RowDraft | undefined) => Boolean(draft && (draft.status || draft.operatorIds.length));

/** Another update in the same status: the next shift carrying on an Ongoing point. */
function AddUpdate({ p, disabled, onDraft, readOnly }: RowProps) {
  return readOnly ? null : (
    <button type="button" disabled={disabled} onClick={() => onDraft(p, { status: latestUpdate(p)?.status ?? null })} className={`mt-1.5 block ${linkBtn}`}>
      + Add operator update
    </button>
  );
}

function HistoryLink({ p, onHistory, readOnly }: RowProps) {
  const n = readOnly ? 0 : p.updates.length + p.remarks.length;
  return n ? <button type="button" onClick={() => onHistory(p)} className={`shrink-0 ${linkBtn}`}>View history ({n})</button> : null;
}

/** The updates older than the ones on the row. */
function Earlier({ p, onHistory, readOnly }: RowProps) {
  const n = readOnly ? 0 : p.updates.length - LINES;
  return n > 0 ? <button type="button" onClick={() => onHistory(p)} className={`mb-1 block ${linkBtn}`}>{n} earlier</button> : null;
}

const none = <span className="text-sm text-gray-400">-</span>;

function Remark({ p, draft, disabled, onDraft, onBusy, kind, readOnly }: RowProps & { kind: RemarkKind }) {
  const field = kind === MAINTENANCE ? "maintenance" : "production";
  const saved = remarkOf(p, kind)?.text ?? "";
  if (readOnly) return saved ? <p className="whitespace-pre-wrap break-words text-sm text-gray-900">{saved}</p> : none;
  const value = draft?.[field];
  return (
    <RemarkBox value={value ?? saved} changed={value !== undefined} disabled={disabled}
      label={`${p.pointName}: remarks for ${field}`} onChange={(v) => onDraft(p, { [field]: v === saved ? undefined : v })}
      onFocus={() => onBusy?.(p, "remark", true)} onBlur={() => onBusy?.(p, "remark", false)} />
  );
}

export function Photos({ p, disabled, onPick, onPhoto, readOnly }: Pick<RowProps, "p" | "disabled" | "onPick" | "onPhoto"> & { readOnly?: boolean }) {
  if (readOnly && !p.photos.length) return none;
  const btn = "rounded-lg border border-gray-300 bg-white px-1.5 py-1 text-xs font-medium text-gray-700 transition hover:bg-gray-50 disabled:opacity-50";
  return (
    <div>
      {p.photos.length > 0 && (
        <div className="mb-1.5 flex flex-wrap gap-1.5">
          {p.photos.map((f) => (
            <button key={f.id} type="button" onClick={() => onPhoto(p, f)} title={f.notes || "View photo"} className="overflow-hidden rounded-md border border-gray-300 transition hover:border-brand">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={photoUrl(f.id, "edited")} alt={`${p.pointName}: reference photo`} loading="lazy" className="h-11 w-11 object-cover" />
            </button>
          ))}
        </div>
      )}
      {!readOnly && p.photos.length > 0 && <p className="mb-1 text-xs text-gray-600">Add more photos</p>}
      {!readOnly && <div className="flex flex-wrap gap-1">
        <button type="button" className={btn} disabled={disabled} onClick={() => onPick(p, "camera")}>Camera</button>
        <button type="button" className={btn} disabled={disabled} onClick={() => onPick(p, "gallery")}>Gallery</button>
      </div>}
    </div>
  );
}

/** The incharge's two buttons on every row. */
function RowButtons({ p, disabled, onEdit, onClear, className }: RowProps & { className: string }) {
  const btn = "rounded-lg border bg-white px-2 py-1.5 text-center text-xs font-semibold transition disabled:opacity-40";
  return (
    <div className={`flex gap-1.5 ${className}`}>
      <button type="button" disabled={disabled} onClick={() => onEdit?.(p)} aria-label={`Edit ${p.pointName}`} className={`${btn} border-brand text-brand hover:bg-brand/5`}>Edit</button>
      <button type="button" disabled={disabled || !hasRecord(p)} onClick={() => onClear?.(p)} aria-label={`Clear ${p.pointName}`} className={`${btn} border-red-300 text-red-700 hover:bg-red-50`}>Clear</button>
    </div>
  );
}

/**
 * Shown while a row holds something unsaved. It saves itself once it is
 * filled in and left (CR-022): the bar says so, or what is still missing.
 */
function SaveBar({ p, draft, now, saving, onCancel, onSave }: RowProps) {
  if (!draft) return null;
  const missing = pointSaveProblem(draft);
  return (
    <div className="flex flex-wrap items-center justify-end gap-x-4 gap-y-2">
      {draft.error
        ? <p role="alert" className="min-w-[12rem] flex-1 text-sm font-medium text-red-700">{draft.error}</p>
        : saving ? <p className="min-w-[12rem] flex-1 text-sm text-gray-600">Saving…</p>
        : missing ? <p className="min-w-[12rem] flex-1 text-sm text-amber-800">{missing} The row then saves on its own.</p>
        : <p className="min-w-[12rem] flex-1 text-sm text-gray-600">Saves on its own when you finish this row: Shift {now.shift}, {showDate(now.date)}, {now.time} IST.</p>}
      <span className="flex gap-2">
        <button type="button" disabled={saving} onClick={() => onCancel(p)} className="rounded-lg border border-gray-300 bg-white px-4 py-2 text-sm font-medium text-gray-700 transition hover:bg-gray-50 disabled:opacity-60">Cancel</button>
        <button type="button" disabled={saving} onClick={() => onSave(p)} className="rounded-lg bg-brand px-6 py-2 text-sm font-medium text-white transition hover:bg-brand/90 disabled:opacity-60">{saving ? "Saving…" : "Save now"}</button>
      </span>
    </div>
  );
}

/* ── One point as table rows ───────────────────────────────────────── */

function TableRow(r: RowProps) {
  const { p, draft, now } = r;
  const lines = r.readOnly ? p.updates : p.updates.slice(-LINES);
  const filling = updating(draft);
  const cell = "border-r border-gray-200 px-2 py-2 align-top last:border-r-0";
  const auto = <span className="text-xs text-gray-400">Auto</span>;

  /** Operator, Shift and Date & Time: one line per update, then the one being filled. */
  const updateCells: ReactNode[] = lines.map((u, i) => (
    <>
      <td className={cell}>
        {i === 0 && <Earlier {...r} />}
        <StatusBadge status={u.status} />
        <p className="mt-1 break-words text-sm font-medium text-gray-900">{namesOf(u)}</p>
        {i === lines.length - 1 && !filling && <AddUpdate {...r} />}
      </td>
      <td className={`${cell} text-center`}><ShiftMark shift={u.shift} /></td>
      <td className={`${cell} whitespace-nowrap text-sm tabular-nums text-gray-900`}>{showDate(u.date)}<br />{u.time}</td>
    </>
  ));
  if (r.readOnly && lines.length === 0) {
    updateCells.push(<><td className={cell}>{none}</td><td className={`${cell} text-center`}>{none}</td><td className={cell}>{none}</td></>);
  } else if (filling || lines.length === 0) {
    updateCells.push(
      <>
        <td className={cell}><Operators {...r} /></td>
        <td className={`${cell} text-center`}>{filling ? <ShiftMark shift={now.shift} muted /> : auto}</td>
        <td className={`${cell} whitespace-nowrap text-sm tabular-nums text-gray-500`}>{filling ? <>{showDate(now.date)}<br />{now.time}</> : auto}</td>
      </>,
    );
  }
  const span = updateCells.length;

  return (
    <tbody id={`cleaning-${p.pointKey}`} className={`scroll-mt-4 ${STATUS_ROW[statusOf(p)]} ${r.flash ? "outline outline-2 -outline-offset-2 outline-brand" : ""}`}>
      {updateCells.map((cells, i) => (
        <tr key={i} className={`bg-inherit [&>td]:border-t ${i > 0 ? "[&>td]:border-t-gray-200" : "[&>td]:border-t-gray-300"}`}>
          {i === 0 && (
            <>
              <td rowSpan={span} className={`${cell} ${STICK[0]} bg-inherit text-center text-sm font-semibold tabular-nums text-gray-700`}>{p.serialNo}</td>
              <td rowSpan={span} className={`${cell} ${STICK[1]} bg-inherit`}>
                <span className="block text-sm font-semibold text-gray-900">{p.pointName}</span>
                <div className="mt-1"><HistoryLink {...r} /></div>
              </td>
              <td rowSpan={span} className={cell}><StatusSelect {...r} /></td>
            </>
          )}
          {cells}
          {i === 0 && (
            <>
              <td rowSpan={span} className={cell}><Remark {...r} kind={MAINTENANCE} /></td>
              <td rowSpan={span} className={cell}><Remark {...r} kind={PRODUCTION} /></td>
              <td rowSpan={span} className={cell}><Photos {...r} /></td>
              {r.onEdit && <td rowSpan={span} className={cell}><RowButtons {...r} className="flex-col" /></td>}
            </>
          )}
        </tr>
      ))}
      {draft && <tr><td colSpan={COLUMNS.length + (r.onEdit ? 1 : 0)} className="border-t border-brand/30 bg-brand/5 px-3 py-2.5"><SaveBar {...r} /></td></tr>}
    </tbody>
  );
}

/* ── One point as a card ───────────────────────────────────────────── */

function PointCard(r: RowProps) {
  const { p, draft, now } = r;
  const lines = r.readOnly ? p.updates : p.updates.slice(-LINES);
  const filling = updating(draft);
  const label = "mb-1 block text-xs font-medium text-gray-600";
  return (
    <article id={`cleaning-${p.pointKey}`} className={`flex scroll-mt-4 flex-col gap-3 rounded-xl border border-gray-300 p-3 ${STATUS_ROW[statusOf(p)]} ${r.flash ? "outline outline-2 outline-brand" : ""}`}>
      <div className="flex items-center justify-between gap-3">
        <h4 className="text-base font-semibold text-gray-900">{p.serialNo}. {p.pointName}</h4>
        <HistoryLink {...r} />
      </div>
      <div><span className={label}>Current Status</span><StatusSelect {...r} /></div>
      <div>
        <span className={label}>Operator Name, Shift, Date &amp; Time</span>
        <Earlier {...r} />
        <ul className="space-y-2">
          {lines.map((u) => (
            <li key={u.id} className="flex items-start gap-2">
              <ShiftMark shift={u.shift} />
              <div className="min-w-0 flex-1">
                <p className="break-words text-sm font-medium text-gray-900">{namesOf(u)}</p>
                <p className="mt-0.5 flex flex-wrap items-center gap-2 text-xs tabular-nums text-gray-600"><StatusBadge status={u.status} /> {showDate(u.date)}, {u.time}</p>
              </div>
            </li>
          ))}
        </ul>
        {r.readOnly ? lines.length === 0 && none : filling || lines.length === 0 ? (
          <div className={lines.length ? "mt-2" : ""}>
            <Operators {...r} />
            <p className="mt-1 text-xs tabular-nums text-gray-500">{filling ? `Shift ${now.shift}, ${showDate(now.date)}, ${now.time}` : "Shift and Date & Time are filled automatically."}</p>
          </div>
        ) : <AddUpdate {...r} />}
      </div>
      <div><span className={label}>Remarks for Maintenance</span><Remark {...r} kind={MAINTENANCE} /></div>
      <div><span className={label}>Remarks for Production</span><Remark {...r} kind={PRODUCTION} /></div>
      <div><span className={label}>Reference Photo</span><Photos {...r} /></div>
      {r.onEdit && <div><span className={label}>Action</span><RowButtons {...r} className="[&>button]:flex-1 [&>button]:py-2 [&>button]:text-sm" /></div>}
      {draft && <div className="rounded-lg border border-brand/30 bg-brand/5 p-2.5"><SaveBar {...r} /></div>}
    </article>
  );
}
