"use client";
/**
 * A design filter of Slab Records (CR-013): type to search the list, or pick.
 *
 * Its own list instead of the browser's <datalist>, which offers only the names
 * that match what is already in the box: with one design picked, all the others
 * were gone from it. This one opens on every name and narrows only while typing.
 * Text that is on no list is still searched for, as a part of a name.
 */
import { useRef, useState } from "react";
import { designKeyOf } from "@/lib/robo/cleaning";

export function DesignFilterField({ id, label, value, names, empty, placeholder, className, onChange, onOpen }: {
  id: string;
  label: string;
  value: string;
  /** null while they are being read. */
  names: readonly string[] | null;
  /** Said when there is no name at all yet. */
  empty: string;
  placeholder: string;
  className: string;
  onChange: (text: string) => void;
  onOpen: () => void;
}) {
  const [open, setOpen] = useState(false);
  const [typed, setTyped] = useState(false);
  const [at, setAt] = useState(-1);
  const list = useRef<HTMLDivElement>(null);

  const key = typed ? designKeyOf(value) : "";
  const shown = (names ?? []).filter((n) => designKeyOf(n).includes(key));
  const show = () => { if (open) return; setOpen(true); setTyped(false); setAt(-1); onOpen(); };
  const close = () => { setOpen(false); setAt(-1); };
  const pick = (name: string) => { onChange(name); setTyped(false); close(); };
  const move = (to: number) => {
    setAt(to);
    list.current?.querySelectorAll("[role=option]")[to]?.scrollIntoView({ block: "nearest" });
  };

  return (
    <div className="relative" onBlur={close}>
      <label htmlFor={id} className="mb-1 block text-sm font-medium text-gray-700">{label}</label>
      <div className="relative">
        <input
          id={id} value={value} autoComplete="off" role="combobox" aria-expanded={open} aria-controls={`${id}-list`} aria-autocomplete="list"
          aria-activedescendant={open && at >= 0 ? `${id}-${at}` : undefined}
          placeholder={placeholder} className={`${className} pr-8`}
          onFocus={(e) => { show(); e.target.select(); }}
          onClick={show}
          onChange={(e) => { show(); onChange(e.target.value); setTyped(true); setAt(-1); }}
          onKeyDown={(e) => {
            if (e.key === "ArrowDown") { e.preventDefault(); if (open) move(Math.min(at + 1, shown.length - 1)); else show(); }
            if (e.key === "ArrowUp" && open) { e.preventDefault(); move(Math.max(at - 1, 0)); }
            if (e.key === "Escape") close();
            if (e.key === "Enter" && open) {
              // A name under the arrow keys is picked; otherwise Enter searches, as in the other fields.
              if (shown[at]) { e.preventDefault(); pick(shown[at]); } else close();
            }
          }}
        />
        <span aria-hidden className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-[10px] text-gray-400">▼</span>
      </div>
      {open && (
        // The press is kept from taking the focus, so the list is still there when it is released.
        <div ref={list} id={`${id}-list`} role="listbox" aria-label={label} onMouseDown={(e) => e.preventDefault()}
          className="absolute z-30 mt-1 max-h-72 w-full min-w-[13rem] overflow-y-auto rounded-lg border border-gray-200 bg-white p-1 shadow-lg">
          {shown.map((n, i) => (
            <button key={n} id={`${id}-${i}`} type="button" role="option" aria-selected={n === value} tabIndex={-1} onClick={() => pick(n)}
              className={`block w-full rounded-md px-3 py-2 text-left text-sm text-gray-800 transition hover:bg-brand/5 ${i === at ? "bg-brand/10" : ""} ${n === value ? "font-semibold" : ""}`}>
              {n}
            </button>
          ))}
          {shown.length === 0 && (
            <p className="px-3 py-2 text-sm text-gray-500">{names === null ? "Loading the names…" : names.length ? "No design name matches." : empty}</p>
          )}
        </div>
      )}
    </div>
  );
}
