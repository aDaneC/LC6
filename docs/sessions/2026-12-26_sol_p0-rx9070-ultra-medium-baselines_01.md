# Session Sign-Off: SOL-01 RX 9070 Ultra & Medium Phase 0 Visual Baselines

- **Date:** 2026-12-26
- **Machine:** `SOL COMPUTER`
- **Agent / Session:** Antigravity (Conversation `b0a2f61e-8950-4713-ac2e-802bb078fc38`)
- **Branch:** `sol/qa/p0-rx9070-ultra-medium-baselines`
- **Commits:** `4788233..HEAD`
- **Phase / Milestone:** Phase 0 (M0) — RX 9070 Visual Baselines & Dorritt St Sign Blade Polish (`SYNC-001`)
- **Status:** `COMPLETED`

## 1. Objective
Fulfill `SOL-01` (`SYNC-001`) on `SOL COMPUTER` (Windows / AMD Radeon RX 9070): verify hardware-accelerated Playwright visual captures at `quality=ultra` (1920x1080) and `quality=medium` (1920x1080), refine planar UVs and crisp `DORRITT ST` white-on-green NSW typography on `SignBlade_DorrittSt` in `tools/blender-scripts/build_p0_sandstone_plinth.py`, re-export `apps/game/public/assets/p0_lane_cove_plinth.glb`, and lock approved RX 9070 golden baselines under `tools/visual-qa/baselines/sol/`.

## 2. What Was Achieved & Completed
- [x] Updated `tools/visual-qa/playwright.config.ts` to use hardware-accelerated Chrome on Windows (`win32`) alongside macOS (`darwin`) and launch `vite preview` directly with explicit `cwd` for reliable Windows teardown
- [x] Ran initial Playwright `ultra` & `medium` captures on RX 9070 and visually identified two Phase 0 defects: `smart_project` scrambled the `SignBlade_DorrittSt` UVs (no lettering, half-white wrap) and the galvanized sign post pierced straight through the sign blade
- [x] Upgraded `tools/blender-scripts/build_p0_sandstone_plinth.py` (cross-platform `tempfile.gettempdir()`, exact planar front/back UVs on `SignBlade_DorrittSt`, 1024x256 supersampled NSW green-and-white `DORRITT ST` retroreflective typography + raised vinyl normal relief, extruded aluminium rim, top saddle bracket beneath the blade, 512px Hawkesbury sandstone, wet Sydney asphalt puddles, and jointed footpath pavers)
- [x] Re-exported `apps/game/public/assets/p0_lane_cove_plinth.glb` via headless Blender 5.2.3 LTS
- [x] Re-ran Playwright `ultra` & `medium` captures, visually verified both 1920x1080 PNGs, and locked baselines + metrics under `tools/visual-qa/baselines/sol/`
- [x] Marked `SYNC-001` as `DELIVERED` in `docs/SYNC_BOARD.md` and checked off the Phase 0 `[SOL]` gate in `docs/MILESTONES.md`

## 3. Files & Custom Assets Touched
| Path | Action | Notes (PBR / LOD / Address / Contract) |
| :--- | :--- | :--- |
| `tools/blender-scripts/build_p0_sandstone_plinth.py` | Modified | Planar UVs + crisp `DORRITT ST` 1024x256 PBR typography, top saddle bracket, 512px sandstone/asphalt/pavers, cross-platform temp path |
| `apps/game/public/assets/p0_lane_cove_plinth.glb` | Modified | Re-exported custom PBR `.glb` from Blender 5.2.3 LTS (16 PBR meshes, 8,548 tris, 0 basic primitives) |
| `tools/visual-qa/playwright.config.ts` | Modified | Enable `channel: 'chrome'` on `win32` for RX 9070 GPU & direct `vite preview` webServer invocation |
| `tools/visual-qa/baselines/sol/p0_sol_ultra_dorritt_plinth.png` | Added | Locked RX 9070 `ultra` 1920x1080 golden baseline |
| `tools/visual-qa/baselines/sol/p0_sol_ultra_metrics.json` | Added | Locked RX 9070 `ultra` telemetry snapshot |
| `tools/visual-qa/baselines/sol/p0_sol_medium_dorritt_plinth.png` | Added | Locked RX 9070 `medium` 1920x1080 golden baseline |
| `tools/visual-qa/baselines/sol/p0_sol_medium_metrics.json` | Added | Locked RX 9070 `medium` telemetry snapshot |
| `docs/SYNC_BOARD.md`, `docs/MILESTONES.md`, `docs/sessions/INDEX.md` | Modified | Delivered `SYNC-001` and logged session `01` for `SOL COMPUTER` |

## 4. Verification, Anti-Primitive Audit & Playwright Visual QA
- **Code Verification (`npm run verify:code`):** PASS (4/4 packages built & typechecked, 5/5 Vitest unit tests passed)
- **Anti-Primitive Audit (`npm run audit:no-primitives`):** PASS (`0` basic primitives static & runtime)
- **Playwright Visual QA (`qa:visual:ultra` & `qa:visual:medium` on SOL):** PASS
  - **Graphics Tier Tested:** `ultra` & `medium` (1920x1080)
  - **Checkpoints Captured:** `cam_p0_dorritt_sandstone_plinth`
  - **Visual Inspection Notes:** Both 1920x1080 PNGs inspected. `DORRITT ST` white-on-NSW-green typography reads sharply with rounded inset white border, bevelled aluminium rim, and clean mounting on the top saddle bracket. Hawkesbury sandstone plinth courses, bevelled kerb stones, jointed footpath pavers, and wet Sydney asphalt puddles render with clean shadows and zero shader/console errors.
  - **Telemetry:** `Ultra: 1920x1080 | Draw Calls: 16 | Triangles: 8548 | PBR Meshes: 16 | Basic Primitives: 0 | Errors: 0` / `Medium: 1920x1080 | Draw Calls: 16 | Triangles: 8548 | PBR Meshes: 16 | Basic Primitives: 0 | Errors: 0`

## 5. Known Issues, Limitations & Tech Debt
- `package.json` `qa:visual:*` scripts currently use POSIX inline env vars (`COVE_MACHINE=sol ...`); on Windows PowerShell we set `$env:COVE_MACHINE`/`$env:COVE_QUALITY` directly. Can be unified via a tiny cross-platform Node runner in a later tooling cleanup.
- First-frame warm-up FPS measurement blends the initial shader-compile frame; `SOL-03` will separate warm-up timing from steady-state FPS telemetry.

## 6. Next Agent Handoff
- **Target Machine:** `SOL COMPUTER`
- **Recommended Next Branch:** `sol/asset/p1-master-pbr-material-library` (`SOL-02` / `SYNC-002`)
- **Immediate Starting Context:** Build the seamless 2K Lane Cove PBR material library (`packages/assets/materials/` & `assets-src/materials/`) and Look-Dev calibration strip `.glb`, then proceed to `SOL-03` (`WebGPURenderer` + TSL) and `SOL-04` (`CinematicCameraDirector` + Bokeh DoF).
