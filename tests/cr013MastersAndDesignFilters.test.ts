import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

import { navHrefs, roboNav } from "../src/lib/navModel.ts";
import { plantRightsOfUser } from "../src/lib/plantAccess.ts";
import { matchDesign, uniqueDesignNames } from "../src/lib/robo/slabDesigns.ts";

// CR-013 (19 Dec 2026): Master Lists is the Robo Incharge's and above, on the
// screen and on the server; and Slab Records has two design filters, one for
// the names of Slab Entry and one for those of Trial Slab Entry.

const ROOT = fileURLToPath(new URL("../", import.meta.url));
const src = (p: string) => readFileSync(join(ROOT, p), "utf8").replace(/\r\n/g, "\n");
const walk = (rel: string, name: string): string[] =>
  readdirSync(join(ROOT, rel)).flatMap((f) => {
    const p = `${rel}/${f}`;
    return statSync(join(ROOT, p)).isDirectory() ? walk(p, name) : f === name ? [p] : [];
  });

/* ── Master Lists ──────────────────────────────────────────────────── */

test("Master Lists is the Robo Incharge's and above, never the Robo Operator's", () => {
  const may = (role: string) => plantRightsOfUser({ role }).masterLists;
  assert.deepEqual(["ROBO_INCHARGE", "PLANT_INCHARGE", "ADMIN", "ROBO", "CHROMIA", "OPERATOR", ""].map(may), [true, true, true, false, false, false, false]);
});

test("an operator's sidebar has no Master Lists, no empty Setup heading, and everything else", () => {
  const nav = roboNav({ masterLists: false });
  assert.deepEqual(navHrefs(nav), ["/robo", "/robo/trial", "/robo/slabs", "/robo/cleaning", "/robo/reports", "/robo/downloads", "/robo/attendance", "/robo/daily-activities"]);
  assert.equal(nav.kind === "sections" && nav.blocks.some((b) => b.label === "Setup"), false);
  assert.match(src("src/components/Shell.tsx"), /roboNav\(\{ masterLists: await mayOpenMasterLists\(\) \}\)/);
});

test("every Master Lists page refuses its own address before it draws anything", () => {
  const pages = walk("src/app/robo/masters", "page.tsx");
  assert.equal(pages.length, 8);
  for (const p of pages) assert.match(src(p), /export default async function \w+\(\) \{\n  await masterListsOnly\(\);\n/, p);
  assert.match(src("src/app/robo/masters/access.ts"), /if \(!\(await mayOpenMasterLists\(\)\)\) redirect\("\/robo"\);/);
});

test("the routes only Master Lists calls are gated on the server", () => {
  const GATED = /const refused = await roboGate\(\);\n\s+if \(refused\) return refused;\n\s+const notYours = await roboMasterListsGate\(\);\n\s+if \(notYours\) return notYours;/g;
  for (const list of ["designs", "programs", "tools", "liquids", "powders", "delay-codes"]) {
    const s = src(`src/app/api/robo/${list}/[id]/route.ts`);
    assert.equal((s.match(GATED) ?? []).length, (s.match(/^export async function /gm) ?? []).length, list);
  }
  assert.equal((src("src/app/api/robo/cleaning-points/route.ts").match(GATED) ?? []).length, 1);
});

test("the entry pages still read the lists and add to them, as operators do every day", () => {
  for (const list of ["designs", "programs", "tools", "liquids", "powders", "delay-codes"]) {
    assert.doesNotMatch(src(`src/app/api/robo/${list}/route.ts`), /roboMasterListsGate/, list);
  }
  // And nothing but the Master Lists screens changes or removes an entry.
  for (const form of ["src/components/robo/RoboEntryForm.tsx", "src/components/robo/trial/TrialEntryForm.tsx"]) {
    assert.doesNotMatch(src(form), /\/api\/robo\/(designs|programs|tools|liquids|powders|delay-codes)\/\$\{/, form);
  }
});

/* ── The design filters ────────────────────────────────────────────── */

test("each design is listed once, A to Z, in the spelling entered last", () => {
  assert.deepEqual(uniqueDesignNames(["Costa Gold", "COSTA", "costa ", "", "  ", "Costa  Gold", "Aria 10", "ARIA 2"]), ["ARIA 2", "Aria 10", "COSTA", "Costa Gold"]);
  assert.deepEqual(uniqueDesignNames([]), []);
});

test("a name on the list means that design only, in every spelling stored", () => {
  const entered = ["COSTA", "Costa ", "COSTA GOLD", "BANYAN", "COSTA"];
  assert.deepEqual(matchDesign("costa", entered), { names: ["COSTA", "Costa "], exact: true });
  assert.deepEqual(matchDesign(" Costa  Gold ", entered), { names: ["COSTA GOLD"], exact: true });
});

test("part of a name finds every design it is in; text on no design finds none", () => {
  const entered = ["COSTA", "COSTA GOLD", "BANYAN"];
  assert.deepEqual(matchDesign("cost", entered), { names: ["COSTA", "COSTA GOLD"], exact: false });
  assert.deepEqual(matchDesign("zzz", entered), { names: [], exact: false });
  for (const blank of ["", "   ", null, undefined]) assert.equal(matchDesign(blank, entered), null);
});

test("both lists come from the saved setups, split by the page they were entered on", () => {
  const db = src("src/lib/robo/slabDesignsDb.ts");
  assert.match(db, /prisma\.roboBatchRecipe\.findMany\(/);
  assert.match(db, /regular: of\(false\), trial: of\(true\)/);
  assert.doesNotMatch(db, /roboDesign\b/, "never from Master Lists");
  const screen = src("src/components/robo/SlabsBrowser.tsx");
  assert.match(screen, /fetch\("\/api\/robo\/production\/design-names"\)/);
  assert.doesNotMatch(screen, /\/api\/robo\/designs|DESIGN_SUGGESTIONS|<datalist/);
});

test("Trial Design Name stands right after Design Name, and is kept, sent and cleared like the others", () => {
  const s = src("src/components/robo/SlabsBrowser.tsx");
  const labels = [...s.slice(s.indexOf("Find a Slab</h2>"), s.indexOf("SEARCH\n")).matchAll(/label="([^"]+)"|text-gray-700">([^<]+)<\/label>/g)].map((m) => m[1] ?? m[2]);
  assert.deepEqual(labels, ["Production Date", "Batch No.", "Slab Number", "Design Name", "Trial Design Name"]);
  assert.match(s, /const EMPTY = \{ date: "", batchNo: "", slabNumber: "", designName: "", trialDesignName: "" \};/);
  assert.match(s, /qs\.set\("trialDesignName", f\.trialDesignName\.trim\(\)\)/);
  assert.match(s, /trialDesignName: typeof p\.trialDesignName === "string"/);
});
