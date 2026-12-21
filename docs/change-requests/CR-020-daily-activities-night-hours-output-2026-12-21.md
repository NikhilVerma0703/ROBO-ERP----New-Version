# CR-020: Daily Activities — every operator, last night's hours after midnight, and Output / Productivity (21 Dec 2026)

**Status:** implemented and verified (details below). Shared with Chromia ERP: the same work is the Chromia round of 21 Dec 2026, changes 3 and 4 (`docs/chromia-round-21-12-2026.md` in that repo).
**Database change:** none.
**Builds on:** CR-019.

## What was asked

1. A shift In 16:00 on 20 December and Out 07:00 on 21 December: its whole activities show on 20 December, but the operator should be able to enter the 7 hours of 21 December.
   - Asked before building, and answered by the owner: the tablet enters them **in a block under the table**, and may change **only the hours after midnight**.
2. Show all the operators in the Daily Activities table.
3. Rename the column "Remarks / Notes" to "output/Productivity".

## What was built

- **Every operator on the roster** is in the table again, in Attendance's order, each with only the shifts whose In-Time is on the date. "Not marked in yet" and "On leave all day" show as before CR-019.
- **"Night shifts from dd/mm/yyyy"**, a block under the table, lists the shifts begun the day before that ran past midnight (marked out that morning, or still running). A shift that ended before midnight is not listed. The record stays on the date the shift began, and that date's page and Downloads show the whole shift.
- **The line tablet, after midnight, enters only the time after midnight.** The screen and the API use the same check (`afterMidnightProblem`):
  - activities that ended by 24:00 stay as entered, and cannot be changed or taken off;
  - the activity running at midnight keeps its Time From;
  - anything added ends after midnight;
  - in the entry form the locked activities are greyed, "Ended by midnight".
- The In-Charge and above see the same block and may change anything in it.
- **Output / Productivity** replaces Remarks / Notes in the table, the entry form, Downloads and its Excel column, and the sentences that named it. It is the same field: what was entered shows under the new name.

## Files

All shared, identical to Chromia ERP's copies apart from line endings:
- `src/lib/daily-activities/activities.ts`
- `src/lib/daily-activities/server.ts`
- `src/lib/daily-activities/downloads.ts`
- `src/components/daily-activities/DailyActivitiesClient.tsx`
- `src/components/daily-activities/ActivityDownloads.tsx`
- `tests/dailyActivities.test.ts`
- `scripts/workflow/daily-activities-check.ts`

## Verification

- `tsc --noEmit` clean. **`npm test`: 891 / 891** (889 before, plus 2 new).
- **`npm run test:activities`: 83 / 83 in this ERP**, on a throwaway `robo_erp_cr020_test` built from this ERP's own migrations (dropped afterwards). Among them:
  - the roster in Attendance's order;
  - a night shift listed apart while running and after its Out;
  - the tablet entering the hours after midnight, and refused changes to what ended by midnight;
  - the In-Charge changing the evening;
  - the late-evening shift not listed.
- **Chromia ERP,** on the same shared code: 83 / 83 on its test database, and `tests/dailyActivities.test.ts` 31 / 31.
- **In the browser (Chromia, local, In-Charge):** 12 operators in the table, the night block under it, and the column headed Output / Productivity.
