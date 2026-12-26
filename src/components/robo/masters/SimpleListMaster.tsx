"use client";
import { useState, useEffect } from "react";
import { Empty } from "@/components/ui";
import { AddTitle, ErrorNote, Glyph, ListHead, Loading, MASTER_ICON, addButton, card, control, deleteButton, fieldLabel } from "./mastersParts";

interface Item { id: string; name: string; }

/** What one record of each list is called, for the add card and the count. */
const NOUN = { tools: ["tool", "tools"], liquids: ["liquid", "liquids"], powders: ["powder", "powders"] } as const;

/** Shared add/list/delete UI for the simple name-only masters (tools, liquids, powders). */
export function SimpleListMaster({ endpoint, emptyText }: { endpoint: "tools" | "liquids" | "powders"; emptyText: string }) {
  const [items, setItems] = useState<Item[]>([]);
  const [name, setName] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  // CR-027: the list says "Loading…" until it is read, not that it is empty.
  const [loaded, setLoaded] = useState(false);

  const load = () => fetch(`/api/robo/${endpoint}`).then(r => r.json()).then((d: Item[]) => { setItems(d); setLoaded(true); });
  useEffect(() => { load(); }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const add = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    setSaving(true); setError("");
    const res = await fetch(`/api/robo/${endpoint}`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ name }) });
    setSaving(false);
    // CR-002: say why an add was refused (a name already on the list), and
    // keep what was typed so it can be corrected.
    if (!res.ok) {
      const data: { error?: string } = await res.json().catch(() => ({}));
      setError(data.error || "Could not add this record.");
      return;
    }
    setName(""); load();
  };

  const del = async (item: Item) => {
    if (!confirm(`Delete "${item.name}"?`)) return;
    setError("");
    const res = await fetch(`/api/robo/${endpoint}/${item.id}`, { method: "DELETE" });
    if (!res.ok) {
      const data: { error?: string } = await res.json().catch(() => ({}));
      setError(data.error || "Could not delete this record.");
      return;
    }
    load();
  };

  const [one, many] = NOUN[endpoint];
  return (
    <div className="max-w-5xl space-y-5">
      <form onSubmit={add} className={`${card} p-4 sm:p-5`}>
        <AddTitle>Add a {one}</AddTitle>
        <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
          <label className="min-w-0 flex-1">
            <span className={`mb-1.5 block ${fieldLabel}`}>Name</span>
            <input value={name} onChange={e => setName(e.target.value)} placeholder={`Type the ${one}'s name`}
              className={`w-full ${control}`} required />
          </label>
          <button type="submit" disabled={saving} className={addButton}>
            <Glyph d={MASTER_ICON.plus} className="h-4 w-4" />
            {saving ? "Adding…" : "Add"}
          </button>
        </div>
      </form>
      {error && <ErrorNote>{error}</ErrorNote>}
      <section className={`${card} overflow-hidden`}>
        <ListHead title={`All ${many}`} count={loaded ? items.length : null} noun={[one, many]} />
        {!loaded ? <Loading /> : items.length === 0 ? (
          <div className="p-4"><Empty>{emptyText}</Empty></div>
        ) : (
          <ul className="grid gap-2 p-3 sm:grid-cols-2 sm:p-4 lg:grid-cols-3">
            {items.map(item => (
              <li key={item.id} className="flex items-center justify-between gap-2 rounded-xl border border-gray-100 bg-gray-50/60 py-1.5 pl-3 pr-1.5">
                <span className="min-w-0 break-words text-sm font-medium text-gray-800">{item.name}</span>
                <button type="button" onClick={() => del(item)} aria-label={`Delete ${item.name}`} className={deleteButton}>
                  <Glyph d={MASTER_ICON.trash} className="h-3.5 w-3.5" />
                  Delete
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
