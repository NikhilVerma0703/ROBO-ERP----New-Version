# CR-014: Cleaning report, remarks downloads (19 Dec 2026)

**Status:** implemented and verified (details below).
**Database change:** none.

## What was asked

In Downloads → CLEANING CHECK SHEET - AFTER PRODUCTION, the cards **Remarks for Maintenance** and **Remarks for Production** open their remarks. Inside each of these two views, add **Download Excel** and **Download PDF** for that kind of remark only. The complete report, its downloads and the KPI figures stay as they are.

## What was built

Both views have the two buttons above their records. With no remark of that kind, the buttons are greyed out and the view says so.

| File | Title |
|---|---|
| `Cleaning-Maintenance-Remarks_<date>_<design>.xlsx` / `.pdf` | MAINTENANCE REMARKS - CLEANING AFTER PRODUCTION |
| `Cleaning-Production-Remarks_<date>_<design>.xlsx` / `.pdf` | PRODUCTION REMARKS - CLEANING AFTER PRODUCTION |

Under the title stand the Date and the Production / Design Name, then one row per remark: S.No., Date, Production / Design Name, Robo / Section Name, Cleaning / Inspection Point, Operator Name, Shift, Date & Time, and the remark.

- **The rows are the ones the card counts.** A corrected remark appears as it stands now. A cleared one does not appear.
- **Date** is the date of the record. **Shift** and **Date & Time** are those of the remark, as the view shows them.
- **Operator Name.** A remark is saved without operators of its own, so the file names the operators who were on the point when the remark was written. For a remark written before any status, it names the first ones after it, and "-" when no operator was ever recorded on the point.
- **Long lists.** The headings stay in sight in Excel, and are repeated on every printed page and every PDF page.
- **Signs and scripts.** The Excel file keeps every remark as typed. The PDF's font holds Western letters only, as in the complete report: ₹ becomes "Rs.".

Only the Robo Incharge and above can download them, like the complete report, and the server checks this. The Cleaning page uses the same cards and has no download buttons there.

## Files

**New**
- `src/lib/robo/cleaningRemarks.ts` (which rows and columns), `cleaningRemarksExcel.ts`, `cleaningRemarksPdf.ts`
- `src/components/robo/cleaning/reportFiles.tsx` (saving a file, and the two buttons)
- `tests/cr014CleaningRemarks.test.ts`

**Changed**
- `src/app/api/robo/exports/cleaning/route.ts`: the optional `remarks=maintenance|production`
- `src/components/robo/cleaning/CleaningKpis.tsx`, `CleaningReport.tsx`
- `src/lib/robo/cleaningExcel.ts`, `cleaningPdf.ts`, `cleaningReport.ts`: the heading and the page foot can now be used by both reports

## Verification

- `tsc --noEmit` clean. `npm test`: **858 / 858**. `next build` succeeds.
- **The complete report is unchanged:** its Excel and PDF for one full record were made before and after the change and are identical, apart from the time they were made.
- **Against a throwaway copy of the database** (dropped afterwards): 25 checks as Incharge and as operator, among them the operator being refused all four files.
- **In the browser:** all six downloads, the other five cards without buttons, a record without remarks, and the view on a phone.
- All four files were opened and looked at.
- **Not tested:** a real sign-in. This app has none; the role was set with `ROBO_LOCAL_ROLE`.
