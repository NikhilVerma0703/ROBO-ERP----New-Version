"use client";

import { useCallback, useEffect, useRef } from "react";
import { mergeDraft, type EntryDraft, type EntryDraftPatch, type EntryPage } from "@/lib/robo/entryDraft";

/** Typing in S.No. / Slab Number is written this long after the last key. */
const TYPING_DELAY_MS = 400;

/** Said once per page load when the server cannot keep the values — most
 *  often a database the 0004_entry_draft migration has not reached. The page
 *  still works; the date then falls back to the last slab saved (lastSlabDate). */
let warned = false;
function warnUnavailable(status: number | string) {
  if (warned) return;
  warned = true;
  console.warn(`Robo: the entry draft could not be read or saved (${status}). Production Date / S.No. / Slab Number typed here are not kept on the server. Run \`npx prisma migrate deploy\` if the RoboEntryDraft table is missing.`);
}

/**
 * CR-006: the entry page's side of /api/robo/entry-draft.
 *
 * `draft` is the page's own copy, updated the moment anything is saved, so the
 * form can read it without waiting for the server. Writes are queued and sent
 * one at a time, in order, so a quick "typed 82, then saved the slab" can never
 * land the other way round on the server. A write still waiting when the page
 * is left (refresh, reload, closing the tab) is sent with `keepalive`, which
 * the browser finishes after the page has gone.
 *
 * Disabled on the two edit screens: they correct an existing slab or setup and
 * never touch what the entry page holds for the next one.
 */
export function useEntryDraft(page: EntryPage, enabled: boolean) {
  const draft = useRef<EntryDraft | null>(null);
  const pending = useRef<EntryDraftPatch | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const chain = useRef<Promise<unknown>>(Promise.resolve());
  const url = `/api/robo/entry-draft?page=${page}`;

  const send = useCallback((patch: EntryDraftPatch, leaving = false) => {
    const body = JSON.stringify(patch);
    if (leaving) {
      // The page is going: no time to wait for the queue.
      void fetch(url, { method: "PUT", headers: { "Content-Type": "application/json" }, body, keepalive: true }).catch(() => null);
      return;
    }
    chain.current = chain.current
      .then(() => fetch(url, { method: "PUT", headers: { "Content-Type": "application/json" }, body }))
      .then((res) => { if (!res.ok) warnUnavailable(res.status); })
      .catch(() => warnUnavailable("offline"));
  }, [url]);

  const flush = useCallback((leaving = false) => {
    if (timer.current) { clearTimeout(timer.current); timer.current = null; }
    const p = pending.current;
    pending.current = null;
    if (p) send(p, leaving);
  }, [send]);

  /** Read the stored draft (once, as the page opens). */
  const load = useCallback(async (): Promise<EntryDraft | null> => {
    if (!enabled) return null;
    const res = await fetch(url, { cache: "no-store" }).catch(() => null);
    if (!res?.ok) warnUnavailable(res?.status ?? "offline");
    const d = res?.ok ? ((await res.json().catch(() => null)) as EntryDraft | null) : null;
    draft.current = d;
    return d;
  }, [enabled, url]);

  /** Save a change: `now` for a date picked or a slab saved, else after typing stops. */
  const save = useCallback((patch: EntryDraftPatch, now = false) => {
    if (!enabled) return;
    draft.current = mergeDraft(draft.current, patch);
    // A write for another setup never merges into one still waiting.
    if (pending.current && pending.current.setupId !== patch.setupId) flush();
    pending.current = pending.current ? { ...pending.current, ...patch } : patch;
    if (now) { flush(); return; }
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => flush(), TYPING_DELAY_MS);
  }, [enabled, flush]);

  useEffect(() => {
    if (!enabled) return;
    const leave = () => flush(true);
    window.addEventListener("pagehide", leave);
    return () => {
      window.removeEventListener("pagehide", leave);
      flush(true); // leaving the page inside the app (a link in the sidebar)
    };
  }, [enabled, flush]);

  return { draft, load, save };
}
