"use client";
import { useState, useEffect } from "react";
import { AddTitle, ErrorNote, Glyph, ListHead, Loading, MASTER_ICON, addButton, card, control, deleteButton, fieldLabel, th } from "./mastersParts";

interface Design { id: string; name: string; }
interface Program { id: string; name: string; design: { name: string }; }

export function ProgramsMaster() {
  const [programs, setPrograms] = useState<Program[]>([]);
  const [designs, setDesigns] = useState<Design[]>([]);
  const [form, setForm] = useState({ name: "", designId: "" });
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  // CR-027: the table says "Loading…" until it is read, not "No programs yet."
  const [loaded, setLoaded] = useState(false);

  const load = () => fetch("/api/robo/programs").then(r => r.json()).then((d: Program[]) => { setPrograms(d); setLoaded(true); });
  useEffect(() => {
    load();
    fetch("/api/robo/designs").then(r => r.json()).then((d: Design[]) => setDesigns(d));
  }, []);

  const add = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.name.trim() || !form.designId) return;
    setSaving(true); setError("");
    const res = await fetch("/api/robo/programs", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(form) });
    setSaving(false);
    // CR-002: say why an add was refused, and keep what was typed.
    if (!res.ok) {
      const data: { error?: string } = await res.json().catch(() => ({}));
      setError(data.error || "Could not add this program.");
      return;
    }
    setForm({ name: "", designId: "" }); load();
  };

  const del = async (p: Program) => {
    if (!confirm(`Delete program "${p.name}"?`)) return;
    setError("");
    const res = await fetch(`/api/robo/programs/${p.id}`, { method: "DELETE" });
    if (!res.ok) {
      const data: { error?: string } = await res.json().catch(() => ({}));
      setError(data.error || "Could not delete this program.");
      return;
    }
    load();
  };

  return (
    <div className="max-w-5xl space-y-5">
      <form onSubmit={add} className={`${card} p-4 sm:p-5`}>
        <AddTitle>Add a program</AddTitle>
        <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
          <label className="min-w-0 flex-1">
            <span className={`mb-1.5 block ${fieldLabel}`}>Program name</span>
            <input value={form.name} onChange={e => setForm(p => ({ ...p, name: e.target.value }))} placeholder="Type the program's name"
              className={`w-full ${control}`} required />
          </label>
          <label className="sm:w-64">
            <span className={`mb-1.5 block ${fieldLabel}`}>Design</span>
            <select value={form.designId} onChange={e => setForm(p => ({ ...p, designId: e.target.value }))}
              className={`w-full ${control}`} required>
              <option value="">Design...</option>
              {designs.map(d => <option key={d.id} value={d.id}>{d.name}</option>)}
            </select>
          </label>
          <button type="submit" disabled={saving} className={addButton}>
            <Glyph d={MASTER_ICON.plus} className="h-4 w-4" />
            {saving ? "Adding…" : "Add"}
          </button>
        </div>
      </form>

      {error && <ErrorNote>{error}</ErrorNote>}

      <section className={`${card} overflow-hidden`}>
        <ListHead title="All programs" count={loaded ? programs.length : null} noun={["program", "programs"]} />
        {!loaded ? <Loading /> : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-slate-50"><tr>
                {["Program Name", "Design", ""].map(h => <th key={h} className={th}>{h}</th>)}
              </tr></thead>
              <tbody>
                {programs.length === 0 && (
                  <tr><td colSpan={3} className="px-4 py-8 text-center text-gray-400">No programs yet.</td></tr>
                )}
                {programs.map(p => (
                  <tr key={p.id} className="border-t border-gray-100 transition hover:bg-slate-50">
                    <td className="px-4 py-3 font-medium text-gray-900">{p.name}</td>
                    <td className="px-4 py-3">
                      <span className="inline-block rounded-md bg-gray-100 px-2 py-0.5 text-xs font-medium text-gray-700">{p.design.name}</span>
                    </td>
                    <td className="px-4 py-2 text-right">
                      <button type="button" onClick={() => del(p)} aria-label={`Delete program ${p.name}`} className={deleteButton}>
                        <Glyph d={MASTER_ICON.trash} className="h-3.5 w-3.5" />
                        Delete
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
