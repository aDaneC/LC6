import * as THREE from 'three/webgpu';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import {
  attribute,
  color,
  float,
  fract,
  mix,
  positionWorld,
  sin,
  smoothstep,
  time,
  uv,
} from 'three/tsl';
import type { QualityPreset } from '@cove-vi/shared';
import { upgradeMaterialWithTSL, type TslSurfaceUniforms } from './TslMasterShaders.js';

export interface LiveTerrainInput {
  readonly minX: number;
  readonly minZ: number;
  readonly cellSizeM: number;
  readonly cols: number;
  readonly rows: number;
  readonly heights: readonly number[];
  readonly sampleElevation: (x: number, z: number) => number;
}

export interface LiveRoadInput {
  readonly id: string;
  readonly name: string;
  readonly lanesEachWay: number;
  readonly laneWidthM: number;
  readonly hasBusLane24h?: boolean;
  readonly points: readonly (readonly [number, number, number])[];
}

export interface LiveParcelInput {
  readonly id: string;
  readonly assetId: string;
  readonly worldPosition: { readonly x: number; readonly y: number; readonly z: number };
  readonly facingYawDeg: number;
}

export interface LiveWorldSnapshotInput {
  readonly player: {
    readonly x: number;
    readonly y: number;
    readonly z: number;
    readonly yawRad: number;
    readonly posture: string;
  };
  readonly vehicles: readonly {
    readonly id: string;
    readonly spec: { readonly assetId: string };
    readonly x: number;
    readonly y: number;
    readonly z: number;
    readonly headingRad: number;
  }[];
  readonly transitServices: readonly {
    readonly serviceId: string;
    readonly mode: 'bus' | 'ferry';
    readonly x: number;
    readonly y: number;
    readonly z: number;
    readonly headingRad?: number;
  }[];
  readonly trafficCars: readonly {
    readonly id: string;
    readonly specId?: string;
    readonly vehicleClass?: string;
    readonly x: number;
    readonly y: number;
    readonly z: number;
    readonly headingRad?: number;
  }[];
  readonly npcs: readonly {
    readonly id: string;
    readonly archetype?: string;
    readonly role?: string;
    readonly x: number;
    readonly y: number;
    readonly z: number;
    readonly headingRad?: number;
  }[];
}

const TRAFFIC_CLASS_TO_ASSET: Record<string, string> = {
  'v8-sedan': 'veh_v8_aussie_sedan',
  'euro-suv': 'veh_north_shore_euro_suv',
  'ev-hatch': 'veh_electric_hatch',
  'electric-hatch': 'veh_electric_hatch',
  'tradie-ute': 'veh_tradie_4x4_ute',
  'sydney-taxi': 'veh_sydney_taxi',
  'courier-van': 'veh_courier_van',
  'nsw-hwp': 'veh_nsw_highway_patrol',
};

const NPC_ROLE_TO_ASSET: Record<string, string> = {
  'dorritt-resident': 'npc_cafe_local',
  'pottery-green-jogger': 'npc_cafe_local',
  'canopy-cafe-local': 'npc_cafe_local',
  'cbd-bus-commuter': 'npc_commuter_business',
  'tradie-hivis': 'npc_tradie_hivis',
  'nsw-police-officer': 'npc_nsw_police_officer',
  commuter: 'npc_commuter_business',
  'cafe-local': 'npc_cafe_local',
  tradie: 'npc_tradie_hivis',
  police: 'npc_nsw_police_officer',
  jogger: 'npc_cafe_local',
  'dog-walker': 'npc_cafe_local',
  barista: 'npc_cafe_local',
};

/**
 * Live Open-World Lane Cove 3D Scene Assembler (`SOL-07`).
 *
 * Builds real DEM terrain + all 13 LHD road ribbons + harbour water using custom
 * BufferGeometries (zero basic Three.js primitives), streams custom Blender PBR `.glb`
 * parcels around the player, and syncs live vehicles, Busways Route 261/253/254 buses,
 * Sydney Ferry F8, AI traffic, and living NPCs every frame from SandboxGameController.
 */
export class LiveLaneCoveWorld {
  public readonly root = new THREE.Group();

  private readonly gltfLoader = new GLTFLoader();
  private readonly modelTemplates = new Map<string, Promise<THREE.Group | null>>();
  private readonly parcelGroups = new Map<string, THREE.Group>();
  private readonly dynamicGroups = new Map<string, THREE.Group>();
  private readonly pendingDynamicIds = new Set<string>();
  private playerMesh: THREE.Group | null = null;
  private readonly preset: QualityPreset;
  private readonly tslUniforms: TslSurfaceUniforms;
  private readonly allParcels: readonly LiveParcelInput[];
  private readonly sampleElevation: (x: number, z: number) => number;
  private lastStreamCenter = new THREE.Vector2(Infinity, Infinity);

  constructor(
    scene: THREE.Scene,
    preset: QualityPreset,
    tslUniforms: TslSurfaceUniforms,
    terrain: LiveTerrainInput,
    roads: readonly LiveRoadInput[],
    parcels: readonly LiveParcelInput[]
  ) {
    this.preset = preset;
    this.tslUniforms = tslUniforms;
    this.allParcels = parcels;
    this.sampleElevation = terrain.sampleElevation;
    this.root.name = 'LiveLaneCoveOpenWorld';
    scene.add(this.root);

    this.buildDemTerrainMesh(terrain);
    this.buildHarbourWaterMesh();
    this.buildRoadRibbons(roads, terrain.sampleElevation);
    // Load distant Sydney CBD Skyline & Harbour Bridge HLOD across Lane Cove River
    void this.mountStaticLandmark(
      'hlod-sydney-cbd-skyline',
      'env_hero_sydney_cbd_skyline_hlod',
      520,
      0,
      2050,
      Math.PI * 0.12
    );
    // Friendly Lane Cove Pottery Green Dog relaxing on the Dorritt St verge near Pottery Green
    void this.mountStaticLandmark(
      'npc-pottery-green-dog-dorritt',
      'npc_pottery_green_dog',
      -26,
      terrain.sampleElevation(-26, -18),
      -18,
      Math.PI * 0.35
    );
  }

  /**
   * Builds the real Lane Cove peninsula heightfield BufferGeometry from ELVIS DEM grid
   * with elevation/slope biome shading (bushland valleys, sandstone ridges, foreshore).
   */
  private buildDemTerrainMesh(terrain: LiveTerrainInput): void {
    const { cols, rows, cellSizeM, minX, minZ, heights } = terrain;
    const vertCount = cols * rows;
    const positions = new Float32Array(vertCount * 3);
    const uvs = new Float32Array(vertCount * 2);
    const colors = new Float32Array(vertCount * 3);

    for (let r = 0; r < rows; r += 1) {
      for (let c = 0; c < cols; c += 1) {
        const idx = r * cols + c;
        const x = minX + c * cellSizeM;
        const z = minZ + r * cellSizeM;
        const y = heights[idx] ?? 65;

        positions[idx * 3] = x;
        positions[idx * 3 + 1] = y;
        positions[idx * 3 + 2] = z;
        uvs[idx * 2] = (c / (cols - 1)) * 32;
        uvs[idx * 2 + 1] = (r / (rows - 1)) * 32;

        // Biome color blend: sandy harbour foreshore -> lush Sydney bushland -> leafy plateau
        let cr = 0.24;
        let cg = 0.42;
        let cb = 0.19;
        if (y < 4.0) {
          cr = 0.64;
          cg = 0.56;
          cb = 0.40;
        } else if (y < 38.0) {
          // Bushland creek valley & sandstone cliffs
          cr = 0.22;
          cg = 0.36;
          cb = 0.17;
        } else if (y > 76.0) {
          // Urban Lane Cove Village ridge (paved/suburban lawn tone)
          cr = 0.32;
          cg = 0.44;
          cb = 0.25;
        }
        colors[idx * 3] = cr;
        colors[idx * 3 + 1] = cg;
        colors[idx * 3 + 2] = cb;
      }
    }

    const indices: number[] = [];
    for (let r = 0; r < rows - 1; r += 1) {
      for (let c = 0; c < cols - 1; c += 1) {
        const a = r * cols + c;
        const b = a + 1;
        const d = (r + 1) * cols + c;
        const e = d + 1;
        indices.push(a, d, b, b, d, e);
      }
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    geo.setIndex(indices);
    geo.computeVertexNormals();

    const mat = new THREE.MeshStandardNodeMaterial({
      vertexColors: true,
      roughness: 0.92,
      metalness: 0.0,
    });
    if (this.preset.tier !== 'low') {
      // Multi-scale procedural TSL Sydney turf, leaf-litter & sandstone outcrop variation
      const n1 = sin(positionWorld.x.mul(0.22).add(positionWorld.z.mul(0.18)))
        .mul(sin(positionWorld.x.mul(-0.15).add(positionWorld.z.mul(0.27))))
        .mul(0.5)
        .add(0.5);
      const n2 = sin(positionWorld.x.mul(1.35).add(positionWorld.z.mul(1.12)))
        .mul(sin(positionWorld.x.mul(-0.95).add(positionWorld.z.mul(1.48))))
        .mul(0.5)
        .add(0.5);
      const vColor = attribute('color', 'vec3');
      const shade = mix(float(0.76), float(1.14), n1.mul(0.65).add(n2.mul(0.35)));
      mat.colorNode = vColor.mul(shade);
      mat.roughnessNode = mix(float(0.84), float(0.96), n2);
    }

    const mesh = new THREE.Mesh(geo, mat);
    mesh.name = 'LaneCove_DEM_Terrain';
    mesh.receiveShadow = true;
    this.root.add(mesh);
  }

  /**
   * Builds the Lane Cove River & Tambourine Bay tidal water plane at 0.0m AHD
   * using a custom BufferGeometry and animated TSL wave-shimmer material.
   */
  private buildHarbourWaterMesh(): void {
    const geo = new THREE.BufferGeometry();
    const minX = -1800;
    const maxX = 1400;
    const minZ = 350;
    const maxZ = 2500;
    const verts = new Float32Array([
      minX, 0.0, minZ,
      maxX, 0.0, minZ,
      maxX, 0.0, maxZ,
      minX, 0.0, maxZ,
    ]);
    const uvs = new Float32Array([0, 0, 1, 0, 1, 1, 0, 1]);
    geo.setAttribute('position', new THREE.BufferAttribute(verts, 3));
    geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
    geo.setIndex([0, 2, 1, 0, 3, 2]);
    geo.computeVertexNormals();

    const mat = new THREE.MeshPhysicalNodeMaterial({
      roughness: 0.1,
      metalness: 0.15,
      clearcoat: 0.85,
      clearcoatRoughness: 0.08,
    });
    const wave = sin(positionWorld.x.mul(0.08).add(time.mul(1.4)))
      .mul(sin(positionWorld.z.mul(0.09).sub(time.mul(1.1))))
      .mul(0.5)
      .add(0.5);
    mat.colorNode = mix(color('#0a3248'), color('#14526e'), wave);

    const water = new THREE.Mesh(geo, mat);
    water.name = 'LaneCoveRiver_HarbourWater';
    water.userData.allowPrimitive = 'vfx';
    water.receiveShadow = true;
    this.root.add(water);
  }

  /**
   * Builds custom cambered asphalt BufferGeometry ribbons for all 13 LHD Lane Cove roads.
   */
  private buildRoadRibbons(
    roads: readonly LiveRoadInput[],
    sampleElevation: (x: number, z: number) => number
  ): void {
    const asphaltMat = new THREE.MeshStandardNodeMaterial({
      name: 'SydneyAsphalt_RoadRibbon_TSL',
      color: '#2c3036',
      roughness: 0.82,
      metalness: 0.0,
    });
    if (this.preset.tier !== 'low') {
      const roadUv = uv();
      const grain = sin(positionWorld.x.mul(9.5).add(positionWorld.z.mul(8.2)))
        .mul(sin(positionWorld.x.mul(-7.4).add(positionWorld.z.mul(11.1))))
        .mul(0.04);
      // Kerb concrete strips on left/right road edges (u < 0.09 or u > 0.91)
      const edgeDist = roadUv.x.sub(0.5).abs();
      const kerbMask = smoothstep(float(0.41), float(0.44), edgeDist);
      // Australian crisp dashed white center line (u near 0.5, periodic along v)
      const centerLine = smoothstep(float(0.022), float(0.008), edgeDist).mul(
        smoothstep(float(0.45), float(0.5), fract(roadUv.y.mul(0.6)))
      );
      const asphaltTone = color('#292d33').add(grain);
      const withKerb = mix(asphaltTone, color('#8c887d'), kerbMask);
      asphaltMat.colorNode = mix(withKerb, color('#e6e3d8'), centerLine);
      asphaltMat.roughnessNode = mix(float(0.82), float(0.68), kerbMask);
    }

    const busLaneMat = new THREE.MeshStandardNodeMaterial({
      color: '#7a2c26',
      roughness: 0.78,
      metalness: 0.0,
    });

    for (const road of roads) {
      if (road.points.length < 2) continue;
      const halfW = Math.max(3.6, road.lanesEachWay * road.laneWidthM + 0.8);
      const sampled: { x: number; y: number; z: number }[] = [];

      // Subdivide each road segment into ~6m spans so roads hug the real Lane Cove DEM slope cleanly
      for (let i = 0; i < road.points.length - 1; i += 1) {
        const a = road.points[i]!;
        const b = road.points[i + 1]!;
        const segLen = Math.hypot(b[0] - a[0], b[2] - a[2]);
        const steps = Math.max(2, Math.ceil(segLen / 6));
        for (let s = 0; s < steps; s += 1) {
          const t = s / steps;
          const x = a[0] + (b[0] - a[0]) * t;
          const z = a[2] + (b[2] - a[2]) * t;
          const y = sampleElevation(x, z) + 0.34;
          sampled.push({ x, y, z });
        }
      }
      const last = road.points[road.points.length - 1]!;
      sampled.push({
        x: last[0],
        y: sampleElevation(last[0], last[2]) + 0.34,
        z: last[2],
      });

      const positions: number[] = [];
      const uvs: number[] = [];
      const indices: number[] = [];
      let distAcc = 0;

      for (let i = 0; i < sampled.length; i += 1) {
        const p = sampled[i]!;
        const prev = sampled[Math.max(0, i - 1)]!;
        const next = sampled[Math.min(sampled.length - 1, i + 1)]!;
        const fx = next.x - prev.x;
        const fz = next.z - prev.z;
        const fl = Math.hypot(fx, fz) || 1;
        const rx = -fz / fl;
        const rz = fx / fl;

        if (i > 0) {
          distAcc += Math.hypot(p.x - prev.x, p.z - prev.z);
        }

        positions.push(
          p.x - rx * halfW, p.y, p.z - rz * halfW,
          p.x + rx * halfW, p.y, p.z + rz * halfW
        );
        uvs.push(0, distAcc / 4.0, 1, distAcc / 4.0);

        if (i < sampled.length - 1) {
          const base = i * 2;
          // Outward (+Y) upward-facing winding: (right - left) x (next - curr) = +Y
          indices.push(base, base + 1, base + 2, base + 1, base + 3, base + 2);
        }
      }

      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
      geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
      geo.setIndex(indices);
      geo.computeVertexNormals();

      const mesh = new THREE.Mesh(geo, road.hasBusLane24h ? busLaneMat : asphaltMat);
      mesh.name = `RoadRibbon_${road.id}`;
      mesh.receiveShadow = true;
      this.root.add(mesh);
    }
  }

  private getModelTemplate(assetId: string): Promise<THREE.Group | null> {
    const existing = this.modelTemplates.get(assetId);
    if (existing) return existing;

    const url = `/assets/models/${assetId}.glb`;
    const enableTSL = this.preset.tier !== 'low';
    const promise = this.gltfLoader
      .loadAsync(url)
      .then((gltf) => {
        gltf.scene.traverse((obj) => {
          if (obj instanceof THREE.Mesh) {
            obj.castShadow = this.preset.tier !== 'low';
            obj.receiveShadow = true;
            if (Array.isArray(obj.material)) {
              obj.material = obj.material.map((m) =>
                upgradeMaterialWithTSL(m, this.tslUniforms, enableTSL)
              );
            } else if (obj.material) {
              obj.material = upgradeMaterialWithTSL(
                obj.material,
                this.tslUniforms,
                enableTSL
              );
            }
          }
        });
        return gltf.scene;
      })
      .catch(() => null);

    this.modelTemplates.set(assetId, promise);
    return promise;
  }

  private async mountStaticLandmark(
    key: string,
    assetId: string,
    x: number,
    y: number,
    z: number,
    rotY: number
  ): Promise<void> {
    if (this.parcelGroups.has(key)) return;
    const placeholder = new THREE.Group();
    placeholder.name = `Parcel_${key}`;
    placeholder.position.set(x, y, z);
    placeholder.rotation.y = rotY;
    this.parcelGroups.set(key, placeholder);
    this.root.add(placeholder);

    const tmpl = await this.getModelTemplate(assetId);
    if (!tmpl || !this.parcelGroups.has(key)) return;
    placeholder.add(tmpl.clone(true));
  }

  /**
   * Streams nearby real Lane Cove address parcels around (focusX, focusZ)
   * and returns once all active parcels in the immediate neighborhood have loaded.
   */
  public async streamParcelsAround(focusX: number, focusZ: number): Promise<void> {
    if (
      Math.hypot(focusX - this.lastStreamCenter.x, focusZ - this.lastStreamCenter.y) < 28
    ) {
      return;
    }
    this.lastStreamCenter.set(focusX, focusZ);

    const radius = Math.min(this.preset.chunkRadiusMeters, 340);
    const radiusSq = radius * radius;
    const activeIds = new Set<string>([
      'hlod-sydney-cbd-skyline',
      'npc-pottery-green-dog-dorritt',
    ]);
    const loads: Promise<void>[] = [];

    for (const p of this.allParcels) {
      const dx = p.worldPosition.x - focusX;
      const dz = p.worldPosition.z - focusZ;
      if (dx * dx + dz * dz <= radiusSq) {
        activeIds.add(p.id);
        if (!this.parcelGroups.has(p.id)) {
          const groundY = this.sampleElevation(p.worldPosition.x, p.worldPosition.z);
          loads.push(
            this.mountStaticLandmark(
              p.id,
              p.assetId,
              p.worldPosition.x,
              groundY,
              p.worldPosition.z,
              (p.facingYawDeg * Math.PI) / 180
            )
          );
        }
      }
    }

    // Unload distant parcels cleanly outside 1.35x radius
    const unloadSq = radiusSq * 1.85;
    for (const [id, group] of this.parcelGroups.entries()) {
      if (activeIds.has(id)) continue;
      const dx = group.position.x - focusX;
      const dz = group.position.z - focusZ;
      if (dx * dx + dz * dz > unloadSq) {
        this.root.remove(group);
        this.parcelGroups.delete(id);
      }
    }

    if (loads.length > 0) {
      await Promise.all(loads);
    }
  }

  private ensureDynamicEntity(
    id: string,
    assetId: string,
    x: number,
    y: number,
    z: number,
    yawRad: number,
    visible = true
  ): void {
    const existing = this.dynamicGroups.get(id);
    if (existing) {
      existing.position.set(x, y, z);
      existing.rotation.y = yawRad;
      existing.visible = visible;
      return;
    }
    if (this.pendingDynamicIds.has(id)) return;
    this.pendingDynamicIds.add(id);

    const holder = new THREE.Group();
    holder.name = `Dyn_${id}`;
    holder.position.set(x, y, z);
    holder.rotation.y = yawRad;
    holder.visible = visible;
    this.dynamicGroups.set(id, holder);
    this.root.add(holder);

    void this.getModelTemplate(assetId).then((tmpl) => {
      this.pendingDynamicIds.delete(id);
      if (tmpl) holder.add(tmpl.clone(true));
    });
  }

  /**
   * Preloads initial player + nearby vehicles + transit + NPCs cleanly before first QA frame.
   */
  public async preloadSnapshot(snapshot: LiveWorldSnapshotInput): Promise<void> {
    await this.streamParcelsAround(snapshot.player.x, snapshot.player.z);

    const tasks: Promise<unknown>[] = [this.getModelTemplate('char_player_north_shore')];
    for (const v of snapshot.vehicles) tasks.push(this.getModelTemplate(v.spec.assetId));
    for (const s of snapshot.transitServices) {
      tasks.push(
        this.getModelTemplate(
          s.mode === 'ferry' ? 'veh_sydney_ferry_f8' : 'veh_busways_city_bus'
        )
      );
    }
    for (const car of snapshot.trafficCars) {
      const key = car.specId ?? car.vehicleClass ?? '';
      tasks.push(this.getModelTemplate(TRAFFIC_CLASS_TO_ASSET[key] ?? 'veh_electric_hatch'));
    }
    for (const n of snapshot.npcs) {
      const roleKey = n.archetype ?? n.role ?? '';
      tasks.push(this.getModelTemplate(NPC_ROLE_TO_ASSET[roleKey] ?? 'npc_cafe_local'));
    }
    await Promise.all(tasks);
    this.syncFromSnapshot(snapshot, false);
    // Flush microtasks so cloned templates from resolved promises attach immediately
    await Promise.all(tasks);
  }

  /**
   * Synchronizes all live 60 Hz entities (player, vehicles, Busways buses, F8 ferry,
   * LHD traffic, living NPCs) into the WebGPU scene.
   */
  public syncFromSnapshot(
    snapshot: LiveWorldSnapshotInput,
    hidePlayerForFirstPerson: boolean
  ): void {
    // 1. Player character
    const py = Math.max(this.sampleElevation(snapshot.player.x, snapshot.player.z), snapshot.player.y);
    if (!this.playerMesh) {
      const holder = new THREE.Group();
      holder.name = 'PlayerCharacter_NorthShore';
      this.playerMesh = holder;
      this.root.add(holder);
      void this.getModelTemplate('char_player_north_shore').then((tmpl) => {
        if (tmpl && this.playerMesh) this.playerMesh.add(tmpl.clone(true));
      });
    }
    this.playerMesh.position.set(snapshot.player.x, py, snapshot.player.z);
    this.playerMesh.rotation.y = snapshot.player.yawRad;
    this.playerMesh.visible =
      !hidePlayerForFirstPerson && snapshot.player.posture !== 'driving';

    // 2. Spawned Vehicles (Tradie Ute at 1 Dorritt St, Share E-Bike, V8 Sedan, etc.)
    for (const v of snapshot.vehicles) {
      const vy = Math.max(this.sampleElevation(v.x, v.z) + 0.34, v.y);
      this.ensureDynamicEntity(
        `veh_${v.id}`,
        v.spec.assetId,
        v.x,
        vy,
        v.z,
        v.headingRad
      );
    }

    // 3. Live Rideable TfNSW Busways Buses (261/253/254/288/292) & Sydney Ferry (F8)
    for (const svc of snapshot.transitServices) {
      const assetId =
        svc.mode === 'ferry' ? 'veh_sydney_ferry_f8' : 'veh_busways_city_bus';
      const sy =
        svc.mode === 'ferry' ? 0.0 : this.sampleElevation(svc.x, svc.z) + 0.36;
      this.ensureDynamicEntity(
        `transit_${svc.serviceId}`,
        assetId,
        svc.x,
        sy,
        svc.z,
        svc.headingRad ?? 0
      );
    }

    // 4. Nearby LHD AI Traffic Cars (capped within 260m of player for crisp draw-call budgets)
    const maxTrafficDistSq = 260 * 260;
    for (const car of snapshot.trafficCars) {
      const dx = car.x - snapshot.player.x;
      const dz = car.z - snapshot.player.z;
      const near = dx * dx + dz * dz <= maxTrafficDistSq;
      if (!near && !this.dynamicGroups.has(`car_${car.id}`)) continue;
      const cy = this.sampleElevation(car.x, car.z) + 0.36;
      const carKey = car.specId ?? car.vehicleClass ?? '';
      this.ensureDynamicEntity(
        `car_${car.id}`,
        TRAFFIC_CLASS_TO_ASSET[carKey] ?? 'veh_electric_hatch',
        car.x,
        cy,
        car.z,
        car.headingRad ?? 0,
        near
      );
    }

    // 5. Living Lane Cove NPCs
    for (const npc of snapshot.npcs) {
      const ny = this.sampleElevation(npc.x, npc.z);
      const roleKey = npc.archetype ?? npc.role ?? '';
      this.ensureDynamicEntity(
        `npc_${npc.id}`,
        NPC_ROLE_TO_ASSET[roleKey] ?? 'npc_cafe_local',
        npc.x,
        ny,
        npc.z,
        npc.headingRad ?? 0
      );
    }

    // Trigger asynchronous chunk parcel streaming as player explores Lane Cove
    void this.streamParcelsAround(snapshot.player.x, snapshot.player.z);
  }
}
