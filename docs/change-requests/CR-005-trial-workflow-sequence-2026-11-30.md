# CR-005: Trial Slab Entry workflow and S.No. sequence (30 Nov – 1 Dec 2026)

**Status:** implemented and verified on a separate test database (details below).
**Database change:** yes, additive only. Run `npx prisma migrate deploy` once (see "Upgrading your database").
**Builds on:** CR-003 (Trial Slab Entry) and CR-004 (data fixes).

## Decisions

Two choices were confirmed before building:

1. **S.No. is decided by slab number.** Every slab of a batch number, regular and trial together, is numbered 1…N in slab-number order. This assumes the plant's slab numbers rise in production order, trial slabs included, which is how the line numbers slabs.
2. **A trial setup is shared, with a new one when needed.** A trial setup takes any number of trial slabs, like a regular setup. A slab that needs a different robot configuration gets a **New trial setup** inside the open batch. **Close Batch** ends the trial batch and is saved, which needs one new database column.

## What was asked, and what was built

| # | Requirement | What was built |
|---|---|---|
| 1 | Correct sequence and batch-wise arrangement, regular and trial together | One S.No. sequence per batch number (`registerGroupKey`): regular and trial slabs, on any setup or shift, ranked by slab number. Slab Records, Complete Details, the Excel download and the S.No. each page offers all use the same rule (`slabSequenceDb.ts`). **Scenario A:** a trial slab made 37th reads **37**, and Slab Entry then offers **38**. **Scenario B:** six trial slabs made after 50 regular ones read **51–56**, even when 1–6 was typed on the trial page. **Missing slab:** S.No. 67 entered days later reads 67 and sits between 66 and 68. **Slab Records** lists batch by batch (newest batch first), each batch in S.No. order, instead of newest-entered first. **Excel** prints each slab's S.No. in its whole batch, so a download of one day of a batch shows 51–56, not 1–6. |
| 2 | Trial Slab Entry matches Slab Entry: Edit Setup, Close Batch, New Trial Setup | The page header now shows **Trial batch running** with the design, batch, trial-slab count, and the same three buttons as Slab Entry: **Edit setup**, **Close Batch** and **New trial setup**. Slab entry is unchanged: slab number, In/Out time, delays, plant list and remarks. |
| 3 | Batch management and Copy from previous | Close Batch is saved (`closedAt`), so a closed batch stays closed after a refresh, and no more slabs can be logged to it (refused with 422). After Close Batch, New trial setup opens **blank** and **Copy from previous record is not offered**. Inside an open batch, New trial setup also opens blank, and Copy from previous record is offered: it copies the batch's running setup, only when pressed. Each trial batch starts its own S.No. sequence (1, 2, 3 … for a new batch number). |
| 4 | Independent trial setups and editing | A trial batch can hold several setups, one per configuration. Slabs go on the running (newest) setup, and the other setups are not changed. **Edit setup from Slab Records**, for a setup that several trial slabs share, asks **"Only slab X (its own setup)"** (the default) or **"All N slabs on this setup"**. "Only slab X" gives the slab a copy of the setup with the changes, photos included, and the other slabs keep theirs. **Slab edit with Batch No. / Design / Target "apply forward"** on a trial slab moves the run to a copy of the setup when other slabs share it, instead of rewriting the shared one. |
| 5 | Preserve existing features | Photo annotation, Copy from previous record, the trial label "D-1506 (Trial Slab)", delays and the plant list are unchanged. Totals, reports, charts and the delay download are unchanged: they count slabs and never depended on S.No. Regular Slab Entry is unchanged apart from its S.No. suggestion moving past trial slabs already in its batch. |

## Behaviour details

- **The running trial setup** is the newest open trial setup of the running shift. `/api/robo/trial/active` lists the open ones, each with its slab count.
- **S.No. offered on Trial Slab Entry** is the running setup's next place in its batch: the slabs the batch already holds, regular and trial, plus one. This is the number Slab Records will show. The operator can still type any S.No.; Slab Records always shows the slab's place by slab number.
- **Slab number offered on Trial Slab Entry** counts on from the last slab entered on **either** page, since slab numbers are the line's physical sequence. Regular Slab Entry counts on as before.
- **S.No. offered on Slab Entry** is unchanged unless the running batch already holds trial slabs. In that case it is at least the batch's next place: after regular 1–36 and trial 37, it offers 38.
- **A setup with no batch number** is numbered within itself, as before.
- **"A-1506" and "D-1506"** remain different batches. A bare "1506" typed on a trial setup still joins the one production batch it names (CR-003).

## Database

`prisma/migrations/0003_trial_batch_close/migration.sql` (additive only):
- `RoboBatchRecipe.closedAt` (nullable timestamp). It is always null on regular setups; Slab Entry's own Close Batch is still the session-only one it always was.
- Trial setups saved under CR-003 that already have their slab are stamped closed, so the running shift does not reopen them as a batch in progress. A trial setup still waiting for its slab stays open.

### Upgrading your database (once)

Stop `npm run dev` (Ctrl+C), then:

```
npx prisma migrate deploy
npm run dev
```

**For the main ERP** (where the schema is changed by SQL scripts, not Prisma migrations), the same two statements become the next `scripts/` file.

## Files

**New:**
- `src/lib/robo/slabSequenceDb.ts`: whole-batch S.No., batch slab counts, the next S.No.
- `src/app/api/robo/trial/close/route.ts`: Close Batch
- `prisma/migrations/0003_trial_batch_close/migration.sql`
- `tests/cr005TrialWorkflow.test.ts` (16 tests)

**Changed** (each change marked `CR-005` in the file):
- `prisma/schema.prisma`: `closedAt`
- `src/lib/robo/slabSequence.ts`: `registerGroupKey`, `registerOrder`
- `src/lib/robo/trial.ts`: `runningTrialSetup`, `canCopyFromPrevious`. The CR-003 `sequenceGroupKey` is removed.
- `src/lib/robo/trialDb.ts`: `cloneTrialSetup`
- `src/lib/robo/productionGrouping.ts`: prints the whole-batch S.No. when given
- `src/lib/robo/registerOrderDb.ts`: "last slab entered" on either page
- `src/app/api/robo/production/route.ts`: register order and whole-batch S.No. in Slab Records; trial setups take many slabs; closed batches refused
- `src/app/api/robo/production/next-number/route.ts`
- `src/app/api/robo/production/[id]/route.ts`: a trial split moves to a copy when the setup is shared
- `src/app/api/robo/exports/production/route.ts`
- `src/app/robo/slabs/[id]/page.tsx`: Complete Details S.No.
- `src/app/robo/slabs/[id]/edit/page.tsx`: passes the slab to the trial Edit setup screen
- `src/app/api/robo/trial/active/route.ts`
- `src/app/api/robo/trial/setups/latest/route.ts`
- `src/app/api/robo/trial/setups/[id]/route.ts`: "this slab only"
- `src/components/robo/trial/TrialEntryForm.tsx`
- `src/app/robo/trial/page.tsx`: page text

**Tests updated:**
- `tests/cr003TrialSlabEntry.test.ts`: the CR-003 rules this replaces (one slab per trial setup; trial slabs numbered on their own; no Close Batch).
- `tests/roboRangeUpdate.test.ts` needed no change; the trial split's query is named `trialSlabs` and is checked in the CR-005 tests.

## Verification

- `tsc --noEmit` clean. **`npm test`: 806 / 806** (792 after CR-004, minus 2 replaced CR-003 tests, plus 16 new). `npm run build` OK. The migration applied with no schema drift (`prisma migrate diff`).
- **End to end on the test database** (`robo_cr004_test`; your `robo_erp` was not touched), 31 checks, all passed:
  - **Scenario A:**
    - Regular slabs 1–36 were entered on D-1506, then a trial setup typed "1506" (stored as D-1506).
    - The trial page offered S.No. 37 / slab 150637. After saving it, Slab Entry offered 38 / 150638. Regular slabs 38–50 followed.
    - Slab Records showed 1…50 in order, with the trial slab at 37 labelled "D-1506 (Trial Slab)".
  - **Scenario B:**
    - Close Batch left nothing to copy. A new trial setup (dated 1 Dec) was offered S.No. 51.
    - Six trial slabs were saved with S.No. **typed 1–6**. Slab Records showed them as **51–56**; the batch read 1…56, and a date search for 1 Dec alone showed 51–56.
  - **Excel:**
    - The D-1506 download had 56 rows, S.No. 1…56 in slab-number order, with row 37 labelled "(Trial Slab)".
    - The 1 Dec download showed 51–56.
  - **Missing slab:**
    - D-1600 was entered as 1–70 without 67, then 160067 (S.No. 67) last.
    - Slab Records placed it between 66 and 68 with S.No. 67. In the unfiltered list it was not at the top.
  - **Several trial batches:**
    - Trial batch T-1 started at S.No. 1, and one setup took three slabs.
    - A New trial setup inside the batch (a different liquid) became the running setup; slab 4 went on it. Slabs 1–3 kept their liquid. The batch read 1–4 across both setups.
    - Close Batch closed both setups, nothing was offered to copy, and a slab on the closed setup was refused (422).
    - Trial batch T-2 started again at S.No. 1, on its own setup.
  - **Editing:**
    - Edit setup with "this slab only" on T-1's slab 2 gave it its own setup; slabs 1 and 3 kept theirs.
    - Edit setup with "all slabs" changed slabs 1 and 3, and slab 2 kept its own.
    - A Batch No. "apply forward" edit on trial slab 3 moved it to a copy (T-9) and left slab 1 on T-1.
- **In the browser:**
  - The trial page showed "Trial batch running · CR005 DESIGN · Batch T-2 · 2 trial slabs" with Edit setup, Close Batch and New trial setup, and suggested S.No. 3.
  - New trial setup opened blank with Copy from previous record, which filled it from the running setup ("Copied from trial slab 170102").
  - Close Batch, then a page reload, showed "No trial batch running", a blank setup and no Copy button.
  - The shared setup's Edit setup screen offered "Only slab 170101 (its own setup)" / "All 2 slabs on this setup".
  - Slab Records for 1506 listed 36, **37 (Trial Slab)**, 38 … 56.
  - No console errors.

## Notes

- **Slab numbers must follow production order** for S.No. to be right. That is how the plant numbers slabs and how regular S.No. was already computed. A trial slab given a number out of sequence would be placed by its number.
- **The S.No. typed and stored on a slab** is kept but not shown, as before CR-005. The number shown is always the slab's place in its batch.
- **Gaps change the numbering.** A batch with a slab not yet entered numbers the later slabs one lower until it is entered.
- **The Recent slabs table** on both entry pages still shows the S.No. as typed, as before. Slab Records and the download show the batch place.
- **Slab Entry's own Close Batch** is still session-only (unchanged). Only Trial Slab Entry's is saved.
