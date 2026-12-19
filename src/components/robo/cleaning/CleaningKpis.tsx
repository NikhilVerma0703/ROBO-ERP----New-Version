"use client";
/** Second subsection: the seven figures, each opening the records it counts (CR-011). */
import { useState, type ReactNode } from "react";
import {
  COMPLETED, MAINTENANCE, PRODUCTION, bySection, cleaningKpis, pointsOfKpi, remarkOf, statusOf,
  type KpiId, type PointView, type RemarkKind,
} from "@/lib/robo/cleaning";
import { Dialog, StatusBadge, namesOf, stampText } from "./parts";

interface KpiCard { id: KpiId; label: string; value: string; bar: string; number: string; card: string }

const remarkKind = (id: KpiId): RemarkKind | null => (id === "maintenance" ? MAINTENANCE : id === "production" ? PRODUCTION : null);

export function CleaningKpis({ points, record, onGoTo, remarksTools }: {
  points: readonly PointView[];
  /** "02 Dec 2026, GLENCOE", or "" while no record is chosen. */
  record: string;
  onGoTo: (pointKey: string) => void;
  /** What stands above the records of the two remarks cards: the report's downloads (CR-014). */
  remarksTools?: (id: "maintenance" | "production", none: boolean) => ReactNode;
}) {
  const [open, setOpen] = useState<KpiId | null>(null);
  const k = cleaningKpis(points);
  const white = "border-gray-200 bg-white";
  const cards: KpiCard[] = [
    { id: "total", label: "Total Points", value: String(k.total), bar: "bg-black", number: "text-black", card: white },
    { id: "pending", label: "Pending", value: String(k.pending), bar: "bg-red-600", number: "text-red-600", card: white },
    { id: "ongoing", label: "Ongoing", value: String(k.ongoing), bar: "bg-yellow-400", number: "text-yellow-600", card: "border-yellow-300 bg-yellow-50" },
    { id: "completed", label: "Completed", value: String(k.completed), bar: "bg-green-600", number: "text-green-600", card: white },
    { id: "percent", label: "Completion Percentage", value: `${k.percent}%`, bar: "bg-brand", number: "text-brand", card: white },
    { id: "maintenance", label: "Remarks for Maintenance", value: String(k.maintenance), bar: "bg-gray-400", number: "text-gray-900", card: white },
    { id: "production", label: "Remarks for Production", value: String(k.production), bar: "bg-gray-400", number: "text-gray-900", card: white },
  ];
  const shown = cards.find((c) => c.id === open);

  return (
    <>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-7">
        {cards.map((c) => (
          <button key={c.id} type="button" onClick={() => setOpen(c.id)}
            className={`flex flex-col overflow-hidden rounded-xl border text-left shadow-sm transition hover:border-gray-400 hover:shadow-md ${c.card}`}>
            <span aria-hidden className={`h-1.5 w-full shrink-0 ${c.bar}`} />
            <span className="flex flex-1 flex-col px-4 pb-3 pt-2.5">
              <span className="text-sm font-medium leading-tight text-gray-600">{c.label}</span>
              <span className={`mt-auto pt-1.5 text-3xl font-bold tabular-nums ${c.number}`}>{c.value}</span>
              <span className="mt-1 text-xs font-medium text-brand">Click to View →</span>
            </span>
          </button>
        ))}
      </div>
      {shown && (
        <Dialog title={`${shown.label}: ${shown.value}`} sub={record} onClose={() => setOpen(null)}>
          {(shown.id === "maintenance" || shown.id === "production") && remarksTools?.(shown.id, k[shown.id] === 0)}
          {shown.id === "percent"
            ? <SectionProgress points={points} />
            : <KpiRecords id={shown.id} points={pointsOfKpi(points, shown.id)} onGoTo={(key) => { setOpen(null); onGoTo(key); }} />}
        </Dialog>
      )}
    </>
  );
}

const EMPTY: Record<Exclude<KpiId, "percent">, string> = {
  total: "No cleaning points.",
  pending: "No pending cleaning points.",
  ongoing: "No ongoing cleaning points.",
  completed: "No completed cleaning points yet.",
  maintenance: "No remarks for maintenance.",
  production: "No remarks for production.",
};

/** The records behind a figure, under their Robo / section. */
function KpiRecords({ id, points, onGoTo }: { id: Exclude<KpiId, "percent">; points: PointView[]; onGoTo: (key: string) => void }) {
  const kind = remarkKind(id);
  if (points.length === 0) return <p className="py-6 text-center text-sm text-gray-500">{EMPTY[id]}</p>;
  return (
    <div className="space-y-5">
      {bySection(points).map((s) => (
        <section key={s.key}>
          <h3 className="rounded-md bg-gray-100 px-3 py-1.5 text-sm font-bold text-gray-900">{s.name}</h3>
          <ul className="divide-y divide-gray-100">
            {s.points.map((p) => {
              const remark = kind && remarkOf(p, kind);
              return (
                <li key={p.pointKey} className="flex items-start gap-3 px-3 py-2.5">
                  <span className="w-5 shrink-0 text-sm tabular-nums text-gray-500">{p.serialNo}</span>
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                      <span className="text-sm font-medium text-gray-900">{p.pointName}</span>
                      <StatusBadge status={statusOf(p)} />
                    </div>
                    {remark ? (
                      <>
                        <p className="mt-1 whitespace-pre-wrap break-words text-sm text-gray-900">{remark.text}</p>
                        <p className="mt-0.5 text-xs text-gray-500">Shift {remark.shift}, {stampText(remark)}</p>
                      </>
                    ) : p.updates.map((u) => (
                      <p key={u.id} className="mt-0.5 text-sm text-gray-800">
                        {p.updates.length > 1 && <span className="text-gray-500">{u.status === COMPLETED ? "Completed" : "Ongoing"}: </span>}
                        {namesOf(u)} <span className="text-gray-500">(Shift {u.shift}, {stampText(u)})</span>
                      </p>
                    ))}
                  </div>
                  <button type="button" onClick={() => onGoTo(p.pointKey)} className="shrink-0 rounded-lg border border-gray-300 px-3 py-1.5 text-xs font-medium text-gray-700 transition hover:bg-gray-50">Go to row</button>
                </li>
              );
            })}
          </ul>
        </section>
      ))}
    </div>
  );
}

/** Completion Percentage opens on how far each section is. */
function SectionProgress({ points }: { points: readonly PointView[] }) {
  return (
    <ul className="space-y-4">
      {bySection(points).map((s) => {
        const k = cleaningKpis(s.points);
        return (
          <li key={s.key}>
            <div className="flex items-baseline justify-between gap-3 text-sm">
              <span className="font-semibold text-gray-900">{s.name}</span>
              <span className="tabular-nums text-gray-600">{k.completed} of {k.total} completed, <strong className="text-gray-900">{k.percent}%</strong></span>
            </div>
            <div className="mt-1.5 flex h-2.5 overflow-hidden rounded-full bg-gray-200" aria-hidden>
              <span className="bg-green-600" style={{ width: `${(k.completed / k.total) * 100}%` }} />
              <span className="bg-yellow-400" style={{ width: `${(k.ongoing / k.total) * 100}%` }} />
            </div>
            <p className="mt-1 text-xs text-gray-500">{k.pending} pending, {k.ongoing} ongoing</p>
          </li>
        );
      })}
    </ul>
  );
}
