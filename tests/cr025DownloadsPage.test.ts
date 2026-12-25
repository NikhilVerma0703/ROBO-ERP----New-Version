import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

// CR-025 (25 Dec 2026), Robo → Downloads: the page redesigned, nothing it does
// changed. One look for its four subsections (downloadsParts.tsx), the page's
// whole width, each in a bordered panel of its own with its name bold in the
// brand teal (both the owner's asks). These tests hold the
// behaviour to what it was: the same requests and files, the same buttons
// enabled at the same moments, the same figures, the same order. They also hold
// Reports' filter bar, which Downloads shares, to exactly what it was.

const src = (p: string) => readFileSync(join(fileURLToPath(new URL("..", import.meta.url)), p), "utf8").replace(/\r\n/g, "\n");
const page = src("src/components/robo/DownloadsClient.tsx");
const report = src("src/components/robo/cleaning/CleaningReport.tsx");
const filters = src("src/components/robo/RoboReportFilters.tsx");
const parts = src("src/components/robo/downloadsParts.tsx");

test("the four subsections, in their order, each for whom it was", () => {
  const at = [`title="Download Slab Records"`, `title={REPORT_TITLE}`, `title="Reference Sheet"`, `title="QC Rejection Analysis"`].map((t) => page.indexOf(t));
  assert.ok(at.every((x, i) => x > 0 && (i === 0 || x > at[i - 1])), String(at));
  assert.match(page, /\{slabExports && \(\s*\n\s*<section>/);
  assert.match(page, /\{cleaningReport && \(\n\s+<section>/);
  // Who may see what is still read from the session, on the server.
  assert.ok(src("src/app/robo/downloads/page.tsx").includes("<DownloadsClient slabExports={slabExports} cleaningReport={cleaning} />"));
});

test("every request and every file is the one it was", () => {
  for (const s of [
    "const query = reportQuery({ mode, date, from, to, batch });",
    "fetch(`/api/robo/reports/summary${qs}`)",
    "download(`/api/robo/exports/production${query}`)",
    "download(`/api/robo/exports/delays${query}`)",
    "fetch(`/api/robo/reference/summary?design=${encodeURIComponent(q)}`)",
    "fetch(`/api/robo/qc-rejections?batch=${encodeURIComponent(q)}`)",
  ]) assert.ok(page.includes(s), s);
  for (const s of [
    'fetch("/api/robo/cleaning/report", { cache: "no-store" })',
    'fetch(`/api/robo/cleaning/report?${query(date, design)}`, { cache: "no-store" })',
    "<FileButtons date={sheet.date} design={sheet.designName} onError={setError} />",
  ]) assert.ok(report.includes(s), s);
});

test("each button is enabled exactly when it was, and says why when it is not", () => {
  for (const s of [
    "disabled={loading || !hasProduction}",
    "disabled={loading || !hasDelays}",
    'empty={!loading && !hasProduction ? "No production records for this filter" : null}',
    'empty={!loading && !hasDelays ? "No delay records for this filter" : null}',
    "disabled={!refDesign.trim() || refLoading} busy={refLoading}",
    "disabled={!qcBatch.trim() || qcLoading} busy={qcLoading}",
    // Enter still searches.
    'onKeyDown={(e) => { if (e.key === "Enter") searchRef(); }}',
    'onKeyDown={(e) => { if (e.key === "Enter") searchQc(); }}',
  ]) assert.ok(page.includes(s), s);
  assert.ok(report.includes('disabled={!date || !design || busy !== null} busy={busy === "search"}'));
});

test("the counts are worked out as before", () => {
  for (const s of [
    'loading ? "…" : String(preview?.totalSlabs ?? 0)',
    'loading ? "…" : String(preview?.delayEvents ?? 0)',
    'loading ? "…" : fmtDurationLong(preview?.totalDelayMins ?? 0)',
    "const hasProduction = (preview?.totalSlabs ?? 0) > 0;",
    "const hasDelays = (preview?.delayEvents ?? 0) > 0;",
  ]) assert.ok(page.includes(s), s);
});

test("each export card names the sheets its route writes", () => {
  const production = src("src/app/api/robo/exports/production/route.ts");
  const delays = src("src/app/api/robo/exports/delays/route.ts");
  assert.match(production, /book_append_sheet\(wb, wsRecords, "Production Records"\)/);
  assert.match(production, /book_append_sheet\(wb, wsSetup, "Production Setup"\)/);
  assert.match(delays, /book_append_sheet\(wb, ws, `Delay List`/);
  assert.match(delays, /book_append_sheet\(wb, wsByDate, "Date-wise Totals"\)/);
  assert.ok(page.includes('sheets={["Production Records", "Production Setup"]}'));
  assert.ok(page.includes('sheets={["Delay List", "Date-wise Totals"]}'));
});

test("Reports keeps its filter bar: the fields layout is Downloads' alone", () => {
  assert.match(filters, /layout\?: "rows" \| "fields";/);
  assert.match(filters, /designName, layout = "rows",\n\}: Props\)/);
  assert.match(page, /<RoboReportFilters\n\s+layout="fields"/);
  assert.doesNotMatch(src("src/components/robo/reports/ReportsClient.tsx"), /layout=/);
  // In rows every element keeps the class it had, and nothing is wrapped.
  assert.match(filters, /"w-32 text-sm font-medium text-gray-700">Batch Number<\/label>/);
  assert.match(filters, /: "w-32 text-sm font-medium text-gray-700"\}>Production Date<\/label>/);
  assert.match(filters, /className=\{fields \? `\$\{box\} w-full` : input\}/);
  assert.match(filters, /const box = fields \? control : input;/);
  assert.match(filters, /\(fields \? <div className=\{className\}>\{children\}<\/div> : children\)/);
  assert.match(filters, /\{!fields && clear\}/);
});

test("touch, keyboard and screen reader: what the review found is fixed, and Reports keeps its HTML", () => {
  // Clear's grown touch area stops short of the Batch box under it (globals.css
  // .tap-area: only for a control with nothing else within its margin).
  assert.ok(filters.includes('"tap-area min-h-0 before:!-bottom-1 "'));
  // Named boxes in `fields` only; in `rows` (Reports) the attributes are left off.
  for (const s of [
    '<label htmlFor="downloads-batch" className={fieldLabel}>Batch Number</label>',
    'id={fields ? "downloads-batch" : undefined}',
    'htmlFor={fields ? "downloads-production-date" : undefined}',
    '<select id={fields ? "downloads-production-date" : undefined}',
    '<input type="date" aria-label={fields ? "Date" : undefined}',
  ]) assert.ok(filters.includes(s), s);
  // The new buttons keep the browser's own focus ring: no faint ring in its place.
  assert.doesNotMatch(page + parts + report, /focus-visible:(outline-none|ring)/);
  // White on the Excel green reads (green-700, 5:1).
  assert.match(page, /const excelButton =\n\s+"[^"]*\bbg-green-700\b[^"]*\bhover:bg-green-800\b/);
  // The "no records" line is always there, so the two buttons stay level.
  assert.ok(page.includes('<p className="mt-2 min-h-4 text-center text-xs text-gray-500">{empty}</p>'));
  // "Nothing found" is read out when it appears.
  assert.match(parts, /<p role="status" className="mt-4 flex items-start gap-2 rounded-lg border border-amber-200/);
  // A search box never pushes past its card on a narrow phone.
  assert.ok(page.includes('const searchField = "flex-1 sm:min-w-[15rem] lg:max-w-xl";'));
  assert.ok(report.includes('<div className="flex-1 sm:min-w-[15rem] lg:max-w-xl">'));
});

test("one look: each subsection a bordered panel, its name bold in the brand teal, icons rather than emoji, one Search button", () => {
  assert.match(page, /const panels =\n\s+"\[&>section\]:rounded-2xl \[&>section\]:border \[&>section\]:border-gray-300 /);
  assert.ok(page.includes("<div className={`space-y-6 ${panels}`}>"), "on the page's direct <section> children, all four");
  assert.doesNotMatch(page, /<hr\b/, "the borders separate them; no divider between");
  assert.match(page, /<h2 className="text-lg font-bold leading-snug tracking-tight text-brand">\{title\}<\/h2>/);
  assert.doesNotMatch(page + report, /\p{Extended_Pictographic}/u);
  assert.equal((page.match(/<SearchButton /g) ?? []).length, 2);
  assert.equal((report.match(/<SearchButton /g) ?? []).length, 1);
  assert.match(parts, /\{busy \? "Searching…" : "Search"\}/);
  assert.doesNotMatch(page, /\[&>\*\]:max-w-3xl/, "every subsection takes the page's width");
});
