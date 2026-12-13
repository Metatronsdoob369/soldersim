/**
 * Board sheet and microscope display transform.
 *
 * Board: 1000 × 640 coordinates. X increases right. Y increases down.
 * World Y is up. One world unit is 100 board pixels (scene scale 0.01).
 * These are display units, not millimeters. `umPerPx` is only a scale-bar note.
 */
export const SCENE_SCALE = 0.01;
export const BOARD_X0 = 500;
export const BOARD_Z0 = 320;

export type Vec3 = { x: number; y: number; z: number };

export function boardToWorld(boardX: number, boardY: number, height = 0): Vec3 {
  return {
    x: (boardX - BOARD_X0) * SCENE_SCALE,
    y: height,
    z: (boardY - BOARD_Z0) * SCENE_SCALE,
  };
}

export function worldToBoard(world: Vec3): { x: number; y: number; height: number } {
  return {
    x: world.x / SCENE_SCALE + BOARD_X0,
    y: world.z / SCENE_SCALE + BOARD_Z0,
    height: world.y,
  };
}
