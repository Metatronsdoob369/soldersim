import type { Frame, PadDef, Scenario } from "./types.ts";

/** Copper mesh center height. The microscope uses this same value. */
export const PAD_CENTER_Y = 0.028;
export const PAD_THICKNESS = 0.045;
/** Top face of the copper. Point-tip separation is measured against this. */
export const PAD_TOP_Y = PAD_CENTER_Y + PAD_THICKNESS / 2;
/** Deck top. Mask is the board plane, not the copper. */
export const MASK_Y = 0;

export type PackageBody = {
  height: number;
  centerY: number;
  topY: number;
  bottomY: number;
};

/** Package solid in display units. Same numbers as the microscope mesh. */
export function packageBody(scenario: Pick<Scenario, "id" | "pkg">): PackageBody | null {
  if (!scenario.pkg) return null;
  const tall = scenario.id === "bga";
  const height = tall ? 0.2 : 0.18;
  const centerY = tall ? 0.28 : height / 2 + 0.02;
  return {
    height,
    centerY,
    topY: centerY + height / 2,
    bottomY: centerY - height / 2,
  };
}

export function pointInFrame(frame: Frame, x: number, y: number): boolean {
  return x >= frame.x && y >= frame.y && x <= frame.x + frame.w && y <= frame.y + frame.h;
}

export function pointInPackage(scenario: Scenario, x: number, y: number): boolean {
  const pkg = scenario.pkg;
  if (!pkg) return false;
  return x >= pkg.x && y >= pkg.y && x <= pkg.x + pkg.w && y <= pkg.y + pkg.h;
}

function pointOnCopper(pad: PadDef, x: number, y: number): boolean {
  const cx = pad.x + pad.w / 2;
  const cy = pad.y + pad.h / 2;
  if (pad.shape === "round") {
    const rx = pad.w / 2;
    const ry = pad.h / 2;
    if (rx <= 0 || ry <= 0) return false;
    const nx = (x - cx) / rx;
    const ny = (y - cy) / ry;
    return nx * nx + ny * ny <= 1;
  }
  return x >= pad.x && x <= pad.x + pad.w && y >= pad.y && y <= pad.y + pad.h;
}

/** Actual copper footprint. This is not `hitPad` and does not add the 14 px ellipse. */
export function copperPadAt(scenario: Scenario, x: number, y: number): PadDef | null {
  let best: PadDef | null = null;
  let bestD = Infinity;
  for (const pad of scenario.pads) {
    if (!pointOnCopper(pad, x, y)) continue;
    const cx = pad.x + pad.w / 2;
    const cy = pad.y + pad.h / 2;
    const d = (x - cx) ** 2 + (y - cy) ** 2;
    if (d < bestD) {
      best = pad;
      bestD = d;
    }
  }
  return best;
}
