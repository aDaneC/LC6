# Session Sign-Off: SOL-05 Custom Blender PBR Models — 1 Dorritt St Safehouse, Dorritt St Kits & Pottery Green

- **Date:** 2026-12-26
- **Machine:** `SOL COMPUTER`
- **Agent / Session:** Antigravity (Conversation `b0a2f61e-8950-4713-ac2e-802bb078fc38`)
- **Branch:** `sol/asset/p3-dorritt-street-hero-and-houses`
- **Commits:** `b6f94cb..HEAD`
- **Phase / Milestone:** Phase 3 (M3) — Dorritt Street (`1–36`) & Pottery Green PBR Models (`SYNC-005`)
- **Status:** `COMPLETED`

## 1. Objective
Fulfill `SOL-05` (`SYNC-005`) on `SOL COMPUTER` (RX 9070): sculpt and export custom bevelled, UV-mapped Blender 5.2 PBR `.glb` models matching `packages/world-data/data/lane-cove-2066.json` asset IDs and `docs/world-survey/01-dorritt-street-and-pottery-green.md` (with the Player Safehouse at `1 Dorritt Street`), register all models in `packages/assets/manifest.json`, and verify `cam_00_dorritt_morning` and `cam_00b_pottery_creek` on native WebGPU at `ultra` & `medium`.

## 2. What Was Achieved & Completed
- [x] Authored headless Blender 5.2 generator `tools/blender-scripts/build_p3_dorritt_street_assets.py` consuming the `SOL-02` Master Lane Cove PBR Material Library (`packages/assets/materials/`)
- [x] Exported 6 custom PBR `.glb` assets under `apps/game/public/assets/models/`:
  - `bldg_hero_dorritt_01_safehouse.glb` (`1 Dorritt St` enterable Federation red-brick Safehouse: Hawkesbury sandstone front wall/piers, brick `#1` brass letterbox, red/yellow/green Council wheelie bins, wrap-around Spotted Gum verandah, recessed dark-glass mullioned windows, Spotted Gum panelled front door, openable Monument Colorbond garage with Weapon/Gear Locker, Marseilles terracotta hipped + gabled roof, brick chimney, interior living/bedroom floor & furniture)
  - `bldg_kit_federation_red_brick.glb` (1920s Federation red-brick residential kit)
  - `bldg_kit_californian_bungalow.glb` (Double-gable Californian Bungalow kit with battered sandstone porch piers)
  - `bldg_kit_north_shore_duplex.glb` (Rendered & Spotted Gum timber-batten duplex with glass balustrade balcony & Colorbond roof)
  - `bldg_kit_modern_townhouse.glb` (Contemporary Lane Cove sandstone/render/timber-louver townhouse kit)
  - `env_hero_pottery_green_oval.glb` (`1 Phoenix St` Pottery Green Oval turf, white pitch markings, goalposts, concrete path, Spotted Gum park benches, Phoenix St raised crossing + Lane Cove Council yellow-chevron speed cushions, Hawkesbury sandstone rock-lined Bushcare Creek with stepping stones & Turpentine/Peppermint gums)
- [x] Saved Blender hero source scene `assets-src/blender/hero/p3_dorritt_street_and_pottery_green.blend` and registered all 6 models in `packages/assets/manifest.json`
- [x] Wired `cam_00_dorritt_morning` & `cam_00b_pottery_creek` into `apps/game/src/main.ts` and `tools/visual-qa/visual-qa.spec.ts`
- [x] Visual inspection pass caught & fixed 4 defects: window glass depth inside brick wall, hollow 3-piece timber door frame, smooth-shaded multi-cluster eucalyptus canopies + matte leaf roughness (`0.74`), and crisp clear-day Sydney atmospheric fog density (`0.0024`)
- [x] Locked RX 9070 `ultra` & `medium` P3 baselines under `tools/visual-qa/baselines/sol/` and marked `SYNC-005` as `DELIVERED`

## 3. Files & Custom Assets Touched
| Path | Action | Notes (PBR / LOD / Address / Contract) |
| :--- | :--- | :--- |
| `tools/blender-scripts/build_p3_dorritt_street_assets.py` | Added | Headless Blender 5.2 PBR generator for Dorritt St & Pottery Green |
| `apps/game/public/assets/models/bldg_hero_dorritt_01_safehouse.glb` | Added | Hero `1 Dorritt St` enterable Safehouse (85 PBR meshes, ~20K tris, 0 primitives) |
| `apps/game/public/assets/models/bldg_kit_*.glb` (4 files) | Added | Modular Lower North Shore house kits for `2–36 Dorritt St` |
| `apps/game/public/assets/models/env_hero_pottery_green_oval.glb` | Added | Hero Pottery Green Oval, Bushcare sandstone creek & Phoenix St speed cushions (87 PBR meshes) |
| `assets-src/blender/hero/p3_dorritt_street_and_pottery_green.blend` | Added | Source Blender 5.2 scene |
| `packages/assets/manifest.json` | Modified | Registered all 6 `SYNC-005` `.glb` models with triangle/mesh metadata |
| `packages/engine/src/renderer/SydneyAtmosphere.ts`, `TslMasterShaders.ts` | Modified | Crisp clear-day Sydney fog (`0.0024`) & natural matte eucalyptus foliage roughness (`0.74`) |
| `apps/game/src/main.ts`, `tools/visual-qa/visual-qa.spec.ts` | Modified | Added `cam_00_dorritt_morning` & `cam_00b_pottery_creek` QA checkpoints |
| `tools/visual-qa/baselines/sol/p3_sol_*` | Added | Locked RX 9070 Ultra & Medium baselines for `1 Dorritt St` Safehouse & Pottery Green |
| `docs/SYNC_BOARD.md`, `docs/sessions/INDEX.md` | Modified | Marked `SYNC-005` DELIVERED and logged SOL session `05` |

## 4. Verification, Anti-Primitive Audit & Playwright Visual QA
- **Code Verification (`npm run verify:code`):** PASS (5/5 workspaces built & typechecked, 19/19 Vitest unit tests passed)
- **Anti-Primitive Audit (`npm run audit:no-primitives`):** PASS (`0` basic primitives static & runtime)
- **Playwright Visual QA (`qa:visual:ultra` & `qa:visual:medium` on SOL):** PASS (native `webgpu`, `0` shader/console errors)
  - **Graphics Tier Tested:** `ultra` & `medium` (1920x1080)
  - **Checkpoints Captured:** `cam_00_dorritt_morning`, `cam_00b_pottery_creek`
  - **Visual Inspection Notes:** Both high-res WebGPU PNGs inspected. `1 Dorritt Street` Safehouse renders with authentic Federation red brick, Marseilles terracotta hipped + gabled roof, recessed mullioned windows, Spotted Gum front door + wrap-around verandah, openable Colorbond garage revealing interior Weapon/Gear Locker, sandstone retaining wall, brass `#1` letterbox, and Council red/yellow/green wheelie bins. Pottery Green renders lush oval turf, white goalposts, park benches, Phoenix St speed cushions & raised crossing, and Hawkesbury sandstone boulder-lined Bushcare Creek with stepping stones.
  - **Telemetry:** `Safehouse Ultra WebGPU: 85 meshes | 20,243 tris | Basic Primitives: 0 | Errors: 0` | `Pottery Green Ultra WebGPU: 87 meshes | 28,759 tris | Basic Primitives: 0 | Errors: 0`

## 5. Known Issues, Limitations & Tech Debt
- Next step (`SOL-06`) will add the 7 Lane Cove Village hero landmarks, hero vehicles, and weapons, and bind live chunk streaming in `CoveEngine` to render `packages/world-data` parcels directly using `packages/assets/manifest.json`.

## 6. Next Agent Handoff
- **Target Machine:** `SOL COMPUTER`
- **Recommended Next Branch:** `sol/asset/p3-village-hero-landmarks` (`SOL-06` / `SYNC-006`)
- **Immediate Starting Context:** Build and export the 7 Village hero landmarks (`bldg_hero_the_canopy`, `bldg_hero_longueville_hotel`, `bldg_hero_civic_centre`, `env_hero_lane_cove_plaza`, `bldg_hero_lane_cove_library`, `bldg_hero_market_square`, `bldg_hero_aquatic_centre`), plus hero vehicle (`veh_busways_city_bus`, `veh_tradie_ute`, `veh_v8_sedan`, `veh_nsw_police_hwp`) and weapon PBR `.glb` models matching `LANE_COVE_VEHICLE_CATALOG` and `LANE_COVE_WEAPON_CATALOG`.
