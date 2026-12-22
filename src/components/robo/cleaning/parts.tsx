"use client";
/** Small pieces the Cleaning screens share (CR-011). */
import { useEffect, useLayoutEffect, useRef, type ReactNode } from "react";
import {
  COMPLETED, ONGOING, PENDING, showDate, statusLabel,
  type PointStatus, type Stamp, type UpdateView,
} from "@/lib/robo/cleaning";

/** One colour per status, everywhere on the page: red, yellow, green. */
export const STATUS_SOLID: Record<PointStatus, string> = {
  [PENDING]: "border-red-300 bg-red-50 text-red-700",
  [ONGOING]: "border-yellow-500 bg-yellow-300 text-yellow-950",
  [COMPLETED]: "border-green-700 bg-green-600 text-white",
};
export const STATUS_ROW: Record<PointStatus, string> = {
  [PENDING]: "bg-white",
  [ONGOING]: "bg-yellow-50",
  [COMPLETED]: "bg-green-50",
};

export function StatusBadge({ status }: { status: PointStatus }) {
  return (
    <span className={`inline-block whitespace-nowrap rounded-md border px-2 py-0.5 text-xs font-semibold ${STATUS_SOLID[status]}`}>
      {statusLabel(status)}
    </span>
  );
}

export function ShiftMark({ shift, muted = false }: { shift: string; muted?: boolean }) {
  return (
    <span title={`Shift ${shift}`} className={`inline-flex h-7 w-7 items-center justify-center rounded-md border text-sm font-bold ${muted ? "border-dashed border-gray-300 text-gray-500" : "border-gray-300 bg-white text-gray-900"}`}>
      {shift}
    </span>
  );
}

export const stampText = (s: Pick<Stamp, "date" | "time">) => `${showDate(s.date)}, ${s.time}`;
export const namesOf = (u: Pick<UpdateView, "operators">) => u.operators.map((o) => o.name).join(", ");

/** A dialog over the page. Esc, the ✕ and a press outside close it. */
export function Dialog({ title, sub, onClose, children }: { title: ReactNode; sub?: ReactNode; onClose: () => void; children: ReactNode }) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);
  return (
    <div className="fixed inset-0 z-[80] flex items-end justify-center bg-black/50 sm:items-center sm:p-6" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div role="dialog" aria-modal="true" className="flex max-h-[90dvh] w-full max-w-3xl flex-col overflow-hidden rounded-t-2xl bg-white shadow-xl sm:rounded-2xl">
        <div className="flex items-start justify-between gap-3 border-b border-gray-200 px-5 py-4">
          <div className="min-w-0">
            <h2 className="text-base font-semibold text-gray-900">{title}</h2>
            {sub && <p className="mt-0.5 text-sm text-gray-500">{sub}</p>}
          </div>
          <button type="button" onClick={onClose} aria-label="Close" className="-mr-2 -mt-1 shrink-0 rounded-lg px-3 py-1.5 text-gray-500 transition hover:bg-gray-100">✕</button>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto px-5 py-4">{children}</div>
      </div>
    </div>
  );
}

/** A remark box as tall as what is written in it. */
export function RemarkBox({ value, changed, disabled, label, onChange, onFocus, onBlur }: {
  value: string; changed: boolean; disabled: boolean; label: string; onChange: (v: string) => void;
  /** Being typed in, and left (CR-022: a row saves itself once its remark box is left). */
  onFocus?: () => void; onBlur?: () => void;
}) {
  const ref = useRef<HTMLTextAreaElement>(null);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    let width = -1;
    const fit = () => {
      if (el.clientWidth === width) return; // only its height changed, which is this
      width = el.clientWidth;
      el.style.height = "auto";
      el.style.height = `${el.scrollHeight + 2}px`;
    };
    fit();
    const ro = new ResizeObserver(fit); // the tablet turned, the sidebar folded
    ro.observe(el);
    return () => ro.disconnect();
  }, [value]);
  return (
    <textarea
      ref={ref} value={value} rows={2} maxLength={1000} disabled={disabled} aria-label={label} placeholder="Remarks"
      onChange={(e) => onChange(e.target.value)} onFocus={onFocus} onBlur={onBlur}
      className={`block w-full resize-none overflow-hidden rounded-lg border bg-white px-2.5 py-1.5 text-sm text-gray-900 transition placeholder:text-gray-400 focus:border-brand focus:outline-none focus:ring-2 focus:ring-brand/20 disabled:bg-gray-50 ${changed ? "border-brand" : "border-gray-300"}`}
    />
  );
}
