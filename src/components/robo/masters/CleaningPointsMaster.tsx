"use client";
/**
 * Master Lists → Cleaning Inspection/Points (CR-012): the points the Cleaning
 * page is made of, section by section. Drawn the way Delay Codes is.
 */
import { useCallback, useEffect, useState, type FormEvent } from "react";
import { CLEANING_SECTIONS, type MasterPoint } from "@/lib/robo/cleaning";
import { ErrorNote, Glyph, Loading, MASTER_ICON, addButton, cancelButton, card, control, deleteButton, editButton, fieldLabel, th } from "./mastersParts";

const COLORS: Record<string, { headerBg: string; chip: string }> = {
  roycut1: { headerBg: "bg-blue-600", chip: "bg-blue-100 text-blue-700" },
  roymix: { headerBg: "bg-emerald-600", chip: "bg-emerald-100 text-emerald-700" },
  roycut2: { headerBg: "bg-purple-600", chip: "bg-purple-100 text-purple-700" },
  roycut3: { headerBg: "bg-teal-600", chip: "bg-teal-100 text-teal-700" },
  pigment: { headerBg: "bg-orange-600", chip: "bg-orange-100 text-orange-700" },
};

const FAILED = "That did not save. Check the connection and try again.";

/** The point being added (`id` null) or edited. */
interface Draft { id: string | null; sectionKey: string; name: string; card: string }

export function CleaningPointsMaster({ canEdit }: {
  /** Add, Edit and Delete are the incharge's; the endpoints refuse the rest themselves. */
  canEdit: boolean;
}) {
  const [points, setPoints] = useState<MasterPoint[] | null>(null);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [listError, setListError] = useState("");

  const load = useCallback(async () => {
    try {
      const r = await fetch("/api/robo/cleaning-points", { cache: "no-store" });
      if (!r.ok) throw new Error();
      setPoints(await r.json());
      setListError("");
    } catch {
      setListError("The cleaning points could not be loaded. Check the connection and reload the page.");
    }
  }, []);
  useEffect(() => { void load(); }, [load]);

  const start = (d: Draft | null) => { setDraft(d); setError(""); };

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!draft || !draft.name.trim()) return;
    setSaving(true);
    setError("");
    try {
      const res = await fetch(`/api/robo/cleaning-points${draft.id ? `/${draft.id}` : ""}`, {
        method: draft.id ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: draft.name, sectionKey: draft.sectionKey }),
      });
      if (!res.ok) {
        const data: { error?: string } = await res.json().catch(() => ({}));
        setError(data.error || FAILED);
      } else {
        start(null);
        await load();
      }
    } catch {
      setError(FAILED);
    }
    setSaving(false);
  };

  const del = async (p: MasterPoint, section: string) => {
    if (!confirm(`Delete "${p.name}" from ${section}?\n\nIt leaves the Cleaning page. Records that already have work saved on it keep it.`)) return;
    setListError("");
    const res = await fetch(`/api/robo/cleaning-points/${p.id}`, { method: "DELETE" }).catch(() => null);
    if (!res?.ok) {
      const data: { error?: string } = (await res?.json().catch(() => ({}))) ?? {};
      await load();
      setListError(data.error || "Could not delete this cleaning point. Check the connection and try again.");
      return;
    }
    await load();
  };

  if (!points) return listError ? (
    <div className="max-w-5xl"><ErrorNote>{listError}</ErrorNote></div>
  ) : <Loading />;

  return (
    <div className="max-w-5xl space-y-5">
      <p className="flex flex-wrap items-center gap-2 text-sm text-gray-600">
        <span className="rounded-full bg-white px-3 py-1 font-medium text-gray-700 ring-1 ring-gray-200">
          {points.length} cleaning points across {CLEANING_SECTIONS.length} sections
        </span>
      </p>

      {listError && <ErrorNote>{listError}</ErrorNote>}

      {CLEANING_SECTIONS.map((s, n) => {
        const items = points.filter((p) => p.sectionKey === s.key);
        const color = COLORS[s.key];
        return (
          <section key={s.key} className={`${card} overflow-hidden`}>
            {/* The section's colour, as a band, its letter tile and its number chips (CR-027). */}
            <div className={`h-1 ${color.headerBg}`} />
            <div className="flex flex-wrap items-center gap-3 border-b border-gray-100 px-4 py-3 sm:px-5">
              <span className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-base font-bold text-white shadow-sm ${color.headerBg}`}>
                {String.fromCharCode(65 + n)}
              </span>
              <h2 className="min-w-0 flex-1 text-sm font-bold tracking-wide text-gray-900">{s.name}</h2>
              <span className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${color.chip}`}>
                {items.length} {items.length === 1 ? "point" : "points"}
              </span>
              {canEdit && (
                <button
                  type="button"
                  onClick={() => start({ id: null, sectionKey: s.key, name: "", card: s.key })}
                  className="inline-flex h-8 items-center gap-1 rounded-lg border border-brand/30 bg-white px-3 text-xs font-semibold text-brand transition hover:bg-brand/5"
                >
                  <Glyph d={MASTER_ICON.plus} className="h-3.5 w-3.5" />
                  Add
                </button>
              )}
            </div>

            {draft && !draft.id && draft.card === s.key && (
              <form onSubmit={submit} className="border-b border-brand/10 bg-brand/5 px-4 py-4 sm:px-5">
                <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
                  <div className="min-w-0 flex-1">
                    <label htmlFor="new-point" className={`mb-1.5 block ${fieldLabel}`}>Cleaning inspection point</label>
                    <input id="new-point" value={draft.name} onChange={(e) => setDraft({ ...draft, name: e.target.value })}
                      placeholder="e.g. Frame Cleaning" maxLength={120} className={`w-full ${control}`} required autoFocus />
                  </div>
                  <div className="flex gap-2">
                    <button type="submit" disabled={saving} className={addButton}>{saving ? "..." : "Add"}</button>
                    <button type="button" onClick={() => start(null)} className={cancelButton}>Cancel</button>
                  </div>
                </div>
                {error && <p role="alert" className="mt-2 text-sm text-red-600">{error}</p>}
              </form>
            )}

            {items.length === 0 ? (
              <p className="px-5 py-4 text-sm text-gray-400">No cleaning points in this section.</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead className="bg-slate-50">
                    <tr>
                      <th className={`w-16 ${th}`}>S.No.</th>
                      <th className={th}>Cleaning / Inspection Point</th>
                      {canEdit && <th className={`w-36 ${th} text-right`}></th>}
                    </tr>
                  </thead>
                  <tbody>
                    {items.map((p, i) => draft?.id === p.id ? (
                      <tr key={p.id} className="border-t border-gray-100 bg-brand/5">
                        <td colSpan={3} className="px-4 py-4">
                          <form onSubmit={submit}>
                            <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
                              <div className="min-w-0 flex-1">
                                <label htmlFor="edit-point" className={`mb-1.5 block ${fieldLabel}`}>Cleaning inspection point</label>
                                <input id="edit-point" value={draft.name} onChange={(e) => setDraft({ ...draft, name: e.target.value })}
                                  maxLength={120} className={`w-full ${control}`} required autoFocus />
                              </div>
                              <div className="sm:w-56">
                                <label htmlFor="edit-section" className={`mb-1.5 block ${fieldLabel}`}>Section</label>
                                <select id="edit-section" value={draft.sectionKey} onChange={(e) => setDraft({ ...draft, sectionKey: e.target.value })} className={`w-full ${control}`}>
                                  {CLEANING_SECTIONS.map((x) => <option key={x.key} value={x.key}>{x.name}</option>)}
                                </select>
                              </div>
                              <div className="flex gap-2">
                                <button type="submit" disabled={saving} className={addButton}>{saving ? "..." : "Save"}</button>
                                <button type="button" onClick={() => start(null)} className={cancelButton}>Cancel</button>
                              </div>
                            </div>
                            {error && <p role="alert" className="mt-2 text-sm text-red-600">{error}</p>}
                          </form>
                        </td>
                      </tr>
                    ) : (
                      <tr key={p.id} className="border-t border-gray-100 transition hover:bg-slate-50">
                        <td className="px-4 py-2.5">
                          <span className={`inline-block min-w-7 rounded-md px-2 py-0.5 text-center text-xs font-bold tabular-nums ${color.chip}`}>{i + 1}</span>
                        </td>
                        <td className="px-4 py-2.5 text-gray-800">{p.name}</td>
                        {canEdit && (
                          <td className="whitespace-nowrap px-4 py-2 text-right">
                            <button type="button" onClick={() => start({ id: p.id, sectionKey: p.sectionKey, name: p.name, card: s.key })}
                              aria-label={`Edit ${p.name}`} className={`mr-1 ${editButton}`}>
                              <Glyph d={MASTER_ICON.edit} className="h-3.5 w-3.5" />
                              Edit
                            </button>
                            <button type="button" onClick={() => void del(p, s.name)} aria-label={`Delete ${p.name}`} className={deleteButton}>
                              <Glyph d={MASTER_ICON.trash} className="h-3.5 w-3.5" />
                              Delete
                            </button>
                          </td>
                        )}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        );
      })}
    </div>
  );
}
