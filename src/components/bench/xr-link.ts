import { hands, benchLoop, tipPose } from "./session";
import { scopePick } from "./scope3d";
import { applyTrackingLoss } from "@/lib/solder/contact";

type XRSystemMin = {
  isSessionSupported(mode: string): Promise<boolean>;
  requestSession(mode: string, options?: { optionalFeatures?: string[] }): Promise<XRSessionMin>;
};

type XRSessionMin = {
  addEventListener(type: string, fn: () => void): void;
  requestReferenceSpace(type: string): Promise<XRSpaceMin>;
  updateRenderState(state: { baseLayer: unknown }): void;
  requestAnimationFrame(fn: (time: number, frame: XRFrameMin) => void): number;
  end(): Promise<void>;
};

type XRSpaceMin = unknown;

type XRFrameMin = {
  session: XRSessionMin;
  getViewerPose(space: XRSpaceMin): {
    views: Array<{
      projectionMatrix: Float32Array;
      transform: { inverse: { matrix: Float32Array } };
    }>;
  } | null;
  getPose(
    space: XRSpaceMin,
    base: XRSpaceMin,
  ): { transform: { position: DOMPointReadOnly; orientation: DOMPointReadOnly } } | null;
};

type XRInput = {
  targetRaySpace: XRSpaceMin;
  gamepad: Gamepad | null;
};

function xrSystem(): XRSystemMin | null {
  const nav = navigator as Navigator & { xr?: XRSystemMin };
  return nav.xr ?? null;
}

export type XrPad = { pad: Gamepad; live: boolean };

/** XR input gamepads. These do not show up in navigator.getGamepads(). */
export const xrPads: XrPad[] = [];

let active: XRSessionMin | null = null;

export function headsetLinked(): boolean {
  return active !== null;
}

function rotate(q: DOMPointReadOnly, v: [number, number, number]): [number, number, number] {
  const { x, y, z, w } = q;
  const [vx, vy, vz] = v;
  const tx = 2 * (y * vz - z * vy);
  const ty = 2 * (z * vx - x * vz);
  const tz = 2 * (x * vy - y * vx);
  return [vx + w * tx + (y * tz - z * ty), vy + w * ty + (z * tx - x * tz), vz + w * tz + (x * ty - y * tx)];
}

const QUAD = {
  z: -1.25,
  x0: -0.82,
  x1: 0.82,
  y0: 1.02,
  y1: 1.94,
};

function aimFromRay(pos: DOMPointReadOnly, dir: [number, number, number]): boolean {
  if (Math.abs(dir[2]) < 1e-4) return false;
  const t = (QUAD.z - pos.z) / dir[2];
  if (t < 0.05 || t > 4) return false;
  const x = pos.x + dir[0] * t;
  const y = pos.y + dir[1] * t;
  if (x < QUAD.x0 || x > QUAD.x1 || y < QUAD.y0 || y > QUAD.y1) return false;
  const u = (x - QUAD.x0) / (QUAD.x1 - QUAD.x0);
  const v = (y - QUAD.y0) / (QUAD.y1 - QUAD.y0);
  const hit = scopePick(u, v);
  const frame = benchLoop.frame;
  if (!hit || hit.x < frame.x || hit.x > frame.x + frame.w || hit.y < frame.y || hit.y > frame.y + frame.h) return false;
  hands.x = hit.x;
  hands.y = hit.y;
  hands.inside = true;
  return true;
}

function compile(context: WebGLRenderingContext, type: number, src: string): WebGLShader {
  const shader = context.createShader(type);
  if (!shader) throw new Error("No shader");
  context.shaderSource(shader, src);
  context.compileShader(shader);
  if (!context.getShaderParameter(shader, context.COMPILE_STATUS)) {
    throw new Error(context.getShaderInfoLog(shader) || "Shader failed");
  }
  return shader;
}

function makeGl(context: WebGLRenderingContext): { program: WebGLProgram; tex: WebGLTexture } {
  const vs = compile(
    context,
    context.VERTEX_SHADER,
    `attribute vec3 aPos; attribute vec2 aUv; uniform mat4 uProj; uniform mat4 uView; varying vec2 vUv;
     void main(){ vUv = aUv; gl_Position = uProj * uView * vec4(aPos, 1.0); }`,
  );
  const fs = compile(
    context,
    context.FRAGMENT_SHADER,
    `precision mediump float; uniform sampler2D uTex; varying vec2 vUv;
     void main(){ gl_FragColor = texture2D(uTex, vec2(vUv.x, 1.0 - vUv.y)); }`,
  );
  const program = context.createProgram();
  if (!program) throw new Error("No program");
  context.attachShader(program, vs);
  context.attachShader(program, fs);
  context.linkProgram(program);
  if (!context.getProgramParameter(program, context.LINK_STATUS)) {
    throw new Error(context.getProgramInfoLog(program) || "Link failed");
  }
  const positions = new Float32Array([
    QUAD.x0, QUAD.y0, QUAD.z, QUAD.x1, QUAD.y0, QUAD.z, QUAD.x0, QUAD.y1, QUAD.z,
    QUAD.x1, QUAD.y0, QUAD.z, QUAD.x1, QUAD.y1, QUAD.z, QUAD.x0, QUAD.y1, QUAD.z,
  ]);
  const uvs = new Float32Array([0, 0, 1, 0, 0, 1, 1, 0, 1, 1, 0, 1]);
  const buf = context.createBuffer();
  context.bindBuffer(context.ARRAY_BUFFER, buf);
  context.bufferData(context.ARRAY_BUFFER, positions, context.STATIC_DRAW);
  const uvb = context.createBuffer();
  context.bindBuffer(context.ARRAY_BUFFER, uvb);
  context.bufferData(context.ARRAY_BUFFER, uvs, context.STATIC_DRAW);
  context.useProgram(program);
  const posLoc = context.getAttribLocation(program, "aPos");
  const uvLoc = context.getAttribLocation(program, "aUv");
  context.bindBuffer(context.ARRAY_BUFFER, buf);
  context.enableVertexAttribArray(posLoc);
  context.vertexAttribPointer(posLoc, 3, context.FLOAT, false, 0, 0);
  context.bindBuffer(context.ARRAY_BUFFER, uvb);
  context.enableVertexAttribArray(uvLoc);
  context.vertexAttribPointer(uvLoc, 2, context.FLOAT, false, 0, 0);
  const tex = context.createTexture();
  if (!tex) throw new Error("No texture");
  context.bindTexture(context.TEXTURE_2D, tex);
  context.texParameteri(context.TEXTURE_2D, context.TEXTURE_MIN_FILTER, context.LINEAR);
  context.texParameteri(context.TEXTURE_2D, context.TEXTURE_WRAP_S, context.CLAMP_TO_EDGE);
  context.texParameteri(context.TEXTURE_2D, context.TEXTURE_WRAP_T, context.CLAMP_TO_EDGE);
  return { program, tex };
}

export async function toggleHeadset(board: HTMLCanvasElement): Promise<string> {
  if (active) {
    const ending = active;
    active = null;
    benchLoop.xr = false;
    hands.pressureOverride = null;
    xrPads.length = 0;
    await ending.end();
    return "Headset unlinked. The bench is flat again.";
  }
  const xr = xrSystem();
  if (!xr) return "This browser has no WebXR. Arm haptics for a gamepad or this phone.";
  const supported = await xr.isSessionSupported("immersive-vr").catch(() => false);
  if (!supported) return "No immersive headset from here. Open Padline in the headset browser.";

  const canvas = document.createElement("canvas");
  const context = canvas.getContext("webgl", { xrCompatible: true });
  if (!context || !("createShader" in context)) return "WebGL is unavailable, so the headset view cannot start.";
  const webgl = context as WebGLRenderingContext & { makeXRCompatible?: () => Promise<void> };
  await webgl.makeXRCompatible?.();

  let session: XRSessionMin;
  try {
    session = await xr.requestSession("immersive-vr", { optionalFeatures: ["local-floor"] });
  } catch (err) {
    const msg = err instanceof Error ? err.message : "";
    if (/not allowed|denied|secure|permission/i.test(msg)) {
      return "The headset was blocked from this frame. Open Padline in the headset browser and press Headset again.";
    }
    return msg || "The headset did not start.";
  }

  const layer = new (globalThis as unknown as { XRWebGLLayer: new (s: XRSessionMin, g: WebGLRenderingContext) => unknown }).XRWebGLLayer(
    session,
    context,
  );
  await session.updateRenderState({ baseLayer: layer });
  let space: XRSpaceMin;
  try {
    space = await session.requestReferenceSpace("local-floor");
  } catch {
    space = await session.requestReferenceSpace("local");
  }
  const { program, tex } = makeGl(context);
  const uProj = context.getUniformLocation(program, "uProj");
  const uView = context.getUniformLocation(program, "uView");
  active = session;
  benchLoop.xr = true;
  tipPose.tracking = "live";
  tipPose.resumeLive = false;
  session.addEventListener("end", () => {
    active = null;
    benchLoop.xr = false;
    hands.pressureOverride = null;
    tipPose.tracking = "lost";
    tipPose.resumeLive = true;
    applyTrackingLoss(hands);
    xrPads.length = 0;
  });

  let last = performance.now();
  const tick = (time: number, frame: XRFrameMin) => {
    if (active !== session) return;
    const now = time || performance.now();
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    const inputs = (session as XRSessionMin & { inputSources?: XRInput[] }).inputSources ?? [];
    xrPads.length = 0;
    let triggered = false;
    let squeeze = 0;
    let posed = 0;
    for (const source of inputs) {
      const trigger = source.gamepad?.buttons[0];
      const grip = source.gamepad?.buttons[1];
      if (source.gamepad) {
        xrPads.push({
          pad: source.gamepad,
          live: (trigger?.value ?? 0) > 0.2 || (grip?.value ?? 0) > 0.12,
        });
      }
      const pose = frame.getPose(source.targetRaySpace, space);
      if (pose) {
        posed += 1;
        if (trigger && trigger.value > 0.35) {
          const dir = rotate(pose.transform.orientation, [0, 0, -1]);
          if (aimFromRay(pose.transform.position, dir)) triggered = true;
        }
      }
      if (grip) squeeze = Math.max(squeeze, grip.value);
    }
    if (inputs.length > 0 && posed === 0) {
      tipPose.tracking = "lost";
      tipPose.resumeLive = false;
    } else if (posed > 0) {
      tipPose.tracking = "live";
    }
    hands.contacting = triggered && benchLoop.phase() === "run";
    hands.pressureOverride = inputs.length ? 0.18 + squeeze * 0.62 : null;
    benchLoop.run(dt);
    const pose = frame.getViewerPose(space);
    const base = layer as { getViewport: (view: unknown) => { x: number; y: number; width: number; height: number } };
    const fb = (layer as { framebuffer: WebGLFramebuffer | null }).framebuffer;
    context.bindFramebuffer(context.FRAMEBUFFER, fb);
    context.useProgram(program);
    if (board.width > 0) {
      context.bindTexture(context.TEXTURE_2D, tex);
      context.texImage2D(context.TEXTURE_2D, 0, context.RGBA, context.RGBA, context.UNSIGNED_BYTE, board);
    }
    if (pose) {
      for (const view of pose.views) {
        const vp = base.getViewport(view);
        context.viewport(vp.x, vp.y, vp.width, vp.height);
        context.uniformMatrix4fv(uProj, false, view.projectionMatrix);
        context.uniformMatrix4fv(uView, false, view.transform.inverse.matrix);
        context.drawArrays(context.TRIANGLES, 0, 6);
      }
    }
    session.requestAnimationFrame(tick);
  };
  session.requestAnimationFrame(tick);
  return "Linked. Trigger is contact. Squeeze is force. The grip follows the bus.";
}
