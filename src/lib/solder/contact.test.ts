import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { boardToWorld, worldToBoard } from "./coords.ts";
import {
  AIM_HOVER_Y,
  applyTrackingLoss,
  observeAim,
  RELEASE_SEPARATION,
  resolveContact,
  TOUCH_SEPARATION,
  type ContactStatus,
} from "./contact.ts";
import { packageBody, MASK_Y, PAD_TOP_Y } from "./geometry.ts";
import { createWorld, hitPad, stepWorld } from "./physics.ts";
import { getScenario } from "./scenarios.ts";
import { type ToolInput, type World } from "./types.ts";

const STEP = 1 / 60;
const scenario = getScenario("smd");
const padA = scenario.pads[0];
const centerX = padA.x + padA.w / 2;
const centerY = padA.y + padA.h / 2;

function inputFor(changes: Partial<ToolInput> = {}): ToolInput {
  return {
    x: centerX,
    y: centerY,
    inside: true,
    contacting: false,
    feeding: false,
    flux: false,
    tipSet: 340,
    angle: 45,
    pressure: 0.32,
    preheat: 25,
    ...changes,
  };
}

function runFrames(frames: number, command: (index: number) => ToolInput): World {
  const world = createWorld(scenario, 340);
  for (let i = 0; i < frames; i++) stepWorld(world, scenario, command(i), STEP);
  return world;
}

describe("0805 point-tip contact", () => {
  it("reports pad A at the geometric center", () => {
    const result = resolveContact(
      { tip: boardToWorld(centerX, centerY, PAD_TOP_Y), tracking: "live", pressureProxy: 0.32 },
      scenario,
      "none",
    );
    assert.equal(centerX, 315);
    assert.equal(centerY, 312);
    assert.equal(result.padId, "a");
    assert.equal(result.legacyPadId, "a");
    assert.equal(result.surface, "pad");
    assert.equal(result.status, "touch");
    assert.equal(result.insideFrame, true);
    assert.ok(result.separation !== null && Math.abs(result.separation) < 1e-9);
    assert.deepEqual(result.normal, { x: 0, y: 1, z: 0 });
  });

  it("keeps the copper edge distinct from the legacy 14 px ellipse", () => {
    const edge = padA.x + padA.w;
    const onCopper = observeAim({
      boardX: edge,
      boardY: centerY,
      tipHeight: PAD_TOP_Y,
      tracking: "live",
      pressureProxy: 0.32,
      previous: "none",
      scenario,
    });
    const justOff = observeAim({
      boardX: edge + 1,
      boardY: centerY,
      tipHeight: MASK_Y,
      tracking: "live",
      pressureProxy: 0.32,
      previous: "none",
      scenario,
    });
    assert.equal(onCopper.padId, "a");
    assert.equal(justOff.padId, null);
    assert.equal(justOff.surface, "mask");
    assert.equal(justOff.legacyPadId, "a");
    assert.equal(hitPad(scenario, edge + 1, centerY)?.id, "a");
    assert.notEqual(justOff.padId, justOff.legacyPadId);
  });

  it("treats the package body as an obstruction, not a pad", () => {
    const pkg = scenario.pkg;
    assert.ok(pkg);
    const body = packageBody(scenario);
    assert.ok(body);
    const x = pkg.x + pkg.w / 2;
    const y = pkg.y + pkg.h / 2;
    const onBody = resolveContact(
      { tip: boardToWorld(x, y, body.topY + 0.005), tracking: "live", pressureProxy: 0.32 },
      scenario,
      "none",
    );
    const drivenThrough = resolveContact(
      { tip: boardToWorld(x, y, PAD_TOP_Y), tracking: "live", pressureProxy: 0.32 },
      scenario,
      "none",
    );
    assert.equal(onBody.surface, "package");
    assert.equal(onBody.padId, null);
    assert.equal(onBody.status, "touch");
    assert.equal(drivenThrough.surface, "package");
    assert.equal(drivenThrough.padId, null);
    assert.ok(drivenThrough.separation !== null && drivenThrough.separation < 0);
    assert.equal(hitPad(scenario, x, y), null);
  });

  it("round-trips board and world coordinates", () => {
    const samples = [
      [centerX, centerY, AIM_HOVER_Y],
      [0, 0, 0],
      [1000, 640, 0.2],
      [140.5, 120.25, 0.01],
    ];
    for (const [x, y, height] of samples) {
      const world = boardToWorld(x, y, height);
      assert.ok(Math.abs(world.x - (x - 500) * 0.01) < 1e-12);
      assert.ok(Math.abs(world.z - (y - 320) * 0.01) < 1e-12);
      assert.equal(world.y, height);
      const back = worldToBoard(world);
      assert.ok(Math.abs(back.x - x) < 1e-6);
      assert.ok(Math.abs(back.y - y) < 1e-6);
      assert.ok(Math.abs(back.height - height) < 1e-6);
    }
  });

  it("holds touch through the release band and requires a new approach after none", () => {
    const above = (gap: number, previous: ContactStatus) =>
      resolveContact(
        { tip: boardToWorld(centerX, centerY, PAD_TOP_Y + gap), tracking: "live", pressureProxy: 0.2 },
        scenario,
        previous,
      ).status;
    assert.equal(above(TOUCH_SEPARATION - 0.004, "none"), "touch");
    assert.equal(above(TOUCH_SEPARATION + 0.004, "none"), "approach");
    assert.equal(above(RELEASE_SEPARATION - 0.004, "touch"), "touch");
    assert.equal(above(RELEASE_SEPARATION + 0.004, "touch"), "approach");
    assert.equal(above(0.02, "approach"), "approach");
    assert.equal(above(0.004, "lost"), "touch");
    const outside = resolveContact(
      { tip: boardToWorld(-20, -20, 0), tracking: "live", pressureProxy: 0.2 },
      scenario,
      "touch",
    );
    assert.equal(outside.status, "none");
    assert.equal(outside.surface, "none");
    assert.equal(outside.separation, null);
  });

  it("clears contact and feed on tracking loss before the physics step", () => {
    const hands = { contacting: true, feeding: true };
    const buried = resolveContact(
      { tip: boardToWorld(centerX, centerY, PAD_TOP_Y), tracking: "lost", pressureProxy: 0.32 },
      scenario,
      "touch",
    );
    assert.equal(buried.status, "lost");
    assert.equal(buried.padId, "a");
    applyTrackingLoss(hands);
    assert.equal(hands.contacting, false);
    assert.equal(hands.feeding, false);

    const cleared = createWorld(scenario, 340);
    const stillDown = createWorld(scenario, 340);
    stepWorld(cleared, scenario, inputFor({ contacting: hands.contacting, feeding: hands.feeding }), STEP);
    stepWorld(stillDown, scenario, inputFor({ contacting: true, feeding: true }), STEP);
    const cold = cleared.pads.find((pad) => pad.id === "a")!;
    const hot = stillDown.pads.find((pad) => pad.id === "a")!;
    assert.equal(cold.solderMg, 0);
    assert.equal(cold.contactH, 0);
    assert.ok(hot.temp > cold.temp);
    assert.ok(hot.solderMg > 0);
  });

  it("gives touch and headset the same result for the same board aim", () => {
    const aim = { x: centerX, y: centerY };
    const touchTip = boardToWorld(aim.x, aim.y, PAD_TOP_Y + 0.004);
    const roundTrip = worldToBoard(touchTip);
    const headsetTip = boardToWorld(roundTrip.x, roundTrip.y, roundTrip.height);
    const touch = resolveContact({ tip: touchTip, tracking: "live", pressureProxy: 0.32 }, scenario, "none");
    const headset = resolveContact({ tip: headsetTip, tracking: "live", pressureProxy: 0.32 }, scenario, "none");
    assert.deepEqual(touch, headset);
    assert.equal(touch.status, "touch");
    assert.equal(touch.padId, "a");
    const hovered = observeAim({
      boardX: aim.x,
      boardY: aim.y,
      tipHeight: AIM_HOVER_Y,
      tracking: "live",
      pressureProxy: 0.32,
      previous: "none",
      scenario,
    });
    assert.equal(hovered.status, "approach");
    assert.ok(hovered.separation !== null && hovered.separation > RELEASE_SEPARATION);
  });

  it("does not change 0805 outcomes when the point tip is touching", () => {
    const commands = Array.from({ length: 200 }, (_, index) =>
      inputFor({
        x: index < 100 ? centerX : scenario.pads[1].x + scenario.pads[1].w / 2,
        y: index < 100 ? centerY : scenario.pads[1].y + scenario.pads[1].h / 2,
        contacting: index < 175,
        flux: index === 0 || index === 100,
        feeding: (index >= 75 && index < 100) || (index >= 150 && index < 175),
      }),
    );
    const plain = runFrames(commands.length, (index) => commands[index]);
    const observed = createWorld(scenario, 340);
    let previous: ContactStatus = "none";
    for (let index = 0; index < commands.length; index++) {
      const command = commands[index];
      const result = resolveContact(
        {
          tip: boardToWorld(command.x, command.y, PAD_TOP_Y - 0.02),
          tracking: "live",
          pressureProxy: command.pressure,
        },
        scenario,
        previous,
      );
      previous = result.status;
      stepWorld(observed, scenario, command, STEP);
      if (index === 0) assert.equal(result.status, "touch");
    }
    assert.equal(previous, "touch");
    assert.deepEqual(observed, plain);
  });
});
