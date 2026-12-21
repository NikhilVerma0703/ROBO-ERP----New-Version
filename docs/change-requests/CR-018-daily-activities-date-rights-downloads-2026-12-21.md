# CR-018: Daily Activities — a Date field, earlier dates for the In-Charge, and Downloads (21 Dec 2026)

**Status:** implemented and verified (details below). Shared with Chromia ERP: the same work is the Chromia round of 19 Dec 2026, change 5 (`docs/chromia-round-19-12-2026.md` in that repo).
**Database change:** none.
**Builds on:** CR-015, CR-016 and CR-017 (Daily Activities), and Attendance's rights.

## What was asked

1. **A Date field**, with Attendance's date handling. For operators it is today on Indian Standard Time, filled in by itself. They cannot reach an earlier date, and add and edit on today only.
2. **Earlier dates by role.** Operators: today only, no changing earlier records. Incharges and above: pick earlier dates, and see and edit any operator's activities, earlier records included.
3. **Verify it with the Robo and Chromia operator and Incharge accounts**, and that the shared data stays in step.
4. **A Downloads subsection** at the bottom, for Incharges and above only:
   - Operator Name;
   - Period: Today, Yesterday, Any Single Date, Last Week, Last Month, Custom Date Range, All Records;
   - Show Results;
   - Download Excel.
5. **Enforced in the screen and the API**, on IST dates, with real records, nothing else changed.

The table redesign of CR-016 was pasted again in the same message. It was already in place; the new Downloads table uses the same look.

## What was built

- **The same rights as Attendance** (`rights.anyDate`, `rights.downloads` in `lib/plantAccess.ts`): the Plant In-Charge, the Robo and Chromia In-Charge, Gibin's Chromia job and admins have them; the two line tablets do not.

  | Login | Date | Earlier records | Downloads |
  |---|---|---|---|
  | Line tablet (ROBO, CHROMIA) | Today's date on IST, not a field | Refused by the API (`ONLY_TODAY`) | Not drawn; refused by the API (`NOT_YOURS`) |
  | In-Charge and above | A picker up to today, and "Back to today" | Opened and corrected under the same rules | Drawn at the bottom of the page |

- **The tablet's today** still has last night's shift and yesterday evening's late one, on the date each started, so the operator can fill in a shift that ended after they left. Nothing else from an earlier date.
- **A date still to come** is refused to everybody.
- **Downloads:**
  - one row per activity, with its shift's Line, In-Time and Out-Time and the times as the page shows them;
  - on screen a record's date, operator and remarks stand once beside its activities;
  - in the Excel every row is complete, so it sorts and filters;
  - Last Week is the last 7 days and Last Month the last 30, today included, as Attendance counts Last week.

## Testing with the accounts

The four accounts are on the live main ERP. This copy has no sign-in page; it runs as the login a setting names. Their roles were used instead: `ROBO_LOCAL_ROLE=ROBO` (Robo Operator) and `ROBO_LOCAL_ROLE=ROBO_INCHARGE` (Robo Incharge), with Chromia ERP as the Chromia Operator and Gibin's Chromia job. The passwords were not used.

## Files

**The whole section is in both ERPs.** The owner asked on 21 Dec 2026 that every file of Daily Activities be in both, as the two are one section. Each ERP keeps only its own door onto it: the page and the API route (`/robo/…` here, `/chromia/…` there, behind each module's own gate), its sidebar row, and its migration (`0008_daily_activities` here, `0018_daily_activities` there; the same tables and the same SQL). Everything else is the same file in both.

**New, shared** (identical to Chromia ERP's copies apart from line endings):
- `scripts/workflow/daily-activities-check.ts`: the API check that Chromia ERP had alone, now in both (`npm run test:activities`). It reads the audit trail from whichever table the ERP keeps (`action_log` here, `chromia_audit_log` there).
- `scripts/workflow/attendance-stub.cjs`, `attendance-user-stub.cjs`, `stub-next.cjs`, `next-cache-stub.cjs`: let the check act as each login, outside a Next request.
- `src/lib/daily-activities/downloads.ts`: the periods, their dates, and the records as the table and the sheet show them.
- `src/components/daily-activities/ActivityDownloads.tsx`: the subsection.

**Changed, shared:**
- `src/lib/daily-activities/server.ts`: rights, `day?date=`, `records`, `export`.
- `src/components/daily-activities/DailyActivitiesClient.tsx`: the picker and Downloads.
- `src/lib/daily-activities/activities.ts`: the late-evening shift (CR-017's closing question).
- `tests/dailyActivities.test.ts`

## Verification

- `tsc --noEmit` clean, and the production build passes. **`npm test`: 889 / 889** (885 before, plus 4 new).
- **`npm run test:activities`: 68 / 68 in this ERP**, on a throwaway `robo_erp_cr018_test` built from this ERP's own migrations (dropped afterwards; the check left no rows behind).
- **Chromia ERP,** on the same shared code: 68 checks of the Daily Activities API (each role, each period at ten past and five to midnight IST, the spreadsheet against the table) and 78 of Attendance's on its test database, and its own suites.
- **In the browser, both ERPs at once** on one throwaway database (`robo_erp` was not used), in two pairings:
  - **Robo tablet with the Chromia In-Charge:** the tablet had no picker, no Downloads and no + Add Operator, and was refused yesterday's page, the records, the spreadsheet and a save on yesterday. It entered yesterday evening's late shift on its own date. Each side's entries showed on the other without a reload.
  - **Robo In-Charge with the Chromia tablet:** a record from three days back was corrected, and a date still to come refused. All Records gave 8 rows on screen and 8 in the Excel.
