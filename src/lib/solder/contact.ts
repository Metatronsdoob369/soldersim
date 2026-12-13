import { boardToWorld, worldToBoard, type Vec3 } from "./coords.ts";
import { copperPadAt, MASK_Y, packageBody, PAD_TOP_Y, pointInFrame, pointInPackage } from "./geometry.ts";
import { hitPad } from "./physics.ts";
import type { Scenario } from "./types.ts";

/**
 * Point-tip prototype. Phase A only observes this result.
 * It does not decide heat, wetting, or a grade.
 *
 * Touch when separation is at or below 0.01 display units.
 * Stay in touch until separation rises past 0.03.
 * `lost` is not touch, and the next live sample must cross 0.01 again.
 * A screen ray on Y = 0 is an aim point. Callers pass a tip position.
 */
export const AIM_HOVER_Y = 0.11;
export const TOUCH_SEPARATION = 0.01;
export const RELEASE_SEPARATION = 0.03;

export const BOARD_UP: Vec3 = { x: 0, y: 1, z: 0 };

export type ContactStatus = "none" | "approach" | "touch" | "lost";
export type SurfaceKind = "none" | "mask" | "pad" | "package";
export type Tracking = "live" | "lost";

export type TipSample = {
  /** World-space point. Not the mesh pose painted after the button is down. */
  tip: Vec3;
  tracking: Tracking;
  /** Slider or squeeze. Not newtons. */
  pressureProxy: number;
};

export type ContactResult = {
  status: ContactStatus;
  boardX: number;
  boardY: number;
  insideFrame: boolean;
  /** Copper footprint only. Never the legacy ellipse. */
  padId: string | null;
  /** `hitPad` id, including its 14 px tolerance. Report only. Do not heat from this. */
  legacyPadId: string | null;
  surface: SurfaceKind;
  normal: Vec3 | null;
  /** Tip height minus the accepted surface. Negative means penetration. Display units. */
  separation: number | null;
  pressureProxy: number;
};

export type AimObservation = {
  boardX: number;
  boardY: number;
  tipHeight: number;
  tracking: Tracking;
  pressureProxy: number;
  previous: ContactStatus;
  scenario: Scenario;
};

export function tipFromAim(boardX: number, boardY: number, tipHeight: number): Vec3 {
  return boardToWorld(boardX, boardY, tipHeight);
}

function nextStatus(
  previous: ContactStatus,
  tracking: Tracking,
  surface: SurfaceKind,
  separation: number | null,
): ContactStatus {
  if (tracking === "lost") return "lost";
  if (surface === "none" || separation === null) return "none";
  const limit = previous === "touch" ? RELEASE_SEPARATION : TOUCH_SEPARATION;
  return separation <= limit ? "touch" : "approach";
}

export function resolveContact(sample: TipSample, scenario: Scenario, previous: ContactStatus): ContactResult {
  const board = worldToBoard(sample.tip);
  const insideFrame = pointInFrame(scenario.frame, board.x, board.y);
  const legacyPadId = insideFrame ? (hitPad(scenario, board.x, board.y)?.id ?? null) : null;

  let surface: SurfaceKind = "none";
  let padId: string | null = null;
  let surfaceY: number | null = null;

  if (pointInPackage(scenario, board.x, board.y)) {
    surface = "package";
    surfaceY = packageBody(scenario)?.topY ?? null;
  } else {
    const copper = copperPadAt(scenario, board.x, board.y);
    if (copper) {
      surface = "pad";
      padId = copper.id;
      surfaceY = PAD_TOP_Y;
    } else if (insideFrame) {
      surface = "mask";
      surfaceY = MASK_Y;
    }
  }

  const separation = surfaceY === null ? null : sample.tip.y - surfaceY;
  return {
    status: nextStatus(previous, sample.tracking, surface, separation),
    boardX: board.x,
    boardY: board.y,
    insideFrame,
    padId,
    legacyPadId,
    surface,
    normal: surface === "none" ? null : { ...BOARD_UP },
    separation,
    pressureProxy: sample.pressureProxy,
  };
}

/** Touch and headset both call this with a board aim. The device name is not an input. */
export function observeAim(input: AimObservation): ContactResult {
  return resolveContact(
    {
      tip: tipFromAim(input.boardX, input.boardY, input.tipHeight),
      tracking: input.tracking,
      pressureProxy: input.pressureProxy,
    },
    input.scenario,
    input.previous,
  );
}

/** Clear contact and feed before the next physics step. Idempotent. */
export function applyTrackingLoss(target: { contacting: boolean; feeding: boolean }): void {
  target.contacting = false;
  target.feeding = false;
}
