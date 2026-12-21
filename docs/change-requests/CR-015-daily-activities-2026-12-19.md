# CR-015: Daily Activities, shared with Chromia ERP (19 Dec 2026)

**Status:** implemented and verified (details below). Shared with Chromia ERP: the same change is the Chromia round of 19 Dec 2026, change 1 (`docs/chromia-round-19-12-2026.md` in that repo).
**Database change:** migration `0008_daily_activities`, two new tables. Nothing existing is altered.
**Builds on:** the Attendance register, which it reads and does not change.
**Since then:** CR-016 redesigned the table, renamed the ERP column to Line, and added + Add Operator.

## What was asked

1. **A new section, Daily Activities**, shared by both ERPs exactly as Attendance is: an entry or update in either shows in the other.
   - The same 12 operators, names and sequence as Attendance.
   - The operator's side only. Incharge and higher-level features come separately.
2. **Columns:** S.No., Operator Name, ERP, In-Time, Out-Time, Today's Activities, Remarks / Notes, Action.
   - ERP, In-Time and Out-Time come from Attendance and cannot be entered here.
3. **Activities divide the shift** into its main parts, not hour by hour.
   - The first starts at the In-Time, each later one is suggested from the previous end, and the last ends at the Out-Time.
   - They may be entered later in the day. The current time is never used as an end.
   - Invalid, overlapping or out-of-shift times are refused.
4. **Edit** changes earlier activities, times and remarks under the same rules.

## What was built

| Situation | The operator's row | Entry |
|---|---|---|
| Marked in, no Out-Time yet | Attendance's ERP and In-Time; Out-Time "-" | + Add Activity. The last activity may be left open ("till Out-Time") and takes the Out-Time once it is marked. |
| In and Out marked | Both times | The first starts at the In-Time and the last ends at the Out-Time by themselves; only the times between are typed. |
| Not marked in, or on leave all day | "Not marked in yet" / "On leave all day" | None |
| Night shift | On the date it started, on the page until the end of the day it ended | As usual; times after midnight say so |
| Two shifts in a day | Both in the one row | Each shift has its own activities; remarks are one per date |

- **Today only, for everybody.** There is no date picker and no past-day view yet. (Since CR-018 the Plant In-Charge and above may pick an earlier date; the tablet still has today only.)
- **Attendance is read, never copied.** A correction in Attendance carries through. A saved time that no longer fits stays, with a note asking for Edit.
- **Breaks** can be left out: a later Time From may be moved on. Part of the shift with nothing entered is a reminder, not a refusal.
- **Two people at once:** a screen opened before somebody else's save is refused and offers the latest.
- **Times are on the 24-hour clock**, shown and typed as in Attendance: 12:00, 13:00, 22:00, 00:00 (owner, later the same day: "Remove the AM & PM option"). Typing is digits only, and a time is taken as typed: 0200 is 02:00, never 14:00.
- The page reads again every 20 seconds while it is on screen.
- **Limits:** 300 characters for a description, 1000 for remarks, 20 activities in a shift.

## Files

**New, shared** (identical to Chromia ERP's copies apart from line endings):
- `src/lib/daily-activities/activities.ts`: the rules, with no database and no clock.
- `src/lib/daily-activities/server.ts`: the one API handler.
- `src/components/daily-activities/DailyActivitiesClient.tsx`: the table and the entry.
- `tests/dailyActivities.test.ts`: 21 tests.

**New, Robo's own:** `src/app/robo/daily-activities/page.tsx`, `src/app/api/robo/daily-activities/[...path]/route.ts` (behind `roboGate`), `prisma/migrations/0008_daily_activities`.

**Changed:**
- `prisma/schema.prisma`: the two models.
- `src/lib/navModel.ts`: the section, directly after Attendance.
- `tests/attendance.test.ts`, `cr011Cleaning.test.ts`, `cr013MastersAndDesignFilters.test.ts`, `plantAccess.test.ts`: the sidebar lists they pin gain the new row.

## Verification

- `tsc --noEmit` clean. **`npm test`: 879 / 879** (858 before, plus 21 new). `npm run build` was not run.
- **Migrations** 0001–0008 applied cleanly to an empty database. 0008 is applied to the local `robo_erp`, after a backup (`robo_erp-before-0008-2026-12-19.dump`, in the Chromia folder's `db-backups`).
- **Chromia ERP,** on the same shared code: 39 checks of the API on its test database, and its own suites (see its notes).
- **In the browser,** both ERPs at once on a throwaway database holding both ERPs' tables (dropped afterwards; `robo_erp` was not used), as the ROBO tablet here:
  - entered in Robo, it showed in the Chromia page already open, without a reload;
  - edited in both at once, the second save was refused and nothing was overwritten;
  - the Out-Time marked in Attendance became the last activity's end;
  - a night shift 22:00 – 06:12, divided at 02:30;
  - desktop, 1024 × 768, 768 × 1024 and phone widths.
- The change to 24-hour times came after that. It was checked in the browser on Chromia's copy of the same screen file, and here by `npm test`.
