import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";

// CR-027 (26 Dec 2026): Master Lists in a cleaner look. Only the look changed:
// the seven tabs, their order and addresses, the page gate, and what each list
// fetches, adds, edits and deletes are as they were. These checks keep it so.

const ROOT = join(import.meta.dirname, "..");
const src = (p: string) => readFileSync(join(ROOT, p), "utf8").replace(/\r\n/g, "\n");
const M = "src/components/robo/masters/";
const KEYS = ["designs", "programs", "tools", "liquids", "powders", "delay-codes", "cleaning-points"] as const;

test("the tabs keep their order and addresses, and the open one says so to a screen reader", () => {
  const nav = src(M + "MastersNav.tsx");
  assert.deepEqual([...nav.matchAll(/href: "([^"]+)"/g)].map((m) => m[1]), KEYS.map((k) => `/robo/masters/${k}`));
  assert.match(nav, /aria-current=\{l\.key === active \? "page" : undefined\}/);
  assert.match(nav, /<nav aria-label="Master lists"/);
  // Delay Codes and Cleaning Inspection/Points still stand out (CR-012): after a rule, larger, bold, each in its colour.
  assert.match(nav, /\{LINKS\.filter\(\(l\) => !\("on" in l\)\)\.map\(tab\)\}\n\s+<span aria-hidden="true" className="[^"]*w-px[^"]*" \/>\n\s+\{LINKS\.filter\(\(l\) => "on" in l\)\.map\(tab\)\}/);
  assert.match(nav, /h-10 items-center gap-2 rounded-xl border-2 px-4 py-2 text-sm font-bold/);
  assert.match(nav, /h-9 items-center gap-2 rounded-xl px-3\.5 py-1\.5 text-xs font-medium/);
  assert.match(nav, /bg-orange-600/);
  assert.match(nav, /bg-emerald-700/);
});

test("every page keeps its gate first, its own title and line, under the shared head", () => {
  const words: Record<string, [string, RegExp]> = {
    designs: ["Designs", /Expand a design to see the programs linked to it\./],
    programs: ["Programs", /Each program belongs to a design\./],
    tools: ["Tools", /robo tools used in batch setup\./],
    liquids: ["Liquids", /robo liquids used in batch recipes\./],
    powders: ["Powders", /robo powders used in batch recipes\./],
    "delay-codes": ["Delay Codes", /matching the official DELAYS LIST sheet\./],
    "cleaning-points": ["Cleaning Inspection/Points", /A change here shows on the Cleaning page at once\./],
  };
  for (const k of KEYS) {
    const page = src(`src/app/robo/masters/${k}/page.tsx`);
    assert.match(page, /export default async function \w+\(\) \{\n  await masterListsOnly\(\);\n/, k);
    assert.ok(page.includes(`<MasterPageHead icon="${k}" title="${words[k][0]}">`), k);
    assert.match(page, words[k][1], k);
    assert.ok(page.includes(`<MastersNav active="${k}" />`), k);
  }
  assert.match(src("src/app/robo/masters/cleaning-points/page.tsx"), /<CleaningPointsMaster canEdit=\{await mayManageCleaning\(\)\} \/>/);
});

test("each list still fetches, adds, edits and deletes through the same addresses", () => {
  const designs = src(M + "DesignsMaster.tsx");
  for (const call of [
    'fetch("/api/robo/designs").then(',
    'fetch("/api/robo/designs", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(form) })',
    'fetch(`/api/robo/designs/${d.id}`, { method: "DELETE" })',
  ]) assert.ok(designs.includes(call), call);
  assert.equal((designs.match(/fetch\(/g) ?? []).length, 3, "and no other call");
  assert.match(src(M + "ProgramsMaster.tsx"), /fetch\("\/api\/robo\/designs"\)/, "the Design box still lists the designs");
  assert.match(src(M + "SimpleListMaster.tsx"), /fetch\(`\/api\/robo\/\$\{endpoint\}\/\$\{item\.id\}`, \{ method: "DELETE" \}\)/);
  assert.match(src(M + "DelayCodesMaster.tsx"), /fetch\(`\/api\/robo\/delay-codes\/\$\{c\.id\}`, \{ method: "DELETE" \}\)/);
  const cp = src(M + "CleaningPointsMaster.tsx");
  assert.match(cp, /method: draft\.id \? "PATCH" : "POST"/);
  assert.match(cp, /fetch\(`\/api\/robo\/cleaning-points\/\$\{p\.id\}`, \{ method: "DELETE" \}\)/);
  // Add, Edit and Delete of cleaning points are still the incharge's only.
  assert.equal((cp.match(/\{canEdit && /g) ?? []).length, 3);
});

test("a delete still asks first, in the same words", () => {
  assert.match(src(M + "DesignsMaster.tsx"), /confirm\(`Delete design "\$\{d\.name\}"\?`\)/);
  assert.match(src(M + "ProgramsMaster.tsx"), /confirm\(`Delete program "\$\{p\.name\}"\?`\)/);
  assert.match(src(M + "SimpleListMaster.tsx"), /confirm\(`Delete "\$\{item\.name\}"\?`\)/);
  assert.match(src(M + "DelayCodesMaster.tsx"), /confirm\(`Delete delay code \$\{c\.code\} — \$\{c\.description\}\?`\)/);
  assert.match(src(M + "CleaningPointsMaster.tsx"), /Records that already have work saved on it keep it\./);
});

test("the lists share one look, and keep the sheet's letters and colours", () => {
  const parts = src(M + "mastersParts.tsx");
  assert.doesNotMatch(parts, /^"use client"/m, "a plain module: the server pages draw its head");
  assert.match(parts, /role="alert"/);
  for (const f of ["DesignsMaster", "ProgramsMaster", "SimpleListMaster", "DelayCodesMaster", "CleaningPointsMaster"]) {
    const s = src(`${M}${f}.tsx`);
    assert.match(s, /from "\.\/mastersParts"/, f);
    assert.doesNotMatch(s, /^const inp = /m, `${f}: its own box style is gone`);
  }
  const dc = src(M + "DelayCodesMaster.tsx");
  assert.deepEqual([...dc.matchAll(/letter: "([A-Z])"/g)].map((m) => m[1]), ["A", "B", "C", "D", "E", "F", "G", "H", "J"]);
  assert.match(dc, /<div className=\{`h-1 \$\{cfg\.headerBg\}`\} \/>/, "the category's colour, as a band");
  assert.match(src(M + "CleaningPointsMaster.tsx"), /<div className=\{`h-1 \$\{color\.headerBg\}`\} \/>/);
});

test("a design opened with no programs says so, and the toggle tells a screen reader it is open", () => {
  const s = src(M + "DesignsMaster.tsx");
  assert.match(s, /aria-expanded=\{open\}/);
  assert.match(s, /No programs are linked to this design yet\./);
  assert.match(s, /\{d\.programs\.length === 1 \? "program" : "programs"\}/);
});

test("a list says Loading until it is read, not that it is empty", () => {
  for (const f of ["DesignsMaster", "ProgramsMaster", "SimpleListMaster"]) {
    const s = src(`${M}${f}.tsx`);
    assert.match(s, /const \[loaded, setLoaded\] = useState\(false\);/, f);
    assert.match(s, /\{ set\w+\(d\); setLoaded\(true\); \}/, f);
    assert.match(s, /\{!loaded \? <Loading \/> :/, f);
  }
});
