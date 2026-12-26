# Project Cove VI — Master Brief & Execution Plan (v2)
**Browser-Native AAA Open-World Real-Life Simulator & GTA 6 Remix — Lane Cove, NSW 2066**

> [!IMPORTANT]
> **Core Directive:** Photorealistic, AAA-caliber browser visuals (PBR materials, cinematic cameras, **zero basic primitive Three.js shapes**), **authentic Lane Cove, NSW accuracy** (including **Dorritt Street**, real addresses, buildings, bushland creeks, and civic landmarks), and **GTA 6-grade real-life simulation** (if you can walk outside and do it in real life—including catching real Lane Cove public transport—you can do it here) are our top priorities. Every milestone is gated by deterministic **Playwright GPU visual reviews**, strict protected `main` branching, and CI-enforced agent session `.md` sign-offs.

---

## 1. Executive Vision & Design Pillars

**Project Cove VI** merges the grounded, hyper-detailed open-world simulation of *Grand Theft Auto VI* with an authentic, street-accurate **Lane Cove, NSW 2066** real-life sandbox running directly in the browser.

You wake up in a detailed, enterable house on **Dorritt Street**, step onto a leafy Lower North Shore streetscape under real Sydney sunlight, walk past **Pottery Green Oval** and the **Dorritt/Phoenix Bushcare sandstone creek**, swim laps at **Lane Cove Aquatic & Leisure Centre**, grab a flat white at **Lane Cove Plaza** or **The Canopy**, tap onto a live **Busways Route 261 / 253 / 254** bus at **Lane Cove Interchange**, drive anything from an e-bike or council garbage truck to an Aussie V8 ute or river ferry—or pull a tactical rifle out of your car boot and ignite a viral 5-star NSW Police lockdown filmed by bystanders on the in-game social feed.

### Six Non-Negotiable Pillars
1. **AAA Photorealism — Zero Basic Primitive Shapes:** Every rendered structure, curb, tree, vehicle, character, and street prop is a bevelled, UV-mapped, multi-material **PBR custom `.glb` mesh** built in **Blender 5.3.1**. Raw Three.js `BoxGeometry` / `SphereGeometry` / `CylinderGeometry` blocks are **strictly forbidden** in rendered scenes and blocked by an automated scene-audit CI gate.
2. **True Lane Cove Geography & Addresses:** Anchored by NSW LiDAR elevation, OpenStreetMap/G-NAF real street numbers (from `1–36 Dorritt St` to `48` & `80 Longueville Rd` and `2 Rosenthal Ave`), and structured Google Street View / Google Earth visual dossiers.
3. **Real-Life Simulator Depth (GTA 6 Inspired):** Everyday freedom—walk into cafes, pubs, shops, libraries, pools, and homes; interact contextually with NPCs who run daily schedules; store heavy gear in car boots; scroll a live local social media feed; ride real Lane Cove public transport; work everyday jobs OR trigger full GTA sandbox chaos.
4. **All Vehicle Classes & Live Public Transport:** Cars, utes, SUVs, motorbikes, bicycles, e-bikes, skateboards, taxis, delivery vans, council garbage trucks, tow trucks, ambulances, fire trucks, police interceptors, kayaks, speedboats, helicopters, **rideable TfNSW buses on real Lane Cove routes**, and **Sydney Ferries** on the Lane Cove River.
5. **Director-Grade Cinematic Cameras + Playwright Visual QA:** Multi-mode camera director (third-person, immersive first-person with real interiors, GTA Cinematic Auto-Director with telephoto DoF/bokeh & tracking pans) verified continuously by deterministic **Playwright GPU screenshot reviews**.
6. **Zero-Drift Multi-Agent Governance:** Protected `main` (only verified working code), enforced branch naming, and mandatory `.md` session sign-off logs validated automatically by Husky Git hooks and GitHub Actions.

---

## 2. Dual-Machine Parallel Architecture (`ARI COMPUTER` & `SOL COMPUTER`)

Project Cove VI is engineered from Day 1 so **agents on both machines run simultaneously** on independent branches with zero merge conflicts, leveraging each machine's hardware strengths.

### 2.1 Verified Hardware & Role Split

| Machine | Hardware & Graphics Tier | Primary Responsibilities (Parallel Ownership Lane) |
| :--- | :--- | :--- |
| **`ARI COMPUTER`** *(This Mac)* | **Apple A18 Pro**, **8 GB Unified Memory**, macOS Metal, **Blender 5.3.1**, Node v24.18, Python 3.14, Chrome<br>**Default Profile:** `quality=low` (720p / 0.75x scale, 2-cascade 1024px CSM, 256–384 MB KTX2 VRAM cap, `LOD1/LOD2`) | **Core Simulation, GIS Data, Gameplay, UI, Governance & Logic:**<br>• `packages/world-data/` (ELVIS LiDAR, OSM/G-NAF `lane-cove-2066.json` including Dorritt St, road splines, bus routes)<br>• `packages/gameplay/` (Player, life-sim, Dorritt safehouse, Smartphone/CoveLife, vehicle/boot logic, live TfNSW buses, weapons/ballistics, NPC schedules, 5-star NSW Police)<br>• `packages/engine/src/{ecs,physics,navigation,audio}/` & `apps/game/src/ui/`<br>• `tools/gis-pipeline/`, `tools/governance/`, Vitest unit tests & `quality=low` gameplay smoke tests |
| **`SOL COMPUTER`** *(AAA Visual Rig)* | **AMD Radeon RX 9070** (**16 GB GDDR6 VRAM**)<br>**Default Profile:** `quality=ultra` (1080p–1440p native, 4-cascade 2048–4096px PCSS CSM, GTAO + SSR + Volumetric Sky/Rain + DoF Bokeh, 2–4 GB VRAM budget, `LOD0` Hero) | **AAA Visuals, TSL Shaders, Heavy Blender PBR Sculpting/Baking & Official Visual QA:**<br>• `packages/engine/src/renderer/` (WebGPURenderer, TSL PBR masters, wet asphalt/puddles, Hawkesbury sandstone, CSM/GTAO/SSR, AgX/Bloom/TAA)<br>• `packages/engine/src/camera/` (`CinematicCameraDirector`, telephoto DoF bokeh, Auto-Director, Photo Mode)<br>• `assets-src/` & `packages/assets/` (High-poly Blender PBR sculpting, normal/AO baking, KTX2/Meshopt export for Dorritt St, Village heroes, vehicles, weapons, NPCs)<br>• `tools/visual-qa/` & `tests/e2e/visual/` (**Authoritative RX 9070 Ultra Playwright Visual Baselines** & 4-up Street View comparison packs) |

> [!TIP]
> **Automatic Graphics Scaling & Seamless Cross-Machine Dev:** The runtime auto-selects `quality=low` on `ARI COMPUTER` (`VITE_MACHINE_PROFILE=ari` / `<= 8 GB` device memory) and `quality=ultra` on `SOL COMPUTER` (`VITE_MACHINE_PROFILE=sol` / discrete RX 9070), while sharing **100% identical** ECS simulation, physics, world coordinates, and asset IDs (`packages/shared/`).

### 2.2 Installed Models & Tooling Status (Verified on `ARI COMPUTER`)
- **Blender 5.3.1** (`/opt/homebrew/bin/blender`, Python 3.13.13, native glTF exporter verified `True`).
- **Node v24.18.0**, **npm**, **Python 3.14**, **Pillow 12.2.0**, **Git**, **Google Chrome** installed.
- **Local AI / 3D Models:** Ollama installed (`/usr/local/bin/ollama`) with **0 models pulled**; HuggingFace cache empty; zero pre-existing Lane Cove 3D models.
- **Phase 0 Tooling to Install:** `pnpm` (via `corepack`), `@gltf-transform/cli`, `ktx-software` (`toktx`), `playwright`, `git-lfs`.

### 2.3 Conflict-Free Parallel Sync Rules
1. **Strict Directory Ownership:** `ARI` agents never edit `packages/engine/src/renderer/` or `assets-src/blender/hero/` while `SOL` agents are actively working on them, and `SOL` agents never edit `packages/gameplay/` or `packages/world-data/addresses/` while `ARI` is working on them.
2. **Contract-First `packages/shared/`:** Shared TypeScript interfaces (`AssetManifestEntry`, `AddressRecord`, `CameraShotSpec`, `RenderQualityTier`) live in `packages/shared/` and are merged to `main` first so both machines build cleanly against the exact same contract.
3. **Zero-Collision Session Logs & Sync Board:**
   - Session logs are prefixed with the machine name (`docs/sessions/YYYY-MM-DD_<ari|sol>_<branch-slug>_<nn>.md`) so both machines can sign off concurrently without filename clashes.
   - `docs/SYNC_BOARD.md` tracks live cross-machine dependencies (e.g., `ARI` registers `bldg_hero_the_canopy` transform & collider spec -> `SOL` delivers compiled KTX2 `.glb` matching that exact ID and origin).

---

## 3. AAA Browser Visual Pipeline & Cinematic Camera System

### 3.1 Rendering Stack & Material Realism
- **Engine:** **Three.js `WebGPURenderer` + TSL (Three.js Shading Language)** compiling to native WGSL on Metal/Vulkan with automatic WebGL2 fallback.
- **Full PBR Material Standard (5-Channel + Detail Maps):**
  - Every surface uses calibrated **BaseColor (sRGB)**, **OpenGL Tangent-Space Normal**, **Packed ORM (Ambient Occlusion / Roughness / Metallic)**, **Emissive** (windows, streetlights, signage, car LEDs, bus destination boards), and **Micro-Detail Normal Maps** (brick mortar, asphalt aggregate, concrete grain, Hawkesbury sandstone striations, leather/fabric weave, brushed aluminum) so surfaces stay razor-sharp even 30 cm from the camera without needing 8K base textures.
  - **Custom TSL Shaders:**
    - *Dynamic Wetness & Puddles:* Rain darkens tarmac/brick albedo, collapses roughness in puddles, adds animated raindrop ripples, and amplifies Screen-Space Reflections.
    - *Triplanar Hawkesbury Sandstone:* Zero UV stretching across Lane Cove's steep sandstone outcrops, retaining walls, and the Dorritt/Phoenix creek bed.
    - *Car Paint Clearcoat & Damage:* Multi-layer clearcoat reflection + metallic flake normal + dynamic mud/dirt/scratch vertex masks.
    - *Interior Parallax Cubemaps:* Shops, cafes, and Dorritt St / Longueville Rd windows show realistic 3D lit interiors at night without rendering thousands of hidden rooms.
    - *Eucalyptus & Bushland Foliage:* Two-sided Subsurface Scattering (SSS), alpha-to-coverage crisp leaves, and wind-gust vertex animation.
- **Sydney Photorealistic Lighting:** Physically based atmospheric sky calibrated to Lane Cove (`-33.8148° S, 151.1686° E`) with crisp high-UV midday sun, amber Golden Hour shadows cutting across Dorritt St and Longueville Rd, warm streetlamp pools at night, 4-cascade **Cascaded Shadow Maps (CSM)** with PCSS soft shadows, **GTAO** contact shadows, **SSR + localized reflection probes**, **AgX Filmic Tone Mapping**, selective physical Bloom, and **TAA / SMAA**.

### 3.2 Anti-Primitive Enforcement ("Zero Solid Basic Shapes" Rule)
> [!CAUTION]
> **Hard Architectural Law:** Raw Three.js primitives (`BoxGeometry`, `SphereGeometry`, `CylinderGeometry`, `ConeGeometry`, `TorusGeometry`) and flat single-color `MeshBasicMaterial` / untextured `MeshStandardMaterial` meshes are **BANNED** from all rendered scene layers.

- **Allowed Exceptions (Explicitly Tagged):** Hidden Rapier physics wireframes (debug-only), sky dome, particle quads, and water planes driven by Gerstner/TSL wave shaders.
- **Architectural Minimum Detail Standard:** Every building must have bevelled corners, recessed window/door reveals (minimum 8–15 cm depth), glass mullions, eaves/parapets/gutters, textured roofing (terracotta tiles or corrugated Colorbond iron), concrete/sandstone footings, and grounded contact shadows. Every road must have cambered asphalt, bevelled concrete/sandstone kerbs, storm drain grates, tactile paving at crossings, and layered road-marking decals.
- **Automated Gate (`tools/governance/audit-no-primitives.ts`):** Runs both static AST checks on `apps/` & `packages/` AND a live Playwright runtime scene-graph audit (`window.__SCENE_AUDIT__`) verifying every visible mesh originates from a validated PBR `.glb` or LiDAR terrain/road surface mesh with valid UV + Normal + ORM textures.

### 3.3 Director-Grade Cinematic Camera System
Inspired directly by *GTA VI*'s filmic presentation (`packages/engine/src/camera/CinematicCameraDirector.ts`):
1. **Third-Person Dynamic Orbit (Close / Standard / Wide):** Spring-damped follow with natural look-ahead on corners, subtle handheld walk cadence, speed-reactive FOV, and smooth obstacle collision spring.
2. **Immersive First-Person Mode:** True physical body presence (look down to see feet/hands/coffee cup/smartphone/weapon), full working vehicle interiors (animated steering wheel, gauges, wing mirrors, windshield wipers in rain), and seated passenger views inside Lane Cove buses and ferries.
3. **Cinematic Auto-Director Mode (Toggleable Anytime):** Smoothly cuts between Hollywood-framed shots tuned to real-time action:
   - *Low-Angle Kerbside Tracking Pan:* Camera glides 40 cm off the wet Longueville Rd asphalt as your car drifts past The Longy with subtle **Depth of Field (Bokeh)**.
   - *Telephoto Compression (`85mm–135mm`):* Compresses Dorritt St's leafy hills and distant village skyline during slow walks or cruising.
   - *Wheel-Arch & Bumper Pursuit Rig:* Tight, gritty speed framing during Highway Patrol chases.
   - *Aerial Helicopter / Crane Glide:* Sweeping elevation arcs over The Canopy Village Green, Pottery Green Oval, and Tambourine Bay.
4. **Seamless Contextual Framing & Photo Mode:** Smooth non-jarring camera transitions when sitting at a cafe table, opening your car boot, pulling out your phone, or tapping onto a bus—plus a full **Director Photo Mode** (lens focal length, f-stop bokeh, exposure, time-of-day scrubber, rule-of-thirds grid).

### 3.4 Performance & Memory Budgets (`Ultra` / `Medium` / `Low`)

| Metric | **Ultra (`SOL COMPUTER` — RX 9070 16 GB)** | **Medium (`SOL` Verified — Mid Desktop GPU)** | **Low (`ARI COMPUTER` — Local Dev & Test Only)** |
| :--- | :--- | :--- | :--- |
| **Render Resolution** | 1920x1080 – 2560x1440 (DPR 1.0) | 1920x1080 (DPR 1.0) | 1280x720 / 0.75x scale |
| **Target FPS** | >= 60–120 FPS | >= 60 FPS | >= 45–60 FPS (fast local iteration) |
| **Max Draw Calls / Frame** | <= 500 (GPU instanced & batched) | <= 320 | <= 180 |
| **Visible Triangles** | <= 4.0M (`LOD0` Hero) | <= 1.6M (`LOD0`/`LOD1`) | <= 450K (`LOD1`/`LOD2` default) |
| **GPU Texture VRAM (KTX2)** | <= 3.0 GB (2K–4K KTX2) | <= 1.0 GB (1K–2K KTX2) | <= 384 MB (512px–1K mip cap) |
| **Shadows & Post-FX** | 4-Cascade 2048–4096px PCSS CSM + GTAO + SSR + Volumetric + Bokeh DoF + TAA | 3-Cascade 2048px CSM + GTAO + Bloom + SMAA | 2-Cascade 1024px CSM + AgX + FXAA (SSR/GTAO/Volumetrics off) |
| **Chunk Stream Radius** | 512 m (256 m Hero + 256 m HLOD) | 352 m (192 m Hero + 160 m HLOD) | 192 m (128 m active + 64 m HLOD) |

> [!NOTE]
> **Machine Test Policy:** `ARI COMPUTER` exclusively runs and tests **`quality=low`** locally. `SOL COMPUTER` (AMD RX 9070) owns and runs **`quality=ultra`** and **`quality=medium`** Playwright visual baselines.

---

## 4. Lane Cove NSW World Blueprint (Including Dorritt Street)

### 4.1 Coordinate System & Geospatial Ground-Truth
- **Local ENU Metric Projection (`1 unit = 1 meter`):** Origin `(0, 0, 0)` anchored at Lane Cove Village Core (`-33.814800° S, 151.168600° E`) to prevent `f32` GPU jitter.
- **Authoritative Data Pipeline:**
  1. **NSW Spatial Services / Geoscience Australia ELVIS 1 m LiDAR DEM:** Captures real steep sandstone ridges, Dorritt St's slope toward Pottery Green/creek, and valleys dropping to Tambourine Bay & Lane Cove River.
  2. **OpenStreetMap + NSW Spatial Collaboration Portal / G-NAF Addresses:** Real lot footprints, exact street numbers, road widths, bus lanes, traffic signals, speed cushions, pedestrian crossings, and walking trails.
  3. **Google Street View & Google Earth Reference Dossiers (`docs/world-survey/`):** Used strictly as architectural reference surveys (never scraped/embedded raw meshes) to model crisp, original Blender 5.3.1 PBR buildings matching real storey heights, brick tones, roof lines, verandahs, awnings, fences, and greenery.

### 4.2 Phased World Districts & Iconic Anchor Streets/Landmarks

#### District A — Lane Cove Village, Dorritt Street & Pottery Green Core (Priority Vertical Slice)
Every street and landmark below is built at **1:1 real-world scale** with exact street addresses:

1. **Dorritt Street (`1–36 Dorritt St, Lane Cove NSW 2066`) — Residential Showcase & Player Home Street:**
   - All ~30 residential parcels accurately placed along the leafy slope with authentic Lower North Shore architecture: Federation/Californian red-brick homes, tiled hip roofs, timber verandahs, Hawkesbury sandstone front retaining walls, driveways, letterboxes, wheelie bins, duplexes/townhouses, and overhanging street trees.
   - **Enterable Player Safehouse (Dorritt Street):** Full interior (living room, bedroom/sleep time-skip, wardrobe outfit customizer, kitchen/coffee, weapon/gear locker, garage & driveway vehicle parking).
   - **Dorritt St x Phoenix St Intersection:** Authentic Lane Cove Council speed cushions, raised pedestrian crossing, kerb plantings, and signage.
2. **Pottery Green Oval (`1 Phoenix St`) & Dorritt/Phoenix Bushcare Creek:**
   - Full grass oval (playable soccer/jogging/dog-walking), park benches, perimeter paths, and the authentic rock-lined **Bushcare sandstone creek & bush track** shaded by Turpentine and Peppermint gums.
3. **Little Street (`2 Little St`) — Lane Cove Aquatic & Leisure Centre & Cultural Hub:**
   - **50 m heated outdoor pool** (swimmable with realistic water shader & dive/lap interactions), grandstand seating, entrance foyer, gym wing, and neighboring Lane Cove Music & Cultural Centre—connecting Dorritt St directly up into the Village (~300 m walk).
4. **Lane Cove Village Civic & Commercial Heart:**
   - **The Canopy (`2 Rosenthal Ave`):** Village Green lawn, timber amphitheatre, playground, Coles/Aldi retail podium, "Eat Street" outdoor cafes/restaurants, and drivable **multi-level underground carpark** with ramps onto Rosenthal Ave & Birdwood Ln.
   - **The Longueville Hotel / "The Longy" (`80 Longueville Rd`):** Heritage 1929 pub with enterable front bistro/bar and garden terrace.
   - **Lane Cove Council Civic Centre (`48 Longueville Rd`, corner Epping Rd):** Civic headquarters & plaza forecourt.
   - **Lane Cove Plaza (`off Longueville Rd`):** Paved pedestrian square with outdoor dining, shade sails, arcades, buskers, and street life.
   - **Lane Cove Library (`Library Walk`):** Enterable civic library space.
   - **Lane Cove Market Square (`Austin St`):** Woolworths shopping centre + multi-level undercover carpark.
   - **Longueville Rd, Burns Bay Rd, Rosenthal Ave, Birdwood Ln & Finlayson St:** Address-accurate retail strips, ATMs, petrol/service bay, and TfNSW bus stops.

#### District B — Arterial Corridors & Lane Cove Interchange (Phase 7A)
- **Lane Cove Interchange (Longueville Rd / Epping Rd):** Multi-stand commuter bus hub (Stands A/B, digital departure boards, bike racks, commuter queues).
- **Epping Road Corridor:** 24-hour dedicated bus lanes and the **Lane Cove Tunnel** portal approach.
- **Pacific Highway / Gore Hill Freeway Eastern Interchange & Centennial Avenue:** High-speed multi-lane arterial loops.

#### District C — Leafy Peninsula, Bushland & Waterfront (Phase 7B)
- **Burns Bay Road West -> Figtree Bridge approach** & **Lane Cove Bushland Park** off-road sandstone trails.
- **Tambourine Bay Road & Tambourine Bay Reserve:** Steep winding descent to harbor foreshore, parklands, jetty, kayak/boat launch.
- **Longueville (`Valentia Street Wharf`) & Riverview (`Lane Cove River`):** Scenic harbor waterfront with boardable **Sydney Ferries (F8)** river service and distant Sydney CBD skyline silhouette!

---

## 5. GTA 6-Inspired Real-Life Simulator Gameplay

Grounded in *Grand Theft Auto VI*'s shift toward **deliberate, tactile, systemic realism**—where ordinary daily life in Lane Cove is just as richly simulated as high-stakes crime:

### 5.1 "Walk Outside & Do Anything" Everyday Simulator Loop
- **Enterable Interiors & Contextual Activities:**
  - *Cafes & Dining (Lane Cove Plaza / The Canopy Eat Street):* Walk up to counters or seated patios, order a flat white, iced matcha, or meal; carry your physical coffee cup as you stroll down Longueville Rd or sit on an amphitheatre bench people-watching.
  - *The Longy (`80 Longueville Rd`):* Enter the pub terrace/bistro, order drinks, play pool/darts mini-games, socialize, or spark a bar fight.
  - *Shopping & Economy:* Buy groceries/snacks at The Canopy / Market Square, swap outfits/hats/sunglasses at retail shops or your Dorritt St wardrobe, withdraw cash at Longueville Rd ATMs, refuel & wash vehicles at the servo.
  - *Fitness, Sport & Outdoors:* Swim laps or dive at **Lane Cove Aquatic Centre**, kick a ball or run laps around **Pottery Green Oval**, hike the **Dorritt/Phoenix Bushcare Creek** trail, pet dogs on the Village Green, kayak at **Tambourine Bay**.
  - *Legitimate Side Hustles & Everyday Jobs:* Drive rideshare/taxi passengers between exact real Lane Cove addresses, deliver Eat Street orders on an e-bike to Dorritt St homes, drive a scheduled TfNSW bus shift, run tow-truck recoveries, or clear council waste bins—earning clean cash alongside GTA heist/race payouts.
- **Physical World Props & Survival/Inventory Realism:**
  - Pick up and carry physical objects (coffee cups, umbrellas in rain, skateboards, traffic cones, duffel bags, soccer balls).
  - **GTA 6 Grounded Carry Limit + Car Boot Storage:** Concealed sidearm/melee on your person; heavy weapons (rifles, shotguns), spare outfits, and gear bags are physically stored in and retrieved from your **car boot/trunk** or your **Dorritt Street safehouse locker**!
- **In-Game 3D Smartphone & Local Social Feed ("CoveLife"):**
  - Pulled up seamlessly in-hand: **Address Maps & Turn-by-Turn GPS** (type any real address like `14 Dorritt St` or `2 Rosenthal Ave`), **Live TfNSW Bus/Ferry Trip Planner**, **Rideshare Hail**, **Banking**, **Camera / Photo Mode**, **Dial 000**, and a reactive **Local Social Media Feed** where bystanders record and post viral vertical videos reacting to your stunts, drifts, outfits, or police chases around Lane Cove!

### 5.2 Complete Vehicle Ecosystem & Live Rideable Public Transport
Every vehicle features custom PBR exterior + detailed cockpit interior, working indicators/headlights/brake lights/wipers, realistic Rapier3D suspension & wet/dry traction, progressive panel deformation, and granular GTA 6-style entry (unlocking owned cars, lockpicking/window-smashing parked cars with alarm triggers, or pulling drivers out):

| Category | Custom PBR Vehicles | Interactive Capabilities |
| :--- | :--- | :--- |
| **Public Transport (Live & Rideable!)** | **Busways / TfNSW City Bus** (Routes **261**, **251/253**, **254**, **288/292**), **Sydney Ferry F8** (Valentia St Wharf, District C) | **Live timetables & stop signs!** Tap Opal card (or fare-evade), walk down the aisle, take a window seat with panoramic/cinematic views while AI drives the real Lane Cove route & announces stops—or hijack/drive it yourself! |
| **Everyday Cars & SUVs** | Aussie V8 Sports Sedan, North Shore Euro Luxury SUV, Electric/Compact Hatch, Family Wagon, Classic 90s Coupe, Coastal GT Supercar | Functional boot storage, full interior dashboard/mirrors, handbrake drifting, sunroofs, radio stations, car washes & refueling. |
| **Utes, Commercial & Council** | Tradie Dual-Cab 4x4 Ute (physics cargo in tray), Courier Delivery Van, **Lane Cove Council Garbage Truck**, **Tow Truck** (functional winch), Box Truck, Taxi / Rideshare | Workable side jobs, heavy ramming mass, interactive rear doors/tray/winch. |
| **Two-Wheeled & Active** | Sports Motorbike, Urban Scooter/Moped, Road/Mountain Bicycle, Share E-Bike (docked near The Canopy & Interchange), Skateboard | Lean physics, footpath/Pottery Green riding, nimble escape through Plaza & Bushcare tracks. |
| **Emergency Services** | **NSW Police Patrol & Highway Patrol Interceptor** (LED lightbars + dynamic reflections), **NSW Ambulance**, **Fire & Rescue NSW Pumper** | Working sirens, police dispatch, fire truck functional water cannon, stealable during chaos. |
| **Water & Air** | Kayak, Tambourine Bay Speedboat/Runabout, Police Helicopter | Buoyancy & wake physics on Lane Cove River / Tambourine Bay; aerial searchlight pursuits. |

### 5.3 Living NPCs, Weapons & Escalating NSW Police Simulation
- **Individual NPC Daily Schedules & RDR2/GTA 6 Contextual Interaction:**
  - Diverse body proportions, outfits, and genuine local routines (Dorritt St residents walking dogs & rolling out bins, joggers at Pottery Green, commuters queuing at Lane Cove Interchange Stands A/B, cafe-goers at The Canopy, evening patrons at The Longy).
  - Lock-on interaction prompts (`Greet`, `Chat`, `Compliment`, `Antagonize`, `Rob`, `Help`). NPCs remember faces, film incidents on smartphones, flee realistically, or dial `000` (giving players a window to flee or intimidate witnesses before police are alerted!).
- **Tactile Weapons & Combat:** Custom PBR arsenal (9mm Pistol, Tactical SMG, Carbine Rifle, Pump Shotgun, Sniper Rifle, Aussie Cricket Bat, Crowbar, Frag/Smoke Throwables), slow-motion radial weapon wheel, recoil & shell ejection, muzzle-flash dynamic lighting, surface-specific impacts (Hawkesbury sandstone chips, car glass shatter, tire punctures, wet asphalt sparks), and vehicle drive-by / passenger shooting.
- **5-Star NSW Police Investigation & Wanted System:**
  - Witness report -> local foot patrol (`★`) -> patrol cruisers & sirens (`★★`) -> Highway Patrol Interceptors + Longueville Rd/Burns Bay Rd roadblocks (`★★★`) -> Tactical Response vans & spike strips on Epping Rd (`★★★★`) -> Police Helicopter with volumetric spotlight sweeping Lane Cove Plaza & Dorritt St (`★★★★★`). Evade by breaking line-of-sight (The Canopy underground carpark, Bushcare creek, Market Square levels, or switching vehicles).

---

## 6. Custom 3D Asset & Blender 5.3.1 Pipeline

1. **Blender 5.3.1 Headless & Interactive Pipeline (`tools/blender-scripts/`):**
   - **Hero Assets (`assets-src/blender/hero/`):** Bespoke multi-part `.blend` models for the Dorritt St Safehouse, The Canopy (+ underground carpark), The Longy, Civic Centre, Aquatic Centre, Market Square, Library, every vehicle (exterior + cockpit + openable boot/doors), every weapon, and rigged NPCs.
   - **Procedural High-Detail Architectural Kits (`bpy`):** Parcel-driven Blender Python generators that assemble authentic bevelled Federation brick houses (for `1–36 Dorritt St`), Lower North Shore duplexes, and Longueville Rd shopfronts from detailed kit modules (never extruded flat cubes!).
   - **PBR Texture Baking & Packaging (`pnpm assets:build`):** Headless Blender export -> `@gltf-transform/cli` optimization (weld, prune, Meshopt compression, **KTX2 UASTC** for normals/ORM/hero maps and **ETC1S** for diffuse, auto-generated mipmaps + `LOD0`/`LOD1`/`LOD2` + `COL_*` Rapier colliders).
2. **Strict Asset Validation Gate (`tools/governance/validate-assets.ts`):**
   - Verifies triangle budgets (`Hero Building <= 40K`, `Dorritt House <= 18K`, `Vehicle <= 55K`, `Weapon <= 15K`, `NPC <= 18K`), 5-channel PBR texture presence, valid KTX2 compression, proper texel density, and registration in `packages/assets/manifest.json`.

---

## 7. Playwright Visual QA & Review Harness

Every visual, world, model, and camera change is inspected via automated **Playwright GPU captures** running on Chrome/Chromium with WebGPU enabled:

- **Deterministic QA Mode:** `?qa=1&cam=<id>&tod=<hour>&weather=<clear|rain|overcast>&seed=42&quality=ultra` locks RNG, pauses simulation after asset/chunk streaming completes, warms up 5 frames for TAA/GTAO convergence, exposes `window.__GAME_READY__`, `window.__GAME_METRICS__`, and `window.__SCENE_AUDIT__` (zero-primitives check!).
- **Curated Hero Checkpoints (`tools/visual-qa/cameras.json`):**

| Checkpoint ID | Real Lane Cove Vantage Point | Lighting / Camera | Visual & Accuracy Verification |
| :--- | :--- | :--- | :--- |
| `cam_00_dorritt_morning` | `1 Dorritt St` (Player Safehouse) looking down toward Phoenix St | 08:30 / Clear / 50mm | Brick/sandstone PBR relief, bevelled houses, verandahs, driveways, gum trees, zero boxy shapes |
| `cam_00b_pottery_creek` | `1 Phoenix St` Pottery Green & Bushcare creek | 10:15 / Clear / 35mm | Native Turpentine/Peppermint foliage SSS, sandstone creek bed, oval turf, speed cushions |
| `cam_01_plaza_midday` | Lane Cove Plaza looking toward Longueville Rd | 13:00 / Clear / 35mm | Crisp Sydney sun, CSM tree shadows, outdoor cafes, shopfront parallax windows, lively crowds |
| `cam_02_canopy_golden` | `2 Rosenthal Ave` — The Canopy Village Green | 17:20 / Golden Hour / 85mm Cinematic | Timber amphitheatre, glazing reflections, lawn depth, warm golden sunshafts & bokeh |
| `cam_03_longy_dusk_rain` | `80 Longueville Rd` — The Longueville Hotel | 19:45 / Rain Storm / Low Kerbside | Heritage 1929 pub facade, wet asphalt SSR/puddles, rain ripples, headlight & pub bloom |
| `cam_04_civic_interchange` | `48 Longueville Rd` — Civic Centre & Bus Stop | 09:00 / Partly Cloudy / 50mm | TfNSW Busways Route 261/253 bus, LHD lane markings, real street signage, Civic Centre massing |
| `cam_05_bus_interior_fp` | Seated inside Bus Route 261 turning off Longueville Rd | 16:45 / Clear / First-Person | Interior PBR seats/handrails/Opal reader, accurate street view out windows |
| `cam_06_aquatic_little_st` | `2 Little St` — Aquatic Centre 50m pool & ridge | 15:30 / Clear / Aerial Crane | Realistic animated pool water & caustics, grandstand, elevation slope toward Dorritt St |
| `cam_07_vehicle_studio` | Hero Vehicle Inspection (V8 Sedan, Ute, Bus, HWP) | Studio HDRI + Wet Night | Metallic clearcoat, open boot/interior, wheel arches, zero blocky geometry |
| `cam_08_combat_cinematic` | Over-the-shoulder ADS & muzzle flash on Burns Bay Rd | 18:15 / Dusk / Cinematic DoF | Weapon metallic PBR, dynamic muzzle lighting, sandstone/asphalt impact sparks |

- **Agent Visual Review Loop:** Agents run `pnpm qa:visual`, generate 4-up comparison plates (`[Current] | [main Baseline] | [Pixel Diff] | [Lane Cove Street View Reference]`), **visually inspect the rendered PNGs**, verify `primitiveCount === 0`, `shaderErrors === 0`, and VRAM/FPS budgets before committing.

```mermaid
flowchart LR
    DEV["Agent Work on Feature Branch"] --> BLEND["Blender 5.3.1 PBR Export & KTX2"]
    BLEND --> AUDIT["Zero-Primitives + Asset Budget Audit"]
    AUDIT --> PW["Playwright GPU Visual Capture (1080p)"]
    PW --> INSPECT["Agent Visually Inspects PNGs vs Street View Ref"]
    INSPECT -- "Defects Found" --> DEV
    INSPECT -- "AAA Verified" --> MD["Write docs/sessions/*.md Sign-Off"]
    MD --> CI["Push -> PR -> CI + Session Log Gate -> Merge to main"]
```

---

## 8. Repository Architecture

```text
cove-vi/
├── AGENTS.md                        # Constitutional ruleset read at every agent session start
├── README.md                        # Quickstart, Blender/KTX2 setup, WebGPU Playwright flags
├── CHANGELOG.md                     # Milestone & release log
├── package.json                     # Workspace scripts (dev, build, verify:all, qa:visual, assets:build)
├── pnpm-workspace.yaml
├── turbo.json
├── .husky/
│   ├── commit-msg                   # Enforces Conventional Commits
│   ├── pre-commit                   # Typecheck + lint + no-primitives static check
│   └── pre-push                     # Blocks push to main; validates branch regex & session .md
├── .github/
│   ├── pull_request_template.md     # Requires Session Log link + Playwright visual evidence
│   └── workflows/
│       ├── ci-pr-gate.yml           # Build, tests, asset budgets, branch & session .md enforcement
│       └── ci-visual-qa.yml         # Playwright visual regression & telemetry report upload
│
├── apps/
│   └── game/                        # Vite + TypeScript browser app (WebGPU Canvas + Diegetic UI)
│       └── src/
│           ├── main.ts              # Renderer init, streaming boot, QA harness hook
│           ├── qa/                  # ?qa=1 deterministic rail, __GAME_METRICS__, __SCENE_AUDIT__
│           └── ui/                  # Diegetic 3D Phone UI, GPS Address HUD, Opal/Bus UI, Weapon Wheel, Photo Mode
│
├── packages/
│   ├── engine/                      # Core rendering, camera director, physics, navmesh, audio
│   │   └── src/
│   │       ├── renderer/            # WebGPURenderer, TSL PBR masters, CSM, GTAO, SSR, Sydney Sky, Rain
│   │       ├── camera/              # CinematicCameraDirector (3P, 1P, Auto-Director, Bokeh DoF, Photo)
│   │       ├── physics/             # Rapier3D 60Hz world, vehicles, buoyancy, ragdolls, breakables
│   │       ├── navigation/          # Recast-Detour tiled navmesh + crowd avoidance
│   │       ├── ecs/                 # bitECS deterministic simulation scheduler
│   │       └── audio/               # Spatial Web Audio, RPM engines, Sydney ambience, Radio
│   ├── gameplay/                    # GTA 6-inspired real-life simulation & action systems
│   │   └── src/
│   │       ├── player/              # Movement, stamina, swim, wardrobe, contextual interact, carry/boot
│   │       ├── life-sim/            # Cafes, Longy pub, shopping, ATMs, Dorritt safehouse, side jobs
│   │       ├── phone/               # Smartphone OS: Address GPS, Trip Planner, Rideshare, CoveLife social feed
│   │       ├── vehicles/            # All vehicle classes, interiors, trunk storage, entry/lockpick, damage
│   │       ├── transit/             # Live TfNSW Bus routes (261/251/253/254/288/292) & F8 Ferry AI + boarding
│   │       ├── weapons/             # PBR arsenal, ballistics, impacts, vehicle combat
│   │       └── npcs/                # Daily routines, RDR2/GTA6 dialogue/react, witnesses, 5-star NSW Police
│   ├── world-data/                  # Lane Cove NSW 2066 geospatial source of truth
│   │   ├── addresses/               # lane-cove-2066.json (Dorritt St, Longueville Rd, Burns Bay Rd, etc.)
│   │   ├── chunks/                  # 128m/256m LiDAR terrain, road meshes, parcel placement manifests
│   │   ├── transit-routes/          # Real Lane Cove bus stops, timetables, road splines, ferry wharves
│   │   └── interiors/               # Enterable room definitions (Dorritt safehouse, Longy, cafes, Aquatic, Library)
│   ├── assets/                      # Compiled KTX2 + Meshopt .glb models & manifest.json
│   └── shared/                      # ENU coordinate projection, shared schemas, deterministic RNG
│
├── assets-src/                      # Source Blender 5.3.1 (.blend) files & raw PBR texture masters
├── tools/
│   ├── gis-pipeline/                # ELVIS 1m LiDAR + OSM + G-NAF -> Lane Cove chunks & address JSON
│   ├── blender-scripts/             # Headless Blender 5.3.1 bpy PBR generators, LOD bakers, glTF exporters
│   ├── visual-qa/                   # Playwright WebGPU config, camera matrix, 4-up diff report builder
│   └── governance/                  # verify-session-log.ts, validate-branch.ts, audit-no-primitives.ts, validate-assets.ts
│
├── tests/
│   ├── unit/                        # Vitest headless simulation, address, transit & ENU math tests
│   └── e2e/                         # Playwright GPU visual reviews & interactive gameplay E2E tests
│
└── docs/
    ├── MILESTONES.md                # Live checklist across Phases 0–7
    ├── adr/                         # Architecture Decision Records
    ├── world-survey/                # Street View & Earth reference dossiers (starting with Dorritt St & Village)
    └── sessions/                    # MANDATORY agent session sign-off logs
        ├── INDEX.md                 # Chronological master ledger of every completed session
        └── TEMPLATE.md              # Canonical sign-off template enforced by CI & Git hooks
```

---

## 9. Git Branching, Protected `main` & Automated Session Sign-Off

### 9.1 Protected `main` & Enforced Branch Naming
- **`main` Policy:** Only working, buildable, test-passing, visually verified code ever lands on `main`. Direct commits and force-pushes to `main` are blocked locally (Husky `pre-push`) and remotely (GitHub Branch Protection). All merges use **Squash & Merge** PRs after full green CI.
- **Strict Machine-Tagged Branch Naming Regex:**
  ```regex
  ^(ari|sol)/(feat|asset|world|life|transit|fix|perf|qa|docs|chore)/p[0-7]-[a-z0-9]+(-[a-z0-9]+)*$
  ```
  - **`ARI COMPUTER` Examples:** `ari/chore/p0-monorepo-governance`, `ari/world/p1-dorritt-street-gis-addresses`, `ari/transit/p4-busways-route-261-sim`, `ari/life/p6-canopy-cafe-and-phone-feed`.
  - **`SOL COMPUTER` Examples:** `sol/feat/p2-tsl-wet-asphalt-csm-gtao`, `sol/asset/p3-blender-dorritt-houses-pbr`, `sol/asset/p4-hero-vehicles-interiors`, `sol/qa/p2-rx9070-ultra-visual-baselines`.
- **Commit Format:** Conventional Commits (`feat(ari/world): add 1-36 Dorritt St real address registry`, `asset(sol/dorritt): export bevelled Federation brick houses #1-#12 with 2K KTX2 PBR`).

### 9.2 Mandatory Agent Session Sign-Off (`docs/sessions/`)
Every agent session MUST create or update a machine-prefixed session report at `docs/sessions/YYYY-MM-DD_<ari|sol>_<branch-slug>_<nn>.md`, add a row to `docs/sessions/INDEX.md`, update `docs/SYNC_BOARD.md` if crossing machine lanes, and check off completed milestones in `docs/MILESTONES.md`.

```markdown
# Session Sign-Off: <Concise Title>
- **Date:** YYYY-MM-DD | **Agent / Session:** <role/id> | **Phase:** Phase <N>
- **Branch:** `<type>/p<N>-<slug>` | **Commits:** `<base-sha>..<head-sha>`
- **Status:** `COMPLETED` | `PARTIAL (HANDOFF)` | `BLOCKED`

## 1. Objective
<Assigned scope and target Lane Cove area / system.>

## 2. Completed Work
- [x] <Deliverable with exact file paths>

## 3. Files & Custom Assets Touched
| File / Asset | Action | Notes (LODs / PBR / Address) |
| :--- | :--- | :--- |

## 4. Verification, Anti-Primitive Audit & Playwright Visual QA
- `pnpm verify:code` (typecheck/lint/unit): PASS
- `pnpm audit:no-primitives` (static + runtime scene check): PASS (`0` basic primitives)
- `pnpm assets:validate` (KTX2/Meshopt/tris/VRAM): PASS / N/A
- `pnpm qa:visual` (Playwright GPU capture): PASS
  - **Checkpoints Reviewed:** `cam_00_dorritt_morning`, ...
  - **Visual Inspection Notes:** <Explicit critique after viewing captured PNGs vs Street View ref>
  - **Telemetry:** `FPS: XX | Draw Calls: XXX | Tris: X.XXM | VRAM: XXX MB | Errors: 0`

## 5. Known Issues / Remaining Debt
- <Any open bugs or follow-up polish items>

## 6. Next Agent Handoff
- **Recommended Next Branch:** `<type>/p<N>-<next-slug>`
- **Start Here:** <Exact files, addresses, or landmarks to tackle next>
```

### 9.3 Automated 3-Layer Enforcement
1. **`AGENTS.md` Startup/Shutdown Contract:** Read first in every session (inspect `MILESTONES.md` + latest `sessions/INDEX.md`, verify compliant branch, run Playwright visual review, write session `.md`).
2. **Husky Local Hooks:** `commit-msg` (Conventional Commits), `pre-commit` (typecheck + lint + static `audit-no-primitives`), `pre-push` (blocks `main`, validates branch regex, runs `tools/governance/verify-session-log.ts`).
3. **GitHub Actions PR Gate:** Blocks PR merge unless build, unit tests, asset validation, `audit-no-primitives`, session `.md` completeness check, and Playwright Visual QA status all pass.

---

## 10. Master Roadmap: Parallel Delegation (`ARI` & `SOL`) — Phases 0–7

Each phase runs **simultaneous parallel tracks** on `ARI COMPUTER` and `SOL COMPUTER` synced through `packages/shared/` and `docs/SYNC_BOARD.md`.

### Phase 0 (M0): Foundation, Governance & PBR WebGPU Harness
- **`[ARI]` Parallel Track:** Scaffold monorepo (`apps/game`, `packages/*`, `tools/*`), `AGENTS.md`, `docs/MILESTONES.md`, `docs/SYNC_BOARD.md`, `docs/sessions/TEMPLATE.md`, Husky hooks (`commit-msg`, `pre-commit`, `pre-push`), CI PR gates (`verify-session-log.ts`, `validate-branch.ts`, `audit-no-primitives.ts`), shared contracts (`packages/shared/`), quality-tier auto-detector (`low` default on `ARI`, `ultra` default on `SOL`), and initial Blender 5.3.1 headless PBR starter asset + `WebGPURenderer` boot harness.
- **`[SOL]` Parallel Track:** Clone repo onto RX 9070 rig, install Playwright Chromium + Vulkan/WebGPU drivers, verify `quality=ultra` 1080p/1440p Playwright GPU capture on RX 9070, and lock the Phase 0 Ultra visual baseline PNGs.
- **Exit Gate:** `pnpm verify:all`, `pnpm audit:no-primitives`, and Playwright GPU capture pass on both machines; first `ari` & `sol` session `.md` logs merged to `main`.

### Phase 1 (M1): Lane Cove GIS Truth, Dorritt Street & Village Backbone
- **`[ARI]` Parallel Track:** Ingest ELVIS 1 m LiDAR DEM + OSM + NSW G-NAF into `packages/world-data/addresses/lane-cove-2066.json` (`1–36 Dorritt St`, Phoenix St, Pottery Green, Little St, Longueville Rd, Burns Bay Rd, Rosenthal Ave, Birdwood Ln, Austin St, Epping Rd corner), LHD road splines, TfNSW bus stop coordinates, live GPS address HUD, and Street View survey dossiers (`docs/world-survey/`).
- **`[SOL]` Parallel Track:** Author master PBR surface material libraries in Blender (Hawkesbury sandstone, worn Sydney asphalt, footpath pavers, terracotta roof tiles, Federation red brick, corrugated Colorbond) + terrain/road PBR splat shaders & early Look-Dev lighting rig.
- **Exit Gate:** Overhead & street-level Playwright captures verify real Lane Cove slopes, Dorritt St–Pottery Green–Longueville Rd geometry, and 100% real-address GPS accuracy with `0` primitive shapes.

### Phase 2 (M2): AAA Photorealistic Look-Dev, Sydney Atmosphere & Cinematic Camera
- **`[ARI]` Parallel Track:** Build ECS chunk streamer (`128m/256m`), Rapier3D physics world + heightfield colliders, `quality=low` performance guardrails (VRAM <= 384 MB on A18 Pro), and headless unit tests for streaming & physics.
- **`[SOL]` Parallel Track:** Complete TSL PBR master shader library (wet/dry asphalt + animated rain puddles, triplanar sandstone, interior parallax glass, foliage SSS, car clearcoat), Sydney Sky & Southerly Buster storms, 4-cascade PCSS CSM + GTAO + SSR + AgX + Bloom + TAA, and `CinematicCameraDirector` (3P, 1P, Auto-Director low-angle/telephoto DoF/crane cams, Photo Mode). Lock RX 9070 Ultra "Golden Frame" Playwright baselines.
- **Exit Gate:** `cam_00_dorritt_morning`, `cam_02_canopy_golden`, and `cam_03_longy_dusk_rain` pass Ultra visual QA on `SOL` (`>= 60 FPS`) and `quality=low` smoke QA on `ARI` (`>= 45 FPS`, `<= 384 MB` VRAM).

### Phase 3 (M3): Custom Blender PBR Models — Dorritt Street, Pottery Green & Village
- **`[ARI]` Parallel Track:** Wire parcel placement manifests, enterable interior triggers/portals (Dorritt Safehouse, The Longy, cafes, Aquatic Centre, Library), Recast-Detour tiled navmesh generation, and `validate-assets.ts` CI checks.
- **`[SOL]` Parallel Track:** Sculpt, bake, and KTX2-export all District A custom PBR `.glb` models in Blender: **Dorritt Street (`1–36`)** Federation brick houses + enterable Safehouse, Phoenix St speed cushions, **Pottery Green Oval & Bushcare Creek**, **7 Hero Landmarks** (The Canopy + underground carpark, The Longy `80 Longueville Rd`, Civic Centre `48 Longueville Rd`, Lane Cove Plaza, Library, Market Square, Aquatic Centre `2 Little St`), Longueville/Burns Bay shopfront kits, NSW signage & Sydney flora.
- **Exit Gate:** 4-up RX 9070 Playwright Visual Review Pack comparing `cam_00`–`cam_06` against Street View dossiers; `0` basic primitives.

### Phase 4 (M4): Full Vehicle Ecosystem & Live Rideable Public Transport
- **`[ARI]` Parallel Track:** Rapier3D 4-wheel/2-wheel/boat physics, wet/dry traction, trunk/boot inventory storage, granular GTA 6 entry/lockpicking, LHD AI traffic with synced intersections, and **live rideable TfNSW Busways routes (`261`, `251/253`, `254`, `288/292`)** with Opal tap-on, live timetables & seated passenger mode.
- **`[SOL]` Parallel Track:** Custom Blender PBR models (`LOD0–2`, interiors, dashboards, wing mirrors, openable boots/doors, damage zones) across all vehicle classes: V8 Sedan, Dual-Cab Ute, Euro SUV, Hatch, Supercar, Motorbike, Bicycle/E-Bike, Skateboard, Delivery Van, Council Garbage Truck, Tow Truck, Taxi, NSW Police/HWP, Ambulance, Fire Truck, and **Busways TfNSW Bus** + vehicle Playwright studio shots.
- **Exit Gate:** `cam_04_civic_interchange`, `cam_05_bus_interior_fp`, and `cam_07_vehicle_studio` pass Ultra visual QA on `SOL`; E2E on `ARI` verifies boarding Route 261 & driving into The Canopy underground carpark.

### Phase 5 (M5): Player Life-Sim Core, Weapons, Ballistics & Smartphone OS
- **`[ARI]` Parallel Track:** Player movement/swim/vault/carry-prop controller, **In-Game 3D Smartphone OS** (Address GPS, Live Bus Trip Planner, Rideshare Hail, Banking, **CoveLife Social Feed**), car-boot & Dorritt safehouse lockers, ballistics, recoil, vehicle combat/destruction, and weapon wheel.
- **`[SOL]` Parallel Track:** Custom rigged player character + clothing/wardrobe meshes, custom PBR weapon arsenal (9mm Pistol, SMG, Carbine, Shotgun, Sniper, Cricket Bat, Crowbar, Throwables), muzzle-flash dynamic lighting, surface-aware impact VFX (sandstone chips, wet asphalt sparks, shattering glass), and `cam_08_combat_cinematic` Ultra DoF baselines.
- **Exit Gate:** Combat & life-sim E2E suites pass on `ARI`; Ultra visual combat/smartphone/interior reviews pass on `SOL`.

### Phase 6 (M6): Living NPCs, Everyday Activities & 5-Star NSW Police System
- **`[ARI]` Parallel Track:** Recast-Detour daily NPC schedules, RDR2/GTA 6 contextual interactions (`Greet`/`Chat`/`Antagonize`/`Rob`/`Help`), witness `000` reporting & bystander smartphone filming, enterable venue activities (Plaza/Canopy cafes, The Longy bar/pool, supermarkets, ATMs, Aquatic Centre swimming, Pottery Green sport, e-bike delivery & rideshare jobs), **5-Star NSW Police Wanted System**, and spatial audio + 3-channel radio.
- **`[SOL]` Parallel Track:** Diverse custom rigged NPC archetypes + animations (commuters, cafe locals, tradies, joggers, NSW Police, dogs), interior prop polish for enterable venues, Police Helicopter + volumetric searchlight shaders, and full RX 9070 Ultra crowd/pursuit stress-test visual baselines.
- **Exit Gate:** Stress test (`50+` NPCs + live buses + active 3-star wet-night pursuit) passes on `SOL` (`Ultra >= 60 FPS`) and `ARI` (`Low >= 45 FPS`) with `0` errors.

### Phase 7 (M7): Peninsula Expansion (Districts B & C), River Ferries & Release Polish
- **`[ARI]` Parallel Track:** District B & C GIS/address data (Lane Cove Interchange, Epping Rd & Tunnel portal, Pacific Hwy junction, Centennial Ave, Burns Bay Rd west, Tambourine Bay Rd & Reserve, Longueville `Valentia St Wharf`, Riverview), live boardable **Sydney Ferries (F8)** route, Bushland Park trails, and release E2E suite.
- **`[SOL]` Parallel Track:** District B & C hero landmarks, Sydney Ferry & kayak/speedboat PBR models, distant Sydney CBD skyline HLOD, full 12+ checkpoint RX 9070 Ultra Playwright Visual Regression sign-off, and cross-browser verification (`v1.0.0` on `main`).

---

## 11. Key Risks & Mitigations

| Risk | Impact | Mitigation |
| :--- | :--- | :--- |
| **8 GB Unified Memory Ceiling (Apple A18 Pro)** | Tab OOM or GC stutters when streaming dense PBR chunks + interiors + vehicles | Enforce KTX2 (`<= 512 MB` High / `<= 768 MB` Ultra) + Meshopt + micro-detail normal tiling + strict chunk `dispose()` + asset budget CI gate from Phase 0. |
| **Primitive Geometry Creep ("Blocky Three.js Look")** | Breaks AAA visual priority if agents fall back to quick `BoxGeometry` placeholders | Automated `audit-no-primitives.ts` (static + live runtime scene audit) + Blender 5.3.1 procedural bevelled PBR kit generators + mandatory Playwright PNG inspection on every PR. |
| **Real-Life Simulator Scope Explosion** | Unfinished half-built mini-systems | Build **deep vertical slice first** (Dorritt St -> Pottery Green -> Aquatic Centre -> Village Core -> Live Bus 261 -> 1 Cafe + The Longy + Dorritt Safehouse), then expand outward using reusable interaction & interior schemas. |
| **Legal / IP & Map ToS Compliance** | Scraping Google 3D Tiles or infringing trademarks | Author 100% original Blender 5.3.1 models guided by open NSW LiDAR/OSM/G-NAF data & Street View visual reference; preserve real Lane Cove street addresses & civic names with clean original/parody commercial brands. |
