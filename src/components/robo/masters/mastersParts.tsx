/**
 * Robo → Master Lists: the look its seven tabs share (CR-027), so they read as
 * one section. It holds the page head, the card, the buttons, the list head,
 * the error note and the loading state. Nothing here fetches, adds or deletes:
 * each list keeps its own behaviour where it always was.
 * It reuses the Downloads page's icons, box and label (downloadsParts, CR-025),
 * so the two pages look alike. A plain module, not "use client": it holds no
 * state, the server pages draw MasterPageHead, and its style strings must reach
 * whoever imports them as strings.
 */
import type { ReactNode } from "react";
import { Glyph, ICON, control, fieldLabel } from "../downloadsParts";

export { Glyph, control, fieldLabel };

/** Line icons on the sidebar's grid (24 units, 1.8 stroke, round ends). */
export const MASTER_ICON = {
  designs: "M4 4h7v7H4zM13 4h7v7h-7zM4 13h7v7H4zM13 13h7v7h-7z",
  programs: "M16 18l6-6-6-6M8 6l-6 6 6 6",
  tools: "M14.7 6.3a1 1 0 000 1.4l1.6 1.6a1 1 0 001.4 0l3.77-3.77a6 6 0 01-7.94 7.94l-6.91 6.91a2.12 2.12 0 01-3-3l6.91-6.91a6 6 0 017.94-7.94l-3.76 3.76z",
  liquids: "M12 2.69l5.66 5.66a8 8 0 11-11.31 0z",
  powders: "M9 3h6M10 3v6.5L4.5 19a1.5 1.5 0 001.3 2.25h12.4A1.5 1.5 0 0019.5 19L14 9.5V3M7 15h10",
  "delay-codes": ICON.delays,
  "cleaning-points": ICON.cleaning,
  plus: "M12 5v14M5 12h14",
  trash: "M3 6h18M8 6V4a2 2 0 012-2h4a2 2 0 012 2v2M19 6l-1 14a2 2 0 01-2 2H8a2 2 0 01-2-2L5 6M10 11v6M14 11v6",
  edit: "M12 20h9M16.5 3.5a2.12 2.12 0 013 3L7 19l-4 1 1-4 12.5-12.5z",
  chevron: "M6 9l6 6 6-6",
} as const;

export type MasterKey = "designs" | "programs" | "tools" | "liquids" | "powders" | "delay-codes" | "cleaning-points";

/** A white card: the house card (the KPI cards, the Downloads panels). */
export const card = "rounded-2xl border border-gray-200/80 bg-white shadow-[0_1px_2px_rgba(16,24,40,0.04)]";

/** The filled button that adds (and saves) a record: one height with the boxes beside it. */
export const addButton =
  "inline-flex h-10 shrink-0 items-center justify-center gap-1.5 rounded-lg bg-brand px-4 text-sm font-semibold text-white shadow-sm transition hover:bg-brand/90 disabled:cursor-not-allowed disabled:opacity-60";
/** Cancel, next to an add or an edit. */
export const cancelButton =
  "inline-flex h-10 shrink-0 items-center justify-center rounded-lg border border-gray-300 bg-white px-4 text-sm font-medium text-gray-700 transition hover:bg-gray-50";
/** A row's Delete: quiet until it is pointed at. */
export const deleteButton =
  "inline-flex shrink-0 items-center gap-1 rounded-md px-2 py-1 text-xs font-medium text-red-600 transition hover:bg-red-50 hover:text-red-700 active:text-red-800";
/** A row's Edit. */
export const editButton =
  "inline-flex shrink-0 items-center gap-1 rounded-md px-2 py-1 text-xs font-medium text-brand transition hover:bg-brand/10";
/** A table's head cell, in the ERP's small-capitals label style. */
export const th = "px-4 py-2.5 text-left text-[11px] font-semibold uppercase tracking-wide text-gray-500";

/** The head of every Master Lists page: the section's name over the tab's icon, title and line. */
export function MasterPageHead({ icon, title, children }: { icon: MasterKey; title: string; children: ReactNode }) {
  return (
    <div className="mb-5 flex items-start gap-4">
      <span className="hidden h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-brand/10 text-brand sm:flex">
        <Glyph d={MASTER_ICON[icon]} className="h-6 w-6" />
      </span>
      <div className="min-w-0">
        <p className="text-xs font-semibold uppercase tracking-wider text-brand">Master Lists</p>
        <h1 className="mt-0.5 text-2xl font-semibold tracking-tight text-gray-900">{title}</h1>
        <p className="mt-1 max-w-2xl text-sm text-gray-500">{children}</p>
      </div>
    </div>
  );
}

/** A card's head: what the list is and, once it is read (`count` not null), how many it holds. */
export function ListHead({ title, count, noun }: { title: string; count: number | null; noun: [string, string] }) {
  return (
    <div className="flex min-h-12 items-center justify-between gap-3 border-b border-gray-100 px-4 py-3 sm:px-5">
      <h2 className="text-sm font-semibold text-gray-900">{title}</h2>
      {count !== null && (
        <span className="rounded-full bg-gray-100 px-2.5 py-0.5 text-xs font-medium text-gray-600">
          {count} {count === 1 ? noun[0] : noun[1]}
        </span>
      )}
    </div>
  );
}

/** The add form's title, inside its card. */
export function AddTitle({ children }: { children: ReactNode }) {
  return (
    <h2 className="mb-3 flex items-center gap-2 text-sm font-semibold text-gray-900">
      <span className="flex h-6 w-6 items-center justify-center rounded-md bg-brand/10 text-brand">
        <Glyph d={MASTER_ICON.plus} className="h-3.5 w-3.5" />
      </span>
      {children}
    </h2>
  );
}

/** Why something was refused, read out by a screen reader when it appears. */
export function ErrorNote({ children }: { children: ReactNode }) {
  return (
    <div role="alert" className="rounded-xl border border-red-300 bg-red-50 px-4 py-3 text-sm text-red-700">{children}</div>
  );
}

/** While a list is being read. */
export function Loading() {
  return (
    <div role="status" className="flex h-40 items-center justify-center">
      <div className="h-8 w-8 animate-spin rounded-full border-b-2 border-brand" />
      <span className="sr-only">Loading…</span>
    </div>
  );
}
