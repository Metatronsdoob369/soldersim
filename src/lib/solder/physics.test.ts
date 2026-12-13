import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { createWorld, hitPad, stepWorld } from "./physics.ts";
import { getScenario } from "./scenarios.ts";
import { AMBIENT, LIQUIDUS, type ToolInput, type World } from "./types.ts";

const STEP = 1 / 60;
const scenario = getScenario("smd");

function inputFor(padId: string, changes: Partial<ToolInput> = {}): ToolInput {
  const pad = scenario.pads.find((p) => p.id === padId);
  assert.ok(pad);
  return {
    x: pad.x + pad.w / 2, y: pad.y + pad.h / 2,
    inside: true, contacting: false, feeding: false, flux: false,
    tipSet: 340, angle: 45, pressure: 0.32, preheat: 25,
    ...changes,
  };
}

function runFrames(frames: number, command: (index: number) => ToolInput): World {
  const world = createWorld(scenario, 340);
  for (let i = 0; i < frames; i++) stepWorld(world, scenario, command(i), STEP);
  return world;
}

function solderTotal(world: World): number {
  return world.pads.reduce((total, p) => total + p.solderMg, 0);
}

describe("0805 existing physics baseline", () => {
  it("keeps the uncontacted board at ambient with zero solder", () => {
    const world = runFrames(120, () => inputFor("a"));
    assert.equal(world.planeC, AMBIENT);
    assert.equal(world.dieC, AMBIENT);
    assert.ok(world.pads.every((p) => p.temp === AMBIENT && p.solderMg === 0 && p.wetting === 0));
  });

  it("directly heats the contacted pad and detects its geometry", () => {
    const pad = scenario.pads[0];
    assert.equal(hitPad(scenario, pad.x + pad.w / 2, pad.y + pad.h / 2)?.id, "a");
    assert.equal(hitPad(scenario, -100, -100), null);
    const world = runFrames(60, () => inputFor("a", { contacting: true }));
    const a = world.pads.find((p) => p.id === "a")!;
    const b = world.pads.find((p) => p.id === "b")!;
    assert.ok(a.temp > b.temp);
    assert.ok(a.contactH > 0);
    assert.equal(b.contactH, 0);
  });

  it("does not register wetting after early cold feed without flux", () => {
    const world = runFrames(10, () => inputFor("a", { contacting: true, feeding: true }));
    const a = world.pads.find((p) => p.id === "a")!;
    assert.ok(a.temp < LIQUIDUS);
    assert.ok(a.solderMg > 0);
    assert.equal(a.wetting, 0);
    assert.ok(a.voidRisk > 0);
  });

  it("registers wetting after heating, flux and solder feed", () => {
    const world = runFrames(240, (frame) => inputFor("a", {
      contacting: true, flux: frame === 0, feeding: frame >= 170 && frame < 220,
    }));
    const a = world.pads.find((p) => p.id === "a")!;
    assert.ok(a.solderMg > 0);
    assert.ok(a.wetting > 0);
  });

  it("produces identical results for the same fixed-step command replay", () => {
    const commands = Array.from({ length: 200 }, (_, i) => inputFor(i < 100 ? "a" : "b", {
      contacting: i < 175, flux: i === 0 || i === 100,
      feeding: (i >= 75 && i < 100) || (i >= 150 && i < 175),
    }));
    const first = runFrames(commands.length, (i) => commands[i]);
    const second = runFrames(commands.length, (i) => commands[i]);
    assert.deepEqual(first, second);
    assert.ok(Math.abs(first.time - commands.length * STEP) < 1e-12);
  });
});

describe("solder mass accounting", () => {
  it("does not create solder mass when the 0805 bridge forms", () => {
    const world = createWorld(scenario, 340);
    const a = world.pads.find((p) => p.id === "a")!;
    a.temp = LIQUIDUS + 5;
    a.solderMg = scenario.pads[0].bridgeAt - 0.005;
    const before = solderTotal(world);
    stepWorld(world, scenario, inputFor("a", { contacting: true, feeding: true }), STEP);
    assert.equal(a.bridged, true);
    assert.equal(world.pads.find((p) => p.id === "b")!.bridged, true);
    assert.ok(Math.abs(solderTotal(world) - (before + scenario.feedRate * STEP)) < 1e-8);
  });

  it("preserves mass when the neighboring pad was already tinned", () => {
    const world = createWorld(scenario, 340);
    const a = world.pads.find((p) => p.id === "a")!;
    const b = world.pads.find((p) => p.id === "b")!;
    a.temp = LIQUIDUS + 5;
    a.solderMg = scenario.pads[0].bridgeAt - 0.005;
    b.solderMg = scenario.pads[1].bridgeAt * 0.5;
    const before = solderTotal(world);
    stepWorld(world, scenario, inputFor("a", { contacting: true, feeding: true }), STEP);
    assert.ok(Math.abs(solderTotal(world) - (before + scenario.feedRate * STEP)) < 1e-8);
    assert.ok(b.solderMg >= scenario.pads[1].bridgeAt * 0.5);
  });
});
