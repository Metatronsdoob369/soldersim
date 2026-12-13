import { useEffect, useRef, type PointerEvent } from "react";
import { stepHaptics } from "@/lib/solder/haptics";
import { driveHaptics, silenceHaptics } from "./haptic-out";
import { createScope, type ScopeView } from "./scope3d";
import { benchLoop, hands, hapticMem, session, stepFrame, useBench } from "./session";

const STEP = 1 / 60;

export function Microscope() {
  const ref = useRef<HTMLCanvasElement>(null);
  const scopeRef = useRef<ScopeView | null>(null);
  const orbiting = useRef(false);
  const lastPointer = useRef({ x: 0, y: 0 });

  useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return;
    const scope = createScope(canvas);
    scopeRef.current = scope;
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
      const inspecting = state.phase !== "run";
      scope.render({
        scenario: session.scenario,
        world: session.world,
        x: hands.x,
        y: hands.y,
        angle: state.angle,
        pressure: hands.pressureOverride ?? state.pressure,
        contacting: hands.contacting && !inspecting,
        ir: state.ir,
        inspecting,
      });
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

    const onWheel = (event: WheelEvent) => {
      if (useBench.getState().phase === "run") return;
      event.preventDefault();
      scope.zoomBy(event.deltaY);
    };
    canvas.addEventListener("wheel", onWheel, { passive: false });

    return () => {
      cancelAnimationFrame(raf);
      canvas.removeEventListener("wheel", onWheel);
      scope.dispose();
      scopeRef.current = null;
    };
  }, []);

  const aim = (event: PointerEvent<HTMLCanvasElement>) => {
    const canvas = ref.current;
    const scope = scopeRef.current;
    if (!canvas || !scope) return false;
    const rect = canvas.getBoundingClientRect();
    const hit = scope.pickClient(event.clientX, event.clientY, rect);
    if (!hit) {
      hands.contacting = false;
      hands.inside = false;
      return false;
    }
    const f = session.scenario.frame;
    const inside = hit.x >= f.x && hit.y >= f.y && hit.x <= f.x + f.w && hit.y <= f.y + f.h;
    if (!inside) {
      hands.contacting = false;
      hands.inside = false;
      return false;
    }
    hands.x = hit.x;
    hands.y = hit.y;
    hands.inside = true;
    return true;
  };

  return (
    <canvas
      ref={ref}
      className="h-full w-full touch-none"
      aria-label="Microscope view of the board. During a run, move the iron from the trackpad so a finger does not cover the joint. After inspect, drag to orbit."
      onPointerDown={(event) => {
        if (useBench.getState().phase === "run" && event.pointerType === "touch") return;
        event.currentTarget.setPointerCapture(event.pointerId);
        lastPointer.current = { x: event.clientX, y: event.clientY };
        if (useBench.getState().phase !== "run") {
          orbiting.current = true;
          return;
        }
        orbiting.current = false;
        if (aim(event)) hands.contacting = true;
      }}
      onPointerMove={(event) => {
        if (useBench.getState().phase === "run" && event.pointerType === "touch") return;
        if (orbiting.current && useBench.getState().phase !== "run") {
          const dx = event.clientX - lastPointer.current.x;
          const dy = event.clientY - lastPointer.current.y;
          lastPointer.current = { x: event.clientX, y: event.clientY };
          scopeRef.current?.orbit(dx, dy);
          return;
        }
        aim(event);
        if (event.buttons === 0) hands.contacting = false;
      }}
      onPointerUp={() => {
        orbiting.current = false;
        hands.contacting = false;
      }}
      onPointerCancel={() => {
        orbiting.current = false;
        hands.contacting = false;
      }}
    />
  );
}
