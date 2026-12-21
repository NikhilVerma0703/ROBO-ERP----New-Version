# CR-016: Daily Activities table, Line, + Add Operator, and S.No. in Attendance (19 Dec 2026)

**Status:** implemented and verified (details below). Shared with Chromia ERP: the same work is the Chromia round of 19 Dec 2026, changes 2 and 3 (`docs/chromia-round-19-12-2026.md` in that repo).
**Database change:** none.
**Builds on:** CR-015 (Daily Activities), and Attendance's operator list and rights.

## What was asked

1. **A professional table for Daily Activities:** vertical and horizontal lines, a slightly darker header, alternate row shades, aligned and distinct Edit buttons, a wide Today's Activities column, and sideways scrolling on a tablet rather than squeezed columns. The Downloads results table to follow the same design. UI only.
2. **The 3rd column is "Line"**, not "ERP".
3. **The current 12 operators:** Jagadeesh V, Rajesh, Saravanan .L, Kiran, Praveen Kumar S., Venkatraj K, Ukumar.M, Aaquib Arafat, Sebul, Mani Bharathi, Piku Mandal, Sabi.
4. **+ Add Operator** at the top of the Daily Activities table, for the Incharge and above, just like Attendance. An operator added in Attendance shows here too.
5. **S.No. in Attendance:** (1) Jagadeesh V, (2) Rajesh…

## What was built

- **One table at every width.** The eight columns keep their widths; a screen too narrow for them scrolls the table sideways.
  - On a tablet on its side, S.No. and the name stay in place at the left and Action at the right. On an upright one, only the name does.
  - At 1280 wide and up the whole table fits. The entry under a row does not scroll with the table.
- **The Downloads results table** is the one under Attendance → Downloads → Show results. Its columns, rows, figures and Excel are the same. The ERP's own Downloads section keeps its look.
- **Line** shows Robo, Chromia, or Robo + Chromia, as before.
- **+ Add Operator** opens the same panel in both sections (add, Rename, Remove, Restore) and goes through Attendance's own API: one list, one set of rules, one audit trail.

  | Login | Daily Activities | Attendance |
  |---|---|---|
  | Plant In-Charge and above | + Add Operator | + Add Operator |
  | The line's tablet | No button; the API refuses it | No button; the API refuses it |

- **A new operator is last in the list**, at once on the page they were added from, and on the other page and the other ERP at their next read.
- **S.No. counts operators, not lines.** The number stands on the operator's first line; a second shift, a leave, or last night's shift under it takes none. The Attendance download keeps the columns it had, with no S.No.
- **The operators:** this repo's list already had the current 12, so nothing was changed in `robo_erp`. Chromia's list was the older one, and now matches.

## Files

**New, shared** (identical to Chromia ERP's copies apart from line endings):
- `src/components/RegisterTable.tsx`: the look of both tables, in one place.
- `src/components/attendance/OperatorManager.tsx`: the operator panel, moved out of Attendance's screen unchanged so that both pages draw it.

**Changed, shared:**
- `src/components/daily-activities/DailyActivitiesClient.tsx`, `src/lib/daily-activities/activities.ts`, `server.ts`
- `src/components/attendance/AttendanceClient.tsx`: S.No. on the register, and the Downloads results
- `tests/dailyActivities.test.ts`, `attendanceLeave.test.ts`, `attendanceRoster.test.ts` (now shared with Chromia)

**Changed, Robo's own:** `src/app/robo/daily-activities/page.tsx` reads the login's rights from the session, as Attendance's page does.

## Verification

- `tsc --noEmit` clean, and the production build passes. **`npm test`: 882 / 882** (879 before, plus 3 new).
- **Chromia ERP,** on the same shared code: 43 checks of the Daily Activities API and 78 of Attendance's on its test database, and its own suites (see its notes).
- **In the browser,** on a throwaway database (`robo_erp` was not used):
  - as the Incharge: an operator added in Daily Activities was number 13 in Attendance, and was removed again from there;
  - as the ROBO tablet: no + Add Operator on either page;
  - 1366 × 900, 1024 × 768 and 768 × 1024: no cell cut off, no sideways scrolling of the page, and every field of the entry on screen however far the table is scrolled.
