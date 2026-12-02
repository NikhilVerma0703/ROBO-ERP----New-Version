# CR-007: Robo2 body weight formatting and auto-focus (2 Dec 2026)

**Status:** implemented and verified on a separate test database (details below).
**Database change:** none.
**Applies to:** Slab Entry and Trial Slab Entry (the same field on both).

## What was asked

1. **Automatic decimal point** in **Robo2 body weight (kg)**: no need to type the point.

   | Typed | Shows |
   |---|---|
   | `129` | `12.9` |
   | `1299` | `12.99` |
   | `1209` | `12.09` |
   | `12` | `12.00` |
   | `1200` | `12.00` |

2. **Automatic cursor movement**: after the body weight, the cursor moves to the next field on the right, **Robo2 cycle time (sec)**, the same way it does from In time to Out time.

## What was built

- **The field takes digits only and places the point as they arrive:** `1` → `12` → `12.9` → `12.99`.
  - With three digits, the point goes before the last digit (`12.9`).
  - With four digits, it goes before the last two (`12.99`).
  - A point typed by hand, or a pasted `12.5`, gives the same result.
  - Deleting walks back cleanly (`12.99` → `12.9` → `12`).
- **On leaving the field**, one or two digits are whole kilograms, so `12` becomes `12.00`. A three-digit entry stays `12.9`, as in the request. It saves as the same number as 12.90.
- **XX.XX is the full format, so the field takes at most four digits.** The fourth digit completes the weight.
- **Auto-focus:** the moment the weight is complete (four digits, XX.XX), the cursor moves on to Robo2 cycle time. This is the same mechanism as In time → Out time (`useFieldAdvance`), so it behaves the same way:
  - It only works on a **touch-screen tablet**, like In → Out. With a mouse and keyboard nothing moves by itself.
  - Like In → Out, it goes to the **next empty** field. If Robo2 cycle time is already filled in, it goes to Remarks.
  - A shorter entry (`12`, `12.9`) moves on with the keyboard's Next / Enter, as before.
- **Nothing else changes:**
  - The value saved is still `Number(...)` of the field, so 12.9, 12.09 and 12 are stored exactly as if typed with the point.
  - A slab opened for editing shows its stored weight unchanged (for example 42.5), and leaving the field does not alter it.
  - Reports, exports and the Recent slabs table are untouched.

## Files

**New:**
- `src/lib/robo/bodyWeight.ts`: the formatting rules
- `src/components/robo/BodyWeightInput.tsx`: the input, built like `TimeInput`
- `tests/cr007BodyWeight.test.ts` (10 tests)

**Changed** (marked `CR-007`):
- `src/components/robo/RoboEntryForm.tsx` and `src/components/robo/trial/TrialEntryForm.tsx`: the body weight box is now `BodyWeightInput` with `onComplete={advanceOnComplete}`, the same handler In time and Out time use.
- `src/components/robo/useFieldAdvance.ts`: its comment now lists the body weight among the fields that move on by themselves.

## Verification

- `tsc --noEmit` clean. **`npm test`: 827 / 827** (817 before, plus 10 new tests). `npm run build` OK.
- **In the browser**, with a tablet (touch) view on the test database (`robo_cr006_test`), with a batch that includes Robo2:
  - **Slab Entry:**
    - `129` showed 12.9. The fourth digit made it 12.99, and the cursor moved to Robo2 cycle time.
    - `12` became 12.00 when the field was left.
    - `1209`, followed by `185` typed straight into the cycle time, saved as **12.09 kg / 185 s**.
    - `1200`, with the cycle time already filled in, showed 12.00 and moved to Remarks.
  - **Trial Slab Entry:** `129` → 12.9, then `1299` → 12.99 and on to cycle time. The slab saved as **12.99 kg / 190 s**.
  - No console errors.
- One problem was found and fixed during testing. The cursor moved while the field still held the raw `1209`, and leaving the field wrote that back. The move now happens one frame later, once `12.09` is on screen.
