# Dual-Machine Sync Board (`ARI COMPUTER` <-> `SOL COMPUTER`)

Use this board to coordinate cross-machine contracts without blocking parallel work. Both machines can execute their active tasks simultaneously right now.

## Ready Now for `SOL COMPUTER` (RX 9070 — Ultra & Medium)
| ID | Task | Branch to Create | Exact Spec / Owned Path | Status |
| :--- | :--- | :--- | :--- | :--- |
| `SYNC-001` | `SOL-01` | `sol/qa/p0-rx9070-ultra-medium-baselines` | Run `qa:visual:ultra` & `qa:visual:medium` for `p0_lane_cove_plinth.glb`, refine `DORRITT ST` sign blade UVs/typography, lock RX 9070 golden baselines | `DELIVERED` |
| `SYNC-002` | `SOL-02` | `sol/asset/p1-master-pbr-material-library` | Seamless 2K Lane Cove PBR material packs (Hawkesbury sandstone, wet Sydney asphalt, Federation red brick, terracotta roof, Colorbond iron, eucalyptus bark/foliage) in `packages/assets/materials/` | `DELIVERED` |
| `SYNC-003` | `SOL-03` | `sol/feat/p2-webgpu-tsl-lighting-and-rain` | Upgrade `packages/engine/src/renderer/` to `WebGPURenderer` + TSL wet asphalt, triplanar sandstone, Sydney solar sky, CSM/GTAO/SSR/AgX while preserving `quality=low` fast path for `ARI` | `DELIVERED` |
| `SYNC-004` | `SOL-04` | `sol/feat/p2-cinematic-camera-dof-director` | Upgrade `packages/engine/src/camera/CinematicCameraDirector.ts` with telephoto bokeh DoF, low-angle kerbside tracking, wheel-arch rig, crane glides & Photo Mode | `DELIVERED` |

## Ready Now for `ARI COMPUTER` (Apple A18 Pro — Low Only)
| ID | Task | Branch to Create | Exact Spec / Owned Path | Status |
| :--- | :--- | :--- | :--- | :--- |
| `SYNC-101` | `ARI-01` | `ari/world/p1-dorritt-street-gis-addresses` | ELVIS 1m LiDAR + OSM/G-NAF pipeline -> `packages/world-data/addresses/lane-cove-2066.json` (`1–36 Dorritt St`, Pottery Green, Little St, Village Core), LHD road splines, Busways stops & `docs/world-survey/` dossiers | `READY FOR ARI` |
| `SYNC-102` | `ARI-02` | `ari/feat/p2-ecs-chunk-streamer-and-rapier` | `bitECS` 60 Hz scheduler, Rapier3D physics world & 128m/256m chunk streamer (`<= 384 MB` VRAM cap on `quality=low`) in `packages/engine/src/{ecs,physics}/` | `QUEUED` |

## Completed Cross-Machine Deliveries
| ID | Machine | Delivered | Commit / Session |
| :--- | :--- | :--- | :--- |
| `SYNC-000` | `ARI COMPUTER` | Phase 0 Monorepo, Dual-Machine Governance, Blender 5.3.1 PBR starter asset (`p0_lane_cove_plinth.glb`), `quality=low` Playwright green | `108aca3` / `2026-12-26_ari_p0-foundation-and-governance_01.md` |
| `SYNC-001` | `SOL COMPUTER` | RX 9070 Ultra & Medium Phase 0 visual baselines (`tools/visual-qa/baselines/sol/`), planar-UV `DORRITT ST` NSW sign blade + top saddle bracket, 512px sandstone/asphalt/paver PBR upgrade & Windows Chrome Playwright config | `sol/qa/p0-rx9070-ultra-medium-baselines` / `2026-12-26_sol_p0-rx9070-ultra-medium-baselines_01.md` |
| `SYNC-002` | `SOL COMPUTER` | 9 seamless 2K Lane Cove PBR material packs (`packages/assets/materials/` + `packages/assets/manifest.json`), Blender master `.blend`, and Look-Dev calibration strip (`p1_lane_cove_material_calibration.glb`) verified at Ultra/Medium | `sol/asset/p1-master-pbr-material-library` / `2026-12-26_sol_p1-master-pbr-material-library_02.md` |
| `SYNC-003` | `SOL COMPUTER` | Native `WebGPURenderer` + TSL PostProcessing (GTAO, SSR, Bloom, AgX, DoF hook), TSL wet asphalt puddles/ripples, sedimentary sandstone, foliage wind/SSS, parallax glass, car clearcoat, Sydney Sky + Southerly Buster rain (`ultra`/`medium`/`low` verified) | `sol/feat/p2-webgpu-tsl-lighting-and-rain` / `2026-12-26_sol_p2-webgpu-tsl-lighting-and-rain_03.md` |
| `SYNC-004` | `SOL COMPUTER` | Director-grade `CinematicCameraDirector` (spring-damped 3P orbit, 1P cadence, 4 GTA Auto-Director rigs, 35mm full-frame Photo Mode optics & live WebGPU TSL Bokeh DoF verified at Ultra/Medium) | `sol/feat/p2-cinematic-camera-dof-director` / `2026-12-26_sol_p2-cinematic-camera-dof-director_04.md` |
