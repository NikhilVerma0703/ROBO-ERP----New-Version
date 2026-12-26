"use client";
import { useState, useEffect } from "react";
import { ErrorNote, Glyph, Loading, MASTER_ICON, addButton, cancelButton, card, control, deleteButton, fieldLabel, th } from "./mastersParts";

interface DelayCode {
  id: string; code: string; description: string;
  category: string; isRobotSpecific: boolean;
}

// Matches the official DELAYS LIST sheet exactly
const CATEGORY_CONFIG: {
  key: string; letter: string; title: string; codeHeader: string;
  color: string; headerBg: string; isRobotSpecific: boolean;
}[] = [
  { key: "ROYMIX",      letter: "A", title: "ROY MIXER DELAYS",  codeHeader: "CODE",                        color: "bg-emerald-100 text-emerald-700", headerBg: "bg-emerald-600", isRobotSpecific: false },
  { key: "LINE",        letter: "B", title: "LINE STOPPAGE",     codeHeader: "CODE",                        color: "bg-slate-100 text-slate-700",     headerBg: "bg-slate-600",   isRobotSpecific: false },
  { key: "DISTRIBUTOR", letter: "C", title: "DISTRIBUTOR",       codeHeader: "CODE",                        color: "bg-purple-100 text-purple-700",   headerBg: "bg-purple-600",  isRobotSpecific: false },
  { key: "LINE_START",  letter: "D", title: "LINE START",        codeHeader: "CODE",                        color: "bg-teal-100 text-teal-700",       headerBg: "bg-teal-600",    isRobotSpecific: false },
  { key: "PRESS",       letter: "E", title: "PRESS DELAY",       codeHeader: "CODE",                        color: "bg-rose-100 text-rose-700",       headerBg: "bg-rose-600",    isRobotSpecific: false },
  { key: "MAINTENANCE", letter: "F", title: "MAINTENANCE DELAY", codeHeader: "ROBO NOS - CODE (e.g. R1M1)", color: "bg-orange-100 text-orange-700",   headerBg: "bg-orange-600",  isRobotSpecific: true },
  { key: "ROBOT",       letter: "G", title: "ROBOT DELAYS",      codeHeader: "ROBO NOS - CODE (e.g. R1C1)", color: "bg-blue-100 text-blue-700",       headerBg: "bg-blue-600",    isRobotSpecific: true },
  { key: "GENERAL",     letter: "H", title: "GENERAL DELAYS",    codeHeader: "ROBO NOS - CODE (e.g. R1G1)", color: "bg-gray-100 text-gray-700",       headerBg: "bg-gray-600",    isRobotSpecific: true },
  { key: "POWERCUT",    letter: "J", title: "POWERCUT",          codeHeader: "CODE",                        color: "bg-red-100 text-red-700",         headerBg: "bg-red-600",     isRobotSpecific: false },
];

// Natural sort: RM1, RM2, ... RM10, RM11 (not RM1, RM10, RM11, RM2)
function naturalSort(a: DelayCode, b: DelayCode) {
  const re = /^([A-Za-z]+)(\d+)$/;
  const ma = a.code.match(re);
  const mb = b.code.match(re);
  if (ma && mb) {
    if (ma[1] !== mb[1]) return ma[1].localeCompare(mb[1]);
    return parseInt(ma[2]) - parseInt(mb[2]);
  }
  return a.code.localeCompare(b.code);
}


export function DelayCodesMaster() {
  const [codes, setCodes] = useState<DelayCode[]>([]);
  const [loading, setLoading] = useState(true);

  // Per-category add form state
  const [addingCategory, setAddingCategory] = useState<string | null>(null);
  const [newCode, setNewCode] = useState("");
  const [newDesc, setNewDesc] = useState("");
  const [newRobotSpecific, setNewRobotSpecific] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [deleteError, setDeleteError] = useState("");

  const load = () => {
    fetch("/api/robo/delay-codes").then(r => r.json()).then((data: DelayCode[]) => {
      setCodes(data);
      setLoading(false);
    });
  };
  useEffect(() => { load(); }, []);

  // Group by category
  const grouped: Record<string, DelayCode[]> = {};
  for (const c of codes) {
    if (!grouped[c.category]) grouped[c.category] = [];
    grouped[c.category].push(c);
  }
  for (const cat of Object.keys(grouped)) {
    grouped[cat].sort(naturalSort);
  }

  const startAdd = (category: string) => {
    const cfg = CATEGORY_CONFIG.find(c => c.key === category);
    setAddingCategory(category);
    setNewCode("");
    setNewDesc("");
    setNewRobotSpecific(cfg?.isRobotSpecific ?? false);
    setError("");
  };

  const cancelAdd = () => {
    setAddingCategory(null);
    setNewCode("");
    setNewDesc("");
    setError("");
  };

  const submitAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newCode.trim() || !newDesc.trim() || !addingCategory) return;
    setSaving(true); setError("");
    const res = await fetch("/api/robo/delay-codes", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        code: newCode.trim(),
        description: newDesc.trim(),
        category: addingCategory,
        isRobotSpecific: newRobotSpecific,
      }),
    });
    if (!res.ok) {
      const data: { error?: string } = await res.json();
      setError(data.error || "Failed to add");
    } else {
      cancelAdd();
      load();
    }
    setSaving(false);
  };

  const del = async (c: DelayCode) => {
    if (!confirm(`Delete delay code ${c.code} — ${c.description}?`)) return;
    setDeleteError("");
    const res = await fetch(`/api/robo/delay-codes/${c.id}`, { method: "DELETE" });
    if (!res.ok) {
      const data: { error?: string } = await res.json().catch(() => ({}));
      setDeleteError(data.error || "Could not delete this delay code.");
      return;
    }
    load();
  };

  if (loading) return <Loading />;

  return (
    <div className="max-w-5xl space-y-5">
      <p className="flex flex-wrap items-center gap-2 text-sm text-gray-600">
        <span className="rounded-full bg-white px-3 py-1 font-medium text-gray-700 ring-1 ring-gray-200">
          {codes.length} delay codes across {CATEGORY_CONFIG.filter(c => grouped[c.key]?.length).length} categories
        </span>
      </p>

      {deleteError && <ErrorNote>{deleteError}</ErrorNote>}

      {CATEGORY_CONFIG.map(cfg => {
        const items = grouped[cfg.key] || [];
        // Show section even if empty (allows adding)
        return (
          <section key={cfg.key} className={`${card} overflow-hidden`}>
            {/* The sheet's colour for the category, as a band, its letter tile and its code chips (CR-027). */}
            <div className={`h-1 ${cfg.headerBg}`} />
            <div className="flex flex-wrap items-center gap-3 border-b border-gray-100 px-4 py-3 sm:px-5">
              <span className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-base font-bold text-white shadow-sm ${cfg.headerBg}`}>
                {cfg.letter}
              </span>
              <h2 className="min-w-0 flex-1 text-sm font-bold tracking-wide text-gray-900">{cfg.title}</h2>
              <span className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${cfg.color}`}>
                {items.length} {items.length === 1 ? "code" : "codes"}
              </span>
              <button
                type="button"
                onClick={() => startAdd(cfg.key)}
                className="inline-flex h-8 items-center gap-1 rounded-lg border border-brand/30 bg-white px-3 text-xs font-semibold text-brand transition hover:bg-brand/5"
              >
                <Glyph d={MASTER_ICON.plus} className="h-3.5 w-3.5" />
                Add
              </button>
            </div>

            {/* Add form for this category */}
            {addingCategory === cfg.key && (
              <form onSubmit={submitAdd} className="border-b border-brand/10 bg-brand/5 px-4 py-4 sm:px-5">
                <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
                  <div className="sm:w-32">
                    <label htmlFor={`code-${cfg.key}`} className={`mb-1.5 block ${fieldLabel}`}>Code</label>
                    <input id={`code-${cfg.key}`} value={newCode} onChange={e => setNewCode(e.target.value)}
                      placeholder={`e.g. ${items.length > 0 ? items[items.length - 1].code.replace(/\d+$/, (n) => String(Number(n) + 1)) : cfg.key[0] + "1"}`}
                      className={`w-full font-mono ${control}`}
                      required autoFocus />
                  </div>
                  <div className="min-w-0 flex-1">
                    <label htmlFor={`desc-${cfg.key}`} className={`mb-1.5 block ${fieldLabel}`}>Description</label>
                    <input id={`desc-${cfg.key}`} value={newDesc} onChange={e => setNewDesc(e.target.value)}
                      placeholder="Describe the delay..."
                      className={`w-full ${control}`}
                      required />
                  </div>
                  {cfg.isRobotSpecific && (
                    <label className="flex h-10 items-center gap-2 whitespace-nowrap text-sm text-gray-700">
                      <input type="checkbox" checked={newRobotSpecific} onChange={e => setNewRobotSpecific(e.target.checked)}
                        className="h-4 w-4 rounded border-gray-300 text-brand focus:ring-brand/30" />
                      Robot-specific
                    </label>
                  )}
                  <div className="flex gap-2">
                    <button type="submit" disabled={saving} className={addButton}>
                      {saving ? "..." : "Add"}
                    </button>
                    <button type="button" onClick={cancelAdd} className={cancelButton}>
                      Cancel
                    </button>
                  </div>
                </div>
                {error && <p role="alert" className="mt-2 text-sm text-red-600">{error}</p>}
              </form>
            )}

            {items.length === 0 ? (
              <p className="px-5 py-4 text-sm text-gray-400">No delay codes yet. Click &quot;Add&quot; to create one.</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead className="bg-slate-50">
                    <tr>
                      <th className={`w-12 ${th}`}>#</th>
                      <th className={th}>Description</th>
                      <th className={`sm:w-48 ${th}`}>{cfg.codeHeader}</th>
                      <th className={`w-24 ${th} text-right`}></th>
                    </tr>
                  </thead>
                  <tbody>
                    {items.map((c, i) => (
                      <tr key={c.id} className="border-t border-gray-100 transition hover:bg-slate-50">
                        <td className="px-4 py-2.5 font-medium tabular-nums text-gray-400">{i + 1}</td>
                        <td className="px-4 py-2.5 text-gray-800">{c.description}</td>
                        <td className="px-4 py-2.5">
                          <span className={`rounded-md px-2.5 py-0.5 font-mono text-xs font-bold ${cfg.color}`}>
                            {c.code}
                          </span>
                        </td>
                        <td className="px-4 py-2 text-right">
                          <button type="button" onClick={() => del(c)} aria-label={`Delete delay code ${c.code}`} className={deleteButton}>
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
        );
      })}
    </div>
  );
}
