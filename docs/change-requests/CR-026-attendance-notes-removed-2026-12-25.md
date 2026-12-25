# CR-026: Attendance — the three notes taken off (25 Dec 2026)

**Status:** implemented and verified (details below). Shared with Chromia ERP: the same work is that repo's change 11 of the round of 21 Dec 2026 (`docs/chromia-round-21-12-2026.md`).
**Database change:** none.
**Builds on:** CR-021, CR-023.

## What was asked

> Remove these lines from the Attendance section/page: "One line per operator per shift. An operator on both lines in a shift has one In and one Out; one called back later the same day gets another shift. Leave recorded by the Plant In-Charge shows on the operator's line in its own colour; after leave for part of the day, mark in once it has ended. You are putting today right, so both times are typed. Neither may be later than now." and "The leave an operator took, and whether they told anyone first. Shared with the other line's register." and "Filter the register, read it here, then take the same rows as a spreadsheet." … the codebases should also change from both (Robo and Chromia).

## What was built

- **The three pale blue notes are gone**, each with its "i", one from each register:
  - **Daily Attendance.** The note beside the Date box. Its last sentence changed with who was looking and at which day, so all three versions went with the box: the Plant In-Charge's for today (the one quoted), the line tablet's ("Mark in as you arrive: an In-Time may be up to 10 minutes old, and the Out-Time is stamped with the clock.") and an earlier day's ("This is an earlier day, so its times are filled in rather than marked…"). The Date box and + Add Operator now sit straight under the title.
  - **Leave Taken.** Its form now starts under the title.
  - **Downloads.** Its filters now start under the title.
- **Words only.** The rules the notes described still hold, because the server and the page enforce them, not the notes: one line per operator per shift, the 10-minute In-Time window and the stamped Out-Time on the tablet, no time later than now, the leave lines and their colour. Saving, rights and every register work as before.
- The page's own subtitle under "Attendance" ("One register for both lines…") was not one of the three and stays.
- The note's box (`InfoNote`) and its "i" icon were used by nothing else, so they are removed too.

## Files

Shared, identical to Chromia ERP's copy:
- `src/components/attendance/AttendanceClient.tsx`

## Verification

- `tsc --noEmit` clean. **`npm test`: 917 / 917** (run together with CR-025, committed just before). `next build` passes.
- **Chromia ERP**, same file: `tsc --noEmit` clean; Vitest 789 / 789; node tests 149 / 149.
- **In the browser** (this ERP, local, on a throwaway copy of the database, In-Charge view, 1206 px wide): none of the three notes is on the page, no pale blue box is left, and the three registers read cleanly with their usual spacing. Chromia's page was not opened: it draws the same file. The line tablet's view was not opened either.

## Main ERP notes

- Pacific ERP's `AttendanceClient.tsx` is the same as this ERP's before the change, so the file is copied as it is. No test there pins the notes.
