import { hitPad } from "./physics";
import type { Scenario, World } from "./types";
import { LIQUIDUS } from "./types";

export type HapticFeel = {
  strong: number;
  weak: number;
  label: string;
  event: string | null;
  eventAge: number;
};

export type HapticMemory = {
  wasLiquid: boolean;
  wasBridged: boolean;
  wasLift: boolean;
  wasDie: boolean;
  captured: number;
  shock: number;
  event: string | null;
  eventAge: number;
};

export function freshHaptics(): HapticMemory {
  return {
    wasLiquid: false,
    wasBridged: false,
    wasLift: false,
    wasDie: false,
    captured: 0,
    shock: 0,
    event: null,
    eventAge: 10,
  };
}

const QUIET: HapticFeel = {
  strong: 0,
  weak: 0,
  label: "Grip is quiet.",
  event: null,
  eventAge: 10,
};

function clamp01(n: number): number {
  return Math.max(0, Math.min(1, n));
}

export function stepHaptics(
  mem: HapticMemory,
  world: World,
  scenario: Scenario,
  x: number,
  y: number,
  contacting: boolean,
  pressure: number,
  dt: number,
): HapticFeel {
  mem.shock = Math.max(0, mem.shock - dt * 2.4);
  mem.eventAge += dt;

  const hit = contacting ? hitPad(scenario, x, y) : null;
  const pad = hit ? world.pads.find((p) => p.id === hit.id) : undefined;
  const liquid = Boolean(pad && pad.temp >= LIQUIDUS);
  const bridged = world.pads.some((p) => p.bridged);
  const lifted = world.pads.some((p) => p.lift > 0.22);
  const dieHot = scenario.dieK >= 0.05 && world.dieC > scenario.dieLimit - 16;
  const captured = world.pads.filter((p) => p.wireCaptured).length;

  let event: string | null = null;
  if (contacting && liquid && !mem.wasLiquid) event = "liquidus";
  else if (bridged && !mem.wasBridged) event = "bridge";
  else if (lifted && !mem.wasLift) event = "lift";
  else if (dieHot && !mem.wasDie) event = "die";
  else if (captured > mem.captured) event = "capture";

  mem.wasLiquid = liquid;
  mem.wasBridged = bridged;
  mem.wasLift = lifted;
  mem.wasDie = dieHot;
  mem.captured = captured;

  if (event) {
    mem.event = event;
    mem.eventAge = 0;
    mem.shock = 1;
  }

  const shown = mem.eventAge < 0.7 ? mem.event : null;
  let strong = mem.shock * (event === "lift" || event === "die" || mem.event === "lift" ? 1 : 0.65);
  let weak = 0;
  let label = "Grip is quiet.";

  if (contacting && pad) {
    const heat = clamp01((pad.temp - 50) / 260);
    weak = clamp01(0.12 + heat * 0.7 + (liquid ? 0.18 : 0));
    strong = Math.max(strong, pressure * 0.55 + mem.shock * 0.5);
    if (pad.lift > 0.15) strong = Math.max(strong, 0.75);
    if (dieHot) {
      strong = Math.max(strong, 0.45 + 0.4 * Math.abs(Math.sin(world.time * 18)));
      weak = Math.max(weak, 0.55);
    }
    if (shown === "liquidus") label = "Tick. The pad just went liquid. Feed now.";
    else if (shown === "bridge") label = "Double knock. Solder bridged a neighbor.";
    else if (shown === "lift") label = "Grind. The foil is tearing under the tip.";
    else if (shown === "die") label = "Fast pulse. Break contact. The die is climbing.";
    else if (shown === "capture") label = "Soft click. The wire tail wicked in.";
    else if (pad.lift > 0.15) label = "Harsh grind. Ease pressure before the pad lifts.";
    else if (dieHot) label = "Urgent pulse in the grip. The package is taking heat.";
    else if (liquid && pad.wetting > 0.5) label = "Smooth buzz. The fillet is wet. Lift off.";
    else if (liquid) label = "High buzz. Liquid metal. The face should feel slick.";
    else if (pad.temp > 140) label = "Rumble rising with the pad. Heat is in the handle.";
    else label = "Dull thump. Solid metal. Pressure only, no flow yet.";
  } else if (shown === "bridge") label = "Double knock. That board just bridged.";
  else if (shown === "lift") label = "Grind. A pad lifted.";
  else if (shown === "die") label = "The die alarm is still in the grip.";
  else if (shown === "test") label = "Test pulse. Strong motor, then heat channel.";

  return {
    strong: clamp01(strong),
    weak: clamp01(weak),
    label,
    event: shown,
    eventAge: mem.eventAge,
  };
}

export function gripIntensity(feel: Pick<HapticFeel, "strong" | "weak" | "event" | "eventAge">): number {
  const kick = feel.event && feel.eventAge < 0.12 ? 0.22 : 0;
  return clamp01(feel.strong * 0.72 + feel.weak * 0.5 + kick);
}

export function testPulse(mem: HapticMemory): void {
  mem.shock = 1;
  mem.event = "test";
  mem.eventAge = 0;
}

export { QUIET };
