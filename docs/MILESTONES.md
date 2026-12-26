# Project Cove VI — Master Milestone Tracker

> Live status across parallel `[ARI]` (Apple A18 Pro — Low tier, Systems/GIS/Gameplay/Governance) and `[SOL]` (AMD RX 9070 — Ultra/Medium Visuals, TSL Shaders, Blender Hero PBR & Visual QA) workstreams.

## Phase 0 (M0): Foundation, Governance & PBR WebGPU Harness
- [x] `[ARI]` Monorepo scaffold, `AGENTS.md`, `SYNC_BOARD.md`, `sessions/TEMPLATE.md`, Git hooks & CI PR gates
- [x] `[ARI]` Shared contracts (`packages/shared/`): `ultra`/`medium`/`low` quality presets, ENU Lane Cove projection, address & asset manifest schemas
- [x] `[ARI]` First custom Blender 5.3.1 PBR `.glb` starter asset (bevelled Hawkesbury sandstone plinth + wet asphalt kerb, zero Three.js primitives)
- [x] `[ARI]` Engine + `CinematicCameraDirector` + `?qa=1` harness + `quality=low` Playwright capture green (visual PNG verified)
- [x] `[SOL]` Clone onto RX 9070 rig, run `qa:visual:ultra` & `qa:visual:medium`, lock Phase 0 Ultra visual baselines

## Phase 1 (M1): Lane Cove GIS Truth, Dorritt Street & Village Backbone
- [x] `[ARI]` ELVIS 1m LiDAR DEM terrain pipeline + `lane-cove-2066.json` real addresses (`1–36 Dorritt St`, Pottery Green, Little St, Longueville Rd, Burns Bay Rd, Rosenthal Ave)
- [x] `[ARI]` LHD road splines, TfNSW bus stop coordinates, live GPS address HUD & Street View reference dossiers (`docs/world-survey/`)
- [x] `[SOL]` Master PBR surface libraries (Hawkesbury sandstone, worn asphalt, Federation red brick, terracotta tile, Colorbond iron) & terrain/road splat shaders

## Phase 2 (M2): AAA Photorealistic Look-Dev, Sydney Sky & Cinematic Camera
- [x] `[ARI]` 128m/256m chunk streamer, deterministic 60Hz ECS & physics world (`CovePhysicsWorld`) + `quality=low` VRAM guardrails (`<= 384 MB`)
- [x] `[SOL]` TSL wet asphalt puddles, triplanar sandstone, interior parallax glass, foliage SSS, Sydney Sky + Southerly Buster rain, 4-cascade PCSS CSM + GTAO + SSR + AgX + Bokeh DoF
- [x] `[SOL]` Lock RX 9070 Ultra & Medium "Golden Frame" Playwright baselines (`cam_00_dorritt_morning`, `cam_02_canopy_golden`, `cam_03_longy_dusk_rain`)

## Phase 3 (M3): Custom Blender PBR Models — Dorritt Street, Pottery Green & Village
- [x] `[ARI]` Parcel placement manifests (`buildChunkParcelManifest`), enterable interior triggers (`1 Dorritt St` Safehouse, The Longy, cafes, Aquatic Centre, Library, Market Square) & `LaneCoveNavGraph` A* navmesh
- [x] `[SOL]` Custom Blender PBR models: `1–36 Dorritt St` houses + `1 Dorritt St` Safehouse, Pottery Green Oval & Bushcare Creek, 7 Hero Landmarks (The Canopy + underground carpark, The Longy, Civic Centre, Plaza, Library, Market Square, Aquatic Centre), shopfront kits & Sydney flora

## Phase 4 (M4): Full Vehicle Ecosystem & Live Rideable Public Transport
- [x] `[ARI]` 19-vehicle Australian catalog physics, trunk/boot storage, GTA 6 lockpicking/entry, LHD AI traffic & live rideable TfNSW Busways Routes (`261`, `253`, `254`, `288`, `292`) + Ferry (`F8`)
- [x] `[SOL]` Custom PBR models (`LOD0–2`, working interiors/mirrors/boots) for all vehicle classes + Busways bus + RX 9070 studio/interior Playwright baselines

## Phase 5 (M5): Player Life-Sim Core, Weapons, Ballistics & Smartphone OS
- [x] `[ARI]` Player movement/swim/prop controller, 3D Smartphone OS (Address GPS, Bus Trip Planner, Rideshare, Banking, CoveLife Social Feed), car-boot/safehouse lockers & 9-weapon ballistics
- [x] `[SOL]` Rigged player + outfits, custom PBR weapon arsenal, muzzle-flash lighting, surface-aware impact VFX & `cam_08_combat_cinematic` baselines

## Phase 6 (M6): Living NPCs, Everyday Activities & 5-Star NSW Police System
- [x] `[ARI]` Living NPC schedules, RDR2/GTA6 contextual interactions, witness `000` reporting, everyday Lane Cove activities & side jobs, 5-star NSW Police Wanted AI & spatial audio/radio
- [x] `[SOL]` Diverse custom rigged NPC archetypes, interior prop polish, Police Helicopter + volumetric searchlight & Ultra stress-test visual baselines

## Phase 7 (M7): Peninsula Expansion (Districts B & C), River Ferries & Release Polish
- [x] `[ARI]` District B & C GIS/address data (Lane Cove Interchange, Epping Rd & Tunnel portal, Pacific Hwy, Centennial Ave, Burns Bay Rd west, Tambourine Bay Reserve, Longueville `Valentia St Wharf`, Greenwich Wharf, Riverview, Bushland Park trails), water zones (`queryWaterAt`), street races, stunt jumps, Save/Load, unified 60Hz `SandboxGameController` & live interactive HUD
- [x] `[SOL]` District B & C hero landmarks, Sydney Ferry & watercraft PBR models, Sydney CBD skyline HLOD & full 12+ checkpoint `v1.0.0` Ultra/Medium visual sign-off
