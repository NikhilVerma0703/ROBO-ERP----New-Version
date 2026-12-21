# CR-019: Daily Activities — operators by the date of their In-Time, and the table in neutral greys (21 Dec 2026)

**Status:** implemented and verified (details below). Shared with Chromia ERP: the same work is the Chromia round of 21 Dec 2026, changes 1 and 2 (`docs/chromia-round-21-12-2026.md` in that repo).
**Database change:** none.
**Builds on:** CR-015 to CR-018 (Daily Activities).

## What was asked

1. **Show operators by today's In-Time.** Today's Daily Activities lists only the operators whose Attendance In-Time was recorded today, on IST. An operator whose In-Time was yesterday or earlier is not shown, even if the Out-Time was today.
   - The owner's example: Saravanan .L, In 14:15 on 20/12/2026 and Out 06:03 on 21/12/2026, must not appear on 21/12. His record stays with 20/12/2026.
   - The same for every operator and every date, in both ERPs. The In-Time date decides, never the Out-Time.
   - Overnight calculations, Attendance and everything else stay as they were.
   - Asked before building: should operators with no In-Time that day still be listed? The owner chose **only the operators marked in that day**.
2. **The table's look.** The dark blue/cyan looked unprofessional. The rows should be wider, and the operators' names larger.

## What was built

- **A date's page has the shifts whose In-Time is on that date, and no others.** A shift that began the day before stays on that date's page, however late its Out-Time.
  - CR-017's carry-overs are gone: last night's shift ("Night shift from …") and yesterday evening's late one ("Evening shift of …", `LATE_EVENING`).
- **Only the operators marked in on the date are listed,** in the roster's own order. Operators not yet marked in, and those on leave all day, are not listed. Each appears as soon as their In-Time is entered in Attendance. The S.No. counts the rows shown. An empty page says "Nobody is marked in today yet."
- One exception: an operator whose In-Time was later taken back stays listed while activities or remarks entered on it are still on record, so they can be taken off.
- **The line tablet** saves today's records only. A save to yesterday's record is refused (`TODAY_ONLY`), because yesterday's shifts are no longer on its page. A night shift's activities are entered on its own date: by the tablet before midnight, or afterwards by the In-Charge and above, who can open any earlier date (unchanged).
- **The look** (`components/RegisterTable.tsx`, shared with Attendance's and Daily Activities' Downloads results):
  - neutral slate greys: a light grey header, white and near-white rows, a grey row under the pointer, a quiet grid, a white frame with a light shadow;
  - taller rows; operator names at 16 px, In-Time and Out-Time at 15 px; wider fixed columns. The table still fits a laptop screen with the sidebar open;
  - Edit is a white button with a grey border, and + Add Activity has a dashed grey border; the times, step numbers and the open entry are in the same greys.
- Unchanged: the overnight timeline, Attendance, the records and their dates, the rights, Downloads, and the ERP's primary buttons.

## Files

All shared, identical to Chromia ERP's copies apart from line endings:
- `src/lib/daily-activities/activities.ts`: `shiftsOnPage` by date only, `isOnPage`; `LATE_EVENING` removed.
- `src/lib/daily-activities/server.ts`: reads only the date's attendance, and lists by `isOnPage`.
- `src/components/daily-activities/DailyActivitiesClient.tsx`: the carried-over labels removed, the empty-page sentence, the look.
- `src/components/RegisterTable.tsx`: the greys, and `roomyCell`.
- `tests/dailyActivities.test.ts` and `scripts/workflow/daily-activities-check.ts`: the carry-over cases replaced with the new rule's.

## Verification

- `tsc --noEmit` clean. **`npm test`: 889 / 889.**
- **`npm run test:activities`: 72 / 72 in this ERP**, on a throwaway `robo_erp_cr019_test` built from this ERP's own migrations (dropped afterwards). Among them:
  - nobody listed before they are marked in;
  - a night shift begun at 22:00 on its own date, and gone from the next day's page after midnight and after its Out-Time;
  - the tablet refused it the next morning, and the In-Charge entering it on its date;
  - a late-evening shift entered before midnight;
  - a new operator listed once marked in;
  - the page matching Attendance's marked-in operators, in order.
- **Chromia ERP,** on the same shared code: 72 / 72 on its test database, and `tests/dailyActivities.test.ts` 29 / 29.
- **In the browser (Chromia, local):** today's page lists only the operator marked in today. An earlier date opened by the In-Charge shows that date's operators, or the empty-page sentence. The table fits a 1257 px window with the sidebar.
