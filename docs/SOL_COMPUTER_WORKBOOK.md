# SOL COMPUTER — Parallel Build Workbook (AMD RX 9070 • 16 GB VRAM)

> **Machine Profile:** `SOL COMPUTER` (AMD Radeon RX 9070, 16 GB GDDR6 VRAM)  
> **Graphics Tiers Owned & Tested:** **`quality=ultra`** (primary AAA baseline) & **`quality=medium`**  
> **Parallel Guarantee:** Every task below touches ONLY `SOL`-owned directories so you can build and push concurrently while `ARI COMPUTER` builds simulation, GIS, and gameplay on its own branches.

---

## 1. Quickstart on `SOL COMPUTER`

```bash
git clone https://github.com/adanec/lc6.git
cd lc6
git config core.hooksPath .githooks
npm install
npm run verify:code
npm run qa:visual:ultra
npm run qa:visual:medium
```

Before starting any task, read [`AGENTS.md`](../AGENTS.md), [`docs/MILESTONES.md`](./MILESTONES.md), and [`docs/SYNC_BOARD.md`](./SYNC_BOARD.md).

---

## 2. Directories Owned by `SOL COMPUTER` (Zero-Conflict Zone)

- `packages/engine/src/renderer/` — `WebGPURenderer`, TSL PBR master shaders, CSM/PCSS, GTAO, SSR, wet asphalt puddles, Sydney sky/rain, AgX/Bloom/TAA
- `packages/engine/src/camera/` — `CinematicCameraDirector`, telephoto DoF bokeh, Auto-Director tracking/crane rigs, Photo Mode
- `assets-src/` & `packages/assets/` & `apps/game/public/assets/` — High-poly Blender PBR sculpting, baking, KTX2/Meshopt `.glb` hero models & material libraries
- `tools/blender-scripts/` — Blender Python procedural/kitbash generators & batch exporters
- `tools/visual-qa/` & `tests/e2e/visual/` — Authoritative RX 9070 Ultra & Medium Playwright visual baselines & 4-up Street View comparison plates

> **Do NOT edit** `packages/world-data/`, `packages/gameplay/`, `packages/engine/src/{ecs,physics,navigation,audio}/`, or `apps/game/src/ui/` while `ARI COMPUTER` is actively working in them. Coordinate interface changes through `packages/shared/` and `docs/SYNC_BOARD.md`.

---

## 3. Ready-to-Build Parallel Task Queue (Start Immediately!)

### `SOL-01` — RX 9070 Ultra & Medium Phase 0 Visual Baselines (`SYNC-001`)
- **Branch:** `sol/qa/p0-rx9070-ultra-medium-baselines`
- **Can run while ARI builds:** `ARI-01` (Dorritt St GIS & addresses)
- **Deliverables:**
  1. Run `npm run qa:visual:ultra` (1920x1080) and `npm run qa:visual:medium` on the RX 9070 and inspect the captured PNGs.
  2. Refine planar UVs & crisp `DORRITT ST` white-on-green NSW typography on `SignBlade_DorrittSt` in `tools/blender-scripts/build_p0_sandstone_plinth.py` and re-export `apps/game/public/assets/p0_lane_cove_plinth.glb`.
  3. Commit approved Ultra & Medium golden baselines under `tools/visual-qa/baselines/sol/` and mark `SYNC-001` as `DELIVERED` in `docs/SYNC_BOARD.md`.

### `SOL-02` — Master Lane Cove PBR Material Library (`SYNC-002`)
- **Branch:** `sol/asset/p1-master-pbr-material-library`
- **Can run while ARI builds:** `ARI-01` & `ARI-02`
- **Deliverables:**
  1. Author seamless 2K PBR material packs (BaseColor sRGB, OpenGL Normal, Packed ORM, Micro-Detail Normal) in `assets-src/materials/` compiled to KTX2/PNG in `packages/assets/materials/`:
     - `mat_hawkesbury_sandstone` (weathered golden sedimentary Sydney sandstone)
     - `mat_sydney_asphalt_wet` (worn aggregate tarmac + puddle roughness mask)
     - `mat_federation_red_brick` (Lower North Shore 1920s brick + mortar normals)
     - `mat_terracotta_roof_tile` & `mat_colorbond_corrugated` (authentic Australian roofs)
     - `mat_canopy_timber_batten` & `mat_concrete_paver_plaza`
     - `mat_eucalyptus_bark` & `mat_gum_foliage_sss`
  2. Export a Blender Look-Dev calibration strip `.glb` and verify via `npm run qa:visual:ultra`.

### `SOL-03` — WebGPU + TSL Photorealistic Renderer & Sydney Atmosphere
- **Branch:** `sol/feat/p2-webgpu-tsl-lighting-and-rain`
- **Can run while ARI builds:** `ARI-02` (ECS chunk streamer & Rapier3D physics)
- **Deliverables:**
  1. Upgrade `packages/engine/src/renderer/` to `WebGPURenderer` + TSL (keeping automatic WebGL2 fallback and respecting `QUALITY_PRESETS.low` so `ARI COMPUTER` stays fast and under `384 MB` VRAM!).
  2. Implement TSL wet-asphalt puddle reflections, triplanar Hawkesbury sandstone shader, interior parallax cubemap windows, physically calibrated Sydney solar sky (`-33.8148° S, 151.1686° E`), Southerly Buster rain storm system, 4-cascade PCSS CSM, GTAO, SSR, AgX tone mapping, Bloom, and TAA.
  3. Verify `quality=ultra`, `quality=medium`, AND smoke-check `quality=low` fallback.

### `SOL-04` — Director-Grade Cinematic Camera & Bokeh DoF
- **Branch:** `sol/feat/p2-cinematic-camera-dof-director`
- **Can run while ARI builds:** `ARI-02` & `ARI-03`
- **Deliverables:**
  1. Upgrade `packages/engine/src/camera/CinematicCameraDirector.ts` with smooth spring-damped 3P orbit, immersive 1P head-bob, GTA Cinematic Auto-Director (low-angle kerbside tracking pans, 85–135mm telephoto compression with Depth-of-Field bokeh, wheel-arch chase rig, aerial helicopter crane glides), and free-cam Director Photo Mode.

### `SOL-05` — Custom Blender PBR Models: Dorritt Street (`1–36`) & Pottery Green
- **Branch:** `sol/asset/p3-dorritt-street-hero-and-houses`
- **Can run while ARI builds:** `ARI-03` (parcel manifests & interior triggers)
- **Deliverables:**
  1. **Zero basic primitives!** Sculpt & export bevelled, UV-mapped PBR `.glb` models matching `packages/world-data` asset IDs:
     - `bldg_hero_dorritt_01_safehouse` (`1 Dorritt St` — enterable Federation brick home with verandah, driveway, garage, living/bedroom/wardrobe interior)
     - Modular Lower North Shore house/townhouse kits for `1–36 Dorritt St`, sandstone front walls, letterboxes, wheelie bins, Phoenix St speed cushions
     - `env_hero_pottery_green_oval` + Dorritt/Phoenix Bushcare sandstone creek & Turpentine/Peppermint gum foliage.

### `SOL-06` — Hero Lane Cove Village Landmarks, All Vehicle Classes & Weapons
- **Branches:** `sol/asset/p3-village-hero-landmarks`, `sol/asset/p4-all-vehicles-and-busways`, `sol/asset/p5-player-weapons-and-npcs`
- **Deliverables:**
  1. 7 Hero Landmarks: The Canopy (`2 Rosenthal Ave` + drivable underground carpark), The Longueville Hotel (`80 Longueville Rd`), Civic Centre (`48 Longueville Rd`), Lane Cove Plaza, Library (`Library Walk`), Market Square (`Austin St`), Aquatic & Leisure Centre (`2 Little St`).
  2. All vehicle classes (`LOD0–2`, working interiors/mirrors/openable boots): V8 Sedan, Dual-Cab Ute, Euro SUV, Hatch, Supercar, Motorbike, Bicycle/E-Bike, Skateboard, Delivery Van, Council Garbage Truck, Tow Truck, Taxi, NSW Police/HWP, Ambulance, Fire Truck, **Busways TfNSW City Bus**, and later **Sydney Ferry F8**.
  3. Rigged player + outfits, custom PBR weapons, rigged NPC archetypes, and Police Helicopter.

---

## 4. Mandatory Session Sign-Off Before Pushing
1. Run `npm run verify:code` and `npm run qa:visual:ultra` (+ `qa:visual:medium`).
2. Visually inspect captured PNGs in `tools/visual-qa/output/`.
3. Write `docs/sessions/YYYY-MM-DD_sol_<branch-slug>_<nn>.md` using `docs/sessions/TEMPLATE.md`, update `docs/sessions/INDEX.md`, `docs/MILESTONES.md`, and `docs/SYNC_BOARD.md`.
4. Run `npm run verify:all` before opening a PR to `main`.
