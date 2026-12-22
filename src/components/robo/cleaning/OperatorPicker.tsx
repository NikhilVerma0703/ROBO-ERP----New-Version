"use client";
/**
 * Operator Name: pick one or several (CR-011).
 *
 * The list is the Attendance roster as the server last answered it, in the
 * roster's order. The panel is drawn on <body>, because the table it opens from
 * scrolls sideways on a tablet and would cut it off.
 */
import { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import type { OperatorRef } from "@/lib/robo/cleaning";

const PANEL_W = 340;
const PANEL_H = 400;

export function OperatorPicker({ operators, value, disabled, label, onChange, onOpenChange }: {
  operators: readonly OperatorRef[];
  value: readonly string[];
  disabled: boolean;
  label: string;
  onChange: (ids: string[]) => void;
  /** Told when the list opens and when it closes, Done included (CR-022: a row saves itself once it is closed). */
  onOpenChange?: (open: boolean) => void;
}) {
  const btn = useRef<HTMLButtonElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  const [at, setAt] = useState<{ left: number; width: number; top?: number; bottom?: number; max: number } | null>(null);

  const place = useCallback(() => {
    const r = btn.current?.getBoundingClientRect();
    if (!r) return;
    const width = Math.min(PANEL_W, window.innerWidth - 16);
    const left = Math.min(Math.max(8, r.left), window.innerWidth - width - 8);
    const below = window.innerHeight - r.bottom - 12, above = r.top - 12;
    setAt(below >= PANEL_H || below >= above
      ? { left, width, top: r.bottom + 4, max: Math.min(PANEL_H, below) }
      : { left, width, bottom: window.innerHeight - r.top + 4, max: Math.min(PANEL_H, above) });
  }, []);
  const open = at !== null;
  const was = useRef(open);
  const tell = useRef(onOpenChange);
  tell.current = onOpenChange;
  useEffect(() => {
    if (was.current === open) return;
    was.current = open;
    tell.current?.(open);
  }, [open]);
  // Taken off the screen while open (its row cancelled): it is closed.
  useEffect(() => () => { if (was.current) tell.current?.(false); }, []);

  useEffect(() => {
    if (!open) return;
    const outside = (e: PointerEvent) => {
      if (!panel.current?.contains(e.target as Node) && !btn.current?.contains(e.target as Node)) setAt(null);
    };
    // Esc closes the list only, not a dialog it was opened from.
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") { e.stopPropagation(); setAt(null); btn.current?.focus(); } };
    document.addEventListener("pointerdown", outside);
    document.addEventListener("keydown", onKey);
    window.addEventListener("scroll", place, true);
    window.addEventListener("resize", place);
    return () => {
      document.removeEventListener("pointerdown", outside);
      document.removeEventListener("keydown", onKey);
      window.removeEventListener("scroll", place, true);
      window.removeEventListener("resize", place);
    };
  }, [open, place]);

  // Roster order, whatever order they were ticked in.
  const toggle = (id: string) => onChange(operators.map((o) => o.id).filter((x) => (x === id ? !value.includes(id) : value.includes(x))));
  const names = operators.filter((o) => value.includes(o.id)).map((o) => o.name).join(", ");

  return (
    <>
      <button
        ref={btn} type="button" disabled={disabled} aria-haspopup="listbox" aria-expanded={open} aria-label={label}
        onClick={() => (open ? setAt(null) : place())}
        className={`flex w-full items-center justify-between gap-2 rounded-lg border bg-white px-2.5 py-1.5 text-left text-sm transition focus:border-brand focus:outline-none focus:ring-2 focus:ring-brand/20 disabled:bg-gray-50 ${names ? "border-brand font-medium text-gray-900" : "border-gray-300 text-gray-500"}`}
      >
        <span className="min-w-0 break-words">{names || "Select operators"}</span>
        <span aria-hidden className="shrink-0 text-[10px] text-gray-400">▼</span>
      </button>
      {at && createPortal(
        <div
          ref={panel} style={{ left: at.left, width: at.width, top: at.top, bottom: at.bottom, maxHeight: at.max }}
          className="fixed z-[90] flex flex-col overflow-hidden rounded-xl border border-gray-200 bg-white shadow-xl"
        >
          <div role="listbox" aria-multiselectable="true" aria-label={label} className="grid min-h-0 flex-1 grid-cols-2 content-start gap-1 overflow-y-auto p-2">
            {operators.map((o) => {
              const on = value.includes(o.id);
              return (
                <button
                  key={o.id} type="button" role="option" aria-selected={on} onClick={() => toggle(o.id)}
                  className={`flex items-center gap-2 rounded-lg px-2 py-2 text-left text-sm transition ${on ? "bg-brand/10 font-medium text-brand" : "text-gray-800 hover:bg-gray-100"}`}
                >
                  <span aria-hidden className={`flex h-5 w-5 shrink-0 items-center justify-center rounded border text-xs font-bold ${on ? "border-brand bg-brand text-white" : "border-gray-400 bg-white"}`}>{on ? "✓" : ""}</span>
                  <span className="min-w-0 break-words">{o.name}</span>
                </button>
              );
            })}
            {operators.length === 0 && <p className="col-span-2 p-3 text-sm text-gray-500">No operators on the Attendance list. Add them in the Attendance section.</p>}
          </div>
          <div className="flex items-center justify-between gap-2 border-t border-gray-200 px-3 py-2">
            <span className="text-sm text-gray-500">{value.length} selected</span>
            <span className="flex gap-2">
              {value.length > 0 && <button type="button" onClick={() => onChange([])} className="rounded-lg px-3 py-1.5 text-sm text-gray-600 transition hover:bg-gray-100">Clear</button>}
              <button type="button" onClick={() => setAt(null)} className="rounded-lg bg-brand px-4 py-1.5 text-sm font-medium text-white transition hover:bg-brand/90">Done</button>
            </span>
          </div>
        </div>,
        document.body,
      )}
    </>
  );
}
