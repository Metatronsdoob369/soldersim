import { useEffect, useRef, type PointerEvent } from "react";
import type { Frame, PadDef, PadRuntime, Scenario, World } from "@/lib/solder/types";
import { stepHaptics } from "@/lib/solder/haptics";
import { driveHaptics, silenceHaptics } from "./haptic-out";
import { benchLoop, hands, hapticMem, session, stepFrame, useBench } from "./session";

const STEP = 1 / 60;

function camera(viewW: number, viewH: number, frame: Frame) {
  const scale = Math.min(viewW / frame.w, viewH / frame.h);
  const ox = (viewW - frame.w * scale) / 2 - frame.x * scale;
  const oy = (viewH - frame.h * scale) / 2 - frame.y * scale;
  return { scale, ox, oy };
}

function hex(color: string): [number, number, number] {
  const n = color.replace("#", "");
  return [parseInt(n.slice(0, 2), 16), parseInt(n.slice(2, 4), 16), parseInt(n.slice(4, 6), 16)];
}

function mix(a: string, b: string, t: number): string {
  const u = Math.max(0, Math.min(1, t));
  const pa = hex(a);
  const pb = hex(b);
  const c = pa.map((v, i) => Math.round(v + (pb[i] - v) * u));
  return `rgb(${c[0]}, ${c[1]}, ${c[2]})`;
}

function tempRgb(t: number): string {
  const stops: [number, string][] = [
    [25, "#142033"],
    [90, "#1d4e62"],
    [160, "#8a3030"],
    [215, "#d06830"],
    [280, "#f0c078"],
    [400, "#fff6e4"],
  ];
  let i = 0;
  while (i < stops.length - 2 && t > stops[i + 1][0]) i++;
  const [t0, c0] = stops[i];
  const [t1, c1] = stops[i + 1];
  return mix(c0, c1, (t - t0) / Math.max(1, t1 - t0));
}

function roundRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
) {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
}

function drawPadShape(ctx: CanvasRenderingContext2D, def: PadDef) {
  if (def.shape === "round") {
    ctx.beginPath();
    ctx.ellipse(def.x + def.w / 2, def.y + def.h / 2, def.w / 2, def.h / 2, 0, 0, Math.PI * 2);
  } else {
    roundRect(ctx, def.x, def.y, def.w, def.h, 4);
  }
}

function drawBrackets(ctx: CanvasRenderingContext2D, def: PadDef, strong: boolean) {
  const m = 8;
  const len = 12;
  const x = def.x - m;
  const y = def.y - m;
  const w = def.w + m * 2;
  const h = def.h + m * 2;
  ctx.strokeStyle = strong ? "#f4f1ea" : "rgba(236,234,228,0.45)";
  ctx.lineWidth = 1.4;
  const corners: [number, number, number, number][] = [
    [x, y, 1, 1],
    [x + w, y, -1, 1],
    [x, y + h, 1, -1],
    [x + w, y + h, -1, -1],
  ];
  for (const [cx, cy, sx, sy] of corners) {
    ctx.beginPath();
    ctx.moveTo(cx, cy + sy * len);
    ctx.lineTo(cx, cy);
    ctx.lineTo(cx + sx * len, cy);
    ctx.stroke();
  }
}

function drawBoard(ctx: CanvasRenderingContext2D, scenario: Scenario, world: World) {
  const { frame } = scenario;
  ctx.save();
  ctx.beginPath();
  ctx.rect(frame.x, frame.y, frame.w, frame.h);
  ctx.clip();

  ctx.fillStyle = scenario.pour === "light" ? "#12382c" : "#0f3328";
  ctx.fillRect(frame.x, frame.y, frame.w, frame.h);

  if (scenario.pour === "island") {
    ctx.fillStyle = "#184838";
    roundRect(ctx, frame.x + 80, frame.y + 70, frame.w - 200, frame.h - 130, 16);
    ctx.fill();
  }

  if (scenario.pour !== "light") {
    ctx.save();
    ctx.strokeStyle = "rgba(176, 142, 88, 0.18)";
    ctx.lineWidth = 1;
    for (let i = -frame.h; i < frame.w + frame.h; i += 14) {
      ctx.beginPath();
      ctx.moveTo(frame.x + i, frame.y);
      ctx.lineTo(frame.x + i - frame.h, frame.y + frame.h);
      ctx.stroke();
    }
    ctx.restore();
  }

  ctx.strokeStyle = "#9a7848";
  ctx.lineWidth = 10;
  ctx.lineCap = "round";
  for (const via of scenario.vias) {
    const pad = scenario.pads.reduce((best, p) => {
      const dx = p.x + p.w / 2 - via.x;
      const dy = p.y + p.h / 2 - via.y;
      const d = dx * dx + dy * dy;
      return !best || d < best.d ? { p, d } : best;
    }, null as { p: PadDef; d: number } | null);
    if (!pad) continue;
    ctx.beginPath();
    ctx.moveTo(pad.p.x + pad.p.w / 2, pad.p.y + pad.p.h / 2);
    ctx.lineTo(via.x, via.y);
    ctx.stroke();
  }

  for (const via of scenario.vias) {
    ctx.beginPath();
    ctx.fillStyle = "#c4a36c";
    ctx.arc(via.x, via.y, 11, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.fillStyle = "#1a120c";
    ctx.arc(via.x, via.y, 4.5, 0, Math.PI * 2);
    ctx.fill();
  }

  if (scenario.pkg) {
    const p = scenario.pkg;
    ctx.fillStyle = "#14171a";
    roundRect(ctx, p.x, p.y, p.w, p.h, 6);
    ctx.fill();
    ctx.strokeStyle = "rgba(236,234,228,0.18)";
    ctx.lineWidth = 1;
    ctx.stroke();
    if (p.label) {
      ctx.fillStyle = "#d9d4c8";
      ctx.font = "500 15px IBM Plex Sans, sans-serif";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(p.label, p.x + p.w / 2, p.y + p.h / 2);
    }
  }

  for (const wire of scenario.wires) {
    const def = scenario.pads.find((p) => p.id === wire.padId);
    const rt = world.pads.find((p) => p.id === wire.padId);
    if (!def || !rt) continue;
    const x2 = def.x + (rt.wireCaptured ? def.w * 0.45 : -2);
    const y2 = def.y + def.h / 2;
    ctx.strokeStyle = rt.wireCaptured ? "#e0c39a" : "#c4894a";
    ctx.lineWidth = rt.wireCaptured ? 2.4 : 1.7;
    ctx.beginPath();
    ctx.moveTo(wire.x1, wire.y1);
    ctx.quadraticCurveTo((wire.x1 + x2) / 2, wire.y1 + 18, x2, y2);
    ctx.stroke();
    ctx.beginPath();
    ctx.fillStyle = "#e6d2b0";
    ctx.arc(wire.x1, wire.y1, 3.2, 0, Math.PI * 2);
    ctx.fill();
  }

  for (const def of scenario.pads) {
    const rt = world.pads.find((p) => p.id === def.id)!;
    drawOnePad(ctx, def, rt, world.time);
  }

  ctx.fillStyle = "rgba(230, 225, 212, 0.78)";
  ctx.font = "500 13px IBM Plex Sans, sans-serif";
  ctx.textAlign = "left";
  ctx.textBaseline = "alphabetic";
  for (const mark of scenario.silk) ctx.fillText(mark.text, mark.x, mark.y);

  if (scenario.id === "pitch") {
    ctx.beginPath();
    ctx.fillStyle = "#e6e1d4";
    ctx.arc(318, 206, 4, 0, Math.PI * 2);
    ctx.fill();
  }

  for (const def of scenario.pads) {
    if (!def.target) continue;
    const rt = world.pads.find((p) => p.id === def.id)!;
    const done = def.wire
      ? rt.wireCaptured && rt.lift < 0.2
      : rt.wetting > 0.55 && rt.solderMg >= def.volLo && !rt.bridged && rt.lift < 0.2;
    drawBrackets(ctx, def, !done);
    if (scenario.id !== "smd") {
      ctx.fillStyle = "rgba(236,234,228,0.8)";
      ctx.font = "500 12px IBM Plex Sans, sans-serif";
      ctx.textAlign = "center";
      ctx.fillText(def.name, def.x + def.w / 2, def.y - 12);
    }
  }

  if (world.fumes > 0.05 && hands.contacting) {
    ctx.save();
    ctx.globalAlpha = 0.18 * world.fumes;
    ctx.strokeStyle = "#d9d4c8";
    ctx.lineWidth = 1.2;
    for (let i = 0; i < 3; i++) {
      const y = hands.y - 18 - i * 10 - ((world.time * 18 + i * 7) % 26);
      ctx.beginPath();
      ctx.moveTo(hands.x - 8, y);
      ctx.quadraticCurveTo(hands.x + 6, y - 8, hands.x + 14, y - 16);
      ctx.stroke();
    }
    ctx.restore();
  }

  drawIron(ctx, hands.x, hands.y, useBench.getState().angle, world.tipC, hands.contacting);

  const bar = scenario.barUm / scenario.umPerPx;
  const bx = frame.x + 18;
  const by = frame.y + frame.h - 26;
  ctx.fillStyle = "#e6e1d4";
  ctx.fillRect(bx, by, bar, 2);
  ctx.fillRect(bx, by - 4, 1.5, 6);
  ctx.fillRect(bx + bar, by - 4, 1.5, 6);
  ctx.font = "12px IBM Plex Mono, ui-monospace, monospace";
  ctx.textAlign = "left";
  ctx.textBaseline = "alphabetic";
  const label = scenario.barUm >= 1000 ? `${scenario.barUm / 1000} mm` : `${scenario.barUm} µm`;
  ctx.fillText(label, bx, by - 8);

  ctx.restore();
}

function drawOnePad(ctx: CanvasRenderingContext2D, def: PadDef, rt: PadRuntime, time: number) {
  const cx = def.x + def.w / 2;
  const cy = def.y + def.h / 2;

  if (rt.burned > 0.04) {
    const g = ctx.createRadialGradient(cx, cy, 4, cx, cy, Math.max(def.w, def.h));
    g.addColorStop(0, `rgba(92, 42, 24, ${Math.min(0.85, rt.burned)})`);
    g.addColorStop(1, "rgba(92, 42, 24, 0)");
    ctx.fillStyle = g;
    ctx.fillRect(def.x - 20, def.y - 20, def.w + 40, def.h + 40);
  }

  ctx.save();
  if (rt.lift > 0.12) {
    ctx.fillStyle = "#140e0c";
    drawPadShape(ctx, def);
    ctx.fill();
    ctx.translate(-rt.lift * 18, -rt.lift * 12);
    ctx.rotate(-rt.lift * 0.35);
  }

  const heat = Math.max(0, Math.min(1, (rt.temp - 40) / 280));
  ctx.fillStyle = mix("#e3d3ae", "#f0b48a", heat);
  drawPadShape(ctx, def);
  ctx.fill();
  ctx.strokeStyle = "rgba(90, 62, 32, 0.45)";
  ctx.lineWidth = 1;
  ctx.stroke();

  if (rt.flux > 0.05) {
    ctx.fillStyle = `rgba(196, 148, 64, ${0.08 + rt.flux * 0.22})`;
    ctx.beginPath();
    ctx.ellipse(cx, cy, def.w * 0.72, def.h * 0.72, 0, 0, Math.PI * 2);
    ctx.fill();
    if (rt.temp > 145) {
      for (let i = 0; i < 4; i++) {
        const ph = (time * (0.7 + i * 0.13) + i * 0.37) % 1;
        const bx = cx + Math.sin(i * 2.2 + time) * def.w * 0.22;
        const by = cy + def.h * 0.25 - ph * def.h * 0.7;
        ctx.beginPath();
        ctx.strokeStyle = `rgba(236, 220, 170, ${(1 - ph) * rt.flux * 0.7})`;
        ctx.lineWidth = 1;
        ctx.arc(bx, by, 1.5 + ph * 2.2, 0, Math.PI * 2);
        ctx.stroke();
      }
    }
  }

  if (rt.solderMg > 0.02) {
    const liquid = rt.temp >= 217;
    const shiny = liquid || rt.wetting > 0.55;
    const rad = 6 + Math.sqrt(rt.solderMg) * 18;
    ctx.fillStyle = liquid ? "rgba(240, 236, 228, 0.96)" : shiny ? "#c5c8cc" : "#8d9196";
    ctx.beginPath();
    const rx = Math.min(def.w * 0.55, rad);
    const ry = Math.min(def.h * 0.5, rad * 0.72);
    ctx.ellipse(cx, cy, Math.max(5, rx), Math.max(4, ry), liquid ? 0 : 0.2, 0, Math.PI * 2);
    ctx.fill();
    if (shiny) {
      ctx.fillStyle = "rgba(255,255,255,0.55)";
      ctx.beginPath();
      ctx.ellipse(cx - rx * 0.2, cy - ry * 0.28, Math.max(2, rx * 0.22), Math.max(1.5, ry * 0.16), -0.5, 0, Math.PI * 2);
      ctx.fill();
    }
    if (rt.bridged) {
      ctx.strokeStyle = "rgba(220, 224, 228, 0.9)";
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(cx, cy);
      const nb = def.neighbors[0];
      ctx.lineTo(cx + (nb ? 28 : 20), cy);
      ctx.stroke();
    }
  }

  ctx.restore();
}

function drawIron(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  angle: number,
  tipC: number,
  contacting: boolean,
) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(-0.35);
  const heat = Math.max(0, Math.min(1, (tipC - 200) / 220));
  const shaft = ctx.createLinearGradient(0, -10, 0, 10);
  shaft.addColorStop(0, "#e4e7eb");
  shaft.addColorStop(0.45, "#9aa3ad");
  shaft.addColorStop(1, "#5e676f");
  ctx.fillStyle = shaft;
  ctx.beginPath();
  ctx.moveTo(16, -4);
  ctx.lineTo(340, -9);
  ctx.lineTo(340, 9);
  ctx.lineTo(16, 5);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = mix("#4a342c", "#ffd7b0", heat);
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(20, -6);
  ctx.lineTo(20, 6);
  ctx.closePath();
  ctx.fill();

  const flat = 1 - Math.min(1, Math.abs(angle - 45) / 40);
  ctx.fillStyle = mix("#2c2422", "#fff1d4", heat);
  ctx.beginPath();
  ctx.ellipse(1, 0, 5 + flat * 3, 7 + (1 - flat) * 3, 0, 0, Math.PI * 2);
  ctx.fill();
  if (contacting) {
    ctx.strokeStyle = `rgba(255, 214, 170, ${0.25 + heat * 0.45})`;
    ctx.lineWidth = 2;
    ctx.stroke();
  }
  ctx.restore();
}

function drawIr(ctx: CanvasRenderingContext2D, scenario: Scenario, world: World) {
  const { frame } = scenario;
  ctx.save();
  ctx.beginPath();
  ctx.rect(frame.x, frame.y, frame.w, frame.h);
  ctx.clip();
  ctx.fillStyle = "rgba(6, 10, 18, 0.78)";
  ctx.fillRect(frame.x, frame.y, frame.w, frame.h);
  ctx.fillStyle = tempRgb(world.planeC);
  ctx.globalAlpha = 0.38;
  ctx.fillRect(frame.x, frame.y, frame.w, frame.h);
  ctx.globalAlpha = 1;
  for (const def of scenario.pads) {
    const rt = world.pads.find((p) => p.id === def.id)!;
    const cx = def.x + def.w / 2;
    const cy = def.y + def.h / 2;
    const rad = Math.max(def.w, def.h) * 1.8;
    const g = ctx.createRadialGradient(cx, cy, 4, cx, cy, rad);
    g.addColorStop(0, tempRgb(rt.temp));
    g.addColorStop(1, "rgba(0,0,0,0)");
    ctx.fillStyle = g;
    ctx.fillRect(cx - rad, cy - rad, rad * 2, rad * 2);
    ctx.strokeStyle = "rgba(236,234,228,0.75)";
    ctx.lineWidth = 1.2;
    drawPadShape(ctx, def);
    ctx.stroke();
  }
  ctx.fillStyle = "#f4f1ea";
  ctx.font = "12px IBM Plex Mono, ui-monospace, monospace";
  ctx.textAlign = "left";
  ctx.fillText("IR  °C", frame.x + 16, frame.y + 22);
  ctx.restore();
  drawIron(ctx, hands.x, hands.y, useBench.getState().angle, world.tipC, hands.contacting);
}

function paint(canvas: HTMLCanvasElement) {
  const rect = canvas.getBoundingClientRect();
  if (rect.width < 2 || rect.height < 2) return;
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  const w = Math.floor(rect.width * dpr);
  const h = Math.floor(rect.height * dpr);
  if (canvas.width !== w || canvas.height !== h) {
    canvas.width = w;
    canvas.height = h;
  }
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.fillStyle = "#070808";
  ctx.fillRect(0, 0, rect.width, rect.height);
  const frame = session.scenario.frame;
  const cam = camera(rect.width, rect.height, frame);
  ctx.save();
  ctx.translate(cam.ox, cam.oy);
  ctx.scale(cam.scale, cam.scale);
  drawBoard(ctx, session.scenario, session.world);
  if (useBench.getState().ir) drawIr(ctx, session.scenario, session.world);
  ctx.restore();

  const g = ctx.createRadialGradient(
    rect.width / 2,
    rect.height / 2,
    Math.min(rect.width, rect.height) * 0.28,
    rect.width / 2,
    rect.height / 2,
    Math.max(rect.width, rect.height) * 0.62,
  );
  g.addColorStop(0, "rgba(0,0,0,0)");
  g.addColorStop(1, "rgba(0,0,0,0.5)");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, rect.width, rect.height);
}

export function Microscope() {
  const ref = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return;
    let raf = 0;
    let last = performance.now();
    let acc = 0;
    let published = 0;
    let wasArmed = false;

    const advance = (dt: number, now: number) => {
      const state = useBench.getState();
      if (state.phase === "run") {
        acc += dt;
        let flux = hands.flux;
        hands.flux = false;
        while (acc >= STEP) {
          stepFrame(STEP, flux);
          flux = false;
          acc -= STEP;
        }
      }
      paint(canvas);
      const feel =
        state.phase === "run"
          ? stepHaptics(
              hapticMem,
              session.world,
              session.scenario,
              hands.x,
              hands.y,
              hands.contacting,
              hands.pressureOverride ?? state.pressure,
              dt,
            )
          : stepHaptics(hapticMem, session.world, session.scenario, hands.x, hands.y, false, 0, dt);
      session.feel = feel;
      if (state.hapticsOn) {
        driveHaptics(feel, dt, true);
        wasArmed = true;
      } else if (wasArmed) {
        silenceHaptics();
        wasArmed = false;
      }
      if (now - published > 120) {
        published = now;
        useBench.getState().publish();
      }
    };

    benchLoop.run = (dt: number) => advance(dt, performance.now());

    const frame = (now: number) => {
      if (!benchLoop.xr) {
        const dt = Math.min(0.05, (now - last) / 1000);
        last = now;
        advance(dt, now);
      }
      raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(raf);
  }, []);

  const toBoard = (event: PointerEvent<HTMLCanvasElement>) => {
    const canvas = ref.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const cam = camera(rect.width, rect.height, session.scenario.frame);
    const x = (event.clientX - rect.left - cam.ox) / cam.scale;
    const y = (event.clientY - rect.top - cam.oy) / cam.scale;
    const f = session.scenario.frame;
    const inside = x >= f.x && y >= f.y && x <= f.x + f.w && y <= f.y + f.h;
    if (!inside) {
      hands.contacting = false;
      return;
    }
    hands.x = x;
    hands.y = y;
    hands.inside = true;
  };

  return (
    <canvas
      ref={ref}
      className="h-full w-full touch-none"
      aria-label="Microscope view of the board. Drag the iron. Hold to apply heat."
      onPointerDown={(event) => {
        event.currentTarget.setPointerCapture(event.pointerId);
        toBoard(event);
        if (useBench.getState().phase === "run") hands.contacting = true;
      }}
      onPointerMove={(event) => {
        toBoard(event);
        if (event.buttons === 0) hands.contacting = false;
      }}
      onPointerUp={() => {
        hands.contacting = false;
      }}
      onPointerCancel={() => {
        hands.contacting = false;
      }}
    />
  );
}
