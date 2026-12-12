# CR-009: the Import section removed (12 Dec 2026)

**Status:** implemented and verified on a separate test database (details below).
**Database change:** yes. One table is dropped: `RoboImportLog`. Run `npx prisma migrate deploy` once (see "Upgrading your database").

## What was asked

Completely and permanently remove the **Import** section/page from the Robo module.

## What was removed

| Area | Removed |
|---|---|
| Sidebar | The **Setup → Import** row. Setup now holds **Master Lists** only. |
| Page | `/robo/import` (`src/app/robo/import/page.tsx`). The address now answers 404. |
| Screen | `src/components/robo/ImportClient.tsx` (upload, preview, import, import history). |
| API | `GET/POST /api/robo/imports` and `POST /api/robo/imports/preview`. Both now answer 404. |
| Register importer | Everything only the importer used: `src/lib/robo/importRegister.ts`, `registerImport.ts`, `registerImportDb.ts`, `registerSetups.ts`, `registerRows.ts`, `remarkDelays.ts`, `importPlantFill.ts`, `importPlantRead.ts`, and `src/lib/sheetShape.ts`. |
| Helpers only the importer needed | `canonicalMachineName` (`lib/robo/utils.ts`; read a typed "Robo2" back as "Roymix"), `stripTrialSuffix` and `hasTrialSuffix` (`lib/robo/trial.ts`; read "D-1506 (Trial Slab)" back from a sheet). |
| Package | `xlsx` (the vendored `vendor/xlsx-0.20.3.tgz`), which only the importer used to read workbooks. The downloads use `xlsx-js-style`, which stays. |
| Database | Table `RoboImportLog`, the journal each import wrote (migration `0005_remove_import`). |

## What is NOT changed

- **Data an import created earlier stays.** Slabs, setups, shifts and delays that an import once made are ordinary rows in their own tables. Nothing deletes or changes them. Their setup notes still read "Imported from production register".
- **Downloads are unchanged.** Complete Production and the Delay List download exactly as before (the format, the Remarks cell with its delays, the "(Trial Slab)" label).
- **Every other section is unchanged.** That covers Slab Entry, Trial Slab Entry, Slab Records, Reports, Downloads, Master Lists and Attendance. The other plant-data features (From the plant, the plant slab list, the batch picker, coverage) are unchanged too.
- **The code that keeps imported rows out of the "next number"** (`registerOrderDb.ts`) stays, because those rows are still in the database. Only its comment now says the importer is gone.
- **Historical documents** (CR-001 to CR-008, the verification and extraction reports, the patch files) are kept as written. They record what was true then.

## Consequence

There is no longer any way to load a register workbook into the app. The README's "Loading real data" section, which pointed to Setup → Import, is replaced by a short "Data" section saying so.

## Database

`prisma/migrations/0005_remove_import/migration.sql`: `DROP TABLE "RoboImportLog";`

The `robo_erp` table was **empty** (0 rows, checked on 12 Dec 2026 before the change), so nothing is lost by dropping it.

### Upgrading your database (once)

Stop `npm run dev` (Ctrl+C), then:

```
npx prisma migrate deploy
npm run dev
```

The app also runs before the migration is applied: the new code never reads the table. The migration only removes it.

**For the main ERP** (schema changed by SQL scripts): ported on 12 Dec 2026 as "Release 12 Dec 2026 (5)" (vmundra-pacific/Pacific-ERP `8878661`, with its own `docs/ROBO-CHANGES-2026-12-12.md`). The Import row, page, APIs and importer are removed there too. Two differences, on purpose: the main ERP **keeps** the `RoboImportLog` table (retired, unused) because production holds the import history, so it has no SQL script; and it keeps `lib/sheetShape.ts` and the `xlsx` package, which its other modules still use.

## Files

**Deleted:**
- `src/app/robo/import/page.tsx`
- `src/components/robo/ImportClient.tsx`
- `src/app/api/robo/imports/route.ts`, `src/app/api/robo/imports/preview/route.ts`
- `src/lib/robo/{importRegister,registerImport,registerImportDb,registerSetups,registerRows,remarkDelays,importPlantFill,importPlantRead}.ts`
- `src/lib/sheetShape.ts`
- `vendor/xlsx-0.20.3.tgz`
- `tests/{roboRegisterImport,cr001SetupReimport,roboRegisterSetups,roboImportPlantFill}.test.ts`

**New:**
- `prisma/migrations/0005_remove_import/migration.sql`
- `tests/cr009RemoveImport.test.ts` (6 tests): no Import row and Setup holds Master Lists alone; the files are gone; no code links to `/robo/import` or calls `/api/robo/imports`; no `RoboImportLog` model and the migration drops it, while every other Robo table stays; no `xlsx` package; the downloads still use `xlsx-js-style`.
- this document

**Changed** (marked `CR-009` where the code says so):
- `src/lib/navModel.ts`: the Import row and the Setup filter
- `src/lib/robo/utils.ts`: `canonicalMachineName` removed
- `src/lib/robo/trial.ts`: `stripTrialSuffix`, `hasTrialSuffix` removed
- `prisma/schema.prisma`: `RoboImportLog` removed; comments updated
- `package.json`, `package-lock.json`: `xlsx` removed
- comments that named the deleted files: `src/lib/robo/registerOrderDb.ts`, `productionExport.ts`, `setupMasters.ts`, `src/lib/plantSync/ingest-store.ts`
- `README.md`

**Tests updated** (the import halves removed, everything else unchanged):
- `tests/cr004DataFixes.test.ts`: the 6 import round-trip tests (item 1 of CR-004)
- `tests/cr003TrialSlabEntry.test.ts`: the trial-label read-back test, and the import half of one test
- `tests/roboShift0131.test.ts`, `tests/roboProductionShift.test.ts`, `tests/roboPlantFill.test.ts`: one import test each
- `tests/plantAccess.test.ts`: the sidebar order without `/robo/import`
- `tests/roboMachineNames.test.ts`: the `canonicalMachineName` tests replaced by `machineLabel` ones

## Verification

- `tsc --noEmit` clean. **`npm test`: 775 / 775.** 69 tests left with the importer (57 in the four deleted files, 12 in the files above), and 6 are new (838 − 69 + 6). `npm run build` OK: 43 API routes, none under `/api/robo/imports`, and no `/robo/import` page.
- **Migration**, on a separate test database (`robo_cr009_import_test`; your `robo_erp` was not touched, and the test database was dropped afterwards):
  - Migrations 0001–0004 were applied, which is `robo_erp`'s state today. Then an import log row, plus a shift and slab made the way an import made them, were added.
  - `0005_remove_import` applied cleanly. `RoboImportLog` is gone, and the slab and its shift ("Imported from production register") are still there.
  - `prisma migrate diff` (database vs. schema): no difference.
- **In the browser** (the app on port 3000, read-only, nothing entered):
  - The sidebar shows Production (Slab Entry, Trial Slab Entry, Slab Records), Reports (Reports, Downloads), Setup (Master Lists) and Attendance. There is no Import.
  - `/robo/import`, `/api/robo/imports` and `/api/robo/imports/preview` answer 404.
  - Slab Entry, Trial Slab Entry, Slab Records, Reports, Downloads, Master Lists and Attendance all load. No console errors apart from the three 404s requested on purpose.
