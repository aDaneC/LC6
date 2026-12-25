# AGENTS.md — Constitutional Ruleset for Project Cove VI

Every AI agent and human contributor working on **Project Cove VI (Lane Cove, NSW 2066 Real-Life Simulator & GTA 6 Browser Remix)** MUST follow this contract without exception.

---

## 1. Dual-Machine Parallel Ownership (`ARI COMPUTER` vs `SOL COMPUTER`)

We develop concurrently on two machines. Respect package ownership to eliminate merge conflicts:

### `ARI COMPUTER` (Apple A18 Pro, 8 GB Unified RAM, macOS Metal)
- **Graphics Test Policy:** ONLY run and test **`quality=low`** locally (`npm run dev:ari`, `npm run qa:visual:low`). Never run Ultra GPU stress renders on `ARI COMPUTER`.
- **Owned Directories:**
  - `packages/world-data/` (NSW ELVIS LiDAR, OSM/G-NAF `lane-cove-2066.json` including `1–36 Dorritt St`, road splines, live TfNSW bus & ferry routes)
  - `packages/gameplay/` (Player life-sim, Dorritt Safehouse, 3D Smartphone & CoveLife feed, vehicle physics/trunk storage, live public transport, weapons/ballistics, NPC schedules, 5-star NSW Police)
  - `packages/engine/src/{ecs,physics,navigation,audio}/`
  - `apps/game/src/ui/`
  - `tools/gis-pipeline/`, `tools/governance/`, `tests/unit/`

### `SOL COMPUTER` (AMD Radeon RX 9070, 16 GB VRAM)
- **Graphics Test Policy:** Owns and verifies **`quality=ultra`** and **`quality=medium`** Playwright visual baselines (`npm run qa:visual:ultra`, `npm run qa:visual:medium`).
- **Owned Directories:**
  - `packages/engine/src/renderer/` (WebGPURenderer, TSL PBR master shaders, wet asphalt/puddles, Hawkesbury sandstone, CSM/PCSS, GTAO, SSR, AgX, Bloom, TAA)
  - `packages/engine/src/camera/` (`CinematicCameraDirector`, telephoto DoF bokeh, Auto-Director, Photo Mode)
  - `assets-src/` & `packages/assets/` (High-poly Blender PBR sculpting, normal/AO baking, KTX2/Meshopt `.glb` models for Dorritt St, Village heroes, vehicles, weapons, NPCs)
  - `tools/visual-qa/` & `tests/e2e/visual/` (Official Ultra & Medium Playwright baselines + 4-up Street View plates)

### Shared Contract Layer (`packages/shared/`)
- Changes to shared TypeScript interfaces (`AddressRecord`, `AssetManifestEntry`, `QualityTier`, `CameraCheckpoint`) MUST be small, backwards-compatible PRs merged to `main` quickly and logged in `docs/SYNC_BOARD.md`.

---

## 2. Hard Visual & Architecture Laws
1. **ZERO Basic Three.js Primitive Shapes:** Never use `BoxGeometry`, `SphereGeometry`, `CylinderGeometry`, `ConeGeometry`, `TorusGeometry`, or flat solid-color materials for rendered world geometry, buildings, vehicles, weapons, props, or characters. All visible meshes MUST be detailed, bevelled, UV-mapped **PBR `.glb` custom models** (authored in Blender) or LiDAR terrain/road meshes. Enforced by `npm run audit:no-primitives` AND runtime `window.__SCENE_AUDIT__`.
2. **Real Lane Cove Accuracy:** Always ground locations in real coordinates (`lane-cove-2066.json`) and Google Street View / Earth reference dossiers (`docs/world-survey/`).
3. **Playwright Visual Review Required:** Any PR touching visuals, shaders, cameras, world geometry, or assets MUST run Playwright visual capture (`qa:visual:low` on `ARI`, `qa:visual:ultra` & `qa:visual:medium` on `SOL`), inspect the rendered PNGs, and record telemetry in the session `.md`.

---

## 3. Mandatory Session Lifecycle

### At Session Start
1. Read `docs/MILESTONES.md`, `docs/SYNC_BOARD.md`, and the latest 2 entries in `docs/sessions/INDEX.md`.
2. Ensure `main` is clean and create a compliant branch:
   ```regex
   ^(ari|sol)/(feat|asset|world|life|transit|fix|perf|qa|docs|chore)/p[0-7]-[a-z0-9]+(-[a-z0-9]+)*$
   ```
3. Never commit or push directly to `main`. Only working, verified code lands on `main`.

### Before Ending ANY Session (Enforced by Git Hooks & CI)
1. Run `npm run verify:code` (typecheck + `audit:no-primitives` + unit tests + production build).
2. Run Playwright visual verification (`npm run qa:visual:low` on `ARI`; `npm run qa:visual:ultra` on `SOL`) and inspect the output PNGs.
3. Create a session sign-off Markdown file using `docs/sessions/TEMPLATE.md` at:
   `docs/sessions/YYYY-MM-DD_<ari|sol>_<branch-slug>_<nn>.md`
4. Append your session row to `docs/sessions/INDEX.md`, update `docs/MILESTONES.md`, and update `docs/SYNC_BOARD.md` if requesting or delivering cross-machine contracts.
5. Run `npm run verify:all` to confirm branch naming, code, and session `.md` validation all pass cleanly before pushing or opening a PR to `main`.
