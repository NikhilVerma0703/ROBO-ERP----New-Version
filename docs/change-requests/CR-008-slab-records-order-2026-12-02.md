# CR-008: Slab Records order, Latest 25 vs. search results (2 Dec 2026)

**Status:** implemented and verified (details below).
**Database change:** none. Display order only: no S.No., slab number or production record is changed.
**Builds on:** CR-005 (register order and whole-batch S.No.).

## What was asked

In **Slab Records → Results**:

1. **Default view (Latest 25 records):** still only the latest 25, but **latest first**. If the latest S.No. is 112, show 112, 111, 110 … 88. Before this change it showed 88 … 112.
2. **Any search in Find a Slab** (especially Batch No.): the matching slabs in **register sequence, ascending**. Searching batch 1526 shows S.No. 1, 2, 3 … 112.

## What was built

The order is decided on the server (`GET /api/robo/production`), by the CR-005 `registerOrder`, which now takes a `latestFirst` option:

| View | Rows | Order |
|---|---|---|
| No filter ("Latest 25 records") | The latest 25 entered, as before | Batches newest first; **inside each batch S.No. descending** (112 → 88) |
| Any filter or search | Every match, as before | Batches newest first; **inside each batch S.No. ascending** (1 → 112), unchanged from CR-005 |

- **Which rows appear is unchanged.** The default view still reads the 25 most recently entered slabs, and a search still returns every match. Only their order on screen changes.
- **The S.No. shown is the same in both views:** the slab's place in its whole batch (CR-005).
- A slab entered late (a missing S.No. 100) still sits in its place, between 99 and 101, in both views. It is not pulled to the top.
- When the latest 25 span two batches, the batch made most recently is on top, and each batch runs latest first.

## Files

**Changed** (marked `CR-008`):
- `src/lib/robo/slabSequence.ts`: `registerOrder(rows, { latestFirst })`. The default is unchanged, so every other caller keeps the register sequence.
- `src/app/api/robo/production/route.ts`: `latestFirst: !hasFilters`.

**New:** `tests/cr008SlabRecordsOrder.test.ts` (7 tests).

## Verification

- `tsc --noEmit` clean. **`npm test`: 834 / 834** (827 before, plus 7 new tests). `npm run build` was not run, so your running dev server's build cache was not touched.
- **Test database**, with batch D-1526 holding S.No. 1–30:
  - The default view returned 25 rows, **30, 29, 28 … 6**. The page showed the same, under "Latest 25 records".
  - Batch No. 1526 returned all 30 as **1, 2, 3 … 30**.
- **On your running app (port 3000), read-only:**
  - The default view listed batch 6565 as 2, 1 and batch 5678 as 2, 1.
  - Searching Batch No. 5678 listed **1, 2**.
  - No console errors.
