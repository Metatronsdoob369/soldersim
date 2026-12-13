# SolderSim Architecture — Approved Baseline (2026-12-13)

**Status:** Product-owner approved. **Source baseline:** `main` at `1ee17674bc5ea0d3c052fe2ef039a24d02c2203b`.

## Purpose and target devices
SolderSim teaches soldering process skills and ultimately seeks measurable transfer to physical work. **Mobile touchscreen first**, **Meta Quest standalone with handheld controllers second**. Both must use a shared TypeScript physics core; Three.js renders physical state; IWSDK/WebXR is the intended immersive-Quest layer.

## Verified existing source
- `src/lib/solder/physics.ts`: reduced-order temperature, flux, wetting, solder, bridge and damage model, fixed simulation update.
- `src/lib/solder/scenarios.ts`: 0805, 0.4 mm row, BGA proxy and sense-wire exercises.
- `src/lib/solder/grade.ts`: assessment heuristics.
- `src/components/bench/session.ts`: Zustand state, fixed steps and telemetry.
- `src/components/bench/microscope.tsx`, `scope3d.ts`: real Three.js PCB and tip visualization, with mobile touch and post-exercise orbit.
- `src/components/bench/xr-link.ts`: a WebXR 2D panel showing the 3D canvas, **not yet a spatial 3D solder workstation**.

## Engineering constraints
1. Preserve the current working app and 0805 task. Never replace the existing physics solely to add a renderer.
2. A physical model — rather than cosmetic animation — controls state. All scalar values must be clearly labeled heuristic/provisional until bench-calibrated.
3. The solver must be renderer-independent, deterministic for identical ordered commands and fixed timestep, and conserve solder accounting when material moves between pads.
4. Touchscreen and Quest controls are input adapters. Neither reports actual tip force without calibrated force-sensing hardware; Quest rumble is not force feedback.
5. Physical-model upgrades (enthalpy, contact, wetting and geometry) require tests, calibration fixtures and review; no fabricated accuracy, IPC certification or transfer claim.
6. Quest spatial mode must be tested on standalone hardware. Browser and desktop smoke tests are not proof of Quest operation.

## Milestone order
- **M1 baseline:** deterministic 0805 regression tests; repair demonstrated conservation errors without changing unrelated UI.
- **M2:** validate touch/controller-to-pad coordinates and Three.js rendering on mobile.
- **M3:** actual spatial Quest scene through IWSDK/WebXR, with tracking-loss safety and input parity.
- **M4:** real coupon measurements and independently assessed real-skill transfer.

This document records decisions and verified source structure. It does not represent empirical validation of current soldering physics.
