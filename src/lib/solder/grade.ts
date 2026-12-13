import type { Grade, Metric, PadGrade, Sample, Scenario, World } from "./types";

const DRILLS: Record<string, { title: string; drill: string }> = {
  wet: {
    title: "Wetting",
    drill: "Flux, wait until the pad is past 217°C, feed once, and hold the face still for about a second.",
  },
  volume: {
    title: "Volume",
    drill: "Feed in short taps. Stop when the fillet forms. Extra solder is how fine pads bridge.",
  },
  imc: {
    title: "Intermetallic",
    drill: "The joint needs a little time above liquidus — not a glance, and not a soak. Leave within a few seconds of wetting.",
  },
  void: {
    title: "Voids",
    drill: "Do not feed below liquidus. Flux first so the volatiles escape before the joint freezes.",
  },
  lift: {
    title: "Pad lift",
    drill: "Pressure under 40%, angle near 45°, shorter dwell. The foil lets go before the tip does.",
  },
  burn: {
    title: "Mask burn",
    drill: "The mask scorched. Drop the tip about 15°C and get off the pad once it wets.",
  },
  bridge: {
    title: "Bridge",
    drill: "One tap, then look. On this pitch a second feed merges the neighbor. Reset and feed less.",
  },
  wire: {
    title: "Wire capture",
    drill: "Tin the pad lightly and let the tail wick in. Too little never grabs; too much bridges or buries the wire.",
  },
  die: {
    title: "Die ceiling",
    drill: "Preheat the plane so liquidus arrives on a short dwell. Long contact is what walks heat into the die.",
  },
  hand: {
    title: "Hand",
    drill: "The tip trace is wandering. Rest the heel of your hand and hold the face still while it wets.",
  },
  none: {
    title: "In spec",
    drill: "The joint would survive inspection. The thermal curve crossed liquidus and you left before the damage terms caught up.",
  },
};

function clamp01(n: number): number {
  return Math.max(0, Math.min(1, n));
}

function volumeScore(mg: number, lo: number, hi: number): number {
  if (mg <= 0) return 0;
  if (mg < lo) return mg / lo;
  if (mg <= hi) return 1;
  return clamp01(1 - (mg - hi) / Math.max(0.15, hi));
}

function imcScore(imc: number, wetting: number): number {
  if (wetting < 0.35) return clamp01(imc / 0.8) * 0.45;
  if (imc < 0.7) return imc / 0.7;
  if (imc <= 5.5) return 1;
  return clamp01(1 - (imc - 5.5) / 6);
}

function handStat(samples: Sample[]): number {
  const speeds: number[] = [];
  for (let i = 1; i < samples.length; i++) {
    const a = samples[i - 1];
    const b = samples[i];
    if (!a.contact || !b.contact) continue;
    const dt = Math.max(0.05, b.t - a.t);
    speeds.push(Math.hypot(b.x - a.x, b.y - a.y) / dt);
  }
  if (speeds.length < 3) return 1;
  const mean = speeds.reduce((s, v) => s + v, 0) / speeds.length;
  const variance = speeds.reduce((s, v) => s + (v - mean) ** 2, 0) / speeds.length;
  const sd = Math.sqrt(variance);
  if (sd < 90) return 1;
  if (sd > 320) return 0.15;
  return clamp01(1 - (sd - 90) / 280);
}

export function spectrumOf(values: number[], bins: number): number[] {
  const n = values.length;
  const out = Array.from({ length: bins }, () => 0);
  if (n < 6) return out;
  const mean = values.reduce((s, v) => s + v, 0) / n;
  for (let k = 1; k <= bins; k++) {
    let re = 0;
    let im = 0;
    for (let i = 0; i < n; i++) {
      const ang = (2 * Math.PI * k * i) / n;
      const v = values[i] - mean;
      re += v * Math.cos(ang);
      im -= v * Math.sin(ang);
    }
    out[k - 1] = Math.hypot(re, im) / n;
  }
  return out;
}

export function grade(world: World, scenario: Scenario, samples: Sample[]): Grade {
  const padGrades: PadGrade[] = scenario.pads.map((def) => {
    const rt = world.pads.find((p) => p.id === def.id)!;
    return {
      id: def.id,
      name: def.name,
      wetting: rt.wetting,
      solderMg: rt.solderMg,
      lift: rt.lift,
      burned: rt.burned,
      imc: rt.imc,
      voidRisk: rt.voidRisk,
      bridged: rt.bridged,
      wireCaptured: rt.wireCaptured,
      wire: def.wire,
      target: def.target,
    };
  });

  const targets = scenario.pads.filter((p) => p.target);
  const rows = targets.map((def) => {
    const rt = world.pads.find((p) => p.id === def.id)!;
    return { def, rt };
  });

  const mean = (fn: (rt: (typeof rows)[number]) => number) =>
    rows.reduce((s, row) => s + fn(row), 0) / Math.max(1, rows.length);

  const boardBridged = world.pads.some((p) => p.bridged);
  const wet = mean(({ rt }) => (rt.wetting >= 0.62 ? 1 : rt.wetting / 0.62));
  const volume = mean(({ def, rt }) => volumeScore(rt.solderMg, def.volLo, def.volHi));
  const imc = mean(({ rt }) => imcScore(rt.imc, rt.wetting));
  const voids = mean(({ rt }) => clamp01(1 - rt.voidRisk / 0.85));
  const lift = mean(({ rt }) => (rt.lift < 0.12 ? 1 : rt.lift > 0.65 ? 0 : 1 - (rt.lift - 0.12) / 0.53));
  const burn = mean(({ rt }) => clamp01(1 - rt.burned / 0.45));
  const bridge = boardBridged ? 0 : 1;
  const wire = targets.some((t) => t.wire)
    ? Math.min(
        ...rows
          .filter(({ def }) => def.wire)
          .map(({ rt }) => (rt.wireCaptured ? 1 : rt.wetting > 0.4 ? 0.2 : 0)),
      )
    : 1;
  const die =
    scenario.dieK < 0.05
      ? 1
      : world.dieDamage < 0.08
        ? 1
        : clamp01(1 - world.dieDamage / 1.1);
  const hand = handStat(samples);

  const metrics: Metric[] = [
    { id: "wet", label: "Wetting", value: wet, detail: wet > 0.8 ? "Fillet flowed" : "Incomplete wet" },
    {
      id: "volume",
      label: "Volume",
      value: volume,
      detail: `${mean(({ rt }) => rt.solderMg).toFixed(2)} mg mean`,
    },
    { id: "imc", label: "IMC", value: imc, detail: imc > 0.8 ? "In the window" : "Thin or overcooked" },
    { id: "void", label: "Voids", value: voids, detail: voids > 0.75 ? "Clean freeze" : "Cold feed or starved flux" },
    { id: "lift", label: "Anchor", value: lift, detail: lift > 0.8 ? "Foil held" : "Pad lifted" },
    { id: "burn", label: "Mask", value: burn, detail: burn > 0.8 ? "Clean" : "Scorched" },
    { id: "bridge", label: "Bridge", value: bridge, detail: bridge > 0.9 ? "Clear" : "Shorted neighbor" },
  ];
  if (targets.some((t) => t.wire)) {
    metrics.push({
      id: "wire",
      label: "Tails",
      value: wire,
      detail: wire > 0.9 ? "All captured" : "A tail did not wick in",
    });
  }
  if (scenario.dieK >= 0.05) {
    metrics.push({
      id: "die",
      label: scenario.dieName,
      value: die,
      detail:
        die > 0.9 ? `Under ${scenario.dieLimit}°C` : `Peaked ${Math.round(world.dieC)}°C`,
    });
  }
  metrics.push({
    id: "hand",
    label: "Hand",
    value: hand,
    detail: hand > 0.75 ? "Steady face" : "Tip wander",
  });

  const weights: Record<string, number> = {
    wet: 0.22,
    volume: 0.14,
    imc: 0.1,
    void: 0.08,
    lift: 0.14,
    burn: 0.06,
    bridge: 0.12,
    wire: 0.16,
    die: 0.14,
    hand: 0.06,
  };
  let wsum = 0;
  let acc = 0;
  for (const m of metrics) {
    const w = weights[m.id] ?? 0.05;
    wsum += w;
    acc += w * m.value;
  }
  let score = Math.round((acc / wsum) * 100);
  if (world.pads.some((p) => p.lift > 0.65)) score = Math.min(score, 36);
  if (boardBridged) score = Math.min(score, 42);
  if (scenario.dieK >= 0.05 && world.dieDamage > 0.85) score = Math.min(score, 40);
  if (targets.some((t) => t.wire) && wire < 0.5) score = Math.min(score, 68);
  score = Math.round(clamp01(score / 100) * 100);

  const letter = score >= 90 ? "A" : score >= 80 ? "B" : score >= 70 ? "C" : score >= 55 ? "D" : "F";
  const passed = score >= 75;

  const severity = ["die", "lift", "bridge", "wire", "wet", "volume", "void", "burn", "imc", "hand"];
  let worst = metrics.find((m) => m.id !== "hand") ?? metrics[0];
  for (const m of metrics) {
    if (m.id === "hand") continue;
    const worse = m.value < worst.value - 0.02;
    const tied = Math.abs(m.value - worst.value) <= 0.02 && severity.indexOf(m.id) < severity.indexOf(worst.id);
    if (worse || tied) worst = m;
  }
  const id = score >= 85 ? "none" : worst.value >= 0.85 ? "none" : worst.id;
  const primary = DRILLS[id] ?? DRILLS.none;

  const temps = samples.map((s) => s.padC);
  const spec = spectrumOf(temps, 12);
  const peak = Math.max(...spec, 0.0001);
  const high = spec.slice(7).reduce((s, v) => s + v, 0);
  const low = spec.slice(0, 3).reduce((s, v) => s + v, 0);
  const spectral =
    samples.length < 8
      ? "Not enough trace to read a spectrum. Dwell long enough for a curve."
      : high > low * 1.15
        ? "High-frequency energy in the pad curve — the iron was hunting. A steady dwell reads as a low-frequency ramp."
        : "Spectrum sits in the low bins: a single ramp through liquidus, which is what you want.";

  return {
    score,
    letter,
    passed,
    metrics,
    pads: padGrades,
    primary,
    spectrum: spec.map((v) => v / peak),
    note: spectral,
  };
}
