# CR-006: Production Date, S.No. and Slab Number kept after refresh (2 Dec 2026)

**Status:** implemented and verified on a separate test database (details below).
**Database change:** yes, additive only (one new table). Run `npx prisma migrate deploy` once (see "Upgrading your database").
**Builds on:** CR-003 (Trial Slab Entry) and CR-005 (one S.No. sequence per batch).

## What was asked

On **Slab Entry** and **Trial Slab Entry**, a Production Date changed by hand must stay after a refresh, a reload, or signing out and in again, until someone changes it. Example: a batch started on 1 Dec runs past midnight, and the date is changed to 2 Dec. It must still read 2 Dec after every refresh. If it is changed back to 1 Dec by mistake and then corrected to 2 Dec, the correction must stay. S.No. and Slab Number must work the same way. The midnight date change must keep working exactly as it does now.

## Why it was happening

The day a run had moved to lived only in the browser's memory (`workingDate` in the entry forms). A page load started again from the batch setup's date, so 2 Dec went back to 1 Dec. An S.No. or Slab Number typed and not yet saved was replaced by the server's suggestion on every load.

## What was built

The values on the form for the **next slab** are now kept on the server, in a new table `RoboEntryDraft`, one row per page (`REGULAR`, `TRIAL`). Because they are on the server, they come back after a refresh, a reload, on another tablet, and after signing in again.

| Field | Kept when | Kept until |
|---|---|---|
| **Production Date** | Changed by hand (saved at once), and when a slab is saved (the day of that slab, which the next one carries on with, as before). | Someone changes it, or a **new batch / new trial setup** starts (that starts from its own setup's day, as before). |
| **S.No.** | Typed by hand (saved about 0.4 s after typing stops; on leaving the page at once). | The slab is saved, or the field is cleared. |
| **Slab Number** | Typed by hand, or picked from the plant's list. | The slab is saved, the field is cleared, or the save is refused because the number is taken. |

- **The midnight behaviour is unchanged.** The date still defaults to the batch's day, a date set for a new slab still carries on to every slab after it, and the working day still follows the slab just saved. The only difference is that all of this now also survives a page load.
- **A date set by hand stays set by hand after a refresh.** For a slab the plant lists, the plant's day does not replace it, as before the refresh. Once a slab is saved, the next one follows the plant's day again, as before.
- **The S.No. and Slab Number suggested after a save are not kept.** Only hand-typed numbers are. After a save, a refresh asks the server for the next pair, as before. This keeps CR-005's rule: if a trial slab took S.No. 37 on D-1506, Slab Entry offers 38 after a refresh. If suggestions were kept as well, it would show the stale 37.
- **A draft belongs to one running setup.** Values kept for one batch are never restored into another batch or another trial setup.
- **Editing a slab** (from Recent slabs or Slab Records) never changes what is kept for the next slab. After the edit, the form goes back to the kept S.No. / Slab Number.
- **The two edit screens** (Edit slab, Edit setup) do not read or write the draft.
- **Signing in:** this standalone app has no sign-in. The draft is stored per page, not per user, so in the main ERP it is the same after a sign-out and sign-in, and the same on every tablet showing that page.

## Database

`prisma/migrations/0004_entry_draft/migration.sql` (additive only): new table `RoboEntryDraft` (`page` primary key, `setupId`, `productionDate`, `productionDateManual`, `serialNumber`, `slabNumber`, `updatedBy`, `updatedAt`). No existing table is changed.

### Upgrading your database (once)

Stop `npm run dev` (Ctrl+C), then:

```
npx prisma migrate deploy
npm run dev
```

**For the main ERP** (schema changed by SQL scripts), the `CREATE TABLE` in the migration becomes the next `scripts/` file.

## Files

**New:**
- `src/lib/robo/entryDraft.ts`: the rules (validate a write, merge, restore for the running setup)
- `src/app/api/robo/entry-draft/route.ts`: `GET` / `PUT /api/robo/entry-draft?page=REGULAR|TRIAL`
- `src/components/robo/useEntryDraft.ts`: the forms' side (load once, queued writes in order, sent on leaving the page)
- `prisma/migrations/0004_entry_draft/migration.sql`
- `tests/cr006EntryPersistence.test.ts` (11 tests)

**Changed** (each change marked `CR-006`):
- `prisma/schema.prisma`: `RoboEntryDraft`
- `src/components/robo/RoboEntryForm.tsx` and `src/components/robo/trial/TrialEntryForm.tsx`, the same changes in both:
  - load the draft
  - restore it in the batch-seeding effect
  - keep the date, S.No. and Slab Number when they change
  - after a save, keep the working day and clear the typed numbers
  - clear the slab number on a refused (409) save
  - go back to the kept numbers after an edit

**Tests updated** (their patterns pinned the exact lines CR-006 extends):
- `tests/cr004DataFixes.test.ts`: a refused number also leaves the draft.
- `tests/roboPlantSlabs.test.ts`: the "set by hand" flag comes from the draft (blank for a new batch, so a new batch still clears it).

## Verification

- `tsc --noEmit` clean. **`npm test`: 817 / 817** (806 before, plus 11 new tests). The migration applied with no schema drift (`prisma migrate diff`).
- **In the browser**, on a separate test database (`robo_cr006_test`; your `robo_erp` was not touched), with batch D-1506 set up on 1 Dec:
  - **Slab Entry:**
    - Date changed to **2 Dec**, S.No. **81** and Slab **150681** typed, then reload: **2 Dec / 81 / 150681**.
    - Saved, giving 2 Dec / 82 / 150682. Reload: **2 Dec / 82 / 150682**. Before CR-006 this reload showed 1 Dec.
    - Changed to 1 Dec by mistake, then reload: 1 Dec. Corrected to 2 Dec, then reload: **2 Dec**.
  - **Trial Slab Entry** (trial batch T-1, 1 Dec):
    - It kept its own values: it opened on 1 Dec, not Slab Entry's 2 Dec.
    - Date changed to **2 Dec**, S.No. **5** and Slab **150690** typed, then reload: **2 Dec / 5 / 150690**.
    - Saved, then reload: **2 Dec**, with the next S.No. from the server (2, T-1's next place, CR-005) and slab 150691.
  - No console errors.

## Notes

- **Trial Slab Entry, after a hand-typed S.No.:** right after the save, the form counts on from the typed number (5 → 6), as it always has. A refresh offers the batch place instead (2). Slab Records shows the batch place in both cases (CR-005), so nothing stored is wrong. Only the suggestion differs.
- If a kept Slab Number has meanwhile been used (another tablet, an import), it is shown with the usual "Duplicate Slab No." warning, to be changed before saving.

## Follow-up: the date reverted on a database without the new table (2 Dec 2026)

**Reported:** 2 slabs entered on 2 Dec, the date changed to 3 Dec and 1 slab entered. After refreshing, or going to Slab Records / Reports and back, Slab Entry showed **2 Dec** again.

**Cause:** the `robo_erp` database had not had `npx prisma migrate deploy` run, so the `RoboEntryDraft` table was missing. Every save of the kept values failed with a 500, without any message. On a page load nothing was kept, so the page fell back to the batch setup's date.

**Fix (both pages):**
- **The page no longer depends on that table alone.** When nothing is kept for the running batch, it opens on the date of the **newest slab already saved on that batch** (`lastSlabDate`), and only then on the setup's date. This is the same day the form carries on with right after a save, so a refresh can never go back past a slab already made on 3 Dec. Order on load: date kept on the server → newest saved slab's date → setup's date → today.
- **When the table cannot be read or written,** the browser console now says so once, naming the fix (`npx prisma migrate deploy`), instead of failing silently.
- **The migration was applied to `robo_erp`**, so a date changed before any slab is saved on it is kept as well.

**Verified**, on a test database **without** the table (`robo_cr009_test`, like `robo_erp` was):
- **Slab Entry:** 2 slabs on 2 Dec, then the date changed to 3 Dec and 1 slab saved. Two refreshes showed **3 Dec**. Moving Slab Entry → Slab Records → Reports → Slab Entry in the app showed **3 Dec**.
- **Trial Slab Entry:** 1 slab on 2 Dec, then 1 on 3 Dec. A refresh showed **3 Dec**.
- The midnight carry-forward is unchanged. `npm test` passes **838 / 838** (4 new tests), and `tsc --noEmit` is clean.

**Files:** `src/lib/robo/entryDraft.ts` (`lastSlabDate`), both entry forms (the seed line), `src/components/robo/useEntryDraft.ts` (the console message), `tests/cr006EntryPersistence.test.ts`.
