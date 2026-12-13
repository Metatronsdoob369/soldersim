export const BOARD_W = 1000;
export const BOARD_H = 640;
export const LIQUIDUS = 217;
export const AMBIENT = 25;

export type Frame = { x: number; y: number; w: number; h: number };

export type PadDef = {
  id: string;
  name: string;
  x: number;
  y: number;
  w: number;
  h: number;
  shape: "rect" | "round";
  target: boolean;
  anchor: number;
  C: number;
  couple: number;
  bridgeAt: number;
  idealMg: number;
  volLo: number;
  volHi: number;
  neighbors: string[];
  wire: boolean;
  couplesDie: boolean;
};

export type WireDef = { padId: string; x1: number; y1: number };

export type Scenario = {
  id: string;
  index: string;
  title: string;
  kicker: string;
  brief: string;
  goal: string;
  spec: string;
  spanNote: string;
  umPerPx: number;
  barUm: number;
  planeK: number;
  planeC: number;
  dieK: number;
  dieLimit: number;
  dieName: string;
  feedRate: number;
  pour: "light" | "heavy" | "island";
  frame: Frame;
  recommended: { tip: number; angle: number; pressure: number; preheat: number };
  pads: PadDef[];
  pkg: { x: number; y: number; w: number; h: number; label: string } | null;
  wires: WireDef[];
  vias: { x: number; y: number }[];
  silk: { text: string; x: number; y: number }[];
};

export type PadRuntime = {
  id: string;
  temp: number;
  solderMg: number;
  flux: number;
  wetting: number;
  imc: number;
  voidRisk: number;
  lift: number;
  burned: number;
  oxidation: number;
  bridged: boolean;
  wireCaptured: boolean;
  dwell: number;
  eq: number;
  contactH: number;
  sens: number;
};

export type World = {
  time: number;
  tipC: number;
  planeC: number;
  dieC: number;
  dieDamage: number;
  fumes: number;
  missFlux: number;
  pads: PadRuntime[];
};

export type ToolInput = {
  x: number;
  y: number;
  inside: boolean;
  contacting: boolean;
  feeding: boolean;
  flux: boolean;
  tipSet: number;
  angle: number;
  pressure: number;
  preheat: number;
};

export type Sample = {
  t: number;
  tipC: number;
  planeC: number;
  dieC: number;
  padC: number;
  x: number;
  y: number;
  contact: boolean;
  feed: boolean;
};

export type CoachLevel = "info" | "warn" | "danger" | "good";

export type CoachLine = { text: string; level: CoachLevel };

export type PadGrade = {
  id: string;
  name: string;
  wetting: number;
  solderMg: number;
  lift: number;
  burned: number;
  imc: number;
  voidRisk: number;
  bridged: boolean;
  wireCaptured: boolean;
  wire: boolean;
  target: boolean;
};

export type Metric = { id: string; label: string; value: number; detail: string };

export type Grade = {
  score: number;
  letter: string;
  passed: boolean;
  metrics: Metric[];
  pads: PadGrade[];
  primary: { title: string; drill: string };
  spectrum: number[];
  note: string;
};
