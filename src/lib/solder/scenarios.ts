import type { PadDef, Scenario } from "./types";

function pad(partial: PadDef): PadDef {
  return partial;
}

const smdA = pad({
  id: "a",
  name: "A",
  x: 250,
  y: 270,
  w: 130,
  h: 84,
  shape: "rect",
  target: true,
  anchor: 0.9,
  C: 22,
  couple: 0.85,
  bridgeAt: 3.4,
  idealMg: 1.15,
  volLo: 0.55,
  volHi: 2.1,
  neighbors: ["b"],
  wire: false,
  couplesDie: false,
});

const smdB = pad({
  ...smdA,
  id: "b",
  name: "B",
  x: 620,
  y: 270,
  neighbors: ["a"],
});

function finePad(i: number): PadDef {
  const id = `p${i + 1}`;
  const neighbors: string[] = [];
  if (i > 0) neighbors.push(`p${i}`);
  if (i < 5) neighbors.push(`p${i + 2}`);
  return pad({
    id,
    name: String(i + 1),
    x: 280 + i * 78,
    y: 318,
    w: 46,
    h: 96,
    shape: "rect",
    target: i === 2,
    anchor: 0.7,
    C: 13,
    couple: 1.25,
    bridgeAt: 0.4,
    idealMg: 0.16,
    volLo: 0.07,
    volHi: 0.3,
    neighbors,
    wire: false,
    couplesDie: false,
  });
}

function ball(col: number, row: number, target: boolean): PadDef {
  const id = `b${col}${row}`;
  const neighbors: string[] = [];
  if (col > 0) neighbors.push(`b${col - 1}${row}`);
  if (col < 2) neighbors.push(`b${col + 1}${row}`);
  if (row > 0) neighbors.push(`b${col}${row - 1}`);
  if (row < 2) neighbors.push(`b${col}${row + 1}`);
  return pad({
    id,
    name: target ? "A1" : `${"ABC"[col]}${row + 1}`,
    x: 360 + col * 110 - 26,
    y: 200 + row * 110 - 26,
    w: 52,
    h: 52,
    shape: "round",
    target,
    anchor: 0.8,
    C: 16,
    couple: 1.45,
    bridgeAt: 0.95,
    idealMg: 0.48,
    volLo: 0.22,
    volHi: 0.75,
    neighbors,
    wire: false,
    couplesDie: true,
  });
}

const sense = (
  id: string,
  name: string,
  x: number,
  y: number,
  neighbors: string[],
): PadDef =>
  pad({
    id,
    name,
    x,
    y,
    w: 64,
    h: 44,
    shape: "rect",
    target: true,
    anchor: 0.34,
    C: 11,
    couple: 0.72,
    bridgeAt: 0.52,
    idealMg: 0.18,
    volLo: 0.08,
    volHi: 0.36,
    neighbors,
    wire: true,
    couplesDie: true,
  });

export const SCENARIOS: Scenario[] = [
  {
    id: "smd",
    index: "01",
    title: "0805 pull-up",
    kicker: "Large SMD",
    brief:
      "Two ENIG pads on a light trace. Flux both ends, cross 217°C, then feed a fillet. This board forgives dwell. It does not forgive feeding cold.",
    goal: "Both fillets wetted. No bridge, no scorched mask.",
    spec: "340°C · 45° · light pressure · no preheat",
    spanNote: "Field is about 8 mm across.",
    umPerPx: 12,
    barUm: 1000,
    planeK: 3.1,
    planeC: 48,
    dieK: 0.02,
    dieLimit: 220,
    dieName: "Package",
    feedRate: 0.72,
    pour: "light",
    frame: { x: 140, y: 120, w: 720, h: 420 },
    recommended: { tip: 340, angle: 45, pressure: 0.32, preheat: 25 },
    pads: [smdA, smdB],
    pkg: { x: 400, y: 268, w: 200, h: 88, label: "R12  10k" },
    wires: [],
    vias: [
      { x: 210, y: 312 },
      { x: 800, y: 312 },
    ],
    silk: [
      { text: "R12", x: 470, y: 250 },
      { text: "PULL-UP", x: 430, y: 390 },
    ],
  },
  {
    id: "pitch",
    index: "02",
    title: "0.4 mm row",
    kicker: "Fine pitch",
    brief:
      "Six pads on a ground pour. Only pin 3 is the joint. The pour steals heat and the neighbors steal solder. One long feed bridges the row.",
    goal: "Wet pin 3 only. Any bridge fails the board.",
    spec: "370°C · 40° · very short feed · light pressure",
    spanNote: "Pad pitch on this view is 0.4 mm.",
    umPerPx: 5.1,
    barUm: 400,
    planeK: 8.4,
    planeC: 110,
    dieK: 0.03,
    dieLimit: 200,
    dieName: "Package",
    feedRate: 0.24,
    pour: "heavy",
    frame: { x: 220, y: 140, w: 580, h: 380 },
    recommended: { tip: 372, angle: 40, pressure: 0.28, preheat: 40 },
    pads: [0, 1, 2, 3, 4, 5].map(finePad),
    pkg: { x: 300, y: 188, w: 400, h: 110, label: "U2" },
    wires: [],
    vias: [
      { x: 250, y: 470 },
      { x: 760, y: 470 },
      { x: 500, y: 160 },
    ],
    silk: [
      { text: "PIN 3", x: 430, y: 450 },
      { text: "0.4 mm", x: 250, y: 175 },
    ],
  },
  {
    id: "bga",
    index: "03",
    title: "Corner ball",
    kicker: "BGA proxy",
    brief:
      "One ball over a solid plane tied to the die. Cold iron never wets — the copper eats the heat. A long dwell walks that heat into the package. Preheat, then a short contact.",
    goal: "Reflow ball A1. Keep the die under its ceiling. Do not merge a neighbor.",
    spec: "Preheat 110°C · tip 365°C · 45° · short dwell",
    spanNote: "Ball pitch is 0.8 mm in this proxy.",
    umPerPx: 7.2,
    barUm: 800,
    planeK: 8.2,
    planeC: 170,
    dieK: 0.16,
    dieLimit: 150,
    dieName: "Die",
    feedRate: 0.36,
    pour: "heavy",
    frame: { x: 240, y: 70, w: 540, h: 460 },
    recommended: { tip: 365, angle: 45, pressure: 0.34, preheat: 110 },
    pads: [0, 1, 2].flatMap((row) =>
      [0, 1, 2].map((col) => ball(col, row, col === 0 && row === 0)),
    ),
    pkg: { x: 300, y: 130, w: 400, h: 360, label: "" },
    wires: [],
    vias: [
      { x: 280, y: 120 },
      { x: 720, y: 120 },
      { x: 280, y: 520 },
      { x: 720, y: 520 },
    ],
    silk: [
      { text: "A1", x: 348, y: 168 },
      { text: "GPU  PLANE", x: 450, y: 500 },
    ],
  },
  {
    id: "sense",
    index: "04",
    title: "Four sense wires",
    kicker: "Hair wire",
    brief:
      "Regulator island. SNS+, SNS−, RST, and EN are anchor-light pads with a tinned tail already dressed to each one. Capture the tail with a minimal fillet. The sense pair will bridge if you overfeed. One lifted pad scraps the card — modeled on fine-wire work beside a GPU regulator, where you only get the joint once.",
    goal: "Capture all four tails. No lift. No bridge between the sense pair.",
    spec: "330°C · 42° · pressure under 40% · flux every pad · tiny taps",
    spanNote: "Pads are under 0.4 mm. The tails are 40-gauge.",
    umPerPx: 4.6,
    barUm: 500,
    planeK: 6.1,
    planeC: 80,
    dieK: 0.08,
    dieLimit: 175,
    dieName: "VRM",
    feedRate: 0.3,
    pour: "island",
    frame: { x: 120, y: 60, w: 760, h: 500 },
    recommended: { tip: 330, angle: 42, pressure: 0.28, preheat: 45 },
    pads: [
      sense("sns+", "SNS+", 300, 230, ["sns-"]),
      sense("sns-", "SNS−", 300, 330, ["sns+"]),
      sense("rst", "RST", 560, 200, []),
      sense("en", "EN", 600, 400, []),
    ],
    pkg: { x: 700, y: 210, w: 150, h: 180, label: "VRM" },
    wires: [
      { padId: "sns+", x1: 150, y1: 150 },
      { padId: "sns-", x1: 150, y1: 190 },
      { padId: "rst", x1: 150, y1: 250 },
      { padId: "en", x1: 150, y1: 310 },
    ],
    vias: [
      { x: 480, y: 180 },
      { x: 500, y: 470 },
    ],
    silk: [
      { text: "SENSE ISLAND", x: 360, y: 130 },
      { text: "40 AWG", x: 160, y: 130 },
    ],
  },
];

export function getScenario(id: string): Scenario {
  return SCENARIOS.find((s) => s.id === id) ?? SCENARIOS[0];
}
