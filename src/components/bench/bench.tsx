import { useEffect, useRef, useState, type PointerEvent } from "react";
import { gripIntensity, testPulse } from "@/lib/solder/haptics";
import { SCENARIOS } from "@/lib/solder/scenarios";
import type { Metric, PadDef, Sample } from "@/lib/solder/types";
import { hapticBus } from "./haptic-out";
import { Microscope } from "./microscope";
import { hands, hapticMem, contactMem, RECORD_KEY, session, useBench, type Records } from "./session";
import type { ContactResult } from "@/lib/solder/contact";
import { toggleHeadset } from "./xr-link";

function pressureWord(value: number): string {
  if (value < 0.34) return "Light";
  if (value < 0.55) return "Firm";
  return "Heavy";
}

function padStatus(def: PadDef): string {
  const rt = useBench.getState().snap.pads.find((p) => p.id === def.id);
  if (!rt) return "Open";
  if (rt.bridged) return "Bridge";
  if (rt.lift > 0.55) return "Lifted";
  if (def.wire && rt.wireCaptured) return "Captured";
  if (rt.wetting > 0.62 && rt.solderMg >= def.volLo && rt.lift < 0.25) return "Wet";
  if (rt.temp > 190) return "Hot";
  return "Open";
}

function statusClass(word: string): string {
  if (word === "Wet" || word === "Captured") return "text-ok";
  if (word === "Bridge" || word === "Lifted") return "text-danger";
  if (word === "Hot") return "text-warn";
  return "text-faint";
}

export function Bench() {
  const scenarioId = useBench((s) => s.scenarioId);
  const phase = useBench((s) => s.phase);
  const coach = useBench((s) => s.coach);
  const snap = useBench((s) => s.snap);
  const tipSet = useBench((s) => s.tipSet);
  const angle = useBench((s) => s.angle);
  const pressure = useBench((s) => s.pressure);
  const preheat = useBench((s) => s.preheat);
  const ir = useBench((s) => s.ir);
  const result = useBench((s) => s.result);
  const contact = useBench((s) => s.contact);
  const records = useBench((s) => s.records);
  const scenario = SCENARIOS.find((item) => item.id === scenarioId) ?? SCENARIOS[0];
  const active = scenario.pads.find((p) => p.id === snap.activeId) ?? scenario.pads[0];
  const activeRt = snap.pads.find((p) => p.id === active.id);

  useEffect(() => {
    try {
      const raw = localStorage.getItem(RECORD_KEY);
      if (!raw) return;
      const parsed = JSON.parse(raw) as Records;
      if (parsed && typeof parsed === "object") useBench.getState().setRecords(parsed);
    } catch {
      /* ignore */
    }
  }, []);

  useEffect(() => {
    const down = (event: KeyboardEvent) => {
      const tag = (event.target as HTMLElement | null)?.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA") return;
      if (event.code === "Space") {
        event.preventDefault();
        if (useBench.getState().phase === "run") hands.feeding = true;
      } else if (event.key === "f" || event.key === "F") {
        hands.flux = true;
      } else if (event.key === "i" || event.key === "I") {
        useBench.getState().toggleIr();
      } else if (event.key === "Enter") {
        useBench.getState().inspect();
      }
    };
    const up = (event: KeyboardEvent) => {
      if (event.code === "Space") hands.feeding = false;
    };
    window.addEventListener("keydown", down);
    window.addEventListener("keyup", up);
    window.__padline = {
      load: (id: string) => useBench.getState().load(id),
      spec: () => useBench.getState().applySpec(),
      inspect: () => useBench.getState().inspect(),
      flux: () => {
        hands.flux = true;
      },
      move: (x: number, y: number) => {
        hands.x = x;
        hands.y = y;
        hands.inside = true;
      },
      setContact: (value: boolean) => {
        hands.contacting = value;
      },
      setFeed: (value: boolean) => {
        hands.feeding = value;
      },
      read: () => ({
        score: useBench.getState().result?.score ?? null,
        letter: useBench.getState().result?.letter ?? null,
        passed: useBench.getState().result?.passed ?? null,
        phase: useBench.getState().phase,
        snap: useBench.getState().snap,
        coach: useBench.getState().coach.text,
        geometry: contactMem.latest,
      }),
    };
    return () => {
      window.removeEventListener("keydown", down);
      window.removeEventListener("keyup", up);
    };
  }, []);

  const record = records[scenario.id];

  return (
    <div className="flex min-h-dvh flex-col bg-bg text-fg md:h-dvh md:overflow-hidden">
      <header className="flex items-end justify-between gap-4 border-b border-line px-4 py-3">
        <div>
          <h1 className="text-lg font-medium tracking-tight">Padline</h1>
          <p className="text-sm text-muted">Microscope rework trainer</p>
        </div>
        <div className="text-right">
          <p className="text-sm font-medium">{scenario.title}</p>
          <p className="font-mono text-sm tabular-nums text-muted">
            {record ? `Best ${record.best} · ${record.attempts} attempts` : "No attempts yet"}
          </p>
        </div>
      </header>

      <div className="grid grid-cols-1 gap-3 p-3 md:min-h-0 md:flex-1 md:grid-cols-[240px_minmax(0,1fr)_300px]">
        <aside className="order-2 flex flex-col gap-3 md:order-1 md:min-h-0 md:overflow-y-auto">
          <div className="flex gap-2 overflow-x-auto md:flex-col md:overflow-visible">
            {SCENARIOS.map((item) => {
              const best = records[item.id]?.best;
              const on = item.id === scenario.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  aria-pressed={on}
                  onClick={() => useBench.getState().load(item.id)}
                  className={`flex min-h-11 shrink-0 items-center gap-3 rounded-sm px-3 py-2 text-left md:w-full ${
                    on ? "bg-subtle text-fg" : "text-muted"
                  }`}
                >
                  <span className="font-mono text-sm">{item.index}</span>
                  <span className="min-w-0 flex-1">
                    <span className="block text-sm font-medium">{item.title}</span>
                    <span className="block text-xs text-faint">{item.kicker}</span>
                  </span>
                  {typeof best === "number" ? (
                    <span className="font-mono text-sm tabular-nums">{best}</span>
                  ) : null}
                </button>
              );
            })}
          </div>
          <div className="rounded-xl bg-elevated p-4">
            <p className="text-xs font-medium tracking-wide text-faint">{scenario.kicker}</p>
            <h2 className="mt-1 text-base font-medium">{scenario.title}</h2>
            <p className="mt-2 text-sm text-muted">{scenario.brief}</p>
            <p className="mt-3 text-sm">{scenario.goal}</p>
            <p className="mt-2 font-mono text-xs text-faint">{scenario.spec}</p>
            <button
              type="button"
              onClick={() => useBench.getState().applySpec()}
              className="mt-3 min-h-11 w-full rounded-sm border border-line bg-subtle px-3 text-sm font-medium"
            >
              Load card spec
            </button>
          </div>
        </aside>

        <section className="order-1 flex flex-col gap-3 md:order-2 md:h-full md:min-h-0">
          <div className="relative h-96 overflow-hidden rounded-xl border border-line bg-scope md:h-auto md:min-h-0 md:flex-1">
            <Microscope />
            <div className="pointer-events-none absolute left-3 top-3 font-mono text-xs text-muted">
              10× · {scenario.spanNote}
            </div>
            <div className="pointer-events-none absolute bottom-3 right-3 font-mono text-xs tabular-nums text-muted">
              t {snap.time.toFixed(1)}s
            </div>
            {phase === "run" ? (
              <p className="pointer-events-none absolute bottom-3 left-3 font-mono text-xs text-muted">
                Aim from the trackpad.
              </p>
            ) : (
              <p className="pointer-events-none absolute bottom-3 left-3 max-w-[16rem] font-mono text-xs text-muted">
                Drag to turn the joint. Scroll to magnify.
              </p>
            )}
          </div>
          <Trackpad disabled={phase !== "run"} />
          <p
            className={`coach-swap rounded-lg border border-line bg-elevated px-3 py-2 text-sm ${
              coach.level === "danger"
                ? "text-danger"
                : coach.level === "warn"
                  ? "text-warn"
                  : coach.level === "good"
                    ? "text-ok"
                    : "text-fg"
            }`}
          >
            {coach.text}
          </p>
          <p className="font-mono text-xs leading-relaxed text-faint">{geometryLine(contact)}</p>
          <div className="flex flex-wrap gap-2">
            <HoldButton
              label="Feed solder"
              disabled={phase !== "run"}
              onHold={(down) => {
                hands.feeding = down && useBench.getState().phase === "run";
              }}
            />
            <button
              type="button"
              disabled={phase !== "run"}
              onClick={() => {
                hands.flux = true;
              }}
              className="min-h-11 rounded-sm border border-line bg-subtle px-4 text-sm font-medium disabled:opacity-40"
            >
              Flux
            </button>
            <button
              type="button"
              aria-pressed={ir}
              onClick={() => useBench.getState().toggleIr()}
              className={`min-h-11 rounded-sm border border-line px-4 text-sm font-medium ${
                ir ? "bg-accent text-accent-fg" : "bg-subtle"
              }`}
            >
              {ir ? "IR on" : "IR view"}
            </button>
            {phase === "run" ? (
              <button
                type="button"
                onClick={() => useBench.getState().inspect()}
                className="min-h-11 rounded-sm bg-accent px-4 text-sm font-medium text-accent-fg"
              >
                Inspect joint
              </button>
            ) : (
              <button
                type="button"
                onClick={() => useBench.getState().load(scenario.id)}
                className="min-h-11 rounded-sm bg-accent px-4 text-sm font-medium text-accent-fg"
              >
                Run again
              </button>
            )}
            <button
              type="button"
              onClick={() => useBench.getState().load(scenario.id)}
              className="min-h-11 rounded-sm px-3 text-sm text-muted"
            >
              Reset
            </button>
          </div>
          <p className="hidden text-xs text-faint md:block">
            Drag the trackpad to aim. Hold Heat to apply it. A mouse can still drag the picture. Space feeds, F fluxes, I toggles IR, Enter inspects.
          </p>
        </section>

        <aside className="order-3 flex flex-col gap-3 md:min-h-0 md:overflow-y-auto">
          {phase === "debrief" && result ? (
            <Debrief />
          ) : (
            <>
              <div className="rounded-xl bg-elevated p-4">
                <div className="flex items-center justify-between">
                  <h2 className="text-sm font-medium">Iron</h2>
                  <span className="font-mono text-sm tabular-nums text-muted">
                    {Math.round(snap.tipC)}°C
                  </span>
                </div>
                <Slider
                  label="Tip setpoint"
                  min={250}
                  max={420}
                  step={5}
                  value={tipSet}
                  unit="°C"
                  onChange={(n) => useBench.getState().setTip(n)}
                />
                <div className="mt-3 flex items-center gap-3">
                  <AngleMark deg={angle} />
                  <div className="min-w-0 flex-1">
                    <Slider
                      label="Face angle"
                      min={20}
                      max={75}
                      step={1}
                      value={angle}
                      unit="°"
                      onChange={(n) => useBench.getState().setAngle(n)}
                    />
                  </div>
                </div>
                <Slider
                  label="Pressure"
                  min={0.1}
                  max={0.9}
                  step={0.01}
                  value={pressure}
                  display={`${pressureWord(pressure)} ${Math.round(pressure * 100)}%`}
                  onChange={(n) => useBench.getState().setPressure(n)}
                />
                <Slider
                  label="Plane preheat"
                  min={25}
                  max={140}
                  step={5}
                  value={preheat}
                  unit="°C"
                  onChange={(n) => useBench.getState().setPreheat(n)}
                />
              </div>

              <div className="rounded-xl bg-elevated p-4">
                <h2 className="text-sm font-medium">Thermal RC</h2>
                <p className="mt-1 font-mono text-xs text-faint">SAC305 liquidus 217°C · tip, pad, plane, die</p>
                <div className="mt-3 flex flex-col gap-2">
                  <Rail label="Tip" value={snap.tipC} />
                  <Rail label="Pad" value={activeRt?.temp ?? 25} mark={217} />
                  <Rail label="Plane" value={snap.planeC} />
                  <Rail label={scenario.dieName} value={snap.dieC} mark={scenario.dieK >= 0.05 ? scenario.dieLimit : undefined} />
                </div>
                <p className="mt-3 font-mono text-xs tabular-nums text-muted">
                  {active.name} · eq {Math.round(activeRt?.eq ?? 25)}°C · sens{" "}
                  {(activeRt?.sens ?? 0).toFixed(2)} °/° · flux {Math.round((activeRt?.flux ?? 0) * 100)}%
                </p>
                <ul className="mt-3 flex flex-col gap-1">
                  {scenario.pads
                    .filter((p) => p.target)
                    .map((p) => {
                      const word = padStatus(p);
                      return (
                        <li key={p.id} className="flex items-center justify-between text-sm">
                          <span className="text-muted">{p.name}</span>
                          <span className={`font-mono text-xs ${statusClass(word)}`}>{word}</span>
                        </li>
                      );
                    })}
                </ul>
              </div>
              <HapticPanel />
            </>
          )}
        </aside>
      </div>
    </div>
  );
}

function HapticPanel() {
  const armed = useBench((s) => s.hapticsOn);
  const feel = useBench((s) => s.feel);
  const [note, setNote] = useState("Arm the bus, then hold the iron on a pad. The grip bar is what a headset motor plays.");
  const [linked, setLinked] = useState(false);
  const sink = !armed
    ? "Disarmed"
    : hapticBus.sink === "grip"
      ? "Headset grip"
      : hapticBus.sink === "rumble"
        ? "Dual-rumble controller"
        : hapticBus.sink === "vibrate"
          ? "Device vibration"
          : "No actuator on this device";

  return (
    <div className="rounded-xl bg-elevated p-4">
      <div className="flex items-center justify-between gap-3">
        <h2 className="text-sm font-medium">Haptic bus</h2>
        <span className="font-mono text-xs text-faint">{sink}</span>
      </div>
      <p className="mt-2 text-sm text-muted">{feel.label}</p>
      <div className="mt-3 flex flex-col gap-2">
        <Channel label="Strong" hint="Force and shocks" value={feel.strong} />
        <Channel label="Weak" hint="Pad heat" value={feel.weak} />
        <Channel label="Grip" hint="Headset motor" value={gripIntensity(feel)} />
      </div>
      <div className="mt-3 flex flex-wrap gap-2">
        <button
          type="button"
          aria-pressed={armed}
          onClick={() => useBench.getState().toggleHaptics()}
          className={`min-h-11 rounded-sm px-3 text-sm font-medium ${
            armed ? "bg-accent text-accent-fg" : "border border-line bg-subtle"
          }`}
        >
          {armed ? "Haptics armed" : "Arm haptics"}
        </button>
        <button
          type="button"
          onClick={() => {
            if (!useBench.getState().hapticsOn) useBench.getState().toggleHaptics();
            testPulse(hapticMem);
          }}
          className="min-h-11 rounded-sm border border-line bg-subtle px-3 text-sm font-medium"
        >
          Pulse
        </button>
        <button
          type="button"
          aria-pressed={linked}
          onClick={() => {
            const canvas = document.querySelector("canvas");
            if (!(canvas instanceof HTMLCanvasElement)) return;
            if (!useBench.getState().hapticsOn) useBench.getState().toggleHaptics();
            void toggleHeadset(canvas).then((msg) => {
              setNote(msg);
              setLinked(msg.startsWith("Linked"));
            });
          }}
          className={`min-h-11 rounded-sm px-3 text-sm font-medium ${
            linked ? "bg-accent text-accent-fg" : "border border-line bg-subtle"
          }`}
        >
          {linked ? "Unlink headset" : "Headset"}
        </button>
      </div>
      <p className="mt-3 text-xs text-faint">{note}</p>
    </div>
  );
}

function Channel({ label, hint, value }: { label: string; hint: string; value: number }) {
  return (
    <div>
      <div className="flex items-center justify-between text-xs text-muted">
        <span>{label}</span>
        <span className="text-faint">{hint}</span>
      </div>
      <div className="mt-1 h-1 rounded-full bg-subtle">
        <div className="h-1 rounded-full bg-accent" style={{ width: `${Math.round(value * 100)}%` }} />
      </div>
    </div>
  );
}

function Slider({
  label,
  min,
  max,
  step,
  value,
  unit,
  display,
  onChange,
}: {
  label: string;
  min: number;
  max: number;
  step: number;
  value: number;
  unit?: string;
  display?: string;
  onChange: (n: number) => void;
}) {
  const id = label.replace(/\s+/g, "-").toLowerCase();
  const shown = display ?? `${Math.round(value)}${unit ?? ""}`;
  return (
    <label htmlFor={id} className="mt-3 block">
      <span className="flex items-center justify-between text-sm text-muted">
        <span>{label}</span>
        <span className="font-mono tabular-nums text-fg">{shown}</span>
      </span>
      <input
        id={id}
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(event) => onChange(Number(event.target.value))}
        className="mt-1 w-full"
      />
    </label>
  );
}

const TRACK_GAIN = 1.8;

function Trackpad({ disabled }: { disabled: boolean }) {
  const last = useRef<{ x: number; y: number } | null>(null);

  const nudge = (event: PointerEvent<HTMLDivElement>) => {
    if (!last.current || disabled || useBench.getState().phase !== "run") return;
    const dx = event.clientX - last.current.x;
    const dy = event.clientY - last.current.y;
    last.current = { x: event.clientX, y: event.clientY };
    const frame = session.scenario.frame;
    hands.x = Math.min(frame.x + frame.w, Math.max(frame.x, hands.x + dx * TRACK_GAIN));
    hands.y = Math.min(frame.y + frame.h, Math.max(frame.y, hands.y + dy * TRACK_GAIN));
    hands.inside = true;
  };

  return (
    <div className="flex gap-2">
      <div
        role="application"
        aria-label="Trackpad. Drag to move the iron. Your finger stays off the joint."
        className={`flex h-32 min-w-0 flex-1 touch-none flex-col items-center justify-center rounded-xl border border-line bg-subtle ${
          disabled ? "opacity-40" : ""
        }`}
        onPointerDown={(event) => {
          if (disabled) return;
          event.currentTarget.setPointerCapture(event.pointerId);
          last.current = { x: event.clientX, y: event.clientY };
        }}
        onPointerMove={nudge}
        onPointerUp={() => {
          last.current = null;
        }}
        onPointerCancel={() => {
          last.current = null;
        }}
      >
        <span className="font-mono text-xs text-faint">Trackpad</span>
        <span className="mt-1 text-sm text-muted">Drag to move the iron</span>
      </div>
      <HoldButton
        label="Heat"
        disabled={disabled}
        tall
        onHold={(down) => {
          hands.contacting = down && useBench.getState().phase === "run";
        }}
      />
    </div>
  );
}

function HoldButton({
  label,
  disabled,
  tall,
  onHold,
}: {
  label: string;
  disabled?: boolean;
  tall?: boolean;
  onHold: (down: boolean) => void;
}) {
  return (
    <button
      type="button"
      disabled={disabled}
      onPointerDown={(event) => {
        if (disabled) return;
        event.currentTarget.setPointerCapture(event.pointerId);
        onHold(true);
      }}
      onPointerUp={() => onHold(false)}
      onPointerCancel={() => onHold(false)}
      onPointerLeave={(event) => {
        if (event.buttons === 0) onHold(false);
      }}
      className={`rounded-xl border border-line bg-subtle text-sm font-medium disabled:opacity-40 ${
        tall ? "h-32 w-20 shrink-0" : "min-h-11 px-4"
      }`}
    >
      {label}
    </button>
  );
}

function AngleMark({ deg }: { deg: number }) {
  const rad = (deg * Math.PI) / 180;
  const x2 = 28 - Math.cos(rad) * 24;
  const y2 = 32 - Math.sin(rad) * 24;
  return (
    <svg viewBox="0 0 48 36" className="h-11 w-12 shrink-0" aria-hidden="true">
      <line x1="2" y1="32" x2="46" y2="32" className="stroke-line" strokeWidth="1.5" />
      <line x1="28" y1="32" x2={x2} y2={y2} className="stroke-fg" strokeWidth="1.75" />
    </svg>
  );
}

function Rail({ label, value, mark }: { label: string; value: number; mark?: number }) {
  const pct = Math.max(0, Math.min(100, ((value - 25) / 375) * 100));
  const markPct = mark ? Math.max(0, Math.min(100, ((mark - 25) / 375) * 100)) : null;
  return (
    <div className="grid grid-cols-[4.5rem_1fr_3rem] items-center gap-2">
      <span className="text-sm text-muted">{label}</span>
      <span className="relative h-1 rounded-full bg-subtle">
        <span className="absolute inset-y-0 left-0 rounded-full bg-accent" style={{ width: `${pct}%` }} />
        {markPct !== null ? (
          <span className="absolute top-[-3px] h-2.5 w-px bg-warn" style={{ left: `${markPct}%` }} />
        ) : null}
      </span>
      <span className="text-right font-mono text-sm tabular-nums">{Math.round(value)}</span>
    </div>
  );
}

function Debrief() {
  const result = useBench((s) => s.result);
  const scenarioId = useBench((s) => s.scenarioId);
  if (!result) return null;
  const scenario = SCENARIOS.find((item) => item.id === scenarioId) ?? SCENARIOS[0];
  const next = SCENARIOS[(SCENARIOS.findIndex((item) => item.id === scenario.id) + 1) % SCENARIOS.length];
  const trace = decimate(session.traces);

  return (
    <div className="rounded-xl bg-elevated p-4">
      <p className="text-xs font-medium tracking-wide text-faint">Inspection</p>
      <div className="mt-1 flex items-baseline gap-3">
        <p className="font-mono text-3xl font-medium tabular-nums tracking-tight">{result.score}</p>
        <p className="text-lg text-muted">{result.letter}</p>
        <p className={`text-sm ${result.passed ? "text-ok" : "text-danger"}`}>
          {result.passed ? "Pass" : "Below 75"}
        </p>
      </div>
      <p className="mt-3 text-sm font-medium">{result.primary.title}</p>
      <p className="mt-1 text-sm text-muted">{result.primary.drill}</p>
      <div className="mt-4 flex flex-col gap-2">
        {result.metrics.map((metric) => (
          <MetricRow key={metric.id} metric={metric} />
        ))}
      </div>
      <h3 className="mt-4 text-sm font-medium">Thermal trace</h3>
      <Trace samples={trace} />
      <p className="mt-1 text-xs text-faint">Pad, plane, and {scenario.dieName.toLowerCase()} over the attempt.</p>
      <h3 className="mt-4 text-sm font-medium">Pad spectrum</h3>
      <Spectrum bins={result.spectrum} />
      <p className="mt-2 text-xs text-muted">{result.note}</p>
      <div className="mt-4 flex flex-col gap-2">
        <button
          type="button"
          onClick={() => useBench.getState().load(scenario.id)}
          className="min-h-11 rounded-sm bg-accent px-4 text-sm font-medium text-accent-fg"
        >
          Run again
        </button>
        <button
          type="button"
          onClick={() => useBench.getState().load(next.id)}
          className="min-h-11 rounded-sm border border-line px-4 text-sm font-medium"
        >
          Next board · {next.title}
        </button>
      </div>
    </div>
  );
}

function MetricRow({ metric }: { metric: Metric }) {
  return (
    <div>
      <div className="flex items-center justify-between text-xs text-muted">
        <span>{metric.label}</span>
        <span className="font-mono tabular-nums text-fg">{Math.round(metric.value * 100)}</span>
      </div>
      <div className="mt-1 h-1 rounded-full bg-subtle">
        <div className="h-1 rounded-full bg-accent" style={{ width: `${Math.round(metric.value * 100)}%` }} />
      </div>
    </div>
  );
}

function geometryLine(contact: ContactResult | null): string {
  if (!contact) return "Geometry idle. The button still heats the pad.";
  const where = contact.surface === "pad" && contact.padId ? `copper ${contact.padId}` : contact.surface;
  const sep = contact.separation === null ? "—" : contact.separation.toFixed(3);
  const legacy = contact.legacyPadId ? `ellipse ${contact.legacyPadId}` : "ellipse miss";
  return `Geometry ${contact.status} · ${where} · sep ${sep} · ${legacy}. Button still heats. Not force.`;
}

function decimate(samples: Sample[]): Sample[] {
  if (samples.length <= 120) return samples;
  const step = Math.ceil(samples.length / 120);
  const out: Sample[] = [];
  for (let i = 0; i < samples.length; i += step) out.push(samples[i]);
  return out;
}

function Trace({ samples }: { samples: Sample[] }) {
  if (samples.length < 2) {
    return <p className="mt-2 text-xs text-faint">No curve yet. Heat a pad before you inspect.</p>;
  }
  const mapY = (value: number) => 38 - ((value - 25) / 375) * 34;
  const line = (pick: (sample: Sample) => number) =>
    samples.map((sample, index) => `${(index / (samples.length - 1)) * 100},${mapY(pick(sample))}`).join(" ");
  return (
    <svg viewBox="0 0 100 40" className="mt-2 h-16 w-full" role="img" aria-label="Temperature trace">
      <polyline fill="none" points={line((s) => s.planeC)} className="stroke-faint" strokeWidth="0.8" />
      <polyline fill="none" points={line((s) => s.dieC)} className="stroke-danger" strokeWidth="0.8" />
      <polyline fill="none" points={line((s) => s.padC)} className="stroke-fg" strokeWidth="1.1" />
    </svg>
  );
}

function Spectrum({ bins }: { bins: number[] }) {
  return (
    <div className="mt-2 flex h-10 items-end gap-1" aria-hidden="true">
      {bins.map((bin, index) => (
        <span key={index} className="flex-1 rounded-sm bg-accent" style={{ height: `${Math.max(8, bin * 100)}%` }} />
      ))}
    </div>
  );
}

declare global {
  interface Window {
    __padline?: {
      load: (id: string) => void;
      spec: () => void;
      inspect: () => void;
      flux: () => void;
      move: (x: number, y: number) => void;
      setContact: (value: boolean) => void;
      setFeed: (value: boolean) => void;
      read: () => {
        score: number | null;
        letter: string | null;
        passed: boolean | null;
        phase: string;
        snap: ReturnType<typeof useBench.getState>["snap"];
        coach: string;
        geometry: ContactResult | null;
      };
    };
  }
}
