# CR-027: Master Lists, a cleaner look (26 Dec 2026)

**Status:** implemented and verified (details below).
**Database change:** none.
**Builds on:** CR-002, CR-012, CR-013, CR-025.

## What was asked

> now improve the UI of this "Master Lists" section/page of robo erp

The request came with a screenshot of the live Master Lists → Designs page: the seven tabs as pills, a bare add row, and every design as a separate card with "N programs ▼" and a red Delete.

## What was built

Only the look changed. The seven tabs, their order and addresses, the gate at the top of every page, and what each list reads, adds, edits and deletes (with the same questions before a delete and the same messages when something is refused) are as before.

### Every tab

- **One head.** "MASTER LISTS" in small capitals, over the tab's title and its line, with the tab's icon in a tile beside them. The titles and lines are unchanged, except that "Delay codes" is now "Delay Codes", like its tab.
- **The tabs in one bar.** They sit together in a white bar, each with a line icon, and the open tab is marked for a screen reader (`aria-current="page"`).
  - Designs, Programs, Tools, Liquids and Powders come first. The open one is filled in the brand colour.
  - A rule follows, then **Delay Codes** and **Cleaning Inspection/Points**. They still stand out, as CR-012 asked: a size larger, bold, and in their own orange and green.
- **One width.** Every tab's content shares one width, and the bar lines up with it.
- **Add cards.** Each add form is a card with a title ("Add a design", "Add a program", "Add a tool", and so on) and labelled boxes, at the height the Downloads page uses (CR-025). The Add button shows a plus and reads "Adding…" while it saves.
- **A head on each list.** It names the list and says how many it holds ("6 designs", "1 program"). The count appears once the list has been read.
- **Loading.** Designs, Programs, Tools, Liquids and Powders show a spinner until the list is read. Before, they flashed "No … yet." first.
- **Delete and Edit buttons.** They are quiet buttons with an icon, and each names its row for a screen reader ("Delete design ATLANTIS").
- **Error messages.** Each sits in a red box that a screen reader reads out when it appears.

### Designs

- All the designs are rows of one card, not a separate card each.
- Each row has an arrow that turns when the design opens, its name, its series under the name, and a pill with its program count ("1 program", "4 programs").
- An open design shows its programs as tags under "Programs linked to this design".
- A design with no programs now says "No programs are linked to this design yet.". Before, it opened to nothing.
- The open/closed state is announced (`aria-expanded`).

### Programs

The same table, in a card with a head. Each program's design is a grey tag, and the table scrolls sideways on a narrow screen instead of squeezing.

### Tools, Liquids and Powders

The names are tiles: three across on a wide screen, two on a tablet, one on a phone. Each tile has its own Delete. A long name wraps instead of being cut off.

### Delay Codes and Cleaning Inspection/Points

- The letters and the sheet's colour for each category stay (Delay Codes still matches the official DELAYS LIST sheet).
- Each category now has a white head with a thin band of its colour at the top, its letter in a tile of that colour, and a count pill in the colour's tint. Before, the whole head was filled with the colour.
- The code chips and the cleaning points' number chips keep their colours.
- The add and edit forms have labelled boxes, with one Add (or Save) and one Cancel button.
- The tables scroll sideways on a narrow screen.
- Add, Edit and Delete on cleaning points are still the Robo Incharge's and above only.

### Shared code

`src/components/robo/masters/mastersParts.tsx` (new) holds the look the seven tabs share: the page head, the card, the buttons, the list head, the add title, the error box and the loading spinner. It reuses the Downloads page's icons, box and label (`downloadsParts.tsx`, CR-025), so the two pages look alike. It is a plain module, not "use client": the server pages draw its head, and its style strings must reach whoever imports them as strings.

## Files

- `src/components/robo/masters/mastersParts.tsx` (new)
- `src/components/robo/masters/MastersNav.tsx`
- `src/components/robo/masters/DesignsMaster.tsx`
- `src/components/robo/masters/ProgramsMaster.tsx`
- `src/components/robo/masters/SimpleListMaster.tsx`
- `src/components/robo/masters/DelayCodesMaster.tsx`
- `src/components/robo/masters/CleaningPointsMaster.tsx`
- `src/app/robo/masters/{designs,programs,tools,liquids,powders,delay-codes,cleaning-points}/page.tsx`: the head only.
- `tests/cr027MasterListsLook.test.ts` (new)

## Not changed

- The API routes, the database, who may open Master Lists (CR-013) and who may edit cleaning points (CR-012).
- In each list, the code that reads, adds, edits and deletes: compared line by line with the code before the change, it is the same, apart from the loading flag.
- The questions asked before a delete, and the messages when an add or a delete is refused (CR-002).
- The Cleaning page itself, and everything under `src/components/robo/cleaning/`.

## Verification

- `tsc --noEmit` clean. `npm test` 924 / 924 (917 before, and the 7 new ones). `npm run build` passes; the only warning is Prisma's old one about `package.json#prisma`.
- **In the browser**, on a throwaway copy of the local database (dropped afterwards):
  - Every tab opened, at 1280 and 1024 px, and Designs on a 375 px phone: nothing wider than the screen.
  - Designs: a design with four programs opened to its four tags.
  - Delay Codes: a code added in Roy Mixer Delays (RM99), then deleted. The count read 63 after the add (62 before). The same question as before was asked before the delete ("Delete delay code RM99 — CR027 test delay?"), and the row was gone after it.
  - Cleaning Inspection/Points: the edit form opened with its labelled boxes and Cancel closed it.
  - Tools: adding "KNIFE" a second time showed "A tool named "KNIFE" already exists." in the red box, and kept the name in the box.
  - The labels are tied to their boxes (the browser reads "Code", "Description" and "Name" as their names).

## Independent review

An independent review read the whole change against the code before it. It found no change in behaviour, no broken form or button, nothing wrong between the server and the browser, and no test that the change breaks. It made three small points, all fixed:

- **Delete's red was too faint.** It is now `text-red-600`, about 4.8:1 on white (the old `text-red-400` was about 2.8:1).
- **Two small texts in Designs were too faint:** "(optional)" and the "0 programs" pill. Both are darker now.
- **On a 360 px phone, Delay Codes' Delete needed a sideways scroll**, because the code column had a fixed width. That width now applies from tablet up. The cleaning points' number and button columns are back to their old widths, so the point's name keeps its room.

Left as they were:
- The white letters on the sheet's colours, which come from the official sheet and CR-012.
- A list whose first read fails on the network. It now spins. Before, it wrongly said "No … yet." Neither tells the reader the read failed, and the change made that no worse.

## Main ERP notes

- Pacific ERP's masters files are the same as this ERP's before the change (compared on 26 Dec 2026 against its main at 79efd0a2). Copy the thirteen changed files, and add `mastersParts.tsx` and `tests/cr027MasterListsLook.test.ts`.
- `mastersParts.tsx` imports from `downloadsParts.tsx`, which is on Pacific since the release of 25 Dec 2026 (1).
- Pacific's tests that read these files (cr002, cr012, cr013, roboMasterRoutes, plantAccess, roboChromiaIncharge) pin only what this change keeps.
- No migration and no script.
