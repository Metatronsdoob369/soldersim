import { hitPad } from "./physics";
import type { CoachLine, Scenario, ToolInput, World } from "./types";
import { LIQUIDUS } from "./types";

export function advise(world: World, scenario: Scenario, input: ToolInput): CoachLine {
  const hit = input.inside && input.contacting ? hitPad(scenario, input.x, input.y) : null;
  const rt = hit ? world.pads.find((p) => p.id === hit.id) : undefined;
  const def = hit;

  if (world.dieC > scenario.dieLimit) {
    return {
      level: "danger",
      text: `${scenario.dieName} is past ${scenario.dieLimit}°C. This attempt is already scrap.`,
    };
  }
  if (scenario.dieK >= 0.05 && world.dieC > scenario.dieLimit - 16 && input.contacting) {
    return {
      level: "danger",
      text: `${scenario.dieName} is at ${Math.round(world.dieC)}°C. Break contact before ${scenario.dieLimit}°C.`,
    };
  }

  const lifting = world.pads.find((p) => p.lift > 0.22);
  if (lifting && lifting.lift > 0.55) {
    const name = scenario.pads.find((p) => p.id === lifting.id)?.name ?? "Pad";
    return { level: "danger", text: `${name} lifted. The foil tore. Reset and use less pressure.` };
  }
  if (lifting) {
    const name = scenario.pads.find((p) => p.id === lifting.id)?.name ?? "Pad";
    return {
      level: "warn",
      text: `${name} is starting to lift. Ease pressure under 40% and shorten the dwell.`,
    };
  }

  if (world.time - world.missFlux < 1.8) {
    return { level: "info", text: "No pad under the iron. Land on the gold, then flux." };
  }

  if (rt && def && input.feeding && rt.temp < LIQUIDUS - 6) {
    return {
      level: "warn",
      text: `Pad is ${Math.round(rt.temp)}°C, under the ${LIQUIDUS}°C liquidus. Feeding now makes a cold blob.`,
    };
  }

  if (rt && def && rt.dwell > 1.05 && rt.temp < LIQUIDUS - 8 && rt.eq < LIQUIDUS + 6 && rt.sens > 0.05) {
    const need = LIQUIDUS + 12 - rt.eq;
    const bump = Math.max(5, Math.ceil(need / Math.max(0.2, rt.sens) / 5) * 5);
    return {
      level: "warn",
      text: `Pad is stalling near ${Math.round(rt.temp)}°C. The plane is sinking heat. Raise the tip about ${bump}°C, or preheat.`,
    };
  }

  if (rt && rt.temp > 175 && rt.flux < 0.1 && rt.wetting < 0.45 && rt.oxidation > 0.25) {
    return { level: "warn", text: "Flux is spent and the pad is oxidizing. Dab flux before you feed." };
  }

  if (rt && def && rt.solderMg > def.bridgeAt * 0.72 && def.neighbors.length > 0 && !rt.bridged) {
    return {
      level: "warn",
      text: "Volume is close to a bridge. Stop feeding.",
    };
  }

  if (rt && rt.bridged) {
    return { level: "danger", text: "Solder bridged a neighbor. This board is scrap — reset and feed less." };
  }

  if (input.contacting && Math.abs(input.angle - 45) > 18) {
    return {
      level: "info",
      text: `Tip angle is ${Math.round(input.angle)}°. Flatten toward 45° so the face, not the point, transfers heat.`,
    };
  }

  if (rt && input.pressure > 0.6 && rt.temp > 250 && def && def.anchor < 0.6) {
    return { level: "warn", text: "That pressure will lift a light pad. Stay under 40%." };
  }

  if (rt && def && def.wire && !rt.wireCaptured && rt.wetting > 0.5 && rt.solderMg < 0.07) {
    return { level: "info", text: "Pad is wet. One short tap tins the tail — a blob will not grab it." };
  }

  if (rt && def && def.wire && rt.wireCaptured && input.contacting && rt.wetting > 0.62) {
    return { level: "good", text: "Tail is captured. Sweep off along the pad and let it freeze." };
  }

  if (rt && !def?.wire && rt.wetting > 0.7 && input.contacting && rt.solderMg > (def?.volLo ?? 0)) {
    return { level: "good", text: "Fillet looks wet. Lift off along the pad before the mask scorches." };
  }

  if (rt && rt.dwell > 0.4 && rt.temp < LIQUIDUS && rt.eq > LIQUIDUS + 8) {
    return {
      level: "info",
      text: `Heat is arriving. Hold still — equilibrium is about ${Math.round(rt.eq)}°C.`,
    };
  }

  if (!input.contacting) {
    const pending = scenario.pads.filter((p) => p.target);
    const open = pending.find((p) => {
      const s = world.pads.find((r) => r.id === p.id);
      if (!s) return true;
      if (p.wire) return !s.wireCaptured;
      return s.wetting < 0.6 || s.solderMg < p.volLo;
    });
    if (open) {
      return {
        level: "info",
        text: `Land the face on ${open.name}. Flux first, then heat through ${LIQUIDUS}°C before you feed.`,
      };
    }
  }

  return {
    level: "info",
    text: "Hold the face flat. Watch the pad cross 217°C, then feed.",
  };
}
