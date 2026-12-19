"use client";
/**
 * Production / Design Name (CR-011): type it, or pick a known name.
 *
 * The list opens on the names entered before, last used first, then the Designs
 * list; typing searches both (CR-012). A name on neither is as good as one that
 * is, and the list says so while it is typed.
 *
 * The name decides which record is open, so it is taken once, when it is
 * finished: a pick from the list, Enter, or leaving the box. Half-typed names
 * never open anything.
 */
import { useEffect, useRef, useState } from "react";
import { cleanDesignName, designKeyOf } from "@/lib/robo/cleaning";

export function DesignNameField({ id, value, recent, names, className, onCommit, addNew = true, placeholder = "Type or select the production / design name" }: {
  id: string;
  value: string;
  /** Names entered on cleaning records before, last used first. */
  recent: readonly string[];
  /** The other known names. */
  names: readonly string[];
  className: string;
  onCommit: (name: string) => void;
  /** Whether a name on neither list may be entered: on the Cleaning page yes, in a search no. */
  addNew?: boolean;
  placeholder?: string;
}) {
  const [text, setText] = useState(value);
  const [open, setOpen] = useState(false);
  const [typed, setTyped] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => { setText(value); }, [value]);

  const commit = (name: string) => {
    const known = [...recent, ...names].find((n) => designKeyOf(n) === designKeyOf(name));
    const clean = addNew ? cleanDesignName(name) : known ?? "";
    setOpen(false);
    setTyped(false);
    setText(clean || value);
    if (clean && clean !== value) onCommit(clean);
  };

  // The whole list on opening; narrowed only once something is typed.
  const key = typed ? designKeyOf(text) : "";
  const match = (all: readonly string[]) => (key ? all.filter((n) => designKeyOf(n).includes(key)) : all);
  const groups = [
    { title: "Entered before", names: match(recent) },
    { title: "Designs list", names: match(names) },
  ].filter((g) => g.names.length);
  const isNew = key !== "" && ![...recent, ...names].some((n) => designKeyOf(n) === key);
  const option = "block w-full rounded-md px-3 py-2 text-left text-sm transition hover:bg-brand/5";

  return (
    <div ref={box} className="relative" onBlur={(e) => { if (!box.current?.contains(e.relatedTarget as Node)) commit(text); }}>
      <input
        id={id} value={text} autoComplete="off" role="combobox" aria-expanded={open} aria-controls={`${id}-list`}
        placeholder={placeholder}
        onFocus={(e) => { setOpen(true); e.target.select(); }}
        onClick={() => setOpen(true)}
        onChange={(e) => { setText(e.target.value); setTyped(true); setOpen(true); }}
        onKeyDown={(e) => {
          if (e.key === "Enter") { e.preventDefault(); commit(text); e.currentTarget.blur(); }
          if (e.key === "Escape") { setText(value); setTyped(false); setOpen(false); }
        }}
        className={`${className} pr-9`}
      />
      <span aria-hidden className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-[10px] text-gray-400">▼</span>
      {open && (groups.length > 0 || isNew) && (
        // The press is kept from taking the focus, so the box does not commit the half-typed text first.
        <div id={`${id}-list`} role="listbox" onMouseDown={(e) => e.preventDefault()} className="absolute z-30 mt-1 max-h-72 w-full overflow-y-auto rounded-lg border border-gray-200 bg-white p-1 shadow-lg">
          {isNew && (addNew ? (
            <button type="button" role="option" aria-selected={false} tabIndex={-1} onClick={() => commit(text)} className={`${option} font-medium text-brand`}>
              Use &ldquo;{cleanDesignName(text)}&rdquo; as a new name
            </button>
          ) : groups.length === 0 && <p className="px-3 py-2 text-sm text-gray-500">No saved record under this name.</p>)}
          {groups.map((g) => (
            <div key={g.title} role="group" aria-label={g.title}>
              {names.length > 0 && <p className="px-3 pb-1 pt-2 text-xs font-semibold text-gray-500">{g.title}</p>}
              {g.names.map((n) => (
                <button key={n} type="button" role="option" aria-selected={n === value} tabIndex={-1} onClick={() => commit(n)} className={`${option} text-gray-800`}>
                  {n}
                </button>
              ))}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
