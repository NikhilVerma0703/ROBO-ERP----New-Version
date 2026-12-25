# CR-025: Downloads page, a cleaner layout (25 Dec 2026)

**Status:** implemented and verified (details below).
**Database change:** none.
**Builds on:** CR-012, CR-014, CR-022.

## What was asked

A UI/UX redesign of Robo → Downloads, so it reads as a professional ERP page, with its four subsections in their order:

1. **Download Slab Records**: a better filter layout (Batch Number, Production Date), better KPI presentation (Production Records, Delay Records, Total Delay Duration), and the Complete Production and Delay List downloads as clear, professional cards.
2. **CLEANING CHECK SHEET – AFTER PRODUCTION**: a better search layout, with the Date and Production / Design Name fields aligned and alike, and a Search button that fits a report screen.
3. **Reference Sheet** and 4. **QC Rejection Analysis**: functionality kept; only small visual changes, for consistency.

Overall: clear hierarchy; consistent cards, spacing, type, borders and corners; suitable icons; the Pacific ERP colours without extra colours or gradients; fully responsive on desktop, laptop and tablet.

Strictly: no feature added or removed, and no change to business logic, calculations, queries, APIs, filters, search behaviour, downloads, data retrieval, the KPIs, the four subsections or their order. Priority: UI/UX, then visual consistency, then maintainability, without overcomplicating it. Two additions came during the work: the four subsection names bold and highlighted, and borders separating the four subsections.

## What was built

### The page

- **Four bordered panels.** Each subsection is a white panel with a grey border and rounded corners, the full width of the page, in the same order as before. They replace the faint lines that used to divide the subsections.
- **One heading style.** Each panel opens with its icon in a tinted tile, its name bold in the brand teal, and one line on what it is for, ruled off from the panel's contents. The four names are unchanged.
- **Icons, not emoji.** 📥, 🔍 and the rest are replaced by line icons drawn like the sidebar's. No icon library was added.
- **One Search button** for the three searches: brand teal with a magnifier, "Search", a spinner with "Searching…" while it works, greyed while it cannot search. It is enabled at exactly the moments it was before, and keeps the browser's own focus ring.
- **"Nothing found"** messages (Reference, QC) are a pale amber note with an ⓘ, read out by a screen reader when it appears. The wording is unchanged.

### 1. Download Slab Records

- **Filters** card. Batch Number and Production Date are labelled fields, side by side on a wide screen and stacked on a narrow one. Clear sits beside the Batch Number label; on a touch screen its touch area is larger but stops short of the box. The two labels name their boxes for a screen reader. The design-name hint stays under the box. The Date Wise and Date Range boxes line up under Production Date, and "to" stays with the second date when the row wraps.
- **The three figures** are tiles under the line saying what the filter covers: three in a row on a wide screen, two plus one on a narrow one.
- **Two export cards.** Complete Production (layers icon) and Delay List (clock icon, amber, so the two are told apart at a glance) each have a line on what the file holds, the workbook's sheet names (XLSX · Production Records · Production Setup; XLSX · Delay List · Date-wise Totals) and a full-width green Download Excel button (a shade darker than the Cleaning sheet's, so its white text reads). They sit side by side on a wide screen. A button with nothing to download is greyed, with its message under it, as before; the two buttons stay level whether or not one has a message.

### 2. Cleaning Check Sheet – After Production

- Date and Production / Design Name are labelled boxes of the same height, border, text and ▼ arrow, in one row with the Search button. The row wraps on a narrow screen.
- The check sheet it opens (the KPIs, the sections, Edit in Cleaning page, Excel and PDF, the remarks files) is unchanged.

### 3. Reference Sheet and 4. QC Rejection Analysis (small changes, for consistency)

- A visible label over the box ("Design Name", "Batch Number"), so the placeholders are shorter ("e.g. Costa", "e.g. D-1449 or 1449"). The same Search button and the same note when nothing is found.
- Reference: the run's figures in a tinted box, four columns on a wide screen. QC: its four figures as the same tiles as section 1. Their tables have a light header and a rounded border. Every figure, table, pie chart and message is the one shown before.

### Shared code

- `RoboReportFilters` is shared with Reports. It takes a new `layout` prop: `"rows"`, the default, is Reports' bar exactly as it was; `"fields"` is the Downloads layout above. Reports passes nothing, and its bar is the same HTML as before.
- `downloadsParts.tsx` (new) holds the shared look: the icons, the label and box styles, the Search button and the note. It holds no state and does not fetch or download anything.

## Files

- `src/components/robo/downloadsParts.tsx` (new).
- `src/components/robo/DownloadsClient.tsx`: the panels, headings, filters card, tiles, export cards, Reference and QC searches.
- `src/components/robo/RoboReportFilters.tsx`: the `layout` prop.
- `src/components/robo/cleaning/CleaningReport.tsx`: the search row only.
- `tests/cr025DownloadsPage.test.ts` (new): 8 tests.
- `tests/plantAccess.test.ts`: the check that the first divider disappears with Download Slab Records for the line tablet now checks that there is no divider at all.

## Not changed

- What the page fetches and downloads: the summary query, both Excel files, the Reference and QC searches, the Cleaning report, its Excel, PDF and remarks files.
- How the three figures are counted, and when each button is enabled.
- Who sees what: the server still decides whether the line tablet gets Download Slab Records and the Cleaning report.
- The Reports page, the Cleaning page and its check sheet, every API and the database.

## Verification

- `tsc --noEmit` clean. **`npm test`: 917 / 917**, the 8 new tests included. `next build` passes. All three were run again after the review's fixes.
- **In the browser**, on a throwaway copy of the local database (dropped afterwards):
  - **Before and after.** Every heading, label, box, option, button, link, table cell and message on the page was recorded before the change and again after it, both as the page opens and after the three searches (Reference ATLANTIS, QC 2344, Cleaning 15 Dec 2026 AUREATE). The only differences are the intended words: the button texts, the two new labels and shorter placeholders, the export cards' lines, and Clear's place. The check sheet's text is identical (4,826 characters, same hash).
  - **Reports' filter bar** is the same HTML as before in All, Date Wise and Date Range.
  - **Excel.** Complete Production and Delay List called the same addresses (`/api/robo/exports/production?batch=2344`, `/api/robo/exports/delays?batch=2344`) and got real workbooks, `Complete_Production_All_batch.xlsx` and `Delay_List_All_batch.xlsx`. With Date Wise 02/12/2026 the figures read 1, 0 and 0 minutes; Delay List greyed with its message; Complete Production gave `Complete_Production_2026-12-02_batch.xlsx`. The files were caught in the page; nothing was saved.
  - **Widths** 1440, 1274, 1024, 768 and 390 px: nothing wider than the screen; the fields, tiles and cards reflow as described.
  - **Not shown:** the Reference pie chart (no design in the test copy has a robot delay; its code is unchanged apart from the margin above it), and the line tablet's view (its gates are unchanged and pinned by tests).
  - **After the review's fixes:** Reports' bar is still the same HTML in all three modes. With Date Wise 02/12/2026 (Delay List empty) the two buttons are level and the figures read 1, 0 and 0 minutes. The labels are tied to their boxes. A QC search for an unknown batch shows its note as a status. At 320 px on a touch screen nothing runs past its panel, and Clear's touch area ends 2 px above the Batch Number box.

## Independent review

Four reviewers looked separately for any change in behaviour, any broken test, and any layout, touch, keyboard or screen-reader fault, and a second reviewer checked each finding. **No change in behaviour was found.** What the page fetches and downloads, the searches, when each button is enabled, the figures, who sees which subsection, and the order are all as before. These findings were confirmed, and all are fixed:

- **Clear on a touch screen.** Its larger touch area reached 4 px into the top of the Batch Number box, so a tap there could clear the batch. It now stops short of the box, as Daily Activities' links do.
- **The two Download Excel buttons.** When only one file had nothing to download, its message lifted its button 24 px above the other. The message's line is now always kept, so the buttons stay level and nothing jumps while the figures reload.
- **Keyboard focus.** The new buttons had a faint focus ring in place of the browser's. They now keep the browser's own ring, as the old buttons did.
- **Contrast.** White on the Download Excel green now reads at 5 : 1 (it was 3.3 : 1). The "no records" lines and "(Delay Codes → Section G)" are a darker grey.
- **Screen readers.** In the Downloads filters the Batch Number and Production Date labels name their boxes, and the Date Wise box is named "Date". Reports' bar is untouched. "Nothing found" is read out when it appears.
- **Very narrow phones.** Below about 348 px the search boxes ran past their cards. They now shrink to fit.

Two findings were refuted on measurement. The Total Delay Duration tile and the Reference figures' columns can wrap at a word at about 1024 px, as they did before the change.

## Main ERP notes

- Pacific ERP's `DownloadsClient.tsx`, `RoboReportFilters.tsx` and `cleaning/CleaningReport.tsx` are the same as this ERP's before the change: copy the three, and add `downloadsParts.tsx` and `tests/cr025DownloadsPage.test.ts`.
- Pacific's own `tests/plantAccess.test.ts` checks for the first divider (`{slabExports && <hr`, line 317 at its last release). Change it as here.
- No migration and no script.
