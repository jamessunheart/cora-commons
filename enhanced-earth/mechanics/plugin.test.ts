import assert from "node:assert/strict";
import test from "node:test";
import { MECHANICS } from "./registry.ts";
import { registerMechanic, runHarness, sandboxAllows } from "./plugin.ts";

test("every registered mechanic stays inside the sandbox and starts off", () => {
  assert.ok(MECHANICS.length >= 8);
  for (const mechanic of MECHANICS) {
    assert.equal(sandboxAllows(mechanic), true, mechanic.id);
    const harness = runHarness(mechanic, {});
    assert.equal(harness.enabled, false);
    assert.equal(harness.pointsOnly, true);
    assert.equal(runHarness(mechanic, { [mechanic.flag]: true }).enabled, true);
  }
});

test("the sandbox refuses a mechanic that starts on or reaches the network", () => {
  assert.throws(() => registerMechanic({
    id: "open-now",
    flag: "open-now",
    title: "Open now",
    summary: "Should not register.",
    defaultEnabled: true,
  }));
  assert.equal(sandboxAllows({
    id: "open-now",
    flag: "open-now",
    title: "Open now",
    summary: "Should not register.",
    defaultEnabled: false,
    pointsOnly: true,
    network: true,
    eval: false,
  }), false);
});
