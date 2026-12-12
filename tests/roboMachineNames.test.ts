import { test } from "node:test";
import assert from "node:assert/strict";
import { MACHINE_LABEL, machineLabel } from "../src/lib/robo/utils.ts";

// The Robo1..Robo4 rename is presentation-only: the database keeps Roycut-1 /
// Roymix / Roycut-2 / Roycut-3 because those names carry the line ordering, the
// RoyMix field rules, the design-preset keys and the machine on every delay log
// ever saved.
//
// CR-009 (12 Dec 2026): the other direction (canonicalMachineName, a typed
// "Robo2" read back as "Roymix") existed for the register importer, and left
// with it. These pin the direction every screen still uses.

test("every stored name shows as its Robo name", () => {
  for (const [stored, shown] of Object.entries(MACHINE_LABEL)) {
    assert.equal(machineLabel(stored), shown);
  }
});

test("the four robots are exactly the four the plant runs", () => {
  assert.deepEqual(Object.keys(MACHINE_LABEL), ["Roycut-1", "Roymix", "Roycut-2", "Roycut-3"]);
  assert.deepEqual(Object.values(MACHINE_LABEL), ["Robo1", "Robo2", "Robo3", "Robo4"]);
});

test("an unknown machine shows as it is stored, and empty input is empty", () => {
  assert.equal(machineLabel("Roycut-9"), "Roycut-9");
  assert.equal(machineLabel(null), "");
  assert.equal(machineLabel(undefined), "");
  assert.equal(machineLabel(""), "");
});

test("a delay that names several Robos lists each of them", () => {
  assert.equal(machineLabel("Roycut-1, Roymix"), "Robo1 + Robo2");
});
