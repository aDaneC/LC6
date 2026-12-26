# ARI COMPUTER — Parallel Build Workbook (Apple A18 Pro • 8 GB Unified RAM)

> **Machine Profile:** `ARI COMPUTER` (Apple A18 Pro, 8 GB Unified Memory, macOS Metal, Blender 5.3.1)  
> **Graphics Tier Policy:** **ONLY run and test `quality=low` locally** (`npm run dev:ari`, `npm run qa:visual:low`, `<= 384 MB` VRAM cap). Leave `ultra` and `medium` visual baselines to `SOL COMPUTER` (RX 9070).  
> **Parallel Guarantee:** Every task below touches ONLY `ARI`-owned directories so you can build simultaneously while `SOL COMPUTER` builds shaders, lighting, and heavy Blender hero models.

---

## 1. Quickstart on `ARI COMPUTER`

```bash
cd /Users/ari/Projects/cove-vi
git config core.hooksPath .githooks
npm run verify:code
npm run qa:visual:low
```

Before starting any task, read [`AGENTS.md`](../AGENTS.md), [`docs/MILESTONES.md`](./MILESTONES.md), and [`docs/SYNC_BOARD.md`](./SYNC_BOARD.md).

---

## 2. Directories Owned by `ARI COMPUTER` (Zero-Conflict Zone)

- `packages/world-data/` — Real Lane Cove NSW addresses (`lane-cove-2066.json`), ELVIS 1m LiDAR heightfields, LHD road splines, live TfNSW bus & ferry routes, interior triggers
- `packages/gameplay/` — Player life-sim controller, Dorritt Safehouse, 3D Smartphone OS & CoveLife social feed, vehicle physics/trunk storage, live public transport, weapons/ballistics, NPC schedules, 5-star NSW Police Wanted AI
- `packages/engine/src/{ecs,physics,navigation,audio}/` — `bitECS` scheduler, Rapier3D physics, Recast-Detour navmesh, spatial Web Audio
- `apps/game/src/ui/` — GPS Address HUD, Diegetic 3D Phone UI, Opal/Bus Trip Planner, Weapon Wheel, Wanted Stars
- `tools/gis-pipeline/`, `tools/governance/`, `tests/unit/`, `docs/world-survey/`

---

## 3. Ready-to-Build Parallel Task Queue

### `ARI-01` — Lane Cove GIS Pipeline, Full Dorritt St (`1–36`) & Village Address Database
- **Branch:** `ari/world/p1-dorritt-street-gis-addresses`
- **Runs in parallel with:** `SOL-01` & `SOL-02`
- **Deliverables:**
  1. Build `tools/gis-pipeline/` to project NSW ELVIS 1 m LiDAR DEM + OpenStreetMap + G-NAF parcels into `packages/world-data/` (ENU meters anchored at `-33.8148, 151.1686`).
  2. Populate `packages/world-data/addresses/lane-cove-2066.json` covering all properties on **Dorritt Street (`1–36`)**, **Phoenix St**, **Pottery Green**, **Little St**, **Longueville Rd**, **Burns Bay Rd**, **Rosenthal Ave**, **Birdwood Ln**, **Austin St**, and **Epping Rd** corner.
  3. Author LHD road splines, intersection signal phases, TfNSW bus stop coordinates, and Street View reference dossiers in `docs/world-survey/` so `SOL COMPUTER` has exact facade/height/material specs for Phase 3 modeling.

### `ARI-02` — ECS Simulation Loop, Chunk Streamer & Rapier3D Physics
- **Branch:** `ari/feat/p2-ecs-chunk-streamer-and-rapier`
- **Runs in parallel with:** `SOL-03` & `SOL-04`
- **Deliverables:**
  1. Integrate `bitECS` 60 Hz fixed-timestep loop and `Rapier3D` (WASM) heightfield + building collider loader in `packages/engine/src/{ecs,physics}/`.
  2. Implement 128 m / 256 m world chunk streamer with strict `dispose()` and `quality=low` `<= 384 MB` VRAM guardrails for Apple A18 Pro.
  3. Add Vitest unit tests verifying deterministic physics stepping and chunk load/unload.

### `ARI-03` — Parcel Placement Manifests, Enterable Interiors & Recast Navmesh
- **Branch:** `ari/world/p3-parcel-manifests-and-interiors`
- **Runs in parallel with:** `SOL-05` & `SOL-06`
- **Deliverables:**
  1. Bind every District A address parcel to its `assetId` transform so `SOL`'s Blender `.glb` exports drop straight into Lane Cove with zero manual placement drift.
  2. Wire enterable interior zones (Dorritt St Safehouse, The Longy, Plaza/Canopy cafes, Aquatic Centre pool, Library) and Recast-Detour tiled navmesh generation.

### `ARI-04` — All Vehicle Classes Physics, Boot Storage & Live Rideable TfNSW Public Transport
- **Branch:** `ari/transit/p4-vehicles-traffic-and-busways`
- **Runs in parallel with:** `SOL-06` (vehicle & Busways bus PBR models)
- **Deliverables:**
  1. Rapier3D 4-wheel, 2-wheel (motorbike/e-bike/skateboard), and buoyancy physics + GTA 6 trunk/boot inventory storage + lockpicking/window-break entry.
  2. Left-hand-drive NSW traffic AI obeying synchronized traffic lights on Longueville Rd / Burns Bay Rd / Epping Rd.
  3. **Live Boardable Busways Routes (`261`, `251/253`, `254`, `288/292`):** Real timetables, digital stop displays, Opal card tap-on (or fare-evade), walk down aisle, sit in passenger seat with stop announcements, or hijack the bus.

### `ARI-05` — Player Life-Sim Core, 3D Smartphone OS, CoveLife Social Feed & Weapons
- **Branch:** `ari/life/p5-player-phone-social-and-weapons`
- **Deliverables:**
  1. Third-person/first-person player controller (walk, jog, swim/dive at Aquatic Centre, sit, carry physical props like coffee cups & umbrellas, wardrobe outfit swap).
  2. 3D Smartphone OS: Address GPS (search any Lane Cove address), Live Bus Trip Planner, Rideshare Hail, Banking, Dial `000`, and reactive **CoveLife** social feed.
  3. Car-boot & Dorritt safehouse gear lockers, radial weapon wheel, ballistics, recoil, and vehicle combat/destruction.

### `ARI-06` — Living NPCs, Everyday Lane Cove Activities & 5-Star NSW Police System
- **Branch:** `ari/life/p6-npcs-everyday-sim-and-police`
- **Deliverables:**
  1. Recast-Detour daily NPC schedules, RDR2/GTA 6 contextual interactions (`Greet`/`Chat`/`Antagonize`/`Rob`/`Help`), bystander smartphone filming & `000` witness reporting.
  2. Everyday real-life activities (Plaza/Eat Street cafes, The Longy bar/pool, supermarkets, ATMs, Aquatic Centre laps, Pottery Green sports, e-bike delivery & rideshare jobs).
  3. 5-star NSW Police Wanted escalation + spatial Web Audio & 3-channel Sydney radio.

---

## 4. Mandatory Session Sign-Off Before Pushing
1. Run `npm run verify:code` and `npm run qa:visual:low` (ONLY `low` on `ARI COMPUTER`).
2. Inspect captured PNGs in `tools/visual-qa/output/`.
3. Write `docs/sessions/YYYY-MM-DD_ari_<branch-slug>_<nn>.md` using `docs/sessions/TEMPLATE.md`, update `docs/sessions/INDEX.md`, `docs/MILESTONES.md`, and `docs/SYNC_BOARD.md`.
4. Run `npm run verify:all` before opening a PR to `main`.
