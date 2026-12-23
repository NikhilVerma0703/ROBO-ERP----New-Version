# CR-024: Cleaning Scope Selection (23 Dec 2026)

**Status:** implemented and verified (details below).
**Database change:** migration `0009_cleaning_scope`, additive only. It adds one column to `RoboCleaningSession`, `sections TEXT[] NOT NULL DEFAULT '{}'`. Empty means all five sections, so every record saved before this change is unchanged.
**Builds on:** CR-011, CR-012, CR-014, CR-022.

## What was asked

A small subsection on the Cleaning page, **Cleaning Scope Selection**, between Production Information and Cleaning Status. It lists the five sections as checkboxes:

- ROYCUT 1 (ROBO 1)
- ROYMIX (ROBO 2)
- ROYCUT 2 (ROBO 3)
- ROYCUT 3 (ROBO 4)
- PIGMENT ROOM

Requirements:

- One section or several can be ticked. All five are ticked by default.
- Only the ticked sections and their points are shown in the cleaning table. The others are hidden from the current record.
- Total Points, Pending, Ongoing, Completed and Completion % count only the ticked sections, and change as soon as a box is ticked or unticked. For example, with ROYCUT 1 and ROYCUT 2 ticked, Total Points is 14.
- The ticks are saved with the record's Date + Production / Design Name and come back when the record is opened again.
- Changing the ticks must not delete or overwrite saved data. All five sections stay available for every new record.
- Every role can use it, operators included. It is not tied to permissions.
- The existing cleaning workflow and the Master List stay as they are. Nothing unrelated is added.

## What was built

### The subsection

- **Where and how it looks.** It sits between Production Information and Cleaning Status. It is a white card like Production Information, with a heading and one line of explanation. Each of the five sections is a checkbox, in the sheet's order. A ticked section has a light brand-coloured box; an unticked one is grey.
- **At least one stays ticked.** When only one section is ticked, its box cannot be unticked. A record with no section would have nothing to fill in.
- **When it is locked.** It is greyed out while no record is open or a record is loading. It is also locked while an operator is held back by an unfinished record (the FINISH_FIRST rule), and while the incharge uses Edit Date & Name. Otherwise every role can use it: the page and the server ask only for access to Robo, as Cleaning itself does.

### What the ticks change

- **The table** shows only the ticked sections. They keep their letters A, B, C… in order, so with ROYCUT 1 and ROYCUT 2 ticked they are A and B.
- **The KPI cards** (Total Points, Pending, Ongoing, Completed, Completion %, Maintenance and Production remarks) and the lists they open count only the ticked sections' points. They change the moment a box is ticked.
- **Nothing is deleted.** A section left unticked keeps its rows: status updates, operators, remarks and photos stay in the database as they were. Ticking the section again shows them exactly as they were.
- **Finished.** A record counts as finished when every point of its ticked sections is Completed. The rule that an operator finishes a started record before opening a new one uses the same count, as do the Saved records list and the operator's list of unfinished records. Unticking a section with work still open can therefore finish a record. Ticking it again makes the record unfinished.
- **Downloads.** The Cleaning Check Sheet (on screen, Excel and PDF) and the Maintenance and Production remarks files show only the record's ticked sections, the same as the page.
- **New records.** Every new record starts with all five sections ticked. Ticking one record changes no other record and not the Master List.

### Saving

- **A saved record.** A tick is saved at once, with no button, to `PATCH /api/robo/cleaning/scope`. The server writes only the record's list of sections. It notes the change in the action log, from what to what and by whom, and works out again whether the record is finished.
- **A record with nothing saved yet.** Ticks wait on the page and are sent right after the record's first save. As before, a record is written to the database only by its first save, so a Production / Design Name typed wrong and corrected leaves nothing behind. Until then the ticks are kept in the tab, so a refresh does not lose them.
- **Quick ticks.** Ticks made while one is still being sent go in the next send. The last ticks are always the ones saved.
- **If saving fails**, the reason is shown under the checkboxes, and the boxes go back to what the server holds.
- **Several tablets** on one record see each other's ticks at the page's usual reading, every half minute and whenever the page comes back to the front.

## Files

- `prisma/schema.prisma`, `prisma/migrations/0009_cleaning_scope/migration.sql`: the column.
- `src/lib/robo/cleaning.ts`: `ALL_SECTIONS`, `scopeOf`, `scopeProblem`, `storedScope`, `scopedPoints`, `inScope`; `SessionView.sections`.
- `src/lib/robo/cleaningDb.ts`: the record's sections in what the page gets. `settle`, `unfinishedSessions` and `listSessions` count the ticked sections only. New `saveScope`.
- `src/app/api/robo/cleaning/scope/route.ts` (new): `PATCH`, for every Robo role.
- `src/app/api/robo/cleaning/report/route.ts`, `src/app/api/robo/exports/cleaning/route.ts`: the report and its files show the record's ticked sections only.
- `src/components/robo/cleaning/CleaningClient.tsx`: the subsection; the table and KPIs drawn from the ticked sections.
- `tests/cr024CleaningScope.test.ts` (new): 8 tests.

## Not changed

- The Master List and its points.
- How a row is filled in, saved, edited and cleared.
- Photos, the operators' roster and the roles.
- Edit Date & Name: the record keeps its ticks when moved.
- How the other cards and sections look.

## Before using it

The database needs migration `0009_cleaning_scope` (`npx prisma migrate deploy`). Until it is applied, the Cleaning page and its downloads fail to load, because they read the new column.

## Verification

- `tsc --noEmit` clean. **`npm test`: 909 / 909**, the 8 new tests included. `next build` passes.
- **In the browser**, on a throwaway copy of the local database with 0009 applied (dropped afterwards):
  - A new record has all five ticked, 31 points. With ROYCUT 1 and ROYCUT 2 ticked: Total Points 14, Pending 14, only those two sections in the table, as A and B.
  - On a record with nothing saved, the ticks were not sent and nothing was written. They were still there after a refresh. The row's own save then wrote the record, and the ticks followed right after it (POST, then PATCH). The database holds `{roycut1, roycut2}`, all 31 rows, and the change is in the action log.
  - On a saved record, unticking ROYCUT 1 hid its Completed row (14 → 7 points, 1 → 0 completed). Ticking it again brought the row back as it was (14 points, 1 completed, 7.1%).
  - A record with only ROYCUT 1 ticked and its 7 points Completed was finished. Ticking ROYCUT 2 again made it unfinished, with the 7 Completed rows untouched. Its Check Sheet on screen and in Excel showed ROYCUT 1 only; the PDF downloaded.
  - Refused: no section ticked (400), a section not on the sheet (400), a record with nothing saved (404).
  - **As an operator** (`ROBO_LOCAL_ROLE=ROBO`): the saved record reopened with its own ticks. Ticking ROYMIX saved (200), and Total Points went from 14 to 21.
  - No server errors. The only console errors were the three refusals made on purpose.
- Not tried on a real tablet.
