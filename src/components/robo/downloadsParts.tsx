/**
 * Robo → Downloads: the look its four subsections share (CR-025), so they read
 * as four parts of one page: the icons, the label and box styles, the Search
 * button and the "nothing found" note. Nothing here fetches, decides or
 * downloads; each subsection keeps its own behaviour where it always was.
 * A plain module, not "use client": it holds no state, and its style strings
 * must reach whoever imports them as strings.
 */
import type { ReactNode } from "react";

/**
 * Line icons drawn the way the sidebar draws its own (a 24-unit grid, 1.8
 * stroke, round ends), so the page needs no icon library. `cleaning` is the
 * sidebar's own Cleaning icon (navModel NAV_ICON.cleaning).
 */
export const ICON = {
  register: "M12 8c4.97 0 9-1.34 9-3s-4.03-3-9-3-9 1.34-9 3 4.03 3 9 3zM21 12c0 1.66-4 3-9 3s-9-1.34-9-3M3 5v14c0 1.66 4 3 9 3s9-1.34 9-3V5",
  cleaning: "M11 3l1.9 5.1L18 10l-5.1 1.9L11 17l-1.9-5.1L4 10l5.1-1.9L11 3zM18.5 15l.9 2.1 2.1.9-2.1.9-.9 2.1-.9-2.1-2.1-.9 2.1-.9.9-2.1z",
  reference: "M14 2H6a2 2 0 00-2 2v16a2 2 0 002 2h12a2 2 0 002-2V8l-6-6zM14 2v6h6M16 13H8M16 17H8M10 9H8",
  qc: "M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10zM9 12l2 2 4-4",
  production: "M12 2L2 7l10 5 10-5-10-5zM2 17l10 5 10-5M2 12l10 5 10-5",
  delays: "M12 22a10 10 0 100-20 10 10 0 000 20zM12 6v6l4 2",
  download: "M21 15v4a2 2 0 01-2 2H5a2 2 0 01-2-2v-4M7 10l5 5 5-5M12 15V3",
  search: "M11 19a8 8 0 100-16 8 8 0 000 16zM21 21l-4.35-4.35",
  filter: "M22 3H2l8 9.46V19l4 2v-8.54L22 3z",
  calendar: "M19 4H5a2 2 0 00-2 2v14a2 2 0 002 2h14a2 2 0 002-2V6a2 2 0 00-2-2zM16 2v4M8 2v4M3 10h18",
  info: "M12 22a10 10 0 100-20 10 10 0 000 20zM12 16v-4M12 8h.01",
} as const;

export function Glyph({ d, className = "h-5 w-5" }: { d: string; className?: string }) {
  return (
    <svg aria-hidden="true" focusable="false" viewBox="0 0 24 24" fill="none" stroke="currentColor"
      strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" className={`shrink-0 ${className}`}>
      <path d={d} />
    </svg>
  );
}

/** A box's label, in the ERP's small-capitals label style (the KPI cards, the table heads). */
export const fieldLabel = "text-xs font-semibold uppercase tracking-wide text-gray-600";

/**
 * A text box or a select: the Cleaning page's box at one fixed height, so a
 * row of boxes lines up with the button at its end. Add `w-full` where the box
 * should fill its field.
 */
export const control =
  "h-10 rounded-lg border border-gray-300 bg-white px-3 text-sm font-medium text-gray-900 shadow-sm transition placeholder:font-normal placeholder:text-gray-400 focus:border-brand focus:outline-none focus:ring-2 focus:ring-brand/20 disabled:cursor-not-allowed disabled:bg-gray-50 disabled:text-gray-500";

/**
 * The Search button of the Cleaning check sheet, the Reference Sheet and QC
 * Rejection Analysis: the same button for all three. Its minimum width holds
 * "Searching…", so it does not grow under the pointer while a search runs.
 * It keeps the browser's own focus ring, like every other button in the ERP.
 */
export function SearchButton({ busy, disabled, onClick }: { busy: boolean; disabled: boolean; onClick: () => void }) {
  return (
    <button type="button" onClick={onClick} disabled={disabled} aria-busy={busy}
      className="inline-flex h-10 w-full min-w-[9rem] shrink-0 items-center justify-center gap-2 rounded-lg bg-brand px-5 text-sm font-semibold text-white shadow-sm transition hover:bg-brand/90 disabled:cursor-not-allowed disabled:opacity-50 sm:w-auto">
      {busy ? (
        <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" className="h-4 w-4 shrink-0 animate-spin">
          <circle cx="12" cy="12" r="9" stroke="currentColor" strokeOpacity="0.3" strokeWidth="3" />
          <path d="M21 12a9 9 0 00-9-9" stroke="currentColor" strokeWidth="3" strokeLinecap="round" />
        </svg>
      ) : (
        <Glyph d={ICON.search} className="h-4 w-4" />
      )}
      {busy ? "Searching…" : "Search"}
    </button>
  );
}

/** A search that found nothing: said in a tinted note under the search, never left blank,
 *  and read out by a screen reader when it appears (role="status"). */
export function Notice({ children }: { children: ReactNode }) {
  return (
    <p role="status" className="mt-4 flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2.5 text-sm text-amber-800">
      <Glyph d={ICON.info} className="mt-0.5 h-4 w-4" />
      <span>{children}</span>
    </p>
  );
}
