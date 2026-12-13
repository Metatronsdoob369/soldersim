import type { PadDef, PadRuntime, Scenario, ToolInput, World } from "./types";
import { AMBIENT, LIQUIDUS } from "./types.ts";

const CONV = 0.55;

export function angleFactor(deg: number): number {
  const d = Math.abs(deg - 45);
  return Math.max(0.28, 1 - (d / 48) ** 2);
}

export function createWorld(scenario: Scenario, tipC: number): World {
  return {
    time: 0,
    tipC,
    planeC: AMBIENT,
    dieC: AMBIENT,
    dieDamage: 0,
    fumes: 0,
    missFlux: -10,
    pads: scenario.pads.map((p) => ({
      id: p.id,
      temp: AMBIENT,
      solderMg: 0,
      flux: 0,
      wetting: 0,
      imc: 0,
      voidRisk: 0,
      lift: 0,
      burned: 0,
      oxidation: 0,
      bridged: false,
      wireCaptured: false,
      dwell: 0,
      eq: AMBIENT,
      contactH: 0,
      sens: 0,
    })),
  };
}

export function hitPad(scenario: Scenario, x: number, y: number): PadDef | null {
  let best: PadDef | null = null;
  let bestD = Infinity;
  for (const p of scenario.pads) {
    const cx = p.x + p.w / 2;
    const cy = p.y + p.h / 2;
    const rx = p.w / 2 + 14;
    const ry = p.h / 2 + 14;
    const nx = (x - cx) / rx;
    const ny = (y - cy) / ry;
    const d = nx * nx + ny * ny;
    if (d <= 1 && d < bestD) {
      best = p;
      bestD = d;
    }
  }
  return best;
}

export function padRuntime(world: World, id: string): PadRuntime | undefined {
  return world.pads.find((p) => p.id === id);
}

function clamp(n: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, n));
}

export function stepWorld(world: World, scenario: Scenario, input: ToolInput, dt: number): void {
  world.time += dt;
  world.tipC += (input.tipSet - world.tipC) * (1 - Math.exp(-dt / 0.55));

  const hit = input.inside ? hitPad(scenario, input.x, input.y) : null;
  const af = angleFactor(input.angle);

  if (input.flux && hit) {
    const rt = padRuntime(world, hit.id);
    if (rt) {
      rt.flux = clamp(rt.flux + 0.92, 0, 1);
      rt.oxidation = Math.max(0, rt.oxidation - 0.65);
    }
  } else if (input.flux) {
    world.missFlux = world.time;
  }

  let planeExchange = 0;
  let hottest = world.planeC;

  for (const def of scenario.pads) {
    const rt = padRuntime(world, def.id)!;
    const contacted = Boolean(hit && hit.id === def.id && input.contacting);
    const h = contacted ? (8 + input.pressure * 22) * af : 0;
    const pk = scenario.planeK * def.couple;

    const leak = pk * (rt.temp - world.planeC);
    const conv = CONV * (rt.temp - AMBIENT);
    let q = h * (world.tipC - rt.temp) - leak - conv;
    if (rt.flux > 0 && rt.temp > 120) q -= 1.4 * rt.flux;

    rt.temp = clamp(rt.temp + (q / def.C) * dt, AMBIENT, 460);
    rt.contactH = h;
    const denom = h + pk + CONV;
    rt.eq = (h * world.tipC + pk * world.planeC + CONV * AMBIENT) / denom;
    rt.sens = h > 0 ? h / denom : 0;
    rt.dwell = contacted ? rt.dwell + dt : 0;

    planeExchange += pk * (rt.temp - world.planeC);
    if (def.couplesDie) hottest = Math.max(hottest, rt.temp);

    if (contacted && input.feeding) {
      const accept = rt.temp > LIQUIDUS - 8 ? 1 : 0.55;
      rt.solderMg += scenario.feedRate * dt * accept;
      if (rt.temp < LIQUIDUS - 4) rt.voidRisk += 0.55 * dt;
    }

    if (rt.temp > 150 && rt.flux < 0.1) rt.oxidation += dt * 0.22;
    if (rt.flux > 0.45) rt.oxidation = Math.max(0, rt.oxidation - dt * 0.45);
    if (rt.temp > 130 && rt.flux > 0) {
      rt.flux = Math.max(0, rt.flux - dt * 0.075 * (rt.temp / 220));
    }

    const liquid = rt.temp >= LIQUIDUS;
    const canWet = liquid && rt.flux > 0.08 && rt.solderMg > 0.035 && rt.oxidation < 0.85;
    if (canWet) {
      const ox = rt.oxidation > 0.45 ? 0.2 : 1;
      const rate = (0.42 * rt.flux + 0.22) * (contacted ? 1 : 0.15) * ox * (0.55 + 0.45 * af);
      rt.wetting = clamp(rt.wetting + rate * dt, 0, 1);
      rt.imc += dt * (0.32 + Math.max(0, rt.temp - LIQUIDUS) / 55);
    }

    if (rt.temp > 270 && rt.flux < 0.12 && contacted) rt.voidRisk += 0.08 * dt;

    if (rt.temp > 292) {
      const over = (rt.temp - 292) / 52;
      const press = Math.max(0, input.pressure - 0.4);
      const weak = Math.max(0.12, 1.2 - def.anchor);
      if (contacted) rt.lift = clamp(rt.lift + dt * over * press * weak * 2.5, 0, 1);
    }

    if (rt.temp > 348) rt.burned = clamp(rt.burned + dt * ((rt.temp - 348) / 70), 0, 1);

    if (!rt.bridged && rt.solderMg > def.bridgeAt) {
      for (const nid of def.neighbors) {
        rt.bridged = true;
        const nb = padRuntime(world, nid);
        const nd = scenario.pads.find((p) => p.id === nid);
        if (nb && nd) {
          nb.bridged = true;
          // Transfer existing solder to the neighbor without creating mass.
          const deficit = Math.max(0, nd.bridgeAt * 0.55 - nb.solderMg);
          const transfer = Math.min(rt.solderMg, deficit);
          rt.solderMg -= transfer;
          nb.solderMg += transfer;
        }
      }
    }

    if (
      def.wire &&
      !rt.wireCaptured &&
      rt.wetting > 0.45 &&
      rt.solderMg >= 0.07 &&
      rt.solderMg <= def.volHi + 0.02 &&
      rt.lift < 0.28 &&
      !rt.bridged
    ) {
      rt.wireCaptured = true;
    }
  }

  const preheatPull = (input.preheat - world.planeC) * 0.28;
  const planeLoss = (world.planeC - AMBIENT) * 0.02;
  world.planeC = clamp(
    world.planeC + dt * (planeExchange / scenario.planeC + preheatPull - planeLoss),
    AMBIENT,
    220,
  );

  const dieSource = Math.max(world.planeC, hottest);
  world.dieC += dt * ((dieSource - world.dieC) * scenario.dieK - (world.dieC - AMBIENT) * 0.04);
  world.dieC = clamp(world.dieC, AMBIENT, 260);
  if (world.dieC > scenario.dieLimit) {
    world.dieDamage += dt * (world.dieC - scenario.dieLimit) * 0.18;
  }

  const fumeTarget = input.contacting && world.tipC > 280 ? 1 : 0;
  world.fumes += (fumeTarget - world.fumes) * (1 - Math.exp(-dt * 3));
}
