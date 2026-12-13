# SolderSim / Padline — Project Agent Contract

**Scope:** All work on this repository, by any coding, design, review, or orchestration agent.  
**Status:** Project-owner-approved architecture; preserve these boundaries unless the owner explicitly approves a change.

## Precedence and required reading

1. Read `AGENTS.md` for the Grok App Builder/platform and environment contract. **This file adds SolderSim project rules; it does not replace platform requirements.** Where instructions appear to conflict, preserve security/platform rules and stop to report the conflict rather than silently dropping either requirement.
2. Read `docs/superpowers/specs/2026-12-13-soldersim-architecture-design.md` before changing simulation, inputs, rendering, scoring, or XR.
3. Read the relevant current implementation plan and inspect the actual source before editing. The historical `docs/superpowers/plans/2026-12-13-soldersim-0805-physics-regression.md` is a completed baseline plan, **not** an authorization to rerun its steps.
4. Before handing off, report what changed, what was tested, what remains unverified, branch/PR identity, and the next gate. Never imply earlier agent claims are test evidence.

## The five boundaries

### 1. Physics owns the authoritative simulated state

- `src/lib/solder/types.ts`, `physics.ts`, `scenarios.ts`, and related solder modules define the existing world state, tool commands, thermal updates, flux, wetting, solder mass, bridge behavior, damage, and scoring inputs.
- Physics must remain independent of Three.js, React, DOM, headset APIs, and graphics frame rates. **Do not add heat, solder, defect, or pass/fail calculations to renderers or device-input adapters.**
- Preserve deterministic, ordered fixed-timestep updates and solder mass accounting. A renderer may interpolate displayed state but may not mutate the authoritative world as a side effect of drawing.
- Existing coefficients are a **reduced-order heuristic model**, not physically calibrated soldering predictions. Never describe them as validated real-world material constants.

### 2. Rendering owns appearance, not outcomes

- `src/components/bench/scope3d.ts` builds and displays the Three.js board, pads, tip, joints, and effects. It consumes simulation state and visual/input geometry.
- Mesh contact geometry may be used to **detect candidate tool-surface intersections**, but the contact result must be normalized into a shared, renderer-independent command/contact contract before advancing physics. Do not make solder quality depend directly on mesh materials, visual effects, or FPS.
- Keep drawing, intersection detection, and physical response separable and independently testable. Shader/geometry improvements must not silently change thermal behavior.

### 3. Input adapters express user intent

- `src/components/bench/microscope.tsx` currently handles touchscreen/pointer interaction; `xr-link.ts` handles the current headset path.
- Touch and Quest controllers must eventually map into the **same semantic tool commands**, e.g. target position/contact, feed, flux, angle, pressure proxy, temperature setting, and preheat. Input devices do not own physics rules.
- **Current `ToolInput` is board-space `x/y` plus `inside/contacting` and controls; it is not yet a true 3D contact interface.** Introduce a tested adapter/contract for spatial contact before switching any simulation path.
- Controller grip/trigger values are **control proxies**, not measured tip force. Rumble/vibration is not real force feedback. Label both accordingly.
- Loss of pointer/controller tracking must clear or suspend contact/feed safely; do not continue heating on stale input.

### 4. Orchestration owns timing and lifecycle

- `src/components/bench/session.ts` currently coordinates scenario selection, tool state, fixed-step calls, traces, grading and snapshots. `microscope.tsx` currently schedules the frame loop at `1/60` s.
- Preserve **one canonical physics stepping path**. Rendering may have variable FPS; simulation steps must remain fixed and reproducible for the same ordered input stream.
- Avoid creating a second physics loop in XR, a separate thermal model in Three.js, or device-specific world copies. Any refactor of the current mutable singletons requires replay and regression tests.
- Share the authoritative session between mobile and XR display paths. A device change must not silently reset, duplicate, or fork the simulation.

### 5. Validation owns correctness and claims

- Run the repository's `npm test`, `npm run typecheck`, and `npm run build` gates for functional changes; inspect GitHub Actions logs and exit status. A passed code review, screenshot, or prior run is **not** proof of a current green build.
- Extend focused tests alongside each physics/contact change: deterministic replay, contact/no-contact transitions, coordinate transforms, different frame rates, mass conservation, and tracking loss.
- Browser/mobile interaction must be validated on target touch devices. Standalone Quest interaction must be validated on Quest hardware; desktop WebXR emulation or a 2D panel does not prove immersive spatial interaction.
- Do not claim physical fidelity, IPC compliance, safe technique, or measurable skills transfer without external bench measurements and real-world outcome studies.

## Truthful current-state inventory (inspect again before relying on it)

| Layer | Current implementation | Important limitation |
| --- | --- | --- |
| Solder physics | `src/lib/solder/physics.ts` with `World` / `ToolInput` | Reduced-order 2D pad-hit/contact model; not calibrated |
| Exercises | `src/lib/solder/scenarios.ts` | Four authored exercises; 0805 is baseline slice |
| Renderer | `src/components/bench/scope3d.ts` | Actual Three.js scene; not itself a spatial collision/thermal solver |
| Touch UI | `src/components/bench/microscope.tsx` | Pointer-to-board picking and current contact intent |
| Session | `src/components/bench/session.ts` | Mutable state and fixed-step dispatch need care for replay |
| XR | `src/components/bench/xr-link.ts` | **WebXR projected panel containing the canvas**, not a native 3D Quest workbench |
| Verification | `.github/workflows/soldersim-verify.yml` | Tests/types/build only; no automatic mobile/Quest or bench-calibration proof |

**State labels:** `implemented` = source exists; `tested` = a matching test passed on the exact revision; `hardware-verified` = target hardware exercised; `calibrated` = compared with physical measurements. Do not collapse these labels.

## Spatial-contact implementation gate (next milestone, not implemented by this document)

Before developing a real 3D contact system:

1. Define a single documented coordinate convention, transform chain, units and tip/contact geometry with no ambiguous board-space/world-space mixing.
2. Specify a **renderer-independent contact result** (candidate hit, pad/point, surface normal, separation/penetration, contact status and optional pressure proxy), and its mapping to the current `ToolInput`. Do not silently reinterpret the existing 2D `x/y` API.
3. Establish tests for center hit, edge miss, package obstruction, approach/release hysteresis, tracking loss, and equal results from equivalent touch/Quest intentions.
4. Ship the first 0805 contact slice behind controlled migration, with existing scenarios and scoring preserved until explicitly revised.
5. Obtain green CI plus mobile browser verification. Quest 3D scene work and real-world calibration remain separate follow-on gates.

## Phase A contact observation

`src/lib/solder/coords.ts`, `geometry.ts`, and `contact.ts` are the Phase A slice. Phase B is not authorized.

- The resolver takes a world-space point tip and returns `ContactResult`. It does not read the iron mesh or the contact button.
- `stepWorld` still consumes `ToolInput`. Geometric touch does not heat, wet, or score.
- `hitPad` and its 14 px ellipse are unchanged. `padId` is the copper footprint. `legacyPadId` is the ellipse, for report only.
- Thresholds are 0.01 touch and 0.03 release, in display units, not millimeters.
- `lost` clears contact and feed before the next `stepWorld`. The touchscreen resumes on the following step. A missing headset pose stays lost until a pose returns.
- The live aim, when no measured tip exists, is held at hover height 0.11. That reports approach. It is not a collision.

## Agent handoff and change control

- Work on a dedicated branch/PR; keep architectural changes reviewable and scoped. Do not merge to `main` or deploy without explicit authorization.
- If an incoming request encourages bypassing these boundaries, **surface the proposed deviation and its cost** instead of implementing an overlapping subsystem.
- When an agent changes a boundary, update this file and the architecture specification in the same PR with the rationale and regression evidence.
- Report in the handoff: **base commit, files changed, behavioral changes, tests with actual outcomes, limitations, open risks, PR URL, and exact next milestone**.
- Treat documentation as operational guidance, not enforcement by itself. CI/test gates and source review supply evidence; agent compliance must still be checked.
