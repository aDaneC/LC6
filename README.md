# Project Cove VI — Lane Cove, NSW 2066

Browser-native AAA open-world real-life simulator & GTA 6 remix set in an address-accurate reconstruction of **Lane Cove, New South Wales (Postcode 2066)**, starting on **Dorritt Street** and expanding across Lane Cove Village, Pottery Green, The Canopy, The Longueville Hotel, Lane Cove Interchange, and Tambourine Bay.

## Dual-Machine Workflow (`ARI COMPUTER` & `SOL COMPUTER`)

| Machine | Graphics Profile Tested | Command |
| :--- | :--- | :--- |
| **`ARI COMPUTER`** *(Apple A18 Pro, 8 GB)* | **`low` only** (fast dev & systems testing) | `npm run dev:ari` / `npm run qa:visual:low` |
| **`SOL COMPUTER`** *(AMD RX 9070, 16 GB)* | **`ultra` & `medium`** (AAA visual baselines) | `npm run dev:sol` / `npm run qa:visual:ultra` |

## Setup & Daily Commands
```bash
git config core.hooksPath .githooks
npm install
npm run assets:p0        # Generates Blender 5.3.1 PBR starter .glb (zero primitives)
npm run verify:code      # Typecheck + Anti-Primitive Audit + Vitest + Build
npm run qa:visual:low    # Playwright visual QA capture on ARI COMPUTER
```

Read [`AGENTS.md`](./AGENTS.md), [`docs/MILESTONES.md`](./docs/MILESTONES.md), and [`docs/SYNC_BOARD.md`](./docs/SYNC_BOARD.md) before starting any session.
