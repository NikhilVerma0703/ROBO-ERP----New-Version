# CR-013: Master Lists hidden from operators; design filters in Slab Records (19 Dec 2026)

**Status:** implemented and verified (details below).
**Database change:** none. No migration, no saved row changed.

## What was asked

1. Master Lists is for the Robo Incharge and above. A Robo Operator does not see it in the sidebar and cannot open it by its address. Enforced on the screen and on the server. Nothing about Master Lists itself changes.
2. In Slab Records, **Design Name** lists every design entered on Slab Entry, and a new filter beside it, **Trial Design Name**, lists every design entered on Trial Slab Entry. The two are never mixed.

## 1. Master Lists

| Where | What a Robo Operator gets |
|---|---|
| Sidebar, desktop and phone | No Master Lists row, and no empty "Setup" heading |
| Any address under `/robo/masters` | Sent to Slab Entry; nothing of the page is sent |
| Editing or deleting an entry of any list | Refused by the server (403) |
| The Cleaning Inspection/Points list | Refused by the server (403) |

The Robo Incharge, the Plant In-Charge and an administrator have Master Lists as before. The right is one new line, `masterLists`, in the existing access table (`src/lib/plantAccess.ts`).

**What operators keep.** Slab Entry and Trial Slab Entry read the lists to fill their own pickers, and their "+ Add" buttons add a new design, program, tool, liquid, powder or delay code. That is everyday entry work, so it still works for operators.

This replaces one line of [CR-012](CR-012-cleaning-2026-12-19.md): operators could see the cleaning points list there without its buttons. They no longer see it at all. The Cleaning page still gets its points from it.

## 2. The design filters

**What was wrong.** The old dropdown did not read the slabs. It showed the Master List together with a fixed list of reference designs, so regular and trial names were mixed, a design deleted from Master Lists disappeared, and designs nobody had entered were offered. Once a name was in the box, the browser offered only names matching it. The search also told capital letters apart.

**Now**

| | Design Name | Trial Design Name |
|---|---|---|
| Names come from | setups saved on Slab Entry | setups saved on Trial Slab Entry |
| Finds | regular slabs only | trial slabs only |

- Each name appears once, A to Z. "Costa", "COSTA" and "costa " are one entry, and picking it finds all three.
- A name picked from the list finds that design only: COSTA does not bring COSTA GOLD along. Part of a name still finds every design it is in.
- The list opens on every name, also when one is already picked, and narrows while typing. Mouse, touch and arrow keys all work. It is read again each time it is opened.
- Filled in together, the two list the regular slabs of the one and the trial slabs of the other. With any other filter they narrow as before.
- A design whose setup was saved but has no slab yet is on the list, because it was entered. Searching it says that no slab matches.
- A design picked in full shows all its slabs. Part of a name stays limited to the newest 500, as before.

Production Date, Batch No., Slab Number, SEARCH, CLEAR FILTERS, the results table and the filters being kept while a slab is opened are unchanged.

## Files

**New**
- `src/app/robo/masters/access.ts`: the check every Master Lists page starts with
- `src/lib/robo/slabDesigns.ts` (rules), `slabDesignsDb.ts` (reads the setups)
- `src/app/api/robo/production/design-names/route.ts`
- `src/components/robo/DesignFilterField.tsx`
- `tests/cr013MastersAndDesignFilters.test.ts`

**Changed**
- `src/lib/plantAccess.ts`, `src/lib/rbac.ts`, `src/lib/navModel.ts`, `src/components/Shell.tsx`
- the eight pages under `src/app/robo/masters/` (one line each)
- `src/app/api/robo/{designs,programs,tools,liquids,powders,delay-codes}/[id]/route.ts` and `cleaning-points/route.ts` (the gate)
- `src/components/robo/SlabsBrowser.tsx`, `src/app/robo/slabs/page.tsx`, `src/app/api/robo/production/route.ts`, `src/lib/robo/slabSearch.ts`
- tests: `roboSlabSearch`, `plantAccess`, and the three that draw the sidebar (`cr003`, `cr009`, `cr011`)

## When this goes to the main ERP

The main ERP also decides by address before a page is reached (`src/middleware.ts`, `src/lib/routeCaps.ts`). Add `/robo/masters` to what the Robo Operator is refused there, so both agree.

## Verification

- `tsc --noEmit` clean. `npm test`: **851 / 851**. `next build` succeeds.
- **Against a throwaway copy of the database** (dropped afterwards), 88 server checks as operator and as Incharge: every Master Lists page and route, the lists unchanged afterwards, "+ Add" still working for operators, 15 searches with the same design as regular and trial, different capitals and a design of 620 slabs, and the whole of CR-012 again.
- **In the browser**, as operator and as Incharge: the sidebar, a typed address, picking by mouse and by keyboard, the filter kept after opening a slab, CLEAR FILTERS, and desktop, tablet and phone widths.
- **Not tested:** a real sign-in. This app has none; the role was set with `ROBO_LOCAL_ROLE`.
