# CR-017: Daily Activities checked again against its specification (19 Dec 2026)

**Status:** implemented and verified (details below). Shared with Chromia ERP: the same work is the Chromia round of 19 Dec 2026, change 4 (`docs/chromia-round-19-12-2026.md` in that repo).
**Database change:** none.
**Builds on:** CR-015 (Daily Activities) and CR-016 (its table, Line, + Add Operator).

## What was asked

The specification of CR-015 was given a second time, word for word. The section already existed, so it was not built again: every point was checked against the finished section, and what did not hold was corrected.

What the owner decided after that specification stands: 24-hour times, the column headed Line, the current 12 operators, + Add Operator, and the ruled table.

## What was corrected

**Times**
- **Before the Out-Time is marked, a time earlier than the In-Time is refused.** It used to be taken as the next day's, so 05:30 on a shift from 06:15, or 02:00 typed for 14:00, was saved. The message names the time to type instead ("type 14:00").
  - A night shift still running takes 02:00 once it is past midnight.
- **A slip in a Time To costs no break.** A typed Time From that gave way to the slip comes back when the slip is put right.
- **Tapping a time twice** selects all of it again. Before, the new digits mixed with the old.

**Nothing typed is lost**
- Going to another section, for instance to mark the Out-Time in Attendance, and coming back finds the entry still open.
- In Chromia ERP, a sideways swipe on the table no longer turns the page while an entry is open.
- No connection, or an ended login, says so in plain words and keeps the entry open. Before, it read "Failed to fetch".
- A save sent again because its answer was lost is recognised, not refused as somebody else's change.
- The second tap of a double tap on Save no longer opens the entry again.
- An entry that has to close (its shift has left the page) says so.

**The table**
- **On a tablet held sideways every activity's times can be read without scrolling.** They stand under the description, where they used to be behind the Action column.
- **Edit is on every row that is marked in**, so a remark can be written with no activity entered.
- After the In-Time is taken back in Attendance, what was entered can still be removed. Nothing more can be added.
- The S.No. agrees with Attendance also on the day an operator on leave is taken off the list.
- "Saved for …" shows at the top of the screen, however far the page is scrolled, and the saved row is brought into view.
- Each button and time box is named for a screen reader, with its operator.

## Asked afterwards

- **A shift that ended late in the evening is entered the next day.** A shift that ended at 20:00 or later stays on the next day's page too, all day, as one that ended after midnight does (owner: "Yes, next morning too"). Its row reads "Evening shift of <date>". "Late" is from 20:00, so a day shift ending at 18:54 does not stay.

## Files

**Changed, shared** (identical to Chromia ERP's copies apart from line endings):
- `src/lib/daily-activities/activities.ts`, `server.ts`
- `src/components/daily-activities/DailyActivitiesClient.tsx`
- `src/components/attendance/OperatorManager.tsx`: a name for the Rename box
- `src/components/Toast.tsx`: drawn on the body. Attendance and Cleaning use it too and look the same.
- `tests/dailyActivities.test.ts`

## Verification

- `tsc --noEmit` clean, and the production build passes. **`npm test`: 885 / 885** (882 before, plus 3 new).
- **Chromia ERP,** on the same shared code: 48 checks of the Daily Activities API and 78 of Attendance's on its test database, and its own suites (see its notes).
- **In the browser, both ERPs at once** on one throwaway database (`robo_erp` was not used):
  - the owner's example, entered in Chromia ERP, showed in Robo ERP's open page without a reload, and an edit in Robo ERP showed in Chromia ERP;
  - every correction above was tried in the way it had failed;
  - ten screen sizes: the times are in view from 1024 wide up. On an upright tablet or a phone the table is scrolled sideways to reach them.
