# Dual-Machine Sync Board (`ARI COMPUTER` <-> `SOL COMPUTER`)

Use this board to coordinate cross-machine contracts without blocking parallel work.

## Active Queue for `SOL COMPUTER` (RX 9070 — Ultra & Medium)
| ID | Task | Branch to Create | Exact Spec / Owned Path | Status |
| :--- | :--- | :--- | :--- | :--- |
| `SYNC-001` | `SOL-01` | `sol/qa/p0-rx9070-ultra-medium-baselines` | Lock RX 9070 Ultra & Medium Playwright baselines for `p0_lane_cove_plinth.glb` + refine `DORRITT ST` sign blade UVs/typography | `IN PROGRESS / SOL` |
| `SYNC-002` | `SOL-02` | `sol/asset/p1-master-pbr-material-library` | Seamless 2K Lane Cove PBR material packs (Hawkesbury sandstone, wet asphalt, Federation brick, terracotta, Colorbond, gum foliage) | `READY FOR SOL` |
| `SYNC-003` | `SOL-03` | `sol/feat/p2-webgpu-tsl-lighting-and-rain` | Upgrade `packages/engine/src/renderer/` to `WebGPURenderer` + TSL wet asphalt, triplanar sandstone, Sydney sky, CSM/GTAO/SSR/AgX (preserve `low` tier) | `READY FOR SOL` |
| `SYNC-004` | `SOL-04` | `sol/feat/p2-cinematic-camera-dof-director` | Upgrade `packages/engine/src/camera/CinematicCameraDirector.ts` with telephoto bokeh DoF, kerbside tracking, wheel-arch rig, crane glides & Photo Mode | `READY FOR SOL` |
| `SYNC-005` | `SOL-05` | `sol/asset/p3-dorritt-street-hero-and-houses` | Sculpt & export Blender PBR `.glb` models matching `packages/world-data` asset IDs (`bldg_hero_dorritt_12_safehouse`, `1–36 Dorritt St` kits, `env_hero_pottery_green_oval`) per `docs/world-survey/01-dorritt-street-and-pottery-green.md` | `READY FOR SOL` |
| `SYNC-006` | `SOL-06` | `sol/asset/p3-village-hero-landmarks` | Sculpt & export 7 Village hero landmarks, 19 vehicle classes (`LANE_COVE_VEHICLE_CATALOG`), 9 weapons (`LANE_COVE_WEAPON_CATALOG`), and rigged NPCs per `docs/world-survey/02-lane-cove-village-heroes.md` | `READY FOR SOL` |

## Completed Cross-Machine Deliveries (`ARI COMPUTER`)
| ID | Task | Delivered Contract / Package | Ready for `SOL` Binding |
| :--- | :--- | :--- | :--- |
| `SYNC-000` | `P0` | Monorepo, Governance, Blender 5.3.1 PBR starter asset (`p0_lane_cove_plinth.glb`), `quality=low` Playwright green | `DELIVERED` |
| `SYNC-101` | `ARI-01` & `ARI-03` | 71 Lane Cove addresses (all `1–36 Dorritt St` + Village), DEM heightfield, 8 LHD roads, 6 TfNSW transit routes, chunk parcel manifests (`buildChunkParcelManifest`), 7 enterable interiors & `docs/world-survey/01..02` dossiers | `DELIVERED` |
| `SYNC-102` | `ARI-02` | 60 Hz `SimulationWorld`, `WorldChunkStreamer` (`<= 384 MB` low-tier VRAM cap), `CovePhysicsWorld`, `LaneCoveNavGraph` A* pathfinder, `SpatialAudioDirector` | `DELIVERED` |
| `SYNC-103` | `ARI-04`..`ARI-06` | `@cove-vi/gameplay`: 19-vehicle catalog + boot storage + lockpicking, LHD traffic AI, live rideable Busways (`261`/`253`/`254`/`288`/`292`) & Ferry (`F8`), `PlayerLifeController`, `SmartphoneOS` + CoveLife feed, 9-weapon ballistics, NPC schedules + 5-star NSW Police Wanted AI, everyday activities & `LiveSandboxHud` | `DELIVERED` |
| `SYNC-104` | `ARI-07`..`ARI-09` | Full Peninsula Districts A+B+C GIS (78 addresses, 13 LHD roads, 40x40 DEM, 5 water zones `queryWaterAt`), `docs/world-survey/03-arterials-tambourine-bay-and-riverview.md`, 3 street races, 3 stunt jumps, `SaveGameManager`, unified 60Hz `SandboxGameController.getRenderSnapshot()` & interactive Minimap/Phone/Weapon-Wheel HUD | `DELIVERED` |
