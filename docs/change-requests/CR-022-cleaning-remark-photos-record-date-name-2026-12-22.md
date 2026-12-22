# CR-022: Cleaning, photos in the remarks downloads, and the record's Date and Name editable (22 Dec 2026)

**Status:** implemented and verified (details below).
**Database change:** none.
**Builds on:** CR-011, CR-012, CR-014.

## What was asked

Two changes in the Cleaning section:

1. In the **Remarks for Maintenance** and **Remarks for Production** downloads (Excel and PDF), add a last column, **Reference Photo**, holding the photos attached to that row.
2. When **Edit in Cleaning page** is pressed in Downloads, the incharge should also be able to edit the **Date** and the **Production / Design Name**.

Asked later the same day:

3. Make **Saved records** bold and highlighted. A change had to be followed by a press of a button each time.
4. Pressing **Download Excel** also made **Download PDF** react: correct this.
5. A change should be saved **without pressing a button**.

## What was built

### 1. Reference Photo in the remarks downloads

- **The column.** Both files, in both formats, now end with Reference Photo. Each row shows the photos of its own point, as the Cleaning page shows them: the edited version where there is one, in the page's order. A row without photos shows "-".
- **Photo layout.** The photos are laid out as in the complete Check Sheet: one photo fills the cell, and two or more stand two by two. The row grows to hold them. In Excel, a row taller than Excel allows becomes several merged rows, with every photo inside. In the PDF, a row taller than a page goes on to the next page and no photo is lost.
- **Photos the server cannot open.** A HEIC photo that was never edited is named in words, "1 photo to be viewed in the ERP", as in the complete report.
- **Column widths.** The photo column is as wide as the complete report's (34 characters in Excel, 37 mm in the PDF), so a photo is the same size in both reports. To make room on the A4 landscape PDF, the other columns gave way:
  - Remarks: 69 → 48 mm;
  - Production / Design Name, Robo / Section Name, Cleaning / Inspection Point and Operator Name: 4 mm each.

  In Excel, the remark column went from 58 to 46 characters. A long remark therefore takes more lines than before.
- **Only the rows' photos are loaded.** The server reads the photos of the points in that file, not the whole record's.
- **The complete Check Sheet is unchanged.** Its photo code is now shared with the remarks files.

### 2. The record's Date and Production / Design Name

Before, the two boxes at the top of the Cleaning page only *chose* which record is open. Changing them from the Downloads link opened another, empty record and left the saved one as it was.

- **Edit Date & Name.** On a saved record, the incharge has a new button, **Edit Date & Name**, beside Saved records. While it is on:
  - the two boxes are tinted amber and correct the open record instead of opening another;
  - a note says so, with **Cancel** and **Save changes**.
- **What moves.** Saving moves the whole record, with its rows, status updates, remarks and photos, to the new Date and Name. Saved records, the Downloads report and its files then show it under them.
- **Unsaved work.** A row that was filled in but not saved goes with the record. A refresh reopens the record under its new Date and Name.
- **Two records are never merged.** If a saved record already holds the new Date and Name, the change is refused: "A cleaning record for 20 Dec 2026, COSTA is saved already. Choose another date or name, or open that record from Saved records to correct it there." A Date and Name whose record had every row cleared also stay with that record, and the change is refused with its own message.
- **Changes of case or spacing only.** A name put right only in its case or spacing (new → New) is the same record, and is simply corrected.
- **Action log.** Each change is written to the action log with the old and the new Date and Name.
- **Who can do it.** Only the Robo Incharge and above, and the server checks this as well. The operator sees no button, and the server refuses them (403) even if asked directly.
- **What did not change.** The Downloads link is the same, and the page looks and works as before until Edit Date & Name is pressed.

### 3. Saved records stands out (asked the same day)

The **Saved records** button at the top of the Cleaning page is now bold and filled in the brand colour, as it is pressed after nearly every change. What it does is unchanged: it opens the list of saved records. Edit Date & Name beside it keeps the plain look.

### 4. Download Excel and Download PDF each answer for themselves (asked the same day)

The two buttons shared one "busy" flag. While one file was being made, the other button was disabled too: it went pale and showed a no-entry pointer. The whole record's pair in Downloads, and the pair in each remarks view, are now one component, `FileButtons`, in which each button is busy on its own:

- only the pressed button greys out and says **Preparing…**; the other stays as it is and can be pressed, so both files can be made at once;
- a button keeps its width while it says Preparing…, so its neighbour never moves under the pointer;
- Search is no longer held while a file is being made.

Colours, labels and file names are unchanged.

### 5. A row saves itself (asked the same day)

Before, a row was kept only after its **Save** button was pressed. (Saved records never saved; it only lists the saved records.) Now a row saves itself once it is filled in and the person has finished with it:

- a status with its operators: when the operator list is closed with **Done** (or by a tap outside it);
- a remark: when its box is left, or after 15 seconds without typing;
- anything else, such as a Pending row put back: 1.5 seconds after the last change.

Nothing is sent half filled in. A status without operators, or operators without a status, waits; the row's bar says what is missing ("Select at least one operator. The row then saves on its own."). Each save is the same as pressing Save, with the same checks on the server and the same stamp, so one save makes one status update or one remark, never one per keystroke. A save the server refuses (say another tablet saved the row first) stays on the bar with its message, and is not tried again until the row is changed.

The bar now reads "Saves on its own when you finish this row", or "Saving…". It keeps **Cancel**, which also stops a save that is waiting, and **Save now** (the old Save) for whoever does not want to wait. Nothing is saved while the incharge is correcting the record's Date and Name, or while the page asks for a previous record to be finished first, and opening another record drops the waiting saves of the one left. A row filled in before a page reload is saved once the page is back, as its draft was kept.

The incharge's Edit window, the photo editor and Edit Date & Name keep their own Save buttons, as each is a correction to confirm.

## Files

**New**
- `src/app/api/robo/cleaning/record/route.ts`: `PATCH { date, designName, to: { date, designName } }`, the incharge's.
- `tests/cr022CleaningRemarkPhotos.test.ts` (8 tests)

**Changed**
- `src/lib/robo/cleaningRemarks.ts`: the tenth column; each row carries its point's photo ids; `remarkPoints`.
- `src/lib/robo/cleaningRemarksExcel.ts`, `cleaningRemarksPdf.ts`: the photo column. The PDF's rows are now drawn piece by piece, as the complete report's are.
- `src/lib/robo/cleaningExcel.ts`, `cleaningPdf.ts`: the complete report's photo placing, shared (`photosHeight`, `placePhotos`, `photoPieces`), with the same arithmetic.
- `src/app/api/robo/exports/cleaning/route.ts`: loads the rows' photos for the remarks files.
- `src/lib/robo/cleaning.ts`: `moveProblem` and its messages.
- `src/lib/robo/cleaningDb.ts`: `moveRecord`.
- `src/components/robo/cleaning/CleaningClient.tsx`: Edit Date & Name; Saved records bold and highlighted; rows save themselves.
- `src/components/robo/cleaning/CleaningSection.tsx`: the row's bar says it saves on its own, or what is missing; Save now.
- `src/components/robo/cleaning/OperatorPicker.tsx`, `parts.tsx` (the remark box): say when the list opens and closes, and when the box is entered and left.
- `src/components/robo/cleaning/reportFiles.tsx`, `CleaningReport.tsx`: `FileButtons`, each download button busy on its own.
- `tests/cr014CleaningRemarks.test.ts`: the rows' new shape and the tenth column. A record whose 31 rows all hold long remarks may now take up to 7 PDF pages instead of 5, as the remark column is narrower.

## Verification

- `tsc --noEmit` clean. **`npm test`: 899 / 899.** `next build` succeeds. After items 4 and 5: `tsc` clean, **`npm test`: 901 / 901** (two new tests).
- **The complete Check Sheet is unchanged.** Its Excel and PDF were made by the code before and after this change from the same record: 31 points, 73 photos placed one, two, four and thirty to a row, with an unreadable one. All 95 parts of the Excel file are identical. The PDF is identical apart from the random file ID every PDF gets.
- **Against a throwaway copy of the local database** (dropped afterwards; the local data was not touched):
  - **Remarks files.** Real photos were added through the page's upload: one on Frame Cleaning, and three plus an unreadable HEIC on All Tools Condition. All four remarks files were downloaded. In each, every photo stands in the Reference Photo column beside its own row, the HEIC is named in words, and the rows are tall enough.
  - **From Downloads to the Cleaning page.** Opened through **Edit in Cleaning page**, then Edit Date & Name:
    - moving onto an existing record (20 Dec 2026, COSTA) was refused, and nothing changed;
    - 19 Dec 2026, new was moved to 18 Dec 2026, NEW BATCH, then to New Batch (case only), then to 17 Dec 2026. Every status update, remark and photo moved with it, each move is in the action log, and the old Date and Name find nothing;
    - an unsaved row moved with the record each time;
    - Cancel left everything as it was;
    - the moved record's remarks downloads work under its new Date and Name.
  - **As the operator** (`ROBO_LOCAL_ROLE=ROBO`): no Edit Date & Name button and no Action column. The server refused the change (403) and the remarks downloads (403).
- **Saved records, in the browser** (local, 1268 px and 524 px wide): bold (700), white on the brand colour, beside Edit Date & Name; no new console errors.
- **Download buttons, in the browser** (a second throwaway copy, dropped afterwards; each file request was held 4 s so the buttons could be read while it was made). Download Excel pressed: it went pale and said Preparing…, while Download PDF stayed fully active (opacity 1, normal pointer). The reverse held too. Both pressed together were made side by side, and each file came out (`Cleaning-Check-Sheet_2026-12-15_AUREATE.xlsx` and `.pdf`). Widths stayed the same. The Remarks for Maintenance view's pair behaves the same.
- **Rows saving themselves, in the browser** (the same copy, 15 Dec 2026, AUREATE):
  - Belt Cleaning set to Ongoing: nothing sent, and the bar asked for an operator. One operator was ticked and the list left open for 3 s: still nothing sent. Done was pressed: saved once about 1.5 s later, with the toast "Belt Cleaning saved".
  - A remark typed on Powder Unloading, with a 4 s pause while still in the box: nothing sent. The box was left: saved once, as one remark.
  - A remark typed on Floor Cleaning, then Cancel: nothing saved.
  - After a reload, Belt Cleaning shows Ongoing with its operator and Powder Unloading its remark; no row has a bar left.
- **Not tested:** a real sign-in. This app has none; the role was set with `ROBO_LOCAL_ROLE`. There is no linter set up in this project.
