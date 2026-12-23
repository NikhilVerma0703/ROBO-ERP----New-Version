"use client";
/**
 * Robo → Cleaning (CR-011).
 *
 * The Date and the Production / Design Name say which record is open. Changing
 * either opens the record of that pair: the saved one as it was left, or an
 * empty one with every point Pending. An empty one is written to the database
 * by its first save, so a name typed wrong and corrected leaves nothing behind.
 *
 * Everything on the page is drawn from the last answer of the server: every
 * save answers with the whole record, and it is read again every half minute
 * and whenever the page comes back to the front, so several tablets on one
 * record see each other's updates and the figures stay true.
 *
 * CR-012: an operator cannot fill a new record while an earlier one is
 * unfinished, and the incharge has Edit and Clear on every row. Both are the
 * server's to enforce; the page only shows them.
 *
 * CR-022: on a saved record the incharge can also put right its own Date and
 * Production / Design Name. "Edit Date & Name" turns the two boxes from
 * opening a record into correcting the open one, until Save or Cancel. And a
 * row saves itself once it is filled in and left: no button has to be pressed.
 *
 * CR-024: Cleaning Scope Selection, for every role. The sections ticked are the
 * Robos and areas used in that production; only their points are drawn and
 * counted. A tick is saved with the record at once, or, on a record with
 * nothing saved yet, right after its first save. Nothing saved in a section
 * left unticked is touched: it is drawn again once ticked again.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Toast } from "@/components/Toast";
import { PhotoEditor, type PhotoEdits } from "@/components/robo/trial/PhotoEditor";
import { DESIGN_SUGGESTIONS } from "@/lib/robo/design-presets";
import {
  CLEANING_SECTIONS, FINISH_FIRST, RECORD_SAME, bySection, cleanDesignName, designKeyOf, emptySession, moveProblem, pointSaveProblem, scopedPoints, sessionProblem, showDate, stampOf,
  type CleaningPhotoView, type MasterPoint, type OperatorRef, type PointView, type SessionView, type UnfinishedView,
} from "@/lib/robo/cleaning";
import { CleaningKpis } from "./CleaningKpis";
import { CleaningSection, type RowActions } from "./CleaningSection";
import { DesignNameField } from "./DesignNameField";
import { HistoryDialog, PhotoDialog, RecordsDialog } from "./dialogs";
import { ClearRowDialog, EditRowDialog } from "./RowDialogs";
import { stampText } from "./parts";
import { preparePhoto, uploadPhoto } from "./photoUpload";
import { photoUrl, type CleaningPayload, type RowDraft } from "./types";

/** The record this tablet had open, so a refresh or a visit to another page returns to it. */
const OPEN_KEY = "robo-cleaning-open";
/** What is filled in and not saved, per record, so a refresh does not lose it either. */
const draftsKey = (date: string, design: string) => `robo-cleaning-drafts:${date}|${designKeyOf(design)}`;
const REFRESH_MS = 30_000;
/* A row saves itself (CR-022): this long after its last change, */
const AUTOSAVE_MS = 1500;
/* or, while a remark is being typed, once the typing has stopped this long, */
const TYPING_MS = 15_000;
/* and when another row is being saved, it tries again after this. */
const WAIT_MS = 700;

const readStore = <T,>(store: "localStorage" | "sessionStorage", key: string): T | null => {
  try { return JSON.parse(window[store].getItem(key) ?? "null") as T | null; } catch { return null; }
};
const writeStore = (store: "localStorage" | "sessionStorage", key: string, value: unknown) => {
  try {
    if (value === null) window[store].removeItem(key);
    else window[store].setItem(key, JSON.stringify(value));
  } catch { /* storage full or switched off: the page works without it */ }
};

type Drafts = Record<string, RowDraft>;
/** The unsaved rows and the record they belong to, held together so one record's are never kept under another's. */
interface DraftBook { key: string | null; rows: Drafts }
const NO_DRAFTS: DraftBook = { key: null, rows: {} };
const readDrafts = (date: string, design: string): DraftBook => {
  const key = draftsKey(date, design);
  return { key, rows: readStore<Drafts>("sessionStorage", key) ?? {} };
};
const keepDrafts = ({ key, rows }: DraftBook) => { if (key) writeStore("sessionStorage", key, Object.keys(rows).length ? rows : null); };

/** Sections ticked and not yet saved (CR-024), with the record they are for. */
interface ScopeDraft { key: string; sections: string[] }
const scopeKey = (date: string, design: string) => `robo-cleaning-scope:${date}|${designKeyOf(design)}`;
const readScope = (date: string, design: string): ScopeDraft | null => {
  const sections = readStore<string[]>("sessionStorage", scopeKey(date, design));
  return Array.isArray(sections) && sections.length ? { key: scopeKey(date, design), sections } : null;
};
const keepScope = (d: ScopeDraft | null, key: string) => writeStore("sessionStorage", key, d?.sections ?? null);
const sameScope = (a: readonly string[], b: readonly string[]) => a.join() === b.join();

interface PhotoJob { pointKey: string; title: string; src: string; file?: File; fromId?: string; edits?: unknown; notes?: string | null }

const UNREACHABLE = "The server could not be reached. What you filled in is still here; try again.";

export function CleaningClient({ master, incharge }: {
  /** The Master List, to draw the empty sheet with before a record is open. */
  master: readonly MasterPoint[];
  /** The Robo Incharge and above: the Action column, and no lock on a new record. */
  incharge: boolean;
}) {
  const [date, setDate] = useState("");
  const [design, setDesign] = useState("");
  const [session, setSession] = useState<SessionView | null>(null);
  const [operators, setOperators] = useState<OperatorRef[]>([]);
  const [book, setBook] = useState<DraftBook>(NO_DRAFTS);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [saving, setSaving] = useState<string | null>(null);
  const [toast, setToast] = useState({ n: 0, text: "" });
  const [known, setKnown] = useState<{ recent: string[]; others: string[] }>({ recent: [], others: [...DESIGN_SUGGESTIONS] });
  const [blocked, setBlocked] = useState<UnfinishedView[]>([]);
  const [flash, setFlash] = useState<string | null>(null);

  /** The incharge correcting the open record's own Date and Name (CR-022): what the two boxes hold meanwhile. */
  const [renaming, setRenaming] = useState<{ date: string; designName: string } | null>(null);
  const [renameBusy, setRenameBusy] = useState(false);
  const [renameError, setRenameError] = useState("");
  /**
   * Cleaning Scope Selection (CR-024): the sections as ticked until the server
   * has them. Kept in sessionStorage too, for a record with nothing saved yet.
   */
  const [scopeDraft, setScopeDraft] = useState<ScopeDraft | null>(null);
  const [scopeError, setScopeError] = useState("");
  const [scopeBusy, setScopeBusy] = useState(false);

  const [history, setHistory] = useState<string | null>(null);
  /** The row open in the incharge's Edit or Clear. */
  const [acting, setActing] = useState<{ kind: "edit" | "clear"; pointKey: string } | null>(null);
  const [actBusy, setActBusy] = useState(false);
  const [actError, setActError] = useState("");
  const [records, setRecords] = useState(false);
  const [viewing, setViewing] = useState<{ pointKey: string; photoId: string } | null>(null);
  const [photoJob, setPhotoJob] = useState<PhotoJob | null>(null);
  const [photoBusy, setPhotoBusy] = useState(false);
  const [photoError, setPhotoError] = useState("");
  /** Said while several photos are on their way. */
  const [sending, setSending] = useState("");
  const sendQueue = useRef(Promise.resolve());
  const camera = useRef<HTMLInputElement>(null);
  const gallery = useRef<HTMLInputElement>(null);
  const picking = useRef<PointView | null>(null);
  /** A row's save that waits for the person to finish it (CR-022). */
  const timers = useRef(new Map<string, ReturnType<typeof setTimeout>>());
  /** What is open in a row: its operator list, its remark box. Nothing is sent from a row while either is. */
  const inside = useRef(new Map<string, Set<string>>());
  const lastChange = useRef(new Map<string, number>());
  const stopTimers = useCallback(() => {
    for (const t of timers.current.values()) clearTimeout(t);
    timers.current.clear();
    inside.current.clear();
  }, []);
  useEffect(() => stopTimers, [stopTimers]);

  /* The server's clock, which is the one a save is stamped by: the shift and
     time shown on a row being filled must be the ones it will get, even on a
     tablet whose own clock is wrong. */
  const clock = useRef(0);
  const [now, setNow] = useState(() => stampOf(new Date()));
  const serverNow = useCallback(() => new Date(Date.now() + clock.current), []);
  const tick = useCallback(() => setNow(stampOf(serverNow())), [serverNow]);
  useEffect(() => { const t = setInterval(tick, 10_000); return () => clearInterval(t); }, [tick]);

  /** Goes up with every record opened. */
  const opened = useRef(0);
  /** Goes up with every record opened and every write: a read asked for before it is out of date. */
  const turn = useRef(0);

  const take = useCallback((d: CleaningPayload) => {
    if (d.session) setSession(d.session);
    setOperators(d.operators);
    setBlocked(d.blocked);
    clock.current = Date.parse(d.now) - Date.now();
    tick();
  }, [tick]);

  /** Opens the record of a Date + Design Name. */
  const open = useCallback(async (nextDate: string, nextDesign: string) => {
    const mine = ++turn.current;
    opened.current++;
    stopTimers();
    setDate(nextDate);
    setDesign(nextDesign);
    setLoadError("");
    setRenaming(null);
    setRenameError("");
    setScopeDraft(readScope(nextDate, nextDesign));
    setScopeError("");
    setHistory(null);
    setViewing(null);
    setActing(null);
    setBook(NO_DRAFTS);
    if (sessionProblem(nextDate, nextDesign)) { setSession(null); setBlocked([]); setLoading(false); return; }
    setLoading(true);
    try {
      const res = await fetch(`/api/robo/cleaning?date=${nextDate}&design=${encodeURIComponent(nextDesign)}`, { cache: "no-store" });
      const data = await res.json();
      if (mine !== turn.current) return;
      if (!res.ok) throw new Error(data.error);
      take(data);
      setDesign(data.session.designName);
      setBook(readDrafts(nextDate, nextDesign));
      // A record that is shut is not the one to come back to.
      if (!data.blocked.length) writeStore("localStorage", OPEN_KEY, { date: nextDate, design: data.session.designName });
    } catch {
      if (mine !== turn.current) return;
      setSession(null);
      setLoadError("The cleaning record could not be loaded. Check the connection and try again.");
    } finally {
      if (mine === turn.current) setLoading(false);
    }
  }, [take, stopTimers]);

  /* On arrival: the record the address names, which is how the Downloads report
     opens one; else the record this tablet had open; on a tablet that never
     opened one, the record saved to last; before the first record, today's date
     and an empty name box. */
  useEffect(() => {
    const asked = new URLSearchParams(window.location.search);
    const askedDate = asked.get("date"), askedDesign = asked.get("design");
    if (askedDate && askedDesign && !sessionProblem(askedDate, askedDesign)) {
      // Taken once: from here on a refresh returns to whatever is open by then.
      window.history.replaceState(null, "", window.location.pathname);
      void open(askedDate, askedDesign);
      return;
    }
    const last = readStore<{ date: string; design: string }>("localStorage", OPEN_KEY);
    if (last && !sessionProblem(last.date, last.design)) { void open(last.date, last.design); return; }
    const mine = ++turn.current;
    fetch("/api/robo/cleaning", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error("failed"))))
      .then((d: CleaningPayload) => {
        if (mine !== turn.current) return;
        take(d);
        setDate(d.session?.date ?? stampOf(new Date(d.now)).date);
        setDesign(d.session?.designName ?? "");
        if (d.session) { setBook(readDrafts(d.session.date, d.session.designName)); setScopeDraft(readScope(d.session.date, d.session.designName)); }
        setLoading(false);
      })
      .catch(() => {
        if (mine !== turn.current) return;
        setDate(stampOf(new Date()).date);
        setLoadError("The cleaning records could not be loaded. Check the connection and try again.");
        setLoading(false);
      });
  }, [open, take]);

  /* Design names to pick from: first every name entered on a cleaning record
     before, then the Designs master list and the reference sheet's designs. Read
     again when a record is first saved, so its name is there for the next one,
     and when its name is corrected. */
  const recordId = session?.startedAt ? `${session.id}|${session.designName}` : null;
  useEffect(() => {
    const ask = (url: string) => fetch(url, { cache: "no-store" }).then((r) => (r.ok ? r.json() : null)).catch(() => null);
    void Promise.all([ask("/api/robo/designs"), ask("/api/robo/cleaning/names")]).then(([masters, used]) => {
      const recent = (used?.names ?? []) as string[];
      const taken = new Set(recent.map(designKeyOf));
      const others = new Map<string, string>();
      for (const n of [...((masters ?? []) as { name: string }[]).map((d) => d.name), ...DESIGN_SUGGESTIONS]) {
        if (!taken.has(designKeyOf(n)) && !others.has(designKeyOf(n))) others.set(designKeyOf(n), n);
      }
      setKnown({ recent, others: [...others.values()].sort((a, b) => a.localeCompare(b)) });
    });
  }, [recordId]);

  /* Other tablets' updates and the Attendance roster, without a reload. */
  const current = session && { date: session.date, designName: session.designName };
  const ref = useRef(current);
  ref.current = current;
  const refresh = useCallback(async () => {
    const at = ref.current;
    if (!at || document.visibilityState !== "visible") return;
    const mine = turn.current;
    try {
      const res = await fetch(`/api/robo/cleaning?date=${at.date}&design=${encodeURIComponent(at.designName)}`, { cache: "no-store" });
      if (!res.ok) return;
      const data = (await res.json()) as CleaningPayload;
      if (mine === turn.current) take(data);
    } catch { /* the next one will do */ }
  }, [take]);
  useEffect(() => {
    const t = setInterval(refresh, REFRESH_MS);
    document.addEventListener("visibilitychange", refresh);
    window.addEventListener("focus", refresh);
    return () => {
      clearInterval(t);
      document.removeEventListener("visibilitychange", refresh);
      window.removeEventListener("focus", refresh);
    };
  }, [refresh]);

  useEffect(() => keepDrafts(book), [book]);

  /* ── A row ───────────────────────────────────────────────────────── */

  const say = (text: string) => setToast((t) => ({ n: t.n + 1, text }));
  const setDraft = (key: string, f: (d: RowDraft | undefined) => RowDraft | null) =>
    setBook((b) => {
      const rows = { ...b.rows };
      const d = f(b.rows[key]);
      if (d) rows[key] = d;
      else delete rows[key];
      return { ...b, rows };
    });

  const onDraft: RowActions["onDraft"] = (p, change) => {
    setDraft(p.pointKey, (d) => {
      const next: RowDraft = { ...(d ?? { version: p.version, status: null, operatorIds: [] }), ...change, error: undefined };
      // Put back as it was: nothing left to save, so no Save bar.
      const empty = !next.status && next.operatorIds.length === 0 && next.maintenance === undefined && next.production === undefined;
      return empty ? null : next;
    });
    lastChange.current.set(p.pointKey, Date.now());
    later(p.pointKey, inside.current.get(p.pointKey)?.has("remark") ? TYPING_MS : AUTOSAVE_MS);
  };

  const onSave = async (p: PointView) => {
    const draft = book.rows[p.pointKey];
    if (!draft || !current || saving) return;
    const fail = (error: string, version = draft.version) => setDraft(p.pointKey, (d) => (d ? { ...d, error, version } : null));
    const fields = { status: draft.status, operatorIds: draft.operatorIds, maintenance: draft.maintenance, production: draft.production };
    const problem = pointSaveProblem(fields);
    if (problem) { fail(problem); return; }
    setSaving(p.pointKey);
    const record = opened.current, mine = ++turn.current;
    try {
      const res = await fetch("/api/robo/cleaning", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...current, pointKey: p.pointKey, version: draft.version, ...fields }),
      });
      const data = (await res.json()) as CleaningPayload & { error?: string };
      if (record !== opened.current) {
        // Another record was opened meanwhile: only the saved row's draft is let go.
        if (res.ok) {
          const left = readDrafts(current.date, current.designName);
          delete left.rows[p.pointKey];
          keepDrafts(left);
        }
        return;
      }
      if (data.session) take(data);
      if (mine !== turn.current) void refresh(); // a photo was saved in between
      if (res.ok) {
        setDraft(p.pointKey, () => null);
        writeStore("localStorage", OPEN_KEY, { date: current.date, design: current.designName });
        say(`${p.pointName} saved`);
      } else {
        // The row as it is now is on screen; the next Save is made against it.
        fail(data.error ?? "That did not save. Try again.", data.session?.points.find((x) => x.pointKey === p.pointKey)?.version);
      }
    } catch {
      if (record === opened.current) fail(UNREACHABLE);
    } finally {
      setSaving(null);
    }
  };

  /* ── Saving without a button (CR-022) ────────────────────────────────
     A row saves itself once it is filled in and the person has finished with
     it: the operator list closed with Done, the remark box left, or a pause.
     Every save is a status update or a remark of its own on the record, so
     nothing is sent while the list is open or a remark is being typed, unless
     the typing stopped long ago. A save refused stays on the bar, with Save
     now, until the row is changed again. */
  const autoSave = useRef(async (_key: string) => {});
  autoSave.current = async (key) => {
    const draft = book.rows[key];
    if (!draft || draft.error || !current || loading || blocked.length || renaming) return;
    if (pointSaveProblem(draft)) return; // still being filled in: the bar says what is missing
    const open = inside.current.get(key);
    // A box disabled while its row saved loses the focus without a blur.
    if (open?.has("remark") && !(document.activeElement instanceof HTMLTextAreaElement)) open.delete("remark");
    if (open?.has("operators")) return; // closing the list comes back here
    if (open?.has("remark")) {
      const quiet = Date.now() - (lastChange.current.get(key) ?? 0);
      if (quiet < TYPING_MS) { later(key, TYPING_MS - quiet); return; }
    }
    if (saving) { later(key, WAIT_MS); return; }
    const p = session?.points.find((x) => x.pointKey === key);
    if (p) await onSave(p);
  };
  function later(key: string, ms: number) {
    clearTimeout(timers.current.get(key));
    timers.current.set(key, setTimeout(() => { timers.current.delete(key); void autoSave.current(key); }, ms));
  }
  const onBusy: NonNullable<RowActions["onBusy"]> = (p, what, on) => {
    const open = inside.current.get(p.pointKey) ?? new Set<string>();
    if (on) open.add(what);
    else open.delete(what);
    inside.current.set(p.pointKey, open);
    if (!on) later(p.pointKey, AUTOSAVE_MS);
  };
  // A row filled in before a refresh, or left waiting, is saved as well.
  useEffect(() => {
    for (const key of Object.keys(book.rows)) if (!timers.current.has(key)) later(key, AUTOSAVE_MS);
  }, [book]);

  /* ── The incharge's Date and Name correction (CR-022) ────────────── */

  /* ── Cleaning Scope Selection (CR-024) ─────────────────────────────
     A tick shows at once, for every role. It is sent at once on a record in
     the database; on one with nothing saved yet it waits for the first save,
     which writes the record, as everywhere on this page. One send at a time:
     ticks made meanwhile go in the next. */
  const openKey = session ? scopeKey(session.date, session.designName) : null;
  const ticked = scopeDraft && scopeDraft.key === openKey ? scopeDraft.sections : null;

  const toggleSection = (key: string) => {
    if (!session || !openKey) return;
    const was = ticked ?? session.sections;
    const next = CLEANING_SECTIONS.map((s) => s.key).filter((k) => (k === key ? !was.includes(k) : was.includes(k)));
    if (!next.length) return; // at least one stays ticked
    const d = sameScope(next, session.sections) && !scopeBusy ? null : { key: openKey, sections: next };
    setScopeDraft(d);
    keepScope(d, openKey);
    setScopeError("");
  };

  useEffect(() => {
    if (!session?.id || !openKey || !ticked || scopeBusy) return;
    const sent = ticked, record = opened.current, mine = ++turn.current;
    const done = (failed: string | null) => {
      setScopeBusy(false);
      if (record !== opened.current) return;
      if (failed) setScopeError(failed);
      // Taken off only if not ticked again meanwhile: then this runs again with the newer ticks.
      setScopeDraft((d) => (d && d.key === openKey && (failed || sameScope(d.sections, sent)) ? (keepScope(null, openKey), null) : d));
    };
    setScopeBusy(true);
    fetch("/api/robo/cleaning/scope", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ date: session.date, designName: session.designName, sections: sent }),
    })
      .then(async (res) => {
        const data = (await res.json()) as CleaningPayload & { error?: string };
        if (record === opened.current) {
          if (data.session) take(data);
          if (mine !== turn.current) void refresh(); // a row or photo was saved in between
        }
        done(res.ok ? null : data.error ?? "The sections did not save. Try again.");
      })
      .catch(() => done("The server could not be reached. The sections were not saved; try again."));
  }, [session, openKey, ticked, scopeBusy, take, refresh]);

  const saveRename = async () => {
    if (!renaming || !current || renameBusy) return;
    const to = { date: renaming.date, designName: cleanDesignName(renaming.designName) };
    const problem = moveProblem(current, to);
    if (problem === RECORD_SAME) { setRenaming(null); setRenameError(""); return; }
    if (problem) { setRenameError(problem); return; }
    setRenameBusy(true);
    setRenameError("");
    try {
      const res = await fetch("/api/robo/cleaning/record", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...current, to }),
      });
      const data = (await res.json().catch(() => ({}))) as Partial<CleaningPayload> & { error?: string };
      if (!res.ok) { setRenameError(data.error ?? "That did not save. Try again."); return; }
      const name = data.session?.designName ?? to.designName;
      // What is filled in and not saved goes with the record: the old place emptied
      // first, as a name corrected in its case or spacing only keeps the same one.
      const rows = book.rows;
      writeStore("sessionStorage", draftsKey(current.date, current.designName), null);
      keepDrafts({ key: draftsKey(to.date, name), rows });
      say(`Saved as ${showDate(to.date)}, ${name}`);
      void open(to.date, name);
    } catch {
      setRenameError(UNREACHABLE);
    } finally {
      setRenameBusy(false);
    }
  };

  /* ── The incharge's Edit and Clear ───────────────────────────────── */

  const act = async (p: PointView, method: "PATCH" | "DELETE", body: object, done: string) => {
    if (!current || actBusy) return;
    setActBusy(true);
    setActError("");
    const record = opened.current, mine = ++turn.current;
    try {
      const res = await fetch("/api/robo/cleaning/row", {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...current, pointKey: p.pointKey, ...body }),
      });
      const data = (await res.json()) as CleaningPayload & { error?: string };
      if (record !== opened.current) return;
      if (data.session) take(data);
      if (mine !== turn.current) void refresh();
      if (res.ok) {
        // What was typed on the row itself and not saved: gone with a Clear, kept through an Edit.
        const version = data.session?.points.find((x) => x.pointKey === p.pointKey)?.version ?? 0;
        setDraft(p.pointKey, (d) => (d && method === "PATCH" ? { ...d, version } : null));
        setActing(null);
        say(done);
      } else {
        setActError(res.status === 409 ? "This row was changed on another screen meanwhile. Close this window and open it again." : data.error ?? "That did not save. Try again.");
      }
    } catch {
      if (record === opened.current) setActError(UNREACHABLE);
    } finally {
      setActBusy(false);
    }
  };

  /* ── Photos ──────────────────────────────────────────────────────── */

  useEffect(() => {
    if (!sending) return;
    const stay = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", stay);
    return () => window.removeEventListener("beforeunload", stay);
  }, [sending]);

  /** One photo opens in the editor before it is saved. Several picked together
   *  are saved as they are, and each can be opened and edited from its row. */
  const picked = async (files: File[]) => {
    const p = picking.current;
    if (!files.length || !p) return;
    if (files.length > 1) {
      if (current) sendQueue.current = sendQueue.current.then(() => saveMany(current, p, files));
      return;
    }
    try {
      const ready = await preparePhoto(files[0]);
      setPhotoJob({ pointKey: p.pointKey, title: `${p.sectionName}, ${p.pointName}: reference photo`, src: URL.createObjectURL(ready), file: ready });
    } catch (e) {
      setPhotoError((e as Error).message);
    }
  };
  const saveMany = async (row: { date: string; designName: string }, p: PointView, files: File[]) => {
    const problems: string[] = [];
    let saved = 0, stopped = false;
    for (const [i, file] of files.entries()) {
      setSending(`Saving photo ${i + 1} of ${files.length} for ${p.pointName}…`);
      let ready: File;
      try { ready = await preparePhoto(file); } catch (e) { problems.push((e as Error).message); continue; }
      const record = opened.current, mine = ++turn.current;
      try {
        const data = await uploadPhoto({ ...row, pointKey: p.pointKey }, { file: ready, edited: null, edits: null, notes: "" });
        saved++;
        // Another record can be open by now: these photos still go to their own.
        const here = ref.current;
        if (record !== opened.current || here?.date !== row.date || here.designName !== row.designName) continue;
        if (mine === turn.current) take(data);
        else void refresh();
      } catch (e) {
        // The server or the connection said no: the rest would be told the same.
        problems.push(e instanceof TypeError ? UNREACHABLE : (e as Error).message);
        stopped = true;
        break;
      }
    }
    setSending("");
    if (saved) say(`${saved} photo${saved === 1 ? "" : "s"} saved`);
    if (problems.length) setPhotoError(`${saved} of ${files.length} photos were saved for ${p.pointName}. ${problems[0]}${stopped && saved ? " Add the remaining photos again." : ""}`);
  };
  const closeEditor = () => {
    if (photoJob?.file) URL.revokeObjectURL(photoJob.src);
    setPhotoJob(null);
  };
  const savePhoto = async (job: PhotoJob, r: { edits: PhotoEdits; edited: Blob | null; notes: string }) => {
    if (!current) return;
    const mine = ++turn.current;
    const data = await uploadPhoto({ ...current, pointKey: job.pointKey }, { file: job.file, fromId: job.fromId, ...r });
    if (mine === turn.current) take(data);
    else void refresh();
    closeEditor();
    setViewing(null);
    say("Photo saved");
  };
  const removePhoto = async (id: string) => {
    setPhotoBusy(true);
    setPhotoError("");
    const mine = ++turn.current;
    try {
      const res = await fetch(`/api/robo/cleaning/photos/${id}`, { method: "DELETE" });
      const data = (await res.json()) as CleaningPayload & { error?: string };
      if (!res.ok) throw new Error(data.error);
      if (mine === turn.current) take(data);
      else void refresh();
      setViewing(null);
      say("Photo removed");
    } catch (e) {
      setPhotoError(e instanceof TypeError ? UNREACHABLE : (e as Error).message || "The photo was not removed. Try again.");
    } finally {
      setPhotoBusy(false);
    }
  };

  const goTo = (pointKey: string) => {
    setFlash(pointKey);
    setTimeout(() => setFlash((f) => (f === pointKey ? null : f)), 2500);
    requestAnimationFrame(() => document.getElementById(`cleaning-${pointKey}`)?.scrollIntoView({ behavior: "smooth", block: "center" }));
  };

  /* ── The page ────────────────────────────────────────────────────── */

  const blank = useMemo(() => emptySession("", "", master), [master]);
  const view = session ?? blank;
  /** The sections ticked in Cleaning Scope Selection, and only their points (CR-024). */
  const scope = ticked ?? view.sections;
  const shown = scopedPoints(view.points, scope);
  const scopeOff = !session || loading || blocked.length > 0 || renaming !== null;
  const sections = bySection(shown);
  const pointOf = (key: string) => view.points.find((p) => p.pointKey === key) ?? null;
  const historyPoint = history ? pointOf(history) : null;
  const actingPoint = acting ? pointOf(acting.pointKey) : null;
  const onAct = (kind: "edit" | "clear") => (p: PointView) => { setActError(""); setPhotoError(""); setActing({ kind, pointKey: p.pointKey }); };
  const photoPoint = viewing ? pointOf(viewing.pointKey) : null;
  const photo: CleaningPhotoView | null = photoPoint?.photos.find((f) => f.id === viewing?.photoId) ?? null;
  const box = "w-full rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm font-medium text-gray-900 shadow-sm transition placeholder:font-normal placeholder:text-gray-400 focus:border-brand focus:outline-none focus:ring-2 focus:ring-brand/20";
  const heading = "text-base font-semibold text-gray-900";
  /** The two boxes while they correct the open record rather than open another (CR-022). */
  const fixing = box.replace("border-gray-300 bg-white", "border-amber-400 bg-amber-50");
  const dateProblem = date ? sessionProblem(date, "x") : null;

  const actions: RowActions = {
    ...(incharge ? { onEdit: onAct("edit"), onClear: onAct("clear") } : {}),
    onDraft, onSave, onBusy,
    onCancel: (p) => { clearTimeout(timers.current.get(p.pointKey)); timers.current.delete(p.pointKey); setDraft(p.pointKey, () => null); },
    onHistory: (p) => setHistory(p.pointKey),
    onPick: (p, from) => { picking.current = p; setPhotoError(""); (from === "camera" ? camera : gallery).current?.click(); },
    onPhoto: (p, f) => { setPhotoError(""); setViewing({ pointKey: p.pointKey, photoId: f.id }); },
  };

  return (
    <>
      <Toast trigger={toast.n} text={toast.text} />
      {sending && (
        <div role="status" className="pointer-events-none fixed inset-x-0 bottom-4 z-[90] flex justify-center px-4">
          <span className="rounded-xl bg-brand px-5 py-3 text-sm font-semibold text-white shadow-lg">{sending}</span>
        </div>
      )}

      <div className="space-y-8">
        <section aria-labelledby="cleaning-info" className="rounded-xl border border-gray-200 bg-white p-4 shadow-sm sm:p-5">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <h2 id="cleaning-info" className={heading}>Production Information</h2>
            <div className="flex flex-wrap gap-2">
              {incharge && session?.startedAt && !loading && !renaming && (
                <button type="button" onClick={() => { setRenameError(""); setRenaming({ date: session.date, designName: session.designName }); }}
                  className="rounded-lg border border-gray-300 px-4 py-2 text-sm font-medium text-gray-700 transition hover:bg-gray-50">Edit Date &amp; Name</button>
              )}
              {/* Pressed after nearly every change, so it stands out (CR-022). */}
              <button type="button" onClick={() => setRecords(true)} className="rounded-lg bg-brand px-5 py-2 text-sm font-bold text-white shadow-md ring-2 ring-brand/30 transition hover:bg-brand/90">Saved records</button>
            </div>
          </div>
          <div className="grid gap-4 sm:grid-cols-[14rem_minmax(0,1fr)]">
            <div>
              <label htmlFor="cleaning-date" className="mb-1 block text-sm font-medium text-gray-700">Date</label>
              <input id="cleaning-date" type="date" value={renaming ? renaming.date : date} min="2000-01-01" max="2099-12-31" disabled={renameBusy} className={renaming ? fixing : box}
                onChange={(e) => { if (renaming) { setRenameError(""); setRenaming({ ...renaming, date: e.target.value }); } else void open(e.target.value, design); }} />
            </div>
            <div>
              <label htmlFor="cleaning-design" className="mb-1 block text-sm font-medium text-gray-700">PRODUCTION / DESIGN NAME</label>
              <DesignNameField id="cleaning-design" value={renaming ? renaming.designName : design} recent={known.recent} names={known.others} className={renaming ? fixing : box}
                onCommit={(name) => { if (renaming) { setRenameError(""); setRenaming({ ...renaming, designName: name }); } else void open(date, name); }} />
            </div>
          </div>
          {renaming && (
            <div className="mt-3 rounded-lg border border-amber-200 bg-amber-50 px-4 py-3">
              <p className="text-sm text-amber-900">
                Correcting the Date and the Production / Design Name of this saved record. Its rows, status updates, remarks and photos stay with it, and the reports show it under the new Date and Name.
              </p>
              {renameError && <p role="alert" className="mt-2 text-sm font-medium text-red-700">{renameError}</p>}
              <div className="mt-3 flex flex-wrap justify-end gap-2">
                <button type="button" disabled={renameBusy} onClick={() => { setRenaming(null); setRenameError(""); }}
                  className="rounded-lg border border-gray-300 bg-white px-4 py-2 text-sm font-medium text-gray-700 transition hover:bg-gray-50 disabled:opacity-60">Cancel</button>
                <button type="button" disabled={renameBusy} onClick={() => void saveRename()}
                  className="rounded-lg bg-brand px-6 py-2 text-sm font-medium text-white transition hover:bg-brand/90 disabled:opacity-60">{renameBusy ? "Saving…" : "Save changes"}</button>
              </div>
            </div>
          )}
          <p className="mt-3 text-sm text-gray-600" aria-live="polite">
            {renaming ? null
              : loading ? "Loading the cleaning record…"
              : loadError ? <span className="text-red-600">{loadError} <button type="button" onClick={() => void open(date, design)} className="font-medium underline">Try again</button></span>
              : !session ? (dateProblem || !date ? "Pick the date." : "Enter the Production / Design Name to open its cleaning record.")
              : blocked.length ? null
              : session.startedAt && session.lastSavedAt ? <>Saved record. Started {stampText(session.startedAt)}; last saved {stampText(session.lastSavedAt)}.</>
              : "New record: nothing has been saved for this date and name yet."}
          </p>
          {blocked.length > 0 && !loading && <FinishFirst records={blocked} onOpen={(d, n) => void open(d, n)} />}
        </section>

        <section aria-labelledby="cleaning-scope" className="rounded-xl border border-gray-200 bg-white p-4 shadow-sm sm:p-5">
          <h2 id="cleaning-scope" className={heading}>Cleaning Scope Selection</h2>
          <p className="mt-1 text-sm text-gray-600">
            Tick the Robos and areas used in this production; at least one stays ticked. Only their cleaning points are shown and counted, and anything saved in a section left unticked is kept.
          </p>
          <div className="mt-3 flex flex-wrap gap-2">
            {CLEANING_SECTIONS.map((s) => {
              const on = scope.includes(s.key), last = on && scope.length === 1;
              return (
                <label key={s.key} className={`flex items-center gap-2 rounded-lg border px-3 py-2 text-sm font-medium transition ${on ? "border-brand bg-brand/5 text-gray-900" : "border-gray-300 bg-white text-gray-500"} ${scopeOff || last ? "" : "cursor-pointer hover:border-brand"} ${scopeOff ? "opacity-60" : ""}`}>
                  <input type="checkbox" checked={on} disabled={scopeOff || last} onChange={() => toggleSection(s.key)} className="h-4 w-4 accent-brand" />
                  {s.name}
                </label>
              );
            })}
          </div>
          {scopeError && <p role="alert" className="mt-2 text-sm font-medium text-red-700">{scopeError}</p>}
        </section>

        <section aria-labelledby="cleaning-kpis">
          <h2 id="cleaning-kpis" className={`mb-3 ${heading}`}>Cleaning Status</h2>
          <CleaningKpis points={shown} record={session ? `${showDate(session.date)}, ${session.designName}` : ""} onGoTo={goTo} />
        </section>

        <section aria-labelledby="cleaning-table">
          <h2 id="cleaning-table" className={`mb-3 ${heading}`}>Cleaning Records</h2>
          {photoError && !viewing && !acting && (
            <p role="alert" className="mb-3 flex items-center justify-between gap-3 rounded-lg border border-red-200 bg-red-50 px-4 py-2 text-sm text-red-700">
              {photoError} <button type="button" onClick={() => setPhotoError("")} aria-label="Close" className="px-2">✕</button>
            </p>
          )}
          <div className={`space-y-6 transition-opacity ${loading ? "opacity-60" : ""}`}>
            {sections.map((s, i) => (
              <CleaningSection key={s.key} letter={String.fromCharCode(65 + i)} name={s.name} points={s.points} operators={operators}
                drafts={book.rows} now={now} disabled={!session || loading || blocked.length > 0} saving={saving} flash={flash} actions={actions} />
            ))}
          </div>
        </section>
      </div>

      {/* One camera and one gallery input for the whole page; `picking` says which row asked. */}
      <input ref={camera} type="file" accept="image/*" capture="environment" className="hidden" onChange={(e) => { void picked([...(e.target.files ?? [])]); e.target.value = ""; }} />
      <input ref={gallery} type="file" accept="image/*" multiple className="hidden" onChange={(e) => { void picked([...(e.target.files ?? [])]); e.target.value = ""; }} />

      {records && <RecordsDialog onClose={() => setRecords(false)} onOpen={(d, n) => { setRecords(false); void open(d, n); }} />}
      {actingPoint && acting?.kind === "edit" && (
        <EditRowDialog key={actingPoint.pointKey} point={actingPoint} operators={operators} serverNow={serverNow} busy={actBusy} error={actError || (viewing ? "" : photoError)}
          onPick={actions.onPick} onPhoto={actions.onPhoto}
          behind={viewing !== null || photoJob !== null} onClose={() => setActing(null)}
          onSave={(c) => void act(actingPoint, "PATCH", c, `${actingPoint.pointName} corrected`)} />
      )}
      {actingPoint && acting?.kind === "clear" && (
        <ClearRowDialog point={actingPoint} busy={actBusy} error={actError} onClose={() => setActing(null)}
          onClear={() => void act(actingPoint, "DELETE", { version: actingPoint.version }, `${actingPoint.pointName} cleared`)} />
      )}
      {historyPoint && <HistoryDialog point={historyPoint} onClose={() => setHistory(null)} />}
      {photoPoint && photo && !photoJob && (
        <PhotoDialog key={photo.id} point={photoPoint} photo={photo} busy={photoBusy} error={photoError}
          onClose={() => { setViewing(null); setPhotoError(""); }}
          onRemove={() => void removePhoto(photo.id)}
          onEdit={() => setPhotoJob({
            pointKey: photoPoint.pointKey, title: `${photoPoint.sectionName}, ${photoPoint.pointName}: reference photo`,
            src: photoUrl(photo.id, "original"), fromId: photo.id, edits: photo.edits, notes: photo.notes,
          })} />
      )}
      {photoJob && (
        <PhotoEditor src={photoJob.src} initialEdits={photoJob.edits} initialNotes={photoJob.notes} title={photoJob.title}
          onCancel={closeEditor} onSave={(r) => savePhoto(photoJob, { edits: r.edits, edited: r.edited, notes: r.notes })} />
      )}
    </>
  );
}

/** Shown to an operator in place of a new record while an earlier one is unfinished (CR-012). */
function FinishFirst({ records, onOpen }: { records: readonly UnfinishedView[]; onOpen: (date: string, designName: string) => void }) {
  const label = "text-xs font-semibold text-red-900";
  return (
    <div role="alert" className="mt-4 rounded-xl border border-red-300 bg-red-50 p-4">
      <p className="text-lg font-bold text-red-800">{FINISH_FIRST}</p>
      <p className="mt-1 text-sm text-red-900">
        A new cleaning session opens when every cleaning point of the previous one is Completed. For points you cannot complete, inform the Robo Incharge.
      </p>
      <ul className="mt-3 divide-y divide-red-100 rounded-lg border border-red-200 bg-white text-sm text-gray-900">
        {records.map((r) => (
          <li key={`${r.date}|${r.designName}`} className="grid grid-cols-2 items-center gap-x-6 gap-y-3 px-4 py-3 md:grid-cols-[8rem_minmax(0,1fr)_13rem_auto]">
            <p><span className={label}>Previous Date</span><br /><span className="tabular-nums">{showDate(r.date)}</span></p>
            <p className="col-span-2 row-start-2 min-w-0 break-words md:col-span-1 md:row-start-auto"><span className={label}>Previous Production / Design Name</span><br /><strong className="font-semibold">{r.designName}</strong></p>
            <p><span className={label}>Pending Cleaning Points</span><br /><strong className="text-base tabular-nums text-red-700">{r.pending + r.ongoing}</strong> of {r.total}{r.ongoing > 0 && <span className="text-gray-600"> ({r.ongoing} Ongoing)</span>}</p>
            <button type="button" onClick={() => onOpen(r.date, r.designName)} className="col-span-2 whitespace-nowrap rounded-lg bg-brand px-4 py-2 text-sm font-medium text-white transition hover:bg-brand/90 md:col-span-1">Open this record</button>
          </li>
        ))}
      </ul>
    </div>
  );
}
