# CR-010: Attendance — leave in Daily Attendance, and part-day leave (16 Dec 2026)

**Status:** implemented and verified (details below). Shared with Chromia ERP: the same change is the Chromia round of 16 Dec 2026, change 1 (`docs/chromia-round-16-12-2026.md` in that repo).
**Database change:** none. `attendance_leave` already holds the type and hours.
**Builds on:** the Attendance register (Leave Taken, leave types, shifts, night shifts).

## What was asked

1. **Leave shows in Daily Attendance.** A leave recorded in Leave Taken by the In-Charge shows on that operator's line for its date, with its type (e.g. Uninformed Leave) in its own colour, instead of "-".
   - Added, edited and removed leave is reflected automatically, and so is historical leave.
   - It shows the same way in Robo ERP and Chromia ERP.
2. **Leave for part of a day** (e.g. 06:00–10:00). Daily Attendance shows it with its interval.
   - The operator marks in after it ends (10:15) and marks out later, from the tablet login.
   - An entry inside the interval is refused; an entry after it is allowed.
   - Working hours stay accurate and separate from leave.
3. **One shared module**, with the same rules in both ERPs.
   - The In-Charge enters and edits both kinds of leave.
   - Shift timings, overnight and multiple shifts, working hours and permissions are kept.
   - The screens stay professional and tablet-friendly.

## What was built

| Situation | Daily Attendance | Entry |
|---|---|---|
| Full-day leave | The operator's line is the leave: type in its colour, "Full day", "No attendance on this date." | None on that date (tablet or In-Charge) until the leave is changed or removed. Last night's shift into the morning is unaffected. |
| Part-day leave, e.g. 06:00–10:00 | A leave line ("Informed Leave 06:00 – 10:00 · 4h of leave · not counted in working hours · Mark in from 10:00"), in time order among the shifts | No In inside it ("It can be 10:00 or later"). An earlier shift must be out by 10:00. In from 10:00 on, under the usual tablet rules. |
| No leave | As before | As before |

- **Colours:** Informed green, Uninformed red, the existing pair. A leave from before types existed reads "Leave" in grey.
- **What the tablet sees:** the type, hours and time away. Reason and remarks stay in Leave Taken, which the tablet still does not see.
- **Working hours:** In to Out only, unchanged. Downloads are unchanged.
- **Leave Taken:** a **Full day / Part day** choice. Part day needs both From and To and shows the length.
  - A leave cannot be recorded over attendance already entered, or over another leave of the same operator.
  - An edit is checked only for what it changes.
- **Previous-day hold:** only a full-day leave clears it now. A shift worked after a part-day leave has to be finished like any other.
- **Old leave records** show on their dates, including for an operator since taken off the roster.
- After a Leave Taken change, Daily Attendance is read again at once. Another open screen shows the change at its next read.
- **Two fixes brought across so the shared files are identical in both repos:**
  - Robo gains Chromia's "one save at a time" lock (a quick double tap no longer sends a save twice).
  - Chromia gains Robo's 17 Nov fix.

## Files

**Changed** (shared, and identical to Chromia ERP's copies apart from line endings):
- `src/lib/attendance/attendance.ts`: the leave rules: `leaveWindow`, `isFullDayLeave`, `leaveMinutes`, `leaveTimeError`, `leaveName`, `leaveHue`, `shiftLeaveClash`, `leaveConflictError`.
- `src/lib/attendance/server.ts`:
  - the register reads the date's leave;
  - every attendance save is checked against it;
  - leave saves are checked against attendance;
  - the hold counts full-day leave only.
- `src/components/attendance/AttendanceClient.tsx`:
  - the leave lines;
  - the in-screen leave check;
  - the re-read after a Leave Taken change;
  - the Full day / Part day choice;
  - the one-save-at-a-time lock.

**New:** `tests/attendanceLeave.test.ts` (22 tests, the same file in both repos).

## Verification

- `tsc --noEmit` clean. **`npm test`: 797 / 797** (775 before, plus 22 new). `npm run build` was not run.
- **Chromia ERP,** on the same shared code:
  - Vitest 779;
  - node tests 104;
  - its attendance check 78 / 78 (38 new: full day, part day, In after the leave, edit / remove, a leave between two shifts, overnight both ways, old records) on its test database;
  - workflows 228 steps;
  - audit 152.
- **In the browser:**
  - Set-up: a throwaway database `robo_erp_cr010_test` (migrations 0001–0005, the roster seeded), port 3004, tablet size. It was dropped afterwards; your `robo_erp` was not touched.
  - Leave recorded: Jagadeesh Uninformed full day, Rajesh Informed 06:00–09:00, Saravanan .L Informed 06:00–16:00.
  - **As admin:** Daily Attendance showed the red full-day line, and the two green leave lines with "3h / 10h of leave", each followed by the line to Enter.
  - **As the ROBO tablet** (`ROBO_LOCAL_ROLE=ROBO`):
    - only Daily Attendance is drawn, on today;
    - Jagadeesh has no Enter;
    - Saravanan's Enter at 13:58 is refused under the In-Time ("It can be 16:00 or later") with Save disabled;
    - Rajesh marked in at 13:58 on Robo Line, and "Mark out now" was offered.
