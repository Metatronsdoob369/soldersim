import { create } from "zustand";
import { advise } from "@/lib/solder/coach";
import {
  AIM_HOVER_Y,
  applyTrackingLoss,
  resolveContact,
  tipFromAim,
  type ContactResult,
  type ContactStatus,
  type Tracking,
} from "@/lib/solder/contact";
import { grade } from "@/lib/solder/grade";
import { freshHaptics, type HapticFeel, type HapticMemory } from "@/lib/solder/haptics";
import { createWorld, hitPad, stepWorld } from "@/lib/solder/physics";
import { getScenario } from "@/lib/solder/scenarios";
import type { CoachLine, Frame, Grade, PadRuntime, Sample, Scenario, ToolInput, World } from "@/lib/solder/types";

export const RECORD_KEY = "padline.records.v1";

export type Records = Record<string, { best: number; attempts: number }>;

export const hands = {
  x: 315,
  y: 312,
  inside: true,
  contacting: false,
  feeding: false,
  flux: false,
  pressureOverride: null as number | null,
};

export const hapticMem: HapticMemory = freshHaptics();

export const tipPose: {
  /** Set only when a device has a measured tip. A board ray must not write this from the button. */
  measured: { x: number; y: number; z: number } | null;
  tracking: Tracking;
  /** After one lost sample, the touchscreen is live again. A missing headset pose does not set this. */
  resumeLive: boolean;
} = { measured: null, tracking: "live", resumeLive: false };

export const contactMem: { status: ContactStatus; latest: ContactResult | null } = {
  status: "none",
  latest: null,
};

export const benchLoop = {
  xr: false,
  frame: { x: 140, y: 120, w: 720, h: 420 } as Frame,
  phase: (): "run" | "debrief" => "run",
  run: (_dt: number) => {},
};

const quietFeel: HapticFeel = {
  strong: 0,
  weak: 0,
  label: "Grip is quiet.",
  event: null,
  eventAge: 10,
};

export const session: {
  scenario: Scenario;
  world: World;
  traces: Sample[];
  traceAcc: number;
  feel: HapticFeel;
} = {
  scenario: getScenario("smd"),
  world: createWorld(getScenario("smd"), 340),
  traces: [],
  traceAcc: 0,
  feel: quietFeel,
};

const firstPad = session.scenario.pads[0];
hands.x = firstPad.x + firstPad.w / 2;
hands.y = firstPad.y + firstPad.h / 2;
benchLoop.frame = session.scenario.frame;

export type Snap = {
  time: number;
  tipC: number;
  planeC: number;
  dieC: number;
  dieDamage: number;
  activeId: string;
  hitId: string | null;
  pads: PadRuntime[];
};

export function snapshot(): Snap {
  const scenario = session.scenario;
  const hit = hands.inside ? hitPad(scenario, hands.x, hands.y) : null;
  const fallback = scenario.pads.find((p) => p.target) ?? scenario.pads[0];
  return {
    time: session.world.time,
    tipC: session.world.tipC,
    planeC: session.world.planeC,
    dieC: session.world.dieC,
    dieDamage: session.world.dieDamage,
    activeId: hit?.id ?? fallback.id,
    hitId: hit?.id ?? null,
    pads: session.world.pads.map((p) => ({ ...p })),
  };
}

function toolFrom(get: () => BenchState): ToolInput {
  return {
    x: hands.x,
    y: hands.y,
    inside: hands.inside,
    contacting: hands.contacting,
    feeding: hands.feeding,
    flux: false,
    tipSet: get().tipSet,
    angle: get().angle,
    pressure: hands.pressureOverride ?? get().pressure,
    preheat: get().preheat,
  };
}

function placeIron(scenario: Scenario) {
  const pad = scenario.pads.find((p) => p.target) ?? scenario.pads[0];
  hands.x = pad.x + pad.w / 2;
  hands.y = pad.y + pad.h / 2;
  hands.inside = true;
  hands.contacting = false;
  hands.feeding = false;
  hands.flux = false;
}

/** Observe the tip. A lost sample clears contact and feed before the caller steps physics. */
export function sampleContact(pressure: number): ContactResult {
  const tracking = tipPose.tracking;
  if (tracking === "lost") applyTrackingLoss(hands);
  if (tipPose.resumeLive) {
    tipPose.tracking = "live";
    tipPose.resumeLive = false;
  }
  const tip = tipPose.measured ?? tipFromAim(hands.x, hands.y, AIM_HOVER_Y);
  const result = resolveContact(
    { tip, tracking, pressureProxy: pressure },
    session.scenario,
    contactMem.status,
  );
  contactMem.status = result.status;
  contactMem.latest = result;
  return result;
}

export function bootScenario(id: string, tip: number) {
  const scenario = getScenario(id);
  session.scenario = scenario;
  session.world = createWorld(scenario, tip);
  session.traces = [];
  session.traceAcc = 0;
  session.feel = quietFeel;
  Object.assign(hapticMem, freshHaptics());
  benchLoop.frame = scenario.frame;
  tipPose.measured = null;
  tipPose.tracking = "live";
  tipPose.resumeLive = false;
  contactMem.status = "none";
  contactMem.latest = null;
  placeIron(scenario);
}

type BenchState = {
  scenarioId: string;
  phase: "run" | "debrief";
  tipSet: number;
  angle: number;
  pressure: number;
  preheat: number;
  ir: boolean;
  hapticsOn: boolean;
  feel: HapticFeel;
  contact: ContactResult | null;
  coach: CoachLine;
  result: Grade | null;
  records: Records;
  snap: Snap;
  setTip: (n: number) => void;
  setAngle: (n: number) => void;
  setPressure: (n: number) => void;
  setPreheat: (n: number) => void;
  toggleIr: () => void;
  toggleHaptics: () => void;
  setRecords: (records: Records) => void;
  load: (id: string) => void;
  applySpec: () => void;
  inspect: () => void;
  publish: () => void;
};

export const useBench = create<BenchState>((set, get) => ({
  scenarioId: session.scenario.id,
  phase: "run",
  tipSet: 340,
  angle: 45,
  pressure: 0.32,
  preheat: 25,
  ir: false,
  hapticsOn: false,
  feel: quietFeel,
  contact: null,
  coach: {
    level: "info",
    text: "Land the face on pad A. Flux first, then heat through 217°C before you feed.",
  },
  result: null,
  records: {},
  snap: snapshot(),
  setTip: (tipSet) => set({ tipSet }),
  setAngle: (angle) => set({ angle }),
  setPressure: (pressure) => set({ pressure }),
  setPreheat: (preheat) => set({ preheat }),
  toggleIr: () => set({ ir: !get().ir }),
  toggleHaptics: () => set({ hapticsOn: !get().hapticsOn }),
  setRecords: (records) => set({ records }),
  load: (id) => {
    bootScenario(id, get().tipSet);
    const coach = advise(session.world, session.scenario, toolFrom(get));
    const contact = sampleContact(hands.pressureOverride ?? get().pressure);
    set({ scenarioId: id, phase: "run", result: null, snap: snapshot(), coach, feel: quietFeel, contact });
  },
  applySpec: () => {
    const r = session.scenario.recommended;
    set({ tipSet: r.tip, angle: r.angle, pressure: r.pressure, preheat: r.preheat });
  },
  inspect: () => {
    if (get().phase !== "run") return;
    hands.contacting = false;
    hands.feeding = false;
    const result = grade(session.world, session.scenario, session.traces);
    const id = session.scenario.id;
    const prev = get().records[id];
    const records: Records = {
      ...get().records,
      [id]: { attempts: (prev?.attempts ?? 0) + 1, best: Math.max(prev?.best ?? 0, result.score) },
    };
    try {
      localStorage.setItem(RECORD_KEY, JSON.stringify(records));
    } catch {
      /* private mode */
    }
    set({ phase: "debrief", result, records, snap: snapshot() });
  },
  publish: () => {
    if (get().phase !== "run") return;
    const coach = advise(session.world, session.scenario, toolFrom(get));
    set({ snap: snapshot(), coach, feel: session.feel, contact: contactMem.latest });
  },
}));

benchLoop.phase = () => useBench.getState().phase;

sampleContact(useBench.getState().pressure);
useBench.setState({ contact: contactMem.latest });

export function stepFrame(dt: number, flux: boolean) {
  const state = useBench.getState();
  if (state.phase !== "run") return;
  const pressure = hands.pressureOverride ?? state.pressure;
  sampleContact(pressure);
  const input: ToolInput = { ...toolFrom(() => state), flux, pressure };
  stepWorld(session.world, session.scenario, input, dt);
  session.traceAcc += dt;
  if (session.traceAcc >= 0.1) {
    session.traceAcc -= 0.1;
    const targets = session.scenario.pads.filter((p) => p.target);
    const padC =
      targets.reduce((sum, def) => {
        const rt = session.world.pads.find((p) => p.id === def.id);
        return sum + (rt?.temp ?? 0);
      }, 0) / Math.max(1, targets.length);
    session.traces.push({
      t: session.world.time,
      tipC: session.world.tipC,
      planeC: session.world.planeC,
      dieC: session.world.dieC,
      padC,
      x: hands.x,
      y: hands.y,
      contact: hands.contacting,
      feed: hands.feeding,
    });
    if (session.traces.length > 1600) session.traces.shift();
  }
}
