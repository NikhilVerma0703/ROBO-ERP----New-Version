"use client";
import { useState, useEffect } from "react";
import { Empty } from "@/components/ui";
import { AddTitle, ErrorNote, Glyph, ListHead, Loading, MASTER_ICON, addButton, card, control, deleteButton, fieldLabel } from "./mastersParts";

interface Design { id: string; name: string; seriesName: string | null; programs: { id: string; name: string }[]; }

export function DesignsMaster() {
  const [designs, setDesigns] = useState<Design[]>([]);
  const [form, setForm] = useState({ name: "", seriesName: "" });
  const [saving, setSaving] = useState(false);
  const [expanded, setExpanded] = useState<string | null>(null);
  const [error, setError] = useState("");
  // CR-027: the list says "Loading…" until it is read, not "No designs yet."
  const [loaded, setLoaded] = useState(false);

  const load = () => fetch("/api/robo/designs").then(r => r.json()).then((d: Design[]) => { setDesigns(d); setLoaded(true); });
  useEffect(() => { load(); }, []);

  const add = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.name.trim()) return;
    setSaving(true); setError("");
    const res = await fetch("/api/robo/designs", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(form) });
    setSaving(false);
    // CR-002: say why an add was refused, and keep what was typed.
    if (!res.ok) {
      const data: { error?: string } = await res.json().catch(() => ({}));
      setError(data.error || "Could not add this design.");
      return;
    }
    setForm({ name: "", seriesName: "" }); load();
  };

  const del = async (d: Design) => {
    if (!confirm(`Delete design "${d.name}"?`)) return;
    setError("");
    const res = await fetch(`/api/robo/designs/${d.id}`, { method: "DELETE" });
    if (!res.ok) {
      const data: { error?: string } = await res.json().catch(() => ({}));
      setError(data.error || "Could not delete this design.");
      return;
    }
    load();
  };

  return (
    <div className="max-w-5xl space-y-5">
      <form onSubmit={add} className={`${card} p-4 sm:p-5`}>
        <AddTitle>Add a design</AddTitle>
        <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
          <label className="min-w-0 flex-1">
            <span className={`mb-1.5 block ${fieldLabel}`}>Design name</span>
            <input value={form.name} onChange={e => setForm(p => ({ ...p, name: e.target.value }))} placeholder="Type the design's name"
              className={`w-full ${control}`} required />
          </label>
          <label className="sm:w-56">
            <span className={`mb-1.5 block ${fieldLabel}`}>Series <span className="font-normal normal-case tracking-normal text-gray-500">(optional)</span></span>
            <input value={form.seriesName} onChange={e => setForm(p => ({ ...p, seriesName: e.target.value }))} placeholder="Leave blank if none"
              className={`w-full ${control}`} />
          </label>
          <button type="submit" disabled={saving} className={addButton}>
            <Glyph d={MASTER_ICON.plus} className="h-4 w-4" />
            {saving ? "Adding…" : "Add"}
          </button>
        </div>
      </form>

      {error && <ErrorNote>{error}</ErrorNote>}

      <section className={`${card} overflow-hidden`}>
        <ListHead title="All designs" count={loaded ? designs.length : null} noun={["design", "designs"]} />
        {!loaded ? <Loading /> : designs.length === 0 ? <div className="p-4"><Empty>No designs yet.</Empty></div> : (
          <ul className="divide-y divide-gray-100">
            {designs.map(d => {
              const open = expanded === d.id;
              return (
                <li key={d.id}>
                  <div className="flex items-stretch">
                    <button type="button" onClick={() => setExpanded(open ? null : d.id)} aria-expanded={open}
                      className="flex min-w-0 flex-1 items-center gap-3 px-4 py-3 text-left transition hover:bg-slate-50 sm:px-5">
                      <Glyph d={MASTER_ICON.chevron} className={`h-4 w-4 text-gray-400 transition-transform ${open ? "" : "-rotate-90"}`} />
                      <span className="min-w-0 flex-1">
                        <span className="block truncate font-medium text-gray-900">{d.name}</span>
                        {d.seriesName && <span className="block truncate text-xs text-gray-500">Series: {d.seriesName}</span>}
                      </span>
                      <span className={`shrink-0 rounded-full px-2.5 py-0.5 text-xs font-medium ${d.programs.length > 0 ? "bg-brand/10 text-brand" : "bg-gray-100 text-gray-600"}`}>
                        {d.programs.length} {d.programs.length === 1 ? "program" : "programs"}
                      </span>
                    </button>
                    <div className="flex items-center border-l border-gray-100 px-2 sm:px-3">
                      <button type="button" onClick={() => del(d)} aria-label={`Delete design ${d.name}`} className={deleteButton}>
                        <Glyph d={MASTER_ICON.trash} className="h-3.5 w-3.5" />
                        Delete
                      </button>
                    </div>
                  </div>
                  {open && (
                    <div className="border-t border-gray-100 bg-slate-50/70 py-3 pl-11 pr-4 sm:pl-12">
                      {d.programs.length > 0 ? (
                        <>
                          <p className={`mb-2 ${fieldLabel}`}>Programs linked to this design</p>
                          <ul className="flex flex-wrap gap-1.5">
                            {d.programs.map(p => <li key={p.id} className="rounded-lg border border-gray-200 bg-white px-2.5 py-1 text-sm text-gray-700">{p.name}</li>)}
                          </ul>
                        </>
                      ) : (
                        <p className="text-sm text-gray-500">No programs are linked to this design yet.</p>
                      )}
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </div>
  );
}
