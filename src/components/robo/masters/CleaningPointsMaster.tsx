"use client";
/**
 * Master Lists → Cleaning Inspection/Points (CR-012): the points the Cleaning
 * page is made of, section by section. Drawn the way Delay Codes is.
 */
import { useCallback, useEffect, useState, type FormEvent } from "react";
import { CLEANING_SECTIONS, type MasterPoint } from "@/lib/robo/cleaning";

const COLORS: Record<string, { headerBg: string; chip: string }> = {
  roycut1: { headerBg: "bg-blue-600", chip: "bg-blue-100 text-blue-700" },
  roymix: { headerBg: "bg-emerald-600", chip: "bg-emerald-100 text-emerald-700" },
  roycut2: { headerBg: "bg-purple-600", chip: "bg-purple-100 text-purple-700" },
  roycut3: { headerBg: "bg-teal-600", chip: "bg-teal-100 text-teal-700" },
  pigment: { headerBg: "bg-orange-600", chip: "bg-orange-100 text-orange-700" },
};

const inp = "w-full border border-gray-300 rounded px-2 py-1.5 text-sm transition focus:border-brand focus:outline-none focus:ring-2 focus:ring-brand/20";
const save = "rounded bg-brand px-3 py-1.5 text-sm font-medium text-white transition hover:bg-brand/90 disabled:opacity-60";
const cancel = "rounded border border-gray-300 px-3 py-1.5 text-sm text-gray-600 hover:bg-gray-50";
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
    <div className="max-w-4xl rounded-xl border border-red-300 bg-red-50 px-4 py-3 text-sm text-red-700">{listError}</div>
  ) : (
    <div className="flex h-64 items-center justify-center">
      <div className="h-8 w-8 animate-spin rounded-full border-b-2 border-brand" />
    </div>
  );

  return (
    <div className="max-w-4xl">
      <p className="mb-4 text-sm text-gray-500">
        {points.length} cleaning points across {CLEANING_SECTIONS.length} sections
      </p>

      {listError && (
        <div className="mb-4 rounded-xl border border-red-300 bg-red-50 px-4 py-3 text-sm text-red-700">{listError}</div>
      )}

      <div className="space-y-5">
        {CLEANING_SECTIONS.map((s, n) => {
          const items = points.filter((p) => p.sectionKey === s.key);
          const color = COLORS[s.key];
          return (
            <div key={s.key} className="overflow-hidden rounded-2xl border border-gray-200/80 bg-white shadow-[0_1px_2px_rgba(16,24,40,0.04)]">
              <div className={`${color.headerBg} flex items-center gap-3 px-5 py-3 text-white`}>
                <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-white/20 text-lg font-bold">
                  {String.fromCharCode(65 + n)}
                </span>
                <div className="flex-1">
                  <h2 className="text-sm font-bold tracking-wide">{s.name}</h2>
                </div>
                <span className="rounded-full bg-white/20 px-2.5 py-1 text-xs">
                  {items.length} {items.length === 1 ? "point" : "points"}
                </span>
                {canEdit && (
                  <button
                    onClick={() => start({ id: null, sectionKey: s.key, name: "", card: s.key })}
                    className="rounded-lg bg-white/20 px-3 py-1.5 text-xs font-medium transition hover:bg-white/30"
                  >
                    + Add
                  </button>
                )}
              </div>

              {draft && !draft.id && draft.card === s.key && (
                <form onSubmit={submit} className="border-b border-brand/10 bg-brand/5 px-5 py-3">
                  <div className="flex flex-wrap items-end gap-2">
                    <div className="min-w-[14rem] flex-1">
                      <label htmlFor="new-point" className="mb-1 block text-xs text-gray-600">Cleaning inspection point</label>
                      <input id="new-point" value={draft.name} onChange={(e) => setDraft({ ...draft, name: e.target.value })}
                        placeholder="e.g. Frame Cleaning" maxLength={120} className={inp} required autoFocus />
                    </div>
                    <button type="submit" disabled={saving} className={save}>{saving ? "..." : "Add"}</button>
                    <button type="button" onClick={() => start(null)} className={cancel}>Cancel</button>
                  </div>
                  {error && <p role="alert" className="mt-1 text-xs text-red-500">{error}</p>}
                </form>
              )}

              {items.length === 0 ? (
                <p className="px-5 py-4 text-sm text-gray-400">No cleaning points in this section.</p>
              ) : (
                <table className="w-full text-sm">
                  <thead className="bg-slate-50">
                    <tr>
                      <th className="w-16 px-4 py-2 text-left text-xs font-semibold uppercase text-gray-500">S.No.</th>
                      <th className="px-4 py-2 text-left text-xs font-semibold uppercase text-gray-500">Cleaning / Inspection Point</th>
                      {canEdit && <th className="w-36 px-4 py-2 text-right text-xs font-semibold uppercase text-gray-500"></th>}
                    </tr>
                  </thead>
                  <tbody>
                    {items.map((p, i) => draft?.id === p.id ? (
                      <tr key={p.id} className="border-t border-gray-50 bg-brand/5">
                        <td colSpan={3} className="px-4 py-3">
                          <form onSubmit={submit}>
                            <div className="flex flex-wrap items-end gap-2">
                              <div className="min-w-[14rem] flex-1">
                                <label htmlFor="edit-point" className="mb-1 block text-xs text-gray-600">Cleaning inspection point</label>
                                <input id="edit-point" value={draft.name} onChange={(e) => setDraft({ ...draft, name: e.target.value })}
                                  maxLength={120} className={inp} required autoFocus />
                              </div>
                              <div className="w-52">
                                <label htmlFor="edit-section" className="mb-1 block text-xs text-gray-600">Section</label>
                                <select id="edit-section" value={draft.sectionKey} onChange={(e) => setDraft({ ...draft, sectionKey: e.target.value })} className={`${inp} bg-white`}>
                                  {CLEANING_SECTIONS.map((x) => <option key={x.key} value={x.key}>{x.name}</option>)}
                                </select>
                              </div>
                              <button type="submit" disabled={saving} className={save}>{saving ? "..." : "Save"}</button>
                              <button type="button" onClick={() => start(null)} className={cancel}>Cancel</button>
                            </div>
                            {error && <p role="alert" className="mt-1 text-xs text-red-500">{error}</p>}
                          </form>
                        </td>
                      </tr>
                    ) : (
                      <tr key={p.id} className="border-t border-gray-50 hover:bg-slate-50">
                        <td className="px-4 py-2.5">
                          <span className={`inline-block min-w-7 rounded px-2 py-0.5 text-center text-xs font-bold ${color.chip}`}>{i + 1}</span>
                        </td>
                        <td className="px-4 py-2.5 text-gray-700">{p.name}</td>
                        {canEdit && (
                          <td className="whitespace-nowrap px-4 py-2.5 text-right">
                            <button onClick={() => start({ id: p.id, sectionKey: p.sectionKey, name: p.name, card: s.key })}
                              className="mr-4 text-xs font-medium text-brand hover:underline">
                              Edit
                            </button>
                            <button onClick={() => void del(p, s.name)}
                              className="text-xs font-medium text-red-400 hover:text-red-600 active:text-red-700">
                              Delete
                            </button>
                          </td>
                        )}
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
