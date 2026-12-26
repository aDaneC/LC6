# Project Cove VI (`lc6`) — Lane Cove, NSW 2066

Browser-native **AAA open-world real-life simulator & GTA 6 remix** set in an address-accurate, photorealistic reconstruction of **Lane Cove, New South Wales (Postcode 2066)**—starting on **Dorritt Street (`1–36`)** and expanding across **Pottery Green**, **Lane Cove Aquatic Centre**, **Lane Cove Plaza**, **The Canopy**, **The Longueville Hotel ("The Longy")**, **Lane Cove Interchange**, **Epping Road**, and **Tambourine Bay**.

- **Visuals Are Priority #1:** Custom Blender PBR `.glb` models, director-grade cinematic cameras, and **ZERO basic Three.js primitive shapes** (enforced by static + runtime CI audit).
- **Real-Life Simulator:** Enterable homes, cafes, pubs, shops, pool, library; 3D smartphone & local social feed; car-boot storage; **all vehicle classes + live rideable Lane Cove TfNSW buses (`261`, `253`, `254`, `288/292`) & Sydney Ferries (`F8`)**.
- **Protected `main` & Mandatory Session Logs:** Only verified, working code lands on `main`. Every agent session must write a validated Markdown sign-off in [`docs/sessions/`](./docs/sessions/INDEX.md).

---

## Dual-Machine Parallel Build (`ARI COMPUTER` & `SOL COMPUTER`)

Both machines work **at the exact same time** on separate owned directories and machine-tagged branches (`ari/...` vs `sol/...`) with zero merge conflicts:

| Machine | Hardware & Graphics Tested | What It Builds Simultaneously | Workbook (Start Here!) |
| :--- | :--- | :--- | :--- |
| **`SOL COMPUTER`** | **AMD Radeon RX 9070** (16 GB VRAM)<br>Tests **`ultra`** & **`medium`** | WebGPU + TSL PBR shaders, wet asphalt & Sydney sky/rain, `CinematicCameraDirector` + bokeh DoF, master PBR material library, custom Blender hero models (Dorritt St, Village landmarks, all vehicles, weapons, NPCs), and official RX 9070 Playwright Ultra/Medium visual baselines | [**`docs/SOL_COMPUTER_WORKBOOK.md`**](./docs/SOL_COMPUTER_WORKBOOK.md) |
| **`ARI COMPUTER`** | **Apple A18 Pro** (8 GB Unified RAM)<br>Tests **`low` ONLY** | Lane Cove GIS/LiDAR & real address registry (`1–36 Dorritt St` + Village), LHD road splines, live TfNSW bus/ferry simulation, ECS + Rapier3D physics + chunk streamer, player life-sim, 3D smartphone/social feed, weapons ballistics, NPC schedules, 5-star NSW Police AI, UI & governance | [**`docs/ARI_COMPUTER_WORKBOOK.md`**](./docs/ARI_COMPUTER_WORKBOOK.md) |

### What Both Machines Can Build Right Now (In Parallel)
- **`SOL COMPUTER` Immediate Tasks (`SOL-01` -> `SOL-04`):**
  1. `sol/qa/p0-rx9070-ultra-medium-baselines` — Run `npm run qa:visual:ultra` & `npm run qa:visual:medium`, refine `DORRITT ST` sign blade UVs/typography, lock RX 9070 baselines (`SYNC-001`).
  2. `sol/asset/p1-master-pbr-material-library` — Build seamless 2K Lane Cove PBR material library (Hawkesbury sandstone, wet Sydney asphalt, Federation red brick, terracotta tile, Colorbond iron, eucalyptus bark/foliage) (`SYNC-002`).
  3. `sol/feat/p2-webgpu-tsl-lighting-and-rain` — Upgrade `packages/engine/src/renderer/` to `WebGPURenderer` + TSL shaders + Sydney atmosphere while preserving `quality=low` for `ARI`.
- **`ARI COMPUTER` Immediate Tasks (`ARI-01` -> `ARI-02`):**
  1. `ari/world/p1-dorritt-street-gis-addresses` — Full `1–36 Dorritt St` & Village real address database, ELVIS LiDAR terrain pipeline, LHD road splines, Busways stops & Street View dossiers (`docs/world-survey/`).
  2. `ari/feat/p2-ecs-chunk-streamer-and-rapier` — `bitECS` 60 Hz scheduler, Rapier3D physics world & 128m/256m chunk streamer (`<= 384 MB` VRAM cap on `quality=low`).

---

## Key Documentation
- [**Master Project Brief & Technical Architecture**](./docs/PROJECT_BRIEF.md)
- [**Agent Constitutional Ruleset (`AGENTS.md`)**](./AGENTS.md)
- [**`SOL COMPUTER` Parallel Build Workbook (RX 9070)**](./docs/SOL_COMPUTER_WORKBOOK.md)
- [**`ARI COMPUTER` Parallel Build Workbook (A18 Pro — Low Tier)**](./docs/ARI_COMPUTER_WORKBOOK.md)
- [**Live Milestones Tracker**](./docs/MILESTONES.md) & [**Cross-Machine Sync Board**](./docs/SYNC_BOARD.md)
- [**Session Sign-Off Ledger**](./docs/sessions/INDEX.md)

---

## Setup & Commands
```bash
git clone https://github.com/adanec/lc6.git
cd lc6
git config core.hooksPath .githooks
npm install
npm run verify:code       # Build + Typecheck + Zero-Primitives Audit + Unit Tests

# On ARI COMPUTER (Apple A18 Pro — tests LOW only)
npm run dev:ari
npm run qa:visual:low

# On SOL COMPUTER (AMD RX 9070 — owns ULTRA & MEDIUM)
npm run dev:sol
npm run qa:visual:ultra
npm run qa:visual:medium
```
