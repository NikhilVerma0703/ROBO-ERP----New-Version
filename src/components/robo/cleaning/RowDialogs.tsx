"use client";
/** The Action column's two dialogs, the incharge's only (CR-012): Edit and Clear. */
import { useRef, useState } from "react";
import {
  COMPLETED, MAINTENANCE, ONGOING, PRODUCTION, correctionProblem, placeLines, pointSaveProblem, remarkOf,
  stampOf, statusLabel,
  type CorrectionLine, type OperatorRef, type PointView, type UpdateStatus,
} from "@/lib/robo/cleaning";
import { SHIFT_CODES, shiftFromTime } from "@/lib/robo/productionShift";
import { Photos, type RowActions } from "./CleaningSection";
import { OperatorPicker } from "./OperatorPicker";
import { Dialog, RemarkBox, STATUS_SOLID, StatusBadge } from "./parts";

const outline = "rounded-lg border border-gray-300 bg-white px-4 py-2 text-sm font-medium text-gray-700 transition hover:bg-gray-50 disabled:opacity-60";
const label = "mb-1 block text-xs font-medium text-gray-600";
const field = "w-full rounded-lg border border-gray-300 bg-white px-2.5 py-1.5 text-sm text-gray-900 transition focus:border-brand focus:outline-none focus:ring-2 focus:ring-brand/20";

/** A status update in the form, with the names it already carried. */
interface Line extends CorrectionLine { key: string; operatorIds: string[]; named: OperatorRef[] }

const lineOf = (u: PointView["updates"][number]): Line => ({
  key: u.id, id: u.id, status: u.status, operatorIds: u.operators.map((o) => o.id), named: u.operators, date: u.date, time: u.time, shift: u.shift,
});
const sent = ({ id, status, operatorIds, date, time, shift }: Line): CorrectionLine => ({ id, status, operatorIds, date, time, shift });

export interface RowCorrection {
  version: number;
  updates: CorrectionLine[];
  maintenance?: string;
  production?: string;
}

/**
 * Everything on one row, open to correction. Each Ongoing / Completed update is
 * a line of its own, so correcting one leaves the others, and none can be
 * removed here: only Clear does that. Photos are saved as they are added.
 */
export function EditRowDialog({ point, operators, serverNow, behind, busy, error, onPick, onPhoto, onSave, onClose }: {
  point: PointView;
  operators: readonly OperatorRef[];
  /** The server's clock now: nothing can be dated after it. */
  serverNow: () => Date;
  /** A photo of the row is open in front: Esc is that one's to answer. */
  behind: boolean;
  busy: boolean;
  error: string;
  onPick: RowActions["onPick"];
  onPhoto: RowActions["onPhoto"];
  onSave: (c: RowCorrection) => void;
  onClose: () => void;
}) {
  // The row as it was opened: a save made elsewhere meanwhile is refused by its version, not merged.
  const opened = useRef(point).current;
  const saved = { maintenance: remarkOf(opened, MAINTENANCE)?.text ?? "", production: remarkOf(opened, PRODUCTION)?.text ?? "" };
  const [lines, setLines] = useState<Line[]>(() => opened.updates.map(lineOf));
  const [remarks, setRemarks] = useState(saved);
  const [problem, setProblem] = useState("");
  const added = useRef(0);

  const change = (key: string, c: Partial<Line>) => { setProblem(""); setLines((all) => all.map((l) => (l.key === key ? { ...l, ...c } : l))); };
  const add = () => setLines((all) => [...all, {
    key: `new-${added.current++}`, id: null, status: null, operatorIds: [], named: [], ...stampOf(serverNow()),
  }]);

  const updates = lines.map(sent);
  const dirty = JSON.stringify(updates) !== JSON.stringify(opened.updates.map(lineOf).map(sent)) || remarks.maintenance !== saved.maintenance || remarks.production !== saved.production;
  const wrong = correctionProblem(updates, stampOf(serverNow()));
  const order = wrong ? [] : placeLines(lines.map((l) => ({ ...l, at: null })));
  const becomes = order[order.length - 1]?.line.status;

  const close = () => { if (!busy && !behind && (!dirty || confirm("Close without saving the changes on this row?"))) onClose(); };
  const save = () => {
    if (!dirty) { onClose(); return; }
    const changed = {
      maintenance: remarks.maintenance === saved.maintenance ? undefined : remarks.maintenance,
      production: remarks.production === saved.production ? undefined : remarks.production,
    };
    const no = wrong ?? (changed.maintenance !== undefined || changed.production !== undefined ? pointSaveProblem(changed) : null);
    setProblem(no ?? "");
    if (!no) onSave({ version: opened.version, updates, ...changed });
  };

  return (
    <Dialog title={`Edit: ${point.pointName}`} sub={point.sectionName} onClose={close}>
      <div className="space-y-6">
        <section>
          <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-sm font-semibold text-gray-900">Status updates</h3>
            {becomes && <span className="flex items-center gap-2 text-sm text-gray-600">Current status after saving <StatusBadge status={becomes} /></span>}
          </div>
          {lines.length === 0 && <p className="text-sm text-gray-500">Pending: no status update is recorded on this point.</p>}
          <ol className="space-y-3">
            {lines.map((l, i) => (
              <li key={l.key} className="rounded-xl border border-gray-200 bg-gray-50 p-3">
                <div className="mb-2 flex items-center justify-between text-xs font-semibold text-gray-700">
                  {l.id ? `Update ${i + 1}` : "New update"}
                  {!l.id && <button type="button" disabled={busy} onClick={() => setLines((all) => all.filter((x) => x.key !== l.key))} className="font-medium text-red-600 hover:underline">Take off</button>}
                </div>
                <div className="grid gap-3 sm:grid-cols-[10rem_minmax(0,1fr)]">
                  <div>
                    <label htmlFor={`${l.key}-status`} className={label}>Current Status</label>
                    <select id={`${l.key}-status`} value={l.status ?? ""} disabled={busy} onChange={(e) => change(l.key, { status: e.target.value as UpdateStatus })}
                      className={`w-full rounded-lg border px-2 py-1.5 text-sm font-semibold focus:outline-none focus:ring-2 focus:ring-brand/40 ${l.status ? STATUS_SOLID[l.status] : "border-gray-300 bg-white text-gray-500"}`}>
                      {!l.status && <option value="" disabled hidden>Select</option>}
                      <option value={ONGOING} style={{ background: "#fde047", color: "#422006" }}>{statusLabel(ONGOING)}</option>
                      <option value={COMPLETED} style={{ background: "#16a34a", color: "#ffffff" }}>{statusLabel(COMPLETED)}</option>
                    </select>
                  </div>
                  <div>
                    <span className={label}>Operator Names</span>
                    {/* Someone named here who left the Attendance list since can stay on the record. */}
                    <OperatorPicker operators={[...operators, ...l.named.filter((o) => !operators.some((x) => x.id === o.id))]} value={l.operatorIds}
                      disabled={busy} label={`Update ${i + 1}: operator names`} onChange={(operatorIds) => change(l.key, { operatorIds })} />
                  </div>
                </div>
                <div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-[10rem_8rem_6rem]">
                  <div>
                    <label htmlFor={`${l.key}-date`} className={label}>Date</label>
                    <input id={`${l.key}-date`} type="date" value={l.date} disabled={busy} min="2000-01-01" max={stampOf(serverNow()).date} onChange={(e) => change(l.key, { date: e.target.value })} className={field} />
                  </div>
                  <div>
                    <label htmlFor={`${l.key}-time`} className={label}>Exact Time</label>
                    <input id={`${l.key}-time`} type="time" value={l.time} disabled={busy} className={field}
                      onChange={(e) => change(l.key, { time: e.target.value, shift: shiftFromTime(e.target.value) ?? l.shift })} />
                  </div>
                  <div>
                    <label htmlFor={`${l.key}-shift`} className={label}>Shift</label>
                    <select id={`${l.key}-shift`} value={l.shift} disabled={busy} onChange={(e) => change(l.key, { shift: e.target.value })} className={field}>
                      {SHIFT_CODES.map((s) => <option key={s} value={s}>{s}</option>)}
                    </select>
                  </div>
                </div>
              </li>
            ))}
          </ol>
          <button type="button" disabled={busy} onClick={add} className="mt-2 text-sm font-medium text-brand hover:underline disabled:opacity-50">+ Add a status update</button>
        </section>

        <section className="grid gap-4 sm:grid-cols-2">
          {([["maintenance", "Remarks for Maintenance"], ["production", "Remarks for Production"]] as const).map(([k, title]) => (
            <div key={k}>
              <h3 className="mb-1 text-sm font-semibold text-gray-900">{title}</h3>
              <RemarkBox value={remarks[k]} changed={remarks[k] !== saved[k]} disabled={busy} label={title} onChange={(v) => { setProblem(""); setRemarks((r) => ({ ...r, [k]: v })); }} />
            </div>
          ))}
        </section>

        <section>
          <h3 className="mb-1 text-sm font-semibold text-gray-900">Reference Photos</h3>
          <p className="mb-2 text-xs text-gray-500">Add as many as needed; Gallery takes several at once. Each is saved as soon as it is added. Press one to edit or remove it.</p>
          <Photos p={point} disabled={busy} onPick={onPick} onPhoto={onPhoto} />
        </section>
      </div>

      <div className="sticky -bottom-4 -mx-5 -mb-4 mt-6 flex flex-wrap items-center justify-end gap-3 border-t border-gray-200 bg-white px-5 py-3">
        {(problem || error) && <p role="alert" className="min-w-[12rem] flex-1 text-sm font-medium text-red-700">{problem || error}</p>}
        <button type="button" disabled={busy} onClick={close} className={outline}>Cancel</button>
        <button type="button" disabled={busy} onClick={save} className="rounded-lg bg-brand px-6 py-2 text-sm font-medium text-white transition hover:bg-brand/90 disabled:opacity-60">{busy ? "Saving…" : "Save changes"}</button>
      </div>
    </Dialog>
  );
}

const count = (n: number, one: string) => (n ? [`${n} ${one}${n === 1 ? "" : "s"}`] : []);

/** Asks before a row is cleared, and says what goes. */
export function ClearRowDialog({ point, busy, error, onClear, onClose }: {
  point: PointView; busy: boolean; error: string; onClear: () => void; onClose: () => void;
}) {
  const parts = [...count(point.updates.length, "status update"), ...count(point.remarks.length, "remark"), ...count(point.photos.length, "photo")];
  return (
    <Dialog title={`Clear ${point.pointName}?`} sub={point.sectionName} onClose={() => { if (!busy) onClose(); }}>
      <p className="text-sm text-gray-800">
        This removes everything entered on this row: {parts.length > 1 ? `${parts.slice(0, -1).join(", ")} and ${parts[parts.length - 1]}` : parts[0]}, with the operators, shifts and times.
        The point goes back to Pending. It stays in Master Lists.
      </p>
      {error && <p role="alert" className="mt-3 text-sm font-medium text-red-700">{error}</p>}
      <div className="mt-5 flex justify-end gap-2">
        <button type="button" disabled={busy} onClick={onClose} className={outline}>Cancel</button>
        <button type="button" disabled={busy} onClick={onClear} className="rounded-lg bg-red-600 px-5 py-2 text-sm font-medium text-white transition hover:bg-red-700 disabled:opacity-60">{busy ? "Clearing…" : "Clear row"}</button>
      </div>
    </Dialog>
  );
}
