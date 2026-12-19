import test from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

import { roboNav, navHrefs } from "../src/lib/navModel.ts";

// CR-009 (12 Dec 2026): the Import section is removed from Robo ERP, completely
// and permanently: the sidebar row, the page, its two API routes, the register
// importer behind them, the import log table and the xlsx package only the
// importer used. These hold it gone.

const ROOT = fileURLToPath(new URL("..", import.meta.url));
const src = (p: string) => readFileSync(join(ROOT, p), "utf8").replace(/\r\n/g, "\n");
const walk = (rel: string): string[] =>
  readdirSync(join(ROOT, rel)).flatMap((f) => {
    const p = join(rel, f);
    return statSync(join(ROOT, p)).isDirectory() ? walk(p) : /\.(tsx?|mjs)$/.test(f) ? [p] : [];
  });

test("the sidebar has no Import row; Setup holds Master Lists alone", () => {
  const nav = roboNav({ masterLists: true });
  assert.equal(navHrefs(nav).includes("/robo/import"), false);
  assert.equal(nav.kind, "sections");
  if (nav.kind !== "sections") return;
  const setup = nav.blocks.find((b) => b.label === "Setup");
  assert.deepEqual(setup?.items.map((i) => [i.label, i.href]), [["Master Lists", "/robo/masters"]]);
  assert.equal(nav.blocks.some((b) => b.items.some((i) => i.label === "Import")), false);
});

test("the page, the API, the screen and the importer's files are gone", () => {
  for (const p of [
    "src/app/robo/import",
    "src/app/api/robo/imports",
    "src/components/robo/ImportClient.tsx",
    "src/lib/robo/importRegister.ts",
    "src/lib/robo/registerImport.ts",
    "src/lib/robo/registerImportDb.ts",
    "src/lib/robo/registerSetups.ts",
    "src/lib/robo/registerRows.ts",
    "src/lib/robo/remarkDelays.ts",
    "src/lib/robo/importPlantFill.ts",
    "src/lib/robo/importPlantRead.ts",
    "src/lib/sheetShape.ts",
    "vendor/xlsx-0.20.3.tgz",
  ]) {
    assert.equal(existsSync(join(ROOT, p)), false, `${p} is still there`);
  }
});

test("no code links to Import or calls its API", () => {
  for (const file of walk("src")) {
    const s = src(file);
    assert.doesNotMatch(s, /href=["'{`]+\/robo\/import\b|["'`]\/robo\/import["'`]/, file);
    assert.doesNotMatch(s, /\/api\/robo\/imports/, file);
    assert.doesNotMatch(s, /from ["']@?\/?[^"']*(importRegister|registerImport|registerImportDb|registerSetups|registerRows|remarkDelays|importPlantFill|importPlantRead|sheetShape|ImportClient)(\.ts)?["']/, file);
  }
});

test("the import log table is gone from the schema, by a migration of its own", () => {
  assert.doesNotMatch(src("prisma/schema.prisma"), /^model RoboImportLog\b/m);
  assert.match(src("prisma/migrations/0005_remove_import/migration.sql"), /^DROP TABLE "RoboImportLog";$/m);
  // Every other Robo table stays: only the journal goes.
  for (const model of ["RoboShift", "RoboBatchRecipe", "RoboBatchRecipeEntry", "RoboProductionRecord", "RoboDelayLog", "RoboEntryDraft"]) {
    assert.match(src("prisma/schema.prisma"), new RegExp(`^model ${model} \\{`, "m"), model);
  }
});

test("the xlsx package is gone; the styled exports keep xlsx-js-style", () => {
  const pkg = JSON.parse(src("package.json"));
  assert.equal("xlsx" in pkg.dependencies, false);
  assert.equal(pkg.dependencies["xlsx-js-style"], "1.2.0");
  for (const file of walk("src")) assert.doesNotMatch(src(file), /from ["']xlsx["']/, file);
});

test("the downloads the importer read are unchanged", () => {
  assert.match(src("src/app/api/robo/exports/production/route.ts"), /import \* as XLSX from "xlsx-js-style";/);
  assert.match(src("src/app/api/robo/exports/delays/route.ts"), /import \* as XLSX from "xlsx-js-style";/);
});
