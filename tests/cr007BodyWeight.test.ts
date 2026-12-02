import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

import { bodyWeightDigits, isCompleteBodyWeight, maskBodyWeight, normaliseBodyWeight } from "../src/lib/robo/bodyWeight.ts";

// CR-007 (2 Dec 2026): Robo2 body weight is typed as digits with the decimal
// point put in automatically, and a whole XX.XX moves the cursor on to Robo2
// cycle time, on Slab Entry and Trial Slab Entry alike.

const src = (p: string) => readFileSync(new URL(`../${p}`, import.meta.url), "utf8").replace(/\r\n/g, "\n");

/** What the field shows after typing `keys` one at a time, then leaving it. */
const typeThenLeave = (keys: string) => {
  let v = "";
  for (const k of keys) v = maskBodyWeight(v + k);
  return { typed: v, left: normaliseBodyWeight(v) };
};

test("the examples in the request", () => {
  assert.equal(typeThenLeave("129").left, "12.9");
  assert.equal(typeThenLeave("1299").left, "12.99");
  assert.equal(typeThenLeave("1209").left, "12.09");
  assert.equal(typeThenLeave("12").left, "12.00");
  assert.equal(typeThenLeave("1200").left, "12.00");
});

test("the point goes in as the digits arrive", () => {
  assert.deepEqual(["1", "12", "129", "1299"].map((k) => typeThenLeave(k).typed), ["1", "12", "12.9", "12.99"]);
  assert.equal(maskBodyWeight(""), "");
});

test("a point typed by hand, or pasted, gives the same result; a fifth digit is ignored", () => {
  assert.equal(typeThenLeave("12.99").typed, "12.99");
  assert.equal(maskBodyWeight("12.5"), "12.5");
  assert.equal(maskBodyWeight("12.50"), "12.50");
  assert.equal(maskBodyWeight("12999"), "12.99", "XX.XX is four digits");
  assert.equal(bodyWeightDigits("4 2,5 kg"), "425");
});

test("deleting walks back cleanly", () => {
  // Backspace on "12.99" leaves "12.9"; on "12.9" leaves "12." which reads "12".
  assert.equal(maskBodyWeight("12.9"), "12.9");
  assert.equal(maskBodyWeight("12."), "12");
  assert.equal(maskBodyWeight("1"), "1");
});

test("leaving the field pads whole kilograms only; empty stays empty", () => {
  assert.equal(normaliseBodyWeight("9"), "9.00");
  assert.equal(normaliseBodyWeight(""), "");
  assert.equal(normaliseBodyWeight("12.9"), "12.9");
  assert.equal(normaliseBodyWeight("42.5"), "42.5", "a saved value opened for editing is not changed");
  assert.equal(normaliseBodyWeight("100"), "100", "nor an older value of another shape");
});

test("a whole weight is XX.XX; that is what moves the cursor on", () => {
  assert.ok(isCompleteBodyWeight("12.99"));
  assert.ok(isCompleteBodyWeight("12.00"));
  assert.ok(!isCompleteBodyWeight("12.9"));
  assert.ok(!isCompleteBodyWeight("12"));
  assert.ok(!isCompleteBodyWeight(""));
});

test("the value saved is the same number as before", () => {
  // saveSlab sends Number(slab.roymixBodyWeight); a blank still sends null.
  assert.equal(Number(typeThenLeave("129").left), 12.9);
  assert.equal(Number(typeThenLeave("12").left), 12);
  assert.equal(Number(typeThenLeave("1209").left), 12.09);
});

for (const file of ["src/components/robo/RoboEntryForm.tsx", "src/components/robo/trial/TrialEntryForm.tsx"]) {
  test(`${file}: Robo2 body weight uses the formatting input and moves on like In time`, () => {
    const s = src(file);
    assert.ok(s.includes(`<BodyWeightInput value={slab.roymixBodyWeight} onChange={(v) => setSlab((p) => ({ ...p, roymixBodyWeight: v }))} onComplete={advanceOnComplete}`));
    assert.ok(!s.includes(`type="number" step="0.1" value={slab.roymixBodyWeight}`), "the old number box is gone");
    // The cycle time is the next field in the same advance group, and the save is unchanged.
    const bw = s.indexOf("<BodyWeightInput"), ct = s.indexOf("value={slab.roymixCycleTime}");
    assert.ok(bw > 0 && ct > bw, "cycle time follows body weight");
    assert.equal((s.match(/roymixBodyWeight: slab\.roymixBodyWeight \? Number\(slab\.roymixBodyWeight\) : null/g) ?? []).length, 2);
    // Same trigger as the In → Out time.
    assert.ok(s.includes("<TimeInput value={slab.inTime}") && s.includes("onComplete={advanceOnComplete}"));
  });
}

test("the input fires onComplete only on reaching a whole weight", () => {
  const s = src("src/components/robo/BodyWeightInput.tsx");
  assert.ok(s.includes("if (onComplete && isCompleteBodyWeight(masked) && !isCompleteBodyWeight(value)) {"));
  // Deferred a frame, so the field is left holding "12.09", not the raw "1209".
  assert.ok(s.includes("requestAnimationFrame(() => onComplete(el));"));
  assert.ok(s.includes("onBlur={(e) => onChange(normaliseBodyWeight(e.target.value))}"));
});
