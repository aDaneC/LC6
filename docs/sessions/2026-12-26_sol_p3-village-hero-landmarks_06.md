# Session Sign-Off: SOL-06 Lane Cove Village 7 Hero Landmarks, Flagship Vehicles & Weapon Arsenal

- **Date:** 2026-12-26
- **Machine:** `SOL COMPUTER`
- **Agent / Session:** Antigravity (Conversation `b0a2f61e-8950-4713-ac2e-802bb078fc38`)
- **Branch:** `sol/asset/p3-village-hero-landmarks`
- **Commits:** `746120a..HEAD`
- **Phase / Milestone:** Phases 3–5 (`SOL-06` / `SYNC-006`) — Village Hero Landmarks, Hero Vehicles & Weapons
- **Status:** `COMPLETED`

## 1. Objective
Fulfill `SOL-06` (`SYNC-006`) on `SOL COMPUTER` (RX 9070): sculpt and export all 7 Lane Cove Village hero landmarks + Lane Cove Interchange matching `docs/world-survey/02-lane-cove-village-heroes.md` and `packages/world-data` asset IDs, plus custom Blender PBR models for flagship Lane Cove vehicles (Busways Route 261 Bus, NSW Highway Patrol Interceptor, Tradie 4x4 Ute, Southern V8 Sedan, Share E-Bike, Sydney Ferries F8 RiverCat), 5 flagship weapons, and the combined Vehicle Studio Lineup—verified on native WebGPU at `ultra` & `medium`.

## 2. What Was Achieved & Completed
- [x] Authored `tools/blender-scripts/build_p3_village_landmarks.py` and exported 8 hero civic/commercial `.glb` models under `apps/game/public/assets/models/`:
  - `bldg_hero_the_canopy.glb` (`2 Rosenthal Ave` — elevated Village Green lawn, timber-ribbed amphitheatre stage, sandstone steps, Eat Street cafes, drivable underground carpark portal & ramp)
  - `bldg_hero_longueville_hotel.glb` (`80 Longueville Rd` — "The Longy" 1929 heritage pub with cream masonry, red brick upper storey, green-and-gold cantilevered awning, glowing pub windows & Spotted Gum garden terrace)
  - `bldg_hero_civic_centre.glb` (`48 Longueville Rd` — Council Civic Centre with vertical glazing bays, sandstone fins & flagpole)
  - `env_hero_lane_cove_plaza.glb` (`104 Longueville Rd` — paved square, architectural white shade sails & outdoor cafe umbrellas)
  - `bldg_hero_lane_cove_library.glb` (`1 Library Walk` — glazed reading hall with Spotted Gum sunscreens)
  - `bldg_hero_market_square.glb` (`24 Austin St` — multi-level retail centre & undercover carpark entry)
  - `bldg_hero_aquatic_centre.glb` (`2 Little St` — 50m heated outdoor swimming pool with 7 lane ropes, starting blocks, tiered grandstand & Monument Colorbond roof)
  - `env_hero_lane_cove_interchange.glb` (`1 Epping Rd` — Stands A/B TfNSW shelters, glowing amber departure boards, Opal tap poles & 24h red-oxide Bus Priority Lane)
- [x] Authored `tools/blender-scripts/build_p4_vehicles_and_weapons.py` and exported 12 vehicle & weapon `.glb` models:
  - Vehicles: `veh_busways_city_bus.glb`, `veh_tradie_4x4_ute.glb`, `veh_v8_aussie_sedan.glb`, `veh_nsw_highway_patrol.glb`, `veh_share_ebike.glb`, `veh_sydney_ferry_f8.glb`, plus `p4_vehicle_studio_lineup.glb`
  - Weapons: `wpn_pistol_9mm.glb`, `wpn_carbine_rifle.glb`, `wpn_pump_shotgun.glb`, `wpn_cricket_bat.glb`, `wpn_crowbar.glb`
- [x] Saved source Blender scenes (`p3_lane_cove_village_landmarks.blend`, `p4_lane_cove_vehicles_and_weapons.blend`) and registered all 26 custom PBR `.glb` models in `packages/assets/manifest.json`
- [x] Added `cam_02_canopy_golden`, `cam_03_longy_dusk_rain`, `cam_06_aquatic_little_st`, and `cam_07_vehicle_studio` to `apps/game/src/main.ts` and `tools/visual-qa/visual-qa.spec.ts`
- [x] Visual inspection pass caught orange-peel normal noise on glossy car paint/glass; refined automotive clearcoat normal scale to `0.03` and re-captured showroom-smooth Vehicle Studio baselines
- [x] Locked all 8 RX 9070 `ultra` & `medium` baselines under `tools/visual-qa/baselines/sol/`, checked off Phase 3 `[SOL]` in `docs/MILESTONES.md`, and marked `SYNC-006` as `DELIVERED`

## 3. Files & Custom Assets Touched
| Path | Action | Notes (PBR / LOD / Address / Contract) |
| :--- | :--- | :--- |
| `tools/blender-scripts/build_p3_village_landmarks.py` | Added | Headless Blender 5.2 exporter for 8 Lane Cove Village hero landmarks |
| `tools/blender-scripts/build_p4_vehicles_and_weapons.py` | Added | Headless Blender 5.2 exporter for 6 hero vehicles, 5 weapons & Vehicle Studio Lineup |
| `apps/game/public/assets/models/*.glb` (20 new models) | Added | Custom bevelled PBR `.glb` assets (`0` basic primitives) |
| `assets-src/blender/hero/p3_lane_cove_village_landmarks.blend`, `p4_lane_cove_vehicles_and_weapons.blend` | Added | Master Blender 5.2 source scenes |
| `packages/assets/manifest.json` | Modified | 26 custom PBR models registered with mesh/triangle/size metadata |
| `apps/game/src/main.ts`, `tools/visual-qa/visual-qa.spec.ts` | Modified | Added `cam_02_canopy_golden`, `cam_03_longy_dusk_rain`, `cam_06_aquatic_little_st`, `cam_07_vehicle_studio` |
| `tools/visual-qa/baselines/sol/p3_sol_*`, `p4_sol_*` | Added | Locked RX 9070 Ultra & Medium baselines for The Canopy, The Longy, Aquatic Centre & Vehicle Studio |
| `docs/SYNC_BOARD.md`, `docs/MILESTONES.md`, `docs/sessions/INDEX.md` | Modified | Marked `SYNC-006` DELIVERED, checked off Phase 3 `[SOL]`, logged SOL session `06` |

## 4. Verification, Anti-Primitive Audit & Playwright Visual QA
- **Code Verification (`npm run verify:code`):** PASS (5/5 workspaces built & typechecked, 19/19 Vitest unit tests passed)
- **Anti-Primitive Audit (`npm run audit:no-primitives`):** PASS (`0` basic primitives static & runtime)
- **Playwright Visual QA (`qa:visual:ultra` & `qa:visual:medium` on SOL):** PASS (native `webgpu`, `0` shader/console errors)
  - **Graphics Tier Tested:** `ultra` & `medium` (1920x1080)
  - **Checkpoints Captured:** `cam_02_canopy_golden`, `cam_03_longy_dusk_rain`, `cam_06_aquatic_little_st`, `cam_07_vehicle_studio`
  - **Visual Inspection Notes:** All 4 high-res WebGPU PNGs inspected. `cam_03_longy_dusk_rain` delivers moody Southerly Buster rain streaks, wet asphalt amber reflections + raindrop ripples, warm glowing pub windows, and the green-and-gold heritage awning. `cam_07_vehicle_studio` showcases showroom-smooth metallic clearcoat on the Crimson V8 Sedan, Tradie 4x4 Ute, glowing red/blue LED NSW Highway Patrol Interceptor, Share E-Bike, and Busways Route 261 City Bus with amber LED destination board. `cam_02_canopy_golden` and `cam_06_aquatic_little_st` frame The Canopy amphitheatre/underground carpark and Aquatic Centre 50m pool cleanly.
  - **Telemetry:** `Canopy Ultra: 7,379 tris | Longy Ultra: 12,463 tris (22.6 FPS) | Aquatic Ultra: 3,991 tris (41.2 FPS) | Vehicle Studio Ultra: 43,247 tris (98 meshes, 0 primitives) | Vehicle Studio Medium: 40,646 tris (25.4–56.2 FPS) | Errors: 0`

## 5. Known Issues, Limitations & Tech Debt
- Remaining `SOL` roadmap items for future sessions: remaining secondary vehicle classes (ambulance, fire pumper, garbage truck, tow truck, taxi, supercar, PolAir helicopter), rigged player & NPC archetypes, District B/C landmarks (`Tambourine Bay`, `Valentia St Wharf`, `Lane Cove Tunnel Portal`), and live world-streaming mesh instancer binding `SandboxGameController.getRenderSnapshot()` to loaded `.glb` models in `CoveEngine`.

## 6. Next Agent Handoff
- **Target Machine:** `SOL COMPUTER`
- **Recommended Next Branch:** `sol/feat/p4-live-world-streamer-and-remaining-assets`
- **Immediate Starting Context:** All 6 `SYNC_BOARD.md` tasks (`SYNC-001`..`SYNC-006`) are now `DELIVERED`! Next high-impact milestone: bind `SandboxGameController.getRenderSnapshot()` + `buildChunkParcelManifest()` directly into `CoveEngine` so the full live Lane Cove open world (starting at `1 Dorritt St` Safehouse with your parked Tradie 4x4 Ute and live Busways Route 261 buses) renders interactively using the 26 custom PBR `.glb` models now in `packages/assets/manifest.json`!
