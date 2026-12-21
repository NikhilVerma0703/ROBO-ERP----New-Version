# CR-021: Attendance — the look of the owner's picture (21 Dec 2026)

**Status:** implemented and verified (details below). Shared with Chromia ERP: the same work is the Chromia round of 21 Dec 2026, change 5 (`docs/chromia-round-21-12-2026.md` in that repo).
**Database change:** none.
**Builds on:** CR-020.

## What was asked

Change the UI/UX of the Attendance section to look like an attached picture, in both Robo and Chromia ERP. The picture showed Daily Attendance:
- a calendar icon beside the title;
- the explanation in a pale blue box with an "i";
- a Date box with its own calendar icon and a ▾, beside a navy **+ Add Operator**;
- a table with a navy head in white capitals, ruled cells, rows banded white and pale blue, and operator names in bold;
- an outlined **Enter** or a navy **Edit** with a pencil in the Action column.

## What was built

- **Daily Attendance** as in the picture, with its colours measured from it:
  - icon heading, and the explanation in the blue note box;
  - the Date in a box that opens the calendar wherever it is pressed (the line tablet's box shows today, as before);
  - the navy + Add Operator button;
  - the navy head, ruled cells, one band colour per operator, names in bold, rows about 46 px tall;
  - Enter outlined in blue and Edit navy with a pencil, one width, centred. Save and Mark out now are navy, Cancel and + Another shift plain.
- **Leave Taken and Downloads** in the same look, so the page reads as one: icon headings, blue notes, navy table heads, banded rows, navy main buttons, Edit navy with a pencil and Remove outlined in red.
- **Only the look changed.** Rights, the clock rules, saving, the night shift's line and the leave lines work as before. Daily Activities keeps its grey table.

## Files

Both shared, identical to Chromia ERP's copies apart from line endings:
- `src/components/attendance/AttendanceClient.tsx`
- `tests/attendanceRoster.test.ts`: the + Add Operator check accepts the button's new style.

## Verification

- `tsc --noEmit` clean. **`npm test`: 891 / 891.**
- **Chromia ERP,** on the same files: node tests 149 / 149, its save tests 27 / 27, `tsc --noEmit` clean.
- **In the browser (both ERPs, local, In-Charge, 1368 px wide):** every part as above; an open row shows its time boxes with Cancel and a navy Save; the Date box opens the calendar; no errors in the console or the server log.
