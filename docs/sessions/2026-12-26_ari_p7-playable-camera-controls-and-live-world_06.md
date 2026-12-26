# Session Sign-Off: Fix Playable Live World Camera, Controls, Driving, 1P & Bus Boarding

- **Date:** 2026-12-26
- **Machine:** `ARI COMPUTER`
- **Agent / Session:** Antigravity (Conversation `566e0b09-c095-4284-b50e-1152a9e5df30`)
- **Branch:** `ari/fix/p7-playable-camera-controls-and-live-world`
- **Commits:** `a7f36d0..HEAD`
- **Phase / Milestone:** Phase 7 — Critical Live Playability Fix
- **Status:** `COMPLETED`

## 1. Objective
Diagnose and fix all live-play defects reported by the user after combining `SOL-07` (`LiveLaneCoveWorld`) and `ARI-10` (`LiveSandboxHud` + `SandboxGameController`): underground starting camera, double `F` key listener immediately exiting vehicles, conflicting duplicate `WASD` loops, missing mouse-look/orbit, inverted First-Person view, absolute-Y cinematic rigs clipping underground, player sinking into `1 Dorritt St` footpath pad, and HUD pill overlap.

## 2. What Was Achieved & Completed
- [x] **Eliminated Underground Camera & Broken 1P/Cinematic Rigs (`CinematicCameraDirector.ts`, `CoveEngine.ts`):** Added `snapToSubject()`, `addMouseOrbit()`, `adjustZoom()`, `nudgeOrbitYawToward()`, and `sampleGroundY` terrain clamping; fixed `first-person` eye height & forward look; made all 4 `computeRigTransform` cinematic rigs relative to `target.y`; stopped `CoveEngine.start()` from double-calling `director.update()` when `onFrameUpdate` is active.
- [x] **Eliminated Duplicate `F` & `WASD` Listeners (`apps/game/src/main.ts`, `LiveSandboxHud.ts`):** Consolidated all movement, driving, mouse-look (drag-orbit + double-click pointer lock + scroll zoom), `F` vehicle/bus entry, `E` context interact, `X`/click gunfire with 3D muzzle flash light + bullet tracer beam, `P` phone, `Tab` weapon wheel, and `R` radio into one unified frame loop.
- [x] **Fixed Footpath Grounding, Driving Pose & Bus 261 Boarding (`SandboxGameController.ts`, `main.ts`):** Added camera-relative GTA walking (`W` moves where camera faces), `sampleWalkableY` lot-pad grounding so player stands cleanly on `1 Dorritt St` footpath, kerbside Tradie Ute parking facing down Dorritt St, driver-door exit clearance (`3.2m`), bus chase-cam framing (`12.5m`), and live context prompt pill without HUD overlap.
- [x] **Visually Verified Live Interactive Chrome Captures:** Inspected screenshots of live boot on `1 Dorritt St`, driving the Tradie Ute down Dorritt St toward the Sydney CBD skyline, exiting into First-Person on `2 Dorritt St`, and boarding Busways Route `261` at Lane Cove Interchange Stand A (`1 Epping Rd`).

## 3. Files & Custom Assets Touched
| Path | Action | Notes (PBR / LOD / Address / Contract) |
| :--- | :--- | :--- |
| `packages/engine/src/CoveEngine.ts` | Modified | Removed duplicate `director.update()` when frame callback owns camera |
| `packages/engine/src/camera/CinematicCameraDirector.ts` | Modified | Added `snapToSubject`, mouse orbit/zoom, ground clamp, fixed 1P & relative-Y cinematic rigs |
| `packages/gameplay/src/SandboxGameController.ts` | Modified | Added camera-relative walk, `getContextPrompt`, `boardRouteDirect`, kerbside Ute spawn & driver-side exit |
| `apps/game/src/ui/LiveSandboxHud.ts` | Modified | Removed duplicate input loop; added non-overlapping context prompt, player radar heading & Board Bus 261 button |
| `apps/game/src/main.ts` | Modified | Unified single interactive loop with mouse-look, 3D muzzle flash/tracer VFX & walkable surface grounding |

## 4. Verification, Anti-Primitive Audit & Playwright Visual QA
- **Code Verification (`npm run verify:code`):** PASS (5/5 workspaces built & typechecked, 19/19 Vitest tests passed)
- **Anti-Primitive Audit (`npm run audit:no-primitives`):** PASS (`0` basic primitives static & runtime)
- **Playwright Visual QA + Interactive E2E (`npm run qa:visual:low`):** PASS (12/12 tests)
  - **Graphics Tier Tested:** `low` (ARI COMPUTER policy, native Metal WebGPU)
  - **Checkpoints Captured:** All 11 visual QA scenes + interactive Gameplay E2E + 4 live manual interactive captures (`boot`, `driving`, `first-person`, `bus261`)
  - **Visual Inspection Notes:** Verified player stands cleanly on `1 Dorritt St` footpath, drives Tradie Ute down Dorritt St with live chase cam & Sydney CBD skyline, exits cleanly onto `2 Dorritt St` in First-Person, and rides Bus 261 from Lane Cove Interchange Stand A with zero console/shader errors.
  - **Telemetry:** `WebGPU | Basic Primitives: 0 | Console/Shader Errors: 0`

## 5. Known Issues, Limitations & Tech Debt
- Road ribbons on steeper slopes can still benefit from tighter subdivision in `LiveLaneCoveWorld.ts` (`SOL`-owned file) for smoother elevation conformance.

## 6. Next Agent Handoff
- **Target Machine:** `BOTH` (`ARI` & `SOL`)
- **Recommended Next Branch:** Pull `origin/main` and test live play (`npm run dev:ari` / `npm run dev:sol`).
- **Immediate Starting Context:** Interactive open-world play on `1 Dorritt Street` is verified working end-to-end.
