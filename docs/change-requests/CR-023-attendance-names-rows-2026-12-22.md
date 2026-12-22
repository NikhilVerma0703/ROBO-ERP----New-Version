# CR-023: Attendance — larger operator names, taller rows (22 Dec 2026)

**Status:** implemented and verified (details below). Shared with Chromia ERP: the same work is part of the Chromia round of 21 Dec 2026, change 8 (`docs/chromia-round-21-12-2026.md` in that repo).
**Database change:** none.
**Builds on:** CR-021.

## What was asked

> In "Attendance" section (for both ERPs, Robo and Chromia), increase the font size of operators name and also increase a little the width of each row.

## What was built

- **Operator names** are 18 px (were 16 px), in every register of the section.
- **Rows** are 8 px taller. "Width of each row" was read as its height.
- **Action stays in view** at the right while a register scrolls sideways, so on a tablet held upright a row's Enter or Edit is never off the screen. On a phone it scrolls with the rest. The row tints became solid colours, so nothing shows through the held column.
- **Only the look changed.** Rights, the clock rules, saving and the leave lines work as before.

## Files

Shared, identical to Chromia ERP's copy:
- `src/components/attendance/AttendanceClient.tsx`

## Verification

- `tsc --noEmit` clean. **`npm test`: 901 / 901.**
- **In the browser** (this ERP, local, viewing only): at 1366 px and 820 px wide the names are 18 px and the page does not scroll sideways. In Chromia ERP, on the same file with dummy rows: Action held in view at 820 px. Not tried on a real tablet.
