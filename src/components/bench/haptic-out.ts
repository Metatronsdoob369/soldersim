import { gripIntensity, type HapticFeel } from "@/lib/solder/haptics";
import { headsetLinked, xrPads } from "./xr-link";

export type HapticSink = "idle" | "rumble" | "vibrate" | "grip" | "none";

export const hapticBus: { sink: HapticSink; feel: HapticFeel } = {
  sink: "none",
  feel: { strong: 0, weak: 0, label: "Grip is quiet.", event: null, eventAge: 10 },
};

type PulseActuator = GamepadHapticActuator & {
  pulse?: (intensity: number, duration: number) => Promise<boolean>;
};

function actuatorOf(pad: Gamepad): PulseActuator | null {
  if (pad.vibrationActuator) return pad.vibrationActuator;
  const extra = pad as Gamepad & { hapticActuators?: PulseActuator[] };
  return extra.hapticActuators?.[0] ?? null;
}

let lastPlay = 0;
let lastBuzz = 0;
let lastGrip = 0;
let gripHot = false;

function pattern(event: string | null): number[] {
  if (event === "lift") return [50, 30, 90];
  if (event === "die") return [28, 24, 28, 24, 28];
  if (event === "bridge") return [36, 40, 36];
  if (event === "capture") return [18];
  if (event === "liquidus") return [26];
  return [22];
}

function resetActuator(pad: Gamepad): void {
  void actuatorOf(pad)?.reset().catch(() => {});
}

function pulseGrip(pad: Gamepad, intensity: number, duration: number, feel: HapticFeel): void {
  const act = actuatorOf(pad);
  if (!act) return;
  if (act.pulse) {
    void act.pulse(intensity, duration).catch(() => {});
    return;
  }
  void act
    .playEffect("dual-rumble", {
      duration,
      strongMagnitude: Math.min(1, feel.strong),
      weakMagnitude: Math.min(1, feel.weak),
    })
    .catch(() => {});
}

function driveGrip(feel: HapticFeel, now: number, edge: boolean): boolean {
  const linked = headsetLinked() || xrPads.length > 0;
  if (!linked) {
    gripHot = false;
    return false;
  }
  const intensity = gripIntensity(feel);
  if (intensity < 0.04) {
    if (gripHot) {
      gripHot = false;
      for (const entry of xrPads) resetActuator(entry.pad);
    }
    return true;
  }
  if (xrPads.length === 0) return true;
  if (!edge && now - lastGrip < 40) return true;
  lastGrip = now;
  gripHot = true;
  const alarm = feel.event === "die" || feel.event === "bridge" || feel.event === "lift";
  const anyLive = xrPads.some((entry) => entry.live);
  for (const entry of xrPads) {
    const scale = alarm || !anyLive || entry.live ? 1 : 0.28;
    pulseGrip(entry.pad, Math.min(1, intensity * scale), edge ? 70 : 60, feel);
  }
  return true;
}

export function driveHaptics(feel: HapticFeel, dt: number, armed: boolean): void {
  hapticBus.feel = feel;
  if (!armed) {
    if (gripHot) silenceHaptics();
    hapticBus.sink = "idle";
    return;
  }
  const now = performance.now();
  const edge = Boolean(feel.event) && feel.eventAge <= dt + 0.002;
  const canVibrate = typeof navigator !== "undefined" && typeof navigator.vibrate === "function";
  if (canVibrate && edge && feel.event) navigator.vibrate(pattern(feel.event));
  else if (canVibrate && feel.weak > 0.42 && now - lastBuzz > 280) {
    lastBuzz = now;
    navigator.vibrate(16);
  }

  let rumbled = false;
  if (now - lastPlay > 80 || edge) {
    lastPlay = now;
    const pads = navigator.getGamepads?.() ?? [];
    for (const pad of pads) {
      if (!pad) continue;
      const act = actuatorOf(pad);
      if (!act) continue;
      rumbled = true;
      void act
        .playEffect("dual-rumble", {
          duration: 110,
          strongMagnitude: feel.strong,
          weakMagnitude: feel.weak,
        })
        .catch(() => {});
    }
  }
  const grip = driveGrip(feel, now, edge);
  hapticBus.sink = grip ? "grip" : rumbled ? "rumble" : canVibrate && (edge || feel.weak > 0.42) ? "vibrate" : "none";
}

export function silenceHaptics(): void {
  gripHot = false;
  if (typeof navigator === "undefined") return;
  navigator.vibrate?.(0);
  const pads = navigator.getGamepads?.() ?? [];
  for (const pad of pads) {
    if (!pad) continue;
    resetActuator(pad);
  }
  for (const entry of xrPads) resetActuator(entry.pad);
  hapticBus.sink = "idle";
}