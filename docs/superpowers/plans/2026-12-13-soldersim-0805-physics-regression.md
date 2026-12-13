# SolderSim 0805 Physics Baseline Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Establish deterministic, regression-tested 0805 solder behavior and prevent mass creation on bridges, without changing the current Three.js UI or Quest prototype.

**Architecture:** Keep the existing `src/lib/solder` engine. Add native Node TypeScript tests and a minimal bridge mass-transfer correction. Leave calibration and spatial Quest as separate milestones.

**Tech Stack:** Node 22+ native test runner (`--experimental-strip-types`), TypeScript, existing application framework.
**Spec:** `docs/superpowers/specs/2026-12-13-soldersim-architecture-design.md`.

## Global Constraints
- Mobile-first; standalone Quest later.
- Preserve four scenarios, existing API signatures, thresholds and grading.
- Don't label current empirical coefficients physically validated.
- Work only on `feat/0805-physics-regression-20261213`; never edit `main`.
- Offline unit checks cannot substitute for full npm tests, browser QA or headset tests.

## Review Focus
1. Idle board with no contact/preheat remains ambient.
2. Contacted pad receives direct heat, not neighboring pad.
3. Cold solder feed without flux does not create wetting.
4. Identical fixed-step command replay gives identical `World` state.
5. Overfeeding into a neighbor transfers solder mass instead of minting it.

---

### Task 1: Characterize 0805 Physics

**Files:** Create `src/lib/solder/physics.test.ts`; update only the runtime `./types.ts` import in `physics.ts`.

**Interfaces:** `getScenario('smd')`, `createWorld(scenario, 340)`, `stepWorld(world, scenario, input, 1/60)`.

- [ ] Write tests for idle, pad contact, cold feed, fluxed wetting and deterministic command replay.
- [ ] Run `node --experimental-strip-types --test src/lib/solder/physics.test.ts` against old import to document Node's extensionless-import failure.
- [ ] Use explicit `.ts` import for the runtime constants in `physics.ts`; rerun until baseline tests pass.
- [ ] Record that current tests verify logical consistency, not experimental material constants.

### Task 2: Conserving Bridge Material

**Files:** `src/lib/solder/physics.ts`, `src/lib/solder/physics.test.ts`.

**Interfaces:** Keep `stepWorld(...): void` and `PadRuntime.solderMg`.

- [ ] Add a test setting 0805 pad A just below `bridgeAt`, feeding to cross the threshold, and asserting `sum(solderMg)` equals initial mass plus feed, tolerance `1e-8 mg`.
- [ ] Observe failure against prior code that set neighbor `solderMg` directly.
- [ ] Transfer `min(source solder mass, max(0, neighbor bridge target - neighbor solder mass))` to the neighbor, leaving total mass unchanged.
- [ ] Verify bridge flags and neighbor-already-tinned case and rerun the suite.

### Task 3: Wire and Review

**Files:** `package.json` test command only.

- [ ] Append `src/lib/solder/physics.test.ts` to the existing native TypeScript test command.
- [ ] Run `npm test`, `npm run typecheck`, and `npm run build` if the full workspace/dependencies are available; otherwise mark **not run**, never passed.
- [ ] Check exact diff for unintended UI, XR, grading or scenario changes.
- [ ] Create a draft PR; leave `main` unchanged and report browser/Quest/calibration gates as unverified.

**Out of scope:** New thermal solver/enthalpy, calibrated wetting, mass-accurate 3D fillets, 3D tip collision, IWSDK spatial Quest integration, physical qualification.
