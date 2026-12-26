import * as THREE from 'three/webgpu';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import {
  attribute,
  color,
  float,
  fract,
  mix,
  normalWorld,
  positionWorld,
  sin,
  smoothstep,
  texture,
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

export interface LiveOsmRoadInput {
  readonly osmId: number;
  readonly name?: string;
  readonly highway: string;
  readonly lanes?: number;
  readonly pointsXZ: readonly (readonly [number, number])[];
}

export interface LiveOsmBuildingInput {
  readonly osmId: number;
  readonly name?: string;
  readonly buildingType: string;
  readonly levels: number;
  readonly heightM: number;
  readonly centroidXZ: readonly [number, number];
  readonly footprintXZ: readonly (readonly [number, number])[];
}

export interface LiveOsmDatasetInput {
  readonly buildings: readonly LiveOsmBuildingInput[];
  readonly roads: readonly LiveOsmRoadInput[];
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

interface LoadedPbrSet {
  albedo: THREE.Texture;
  normal: THREE.Texture;
  orm: THREE.Texture;
}

/**
 * Live Open-World Lane Cove 3D Scene Assembler (`SOL-07` / `SOL-08` Unified).
 *
 * Combines ARI COMPUTER's real OpenStreetMap Lane Cove geometry (255 building footprints,
 * 353 curved road polylines across 40 named streets, 40x40 ELVIS DEM terrain, 60Hz sandbox)
 * with SOL COMPUTER's 2K/1K PBR materials, TSL terrain/road shaders, 61 custom Blender
 * `.glb` hero/kit/vehicle/NPC assets, and leafy Sydney streetscapes (zero basic primitives).
 */
export class LiveLaneCoveWorld {
  public readonly root = new THREE.Group();

  private readonly gltfLoader = new GLTFLoader();
  private readonly texLoader = new THREE.TextureLoader();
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
    parcels: readonly LiveParcelInput[],
    osmData?: LiveOsmDatasetInput
  ) {
    this.preset = preset;
    this.tslUniforms = tslUniforms;
    this.allParcels = parcels;
    this.sampleElevation = terrain.sampleElevation;
    this.root.name = 'LiveLaneCoveOpenWorld';
    scene.add(this.root);

    const turfTex = this.loadPbrSet('mat_sydney_turf_ground', 1.0);
    const sandstoneTex = this.loadPbrSet('mat_hawkesbury_sandstone', 1.0);
    const asphaltTex = this.loadPbrSet('mat_sydney_asphalt_wet', 1.0);
    const brickTex = this.loadPbrSet('mat_federation_red_brick', 1.0);
    const roofTex = this.loadPbrSet('mat_terracotta_roof_tile', 1.0);
    const colorbondTex = this.loadPbrSet('mat_colorbond_corrugated', 1.0);
    const paverTex = this.loadPbrSet('mat_concrete_paver_plaza', 1.0);

    this.buildDemTerrainMesh(terrain, turfTex, sandstoneTex);
    this.buildHarbourWaterMesh();
    this.buildRoadRibbons(roads, osmData?.roads ?? [], terrain.sampleElevation, asphaltTex, paverTex);

    if (osmData && osmData.buildings.length > 0) {
      this.buildOsmNeighborhoodBuildings(
        osmData.buildings,
        parcels,
        terrain.sampleElevation,
        brickTex,
        sandstoneTex,
        roofTex,
        colorbondTex
      );
    }

    this.buildLeafyStreetTrees(osmData?.roads ?? [], terrain.sampleElevation);

    // Distant Sydney CBD Skyline & Harbour Bridge HLOD across Lane Cove River
    void this.mountStaticLandmark(
      'hlod-sydney-cbd-skyline',
      'env_hero_sydney_cbd_skyline_hlod',
      520,
      0,
      2050,
      Math.PI * 0.12
    );
    // Friendly Pottery Green Dog near Pottery Green oval
    void this.mountStaticLandmark(
      'npc-pottery-green-dog-dorritt',
      'npc_pottery_green_dog',
      108,
      terrain.sampleElevation(108, 132),
      132,
      Math.PI * 0.35
    );
  }

  private loadPbrSet(matId: string, repeat: number): LoadedPbrSet {
    const setup = (url: string, isSRGB: boolean) => {
      const tex = this.texLoader.load(url);
      tex.wrapS = THREE.RepeatWrapping;
      tex.wrapT = THREE.RepeatWrapping;
      tex.repeat.set(repeat, repeat);
      tex.anisotropy = this.preset.tier === 'low' ? 2 : 8;
      if (isSRGB) tex.colorSpace = THREE.SRGBColorSpace;
      return tex;
    };
    return {
      albedo: setup(`/assets/materials/${matId}/albedo.png`, true),
      normal: setup(`/assets/materials/${matId}/normal.png`, false),
      orm: setup(`/assets/materials/${matId}/orm.png`, false),
    };
  }

  /**
   * Builds the real Lane Cove peninsula DEM terrain using normal-mapped PBR Sydney Kikuyu
   * turf blended with Hawkesbury sandstone on steeper slopes & bushland valleys.
   */
  private buildDemTerrainMesh(
    terrain: LiveTerrainInput,
    turfTex: LoadedPbrSet,
    sandstoneTex: LoadedPbrSet
  ): void {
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
        // Tile PBR turf cleanly every ~7.5 meters across the 2km peninsula
        uvs[idx * 2] = x / 7.5;
        uvs[idx * 2 + 1] = z / 7.5;

        // Subtle macro biome tint multiplying the detailed PBR turf texture
        let cr = 0.88;
        let cg = 0.94;
        let cb = 0.84;
        if (y < 4.5) {
          // Sandy foreshore near Tambourine Bay & Lane Cove River
          cr = 1.15;
          cg = 1.02;
          cb = 0.78;
        } else if (y < 42.0) {
          // Shaded deep eucalyptus bushland gully
          cr = 0.74;
          cg = 0.86;
          cb = 0.72;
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
      name: 'LaneCove_DEM_PBR_Terrain',
      vertexColors: true,
      map: turfTex.albedo,
      normalMap: turfTex.normal,
      normalScale: new THREE.Vector2(0.85, 0.85),
      roughness: 0.92,
      metalness: 0.0,
    });

    if (this.preset.tier !== 'low') {
      const grassUv = positionWorld.xz.div(7.5);
      const rockUv = positionWorld.xz.div(4.5);
      const turfSample = texture(turfTex.albedo, grassUv).rgb;
      const rockSample = texture(sandstoneTex.albedo, rockUv).rgb;
      // Macro organic variation breaks up texture repetition completely across the hillside
      const macro = sin(positionWorld.x.mul(0.055).add(positionWorld.z.mul(0.042)))
        .mul(sin(positionWorld.x.mul(-0.038).add(positionWorld.z.mul(0.064))))
        .mul(0.5)
        .add(0.5);
      const slopeRock = smoothstep(float(0.88), float(0.72), normalWorld.y);
      const vColor = attribute('color', 'vec3');
      const groundCol = mix(turfSample, rockSample, slopeRock).mul(vColor);
      mat.colorNode = groundCol.mul(mix(float(0.82), float(1.12), macro));
      mat.roughnessNode = mix(float(0.86), float(0.96), macro);
    }

    const mesh = new THREE.Mesh(geo, mat);
    mesh.name = 'LaneCove_DEM_Terrain';
    mesh.receiveShadow = true;
    this.root.add(mesh);
  }

  /**
   * Builds the Lane Cove River & Tambourine Bay tidal water plane at 0.0m AHD.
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
      roughness: 0.08,
      metalness: 0.12,
      clearcoat: 0.9,
      clearcoatRoughness: 0.06,
    });
    const wave = sin(positionWorld.x.mul(0.08).add(time.mul(1.4)))
      .mul(sin(positionWorld.z.mul(0.09).sub(time.mul(1.1))))
      .mul(0.5)
      .add(0.5);
    mat.colorNode = mix(color('#082a3e'), color('#114a66'), wave);

    const water = new THREE.Mesh(geo, mat);
    water.name = 'LaneCoveRiver_HarbourWater';
    water.userData.allowPrimitive = 'vfx';
    water.receiveShadow = true;
    this.root.add(water);
  }

  /**
   * Builds merged PBR road ribbons for BOTH real OpenStreetMap curved Lane Cove streets
   * (353 polylines across 40 named streets!) and peninsula-wide arterials, with raised
   * kerbs, normal-mapped Sydney asphalt & crisp Australian dashed white centerlines.
   */
  private buildRoadRibbons(
    arterialRoads: readonly LiveRoadInput[],
    osmRoads: readonly LiveOsmRoadInput[],
    sampleElevation: (x: number, z: number) => number,
    asphaltTex: LoadedPbrSet,
    paverTex: LoadedPbrSet
  ): void {
    const asphaltMat = new THREE.MeshStandardNodeMaterial({
      name: 'SydneyPBR_RoadAsphalt',
      map: asphaltTex.albedo,
      normalMap: asphaltTex.normal,
      normalScale: new THREE.Vector2(0.7, 0.7),
      roughness: 0.78,
      metalness: 0.0,
    });
    if (this.preset.tier !== 'low') {
      const roadUv = uv();
      const baseAsph = texture(asphaltTex.albedo, positionWorld.xz.div(4.2)).rgb.mul(0.72);
      const edgeDist = roadUv.x.sub(0.5).abs();
      // Concrete kerb strips along both road gutters
      const kerbMask = smoothstep(float(0.42), float(0.45), edgeDist);
      // Crisp Australian dashed white centerline
      const centerLine = smoothstep(float(0.020), float(0.008), edgeDist).mul(
        smoothstep(float(0.42), float(0.48), fract(roadUv.y.mul(0.55)))
      );
      const kerbCol = texture(paverTex.albedo, positionWorld.xz.div(2.5)).rgb.mul(0.95);
      const withKerb = mix(baseAsph, kerbCol, kerbMask);
      asphaltMat.colorNode = mix(withKerb, color('#ece9df'), centerLine);
      asphaltMat.roughnessNode = mix(float(0.78), float(0.68), kerbMask);
    }

    const footpathMat = new THREE.MeshStandardNodeMaterial({
      name: 'LaneCove_OSM_Footpath',
      map: paverTex.albedo,
      normalMap: paverTex.normal,
      normalScale: new THREE.Vector2(0.55, 0.55),
      roughness: 0.82,
      metalness: 0.0,
    });

    const roadPositions: number[] = [];
    const roadUvs: number[] = [];
    const roadIndices: number[] = [];

    const footPositions: number[] = [];
    const footUvs: number[] = [];
    const footIndices: number[] = [];

    const appendRibbon = (
      ptsXZ: readonly (readonly [number, number])[],
      halfW: number,
      yOffset: number,
      targetPos: number[],
      targetUv: number[],
      targetIdx: number[]
    ) => {
      if (ptsXZ.length < 2) return;
      const sampled: { x: number; y: number; z: number }[] = [];
      for (let i = 0; i < ptsXZ.length - 1; i += 1) {
        const a = ptsXZ[i]!;
        const b = ptsXZ[i + 1]!;
        const segLen = Math.hypot(b[0] - a[0], b[1] - a[1]);
        if (segLen < 0.25) continue;
        const steps = Math.max(1, Math.ceil(segLen / 5.5));
        for (let s = 0; s < steps; s += 1) {
          const t = s / steps;
          const x = a[0] + (b[0] - a[0]) * t;
          const z = a[1] + (b[1] - a[1]) * t;
          sampled.push({ x, y: sampleElevation(x, z) + yOffset, z });
        }
      }
      const last = ptsXZ[ptsXZ.length - 1]!;
      sampled.push({
        x: last[0],
        y: sampleElevation(last[0], last[1]) + yOffset,
        z: last[1],
      });
      if (sampled.length < 2) return;

      const baseVert = targetPos.length / 3;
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

        if (i > 0) distAcc += Math.hypot(p.x - prev.x, p.z - prev.z);

        targetPos.push(
          p.x - rx * halfW, p.y, p.z - rz * halfW,
          p.x + rx * halfW, p.y, p.z + rz * halfW
        );
        targetUv.push(0, distAcc / 4.5, 1, distAcc / 4.5);

        if (i < sampled.length - 1) {
          const idx = baseVert + i * 2;
          // Outward (+Y) upward-facing winding
          targetIdx.push(idx, idx + 1, idx + 2, idx + 1, idx + 3, idx + 2);
        }
      }
    };

    // 1. Real OpenStreetMap curved Lane Cove streets & footpaths (353 polylines!)
    for (const r of osmRoads) {
      if (r.pointsXZ.length < 2) continue;
      if (r.highway === 'footway' || r.highway === 'pedestrian' || r.highway === 'path') {
        appendRibbon(r.pointsXZ, 1.35, 0.24, footPositions, footUvs, footIndices);
      } else {
        const isPrimary = r.highway === 'primary' || r.highway === 'secondary' || r.highway === 'trunk';
        const isService = r.highway === 'service' || r.highway === 'unclassified';
        const halfW = isPrimary ? 5.6 : isService ? 2.6 : 4.1;
        appendRibbon(r.pointsXZ, halfW, isPrimary ? 0.34 : 0.30, roadPositions, roadUvs, roadIndices);
      }
    }

    // 2. Peninsula-wide arterials outside OSM District A bbox (e.g. Riverview, Pacific Hwy, Epping Rd)
    for (const road of arterialRoads) {
      if (road.id === 'road-dorritt-st' && osmRoads.length > 0) {
        // Real OSM Dorritt Street polyline is already rendered cleanly; add outer continuity only if needed
        continue;
      }
      const ptsXZ = road.points.map((p) => [p[0], p[2]] as const);
      const halfW = Math.max(3.8, road.lanesEachWay * road.laneWidthM + 0.6);
      appendRibbon(ptsXZ, halfW, 0.28, roadPositions, roadUvs, roadIndices);
    }

    if (roadIndices.length > 0) {
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.Float32BufferAttribute(roadPositions, 3));
      geo.setAttribute('uv', new THREE.Float32BufferAttribute(roadUvs, 2));
      geo.setIndex(roadIndices);
      geo.computeVertexNormals();
      const mesh = new THREE.Mesh(geo, asphaltMat);
      mesh.name = 'LaneCove_OSM_RoadNetwork';
      mesh.receiveShadow = true;
      this.root.add(mesh);
    }

    if (footIndices.length > 0) {
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.Float32BufferAttribute(footPositions, 3));
      geo.setAttribute('uv', new THREE.Float32BufferAttribute(footUvs, 2));
      geo.setIndex(footIndices);
      geo.computeVertexNormals();
      const mesh = new THREE.Mesh(geo, footpathMat);
      mesh.name = 'LaneCove_OSM_Footpaths';
      mesh.receiveShadow = true;
      this.root.add(mesh);
    }
  }

  /**
   * Builds custom extruded PBR meshes for all 255 real OpenStreetMap Lane Cove buildings
   * that aren't already replaced by a bespoke hero/kit `.glb` parcel, giving Dorritt Street
   * and Lane Cove Village genuine architectural density with zero floating corners.
   */
  private buildOsmNeighborhoodBuildings(
    buildings: readonly LiveOsmBuildingInput[],
    heroParcels: readonly LiveParcelInput[],
    sampleElevation: (x: number, z: number) => number,
    brickTex: LoadedPbrSet,
    sandstoneTex: LoadedPbrSet,
    roofTex: LoadedPbrSet,
    colorbondTex: LoadedPbrSet
  ): void {
    const wallBuckets: { pos: number[]; uv: number[]; idx: number[] }[] = [
      { pos: [], uv: [], idx: [] }, // Federation red brick
      { pos: [], uv: [], idx: [] }, // Hawkesbury sandstone / cream render
    ];
    const roofBuckets: { pos: number[]; uv: number[]; idx: number[] }[] = [
      { pos: [], uv: [], idx: [] }, // Terracotta hipped/pitched roof
      { pos: [], uv: [], idx: [] }, // Colorbond iron roof
    ];

    for (const b of buildings) {
      if (b.footprintXZ.length < 3) continue;
      const [cx, cz] = b.centroidXZ;

      // Skip footprints already represented by our bespoke Blender hero/kit `.glb` parcels
      let overlapsHero = false;
      for (const p of heroParcels) {
        if (Math.hypot(p.worldPosition.x - cx, p.worldPosition.z - cz) < 15.5) {
          overlapsHero = true;
          break;
        }
      }
      if (overlapsHero) continue;

      // Ensure counter-clockwise winding in XZ so outward wall normals face out cleanly
      let area2 = 0;
      const ring = b.footprintXZ;
      for (let i = 0; i < ring.length; i += 1) {
        const a = ring[i]!;
        const c = ring[(i + 1) % ring.length]!;
        area2 += a[0] * c[1] - c[0] * a[1];
      }
      const pts = area2 < 0 ? [...ring].reverse() : ring;

      // Ground solidly into sloped terrain: foundation goes 2.6m below lowest vertex
      let minGround = Infinity;
      let maxGround = -Infinity;
      for (const [vx, vz] of pts) {
        const gy = sampleElevation(vx, vz);
        if (gy < minGround) minGround = gy;
        if (gy > maxGround) maxGround = gy;
      }
      const baseY = minGround - 2.6;
      const eaveY = maxGround + Math.max(3.6, Math.min(22, b.heightM));
      const wallH = eaveY - baseY;
      const ridgeY = eaveY + (b.levels <= 2 ? 2.1 : 0.7);

      const wallBucket = wallBuckets[b.osmId % 2]!;
      const roofBucket = roofBuckets[(b.osmId >> 1) % 2]!;

      // Extruded perimeter walls
      let perimAcc = 0;
      for (let i = 0; i < pts.length; i += 1) {
        const a = pts[i]!;
        const c = pts[(i + 1) % pts.length]!;
        const edgeLen = Math.hypot(c[0] - a[0], c[1] - a[1]);
        if (edgeLen < 0.15) continue;

        const v0 = wallBucket.pos.length / 3;
        wallBucket.pos.push(
          a[0], baseY, a[1],
          c[0], baseY, c[1],
          c[0], eaveY, c[1],
          a[0], eaveY, a[1]
        );
        wallBucket.uv.push(
          perimAcc / 3.0, 0,
          (perimAcc + edgeLen) / 3.0, 0,
          (perimAcc + edgeLen) / 3.0, wallH / 3.0,
          perimAcc / 3.0, wallH / 3.0
        );
        wallBucket.idx.push(v0, v0 + 2, v0 + 1, v0, v0 + 3, v0 + 2);
        perimAcc += edgeLen;
      }

      // Pitched/hipped roof pyramid converging cleanly to centroid ridge
      const rCenterIdx = roofBucket.pos.length / 3;
      roofBucket.pos.push(cx, ridgeY, cz);
      roofBucket.uv.push(0.5, 0.5);
      for (let i = 0; i < pts.length; i += 1) {
        const a = pts[i]!;
        const c = pts[(i + 1) % pts.length]!;
        const vA = roofBucket.pos.length / 3;
        roofBucket.pos.push(a[0], eaveY, a[1], c[0], eaveY, c[1]);
        roofBucket.uv.push(a[0] / 2.2, a[1] / 2.2, c[0] / 2.2, c[1] / 2.2);
        roofBucket.idx.push(vA, rCenterIdx, vA + 1);
      }
    }

    const wallMats = [
      new THREE.MeshStandardNodeMaterial({
        name: 'OSM_FederationBrickWalls',
        map: brickTex.albedo,
        normalMap: brickTex.normal,
        normalScale: new THREE.Vector2(0.8, 0.8),
        roughness: 0.82,
        metalness: 0.0,
      }),
      new THREE.MeshStandardNodeMaterial({
        name: 'OSM_SandstoneRenderWalls',
        map: sandstoneTex.albedo,
        normalMap: sandstoneTex.normal,
        normalScale: new THREE.Vector2(0.65, 0.65),
        roughness: 0.84,
        metalness: 0.0,
      }),
    ];
    const roofMats = [
      new THREE.MeshStandardNodeMaterial({
        name: 'OSM_TerracottaRoofs',
        map: roofTex.albedo,
        normalMap: roofTex.normal,
        normalScale: new THREE.Vector2(0.85, 0.85),
        roughness: 0.72,
        metalness: 0.0,
      }),
      new THREE.MeshStandardNodeMaterial({
        name: 'OSM_ColorbondRoofs',
        map: colorbondTex.albedo,
        normalMap: colorbondTex.normal,
        normalScale: new THREE.Vector2(0.65, 0.65),
        roughness: 0.48,
        metalness: 0.35,
      }),
    ];

    const addMerged = (b: { pos: number[]; uv: number[]; idx: number[] }, mat: THREE.Material, name: string) => {
      if (b.idx.length === 0) return;
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.Float32BufferAttribute(b.pos, 3));
      geo.setAttribute('uv', new THREE.Float32BufferAttribute(b.uv, 2));
      geo.setIndex(b.idx);
      geo.computeVertexNormals();
      const mesh = new THREE.Mesh(geo, mat);
      mesh.name = name;
      mesh.castShadow = this.preset.tier !== 'low';
      mesh.receiveShadow = true;
      this.root.add(mesh);
    };

    addMerged(wallBuckets[0]!, wallMats[0]!, 'LaneCove_OSM_BrickBuildings');
    addMerged(wallBuckets[1]!, wallMats[1]!, 'LaneCove_OSM_SandstoneBuildings');
    addMerged(roofBuckets[0]!, roofMats[0]!, 'LaneCove_OSM_TerracottaRoofs');
    addMerged(roofBuckets[1]!, roofMats[1]!, 'LaneCove_OSM_ColorbondRoofs');
  }

  /**
   * Adds lush, leafy Sydney street trees (Eucalyptus & flowering Purple Jacaranda)
   * along residential nature strips using custom BufferGeometries (zero basic primitives).
   */
  private buildLeafyStreetTrees(
    osmRoads: readonly LiveOsmRoadInput[],
    sampleElevation: (x: number, z: number) => number
  ): void {
    const barkTex = this.loadPbrSet('mat_eucalyptus_bark', 1.0);
    const foliageTex = this.loadPbrSet('mat_gum_foliage_sss', 1.0);

    const trunkPos: number[] = [];
    const trunkUv: number[] = [];
    const trunkIdx: number[] = [];

    const greenCanopyPos: number[] = [];
    const greenCanopyUv: number[] = [];
    const greenCanopyIdx: number[] = [];

    const jacarandaPos: number[] = [];
    const jacarandaUv: number[] = [];
    const jacarandaIdx: number[] = [];

    const addTrunk = (tx: number, ty: number, tz: number, h: number, rad: number) => {
      const segs = 7;
      const base = trunkPos.length / 3;
      for (let r = 0; r < 2; r += 1) {
        const y = r === 0 ? ty - 0.5 : ty + h * 0.65;
        const rr = r === 0 ? rad : rad * 0.52;
        for (let s = 0; s < segs; s += 1) {
          const ang = (s / segs) * Math.PI * 2;
          trunkPos.push(tx + Math.cos(ang) * rr, y, tz + Math.sin(ang) * rr);
          trunkUv.push(s / segs, r * 2.5);
        }
      }
      for (let s = 0; s < segs; s += 1) {
        const sn = (s + 1) % segs;
        trunkIdx.push(
          base + s, base + segs + sn, base + sn,
          base + s, base + segs + s, base + segs + sn
        );
      }
    };

    const addOrganicCrownBlob = (
      cx: number,
      cy: number,
      cz: number,
      rx: number,
      ry: number,
      seed: number,
      posArr: number[],
      uvArr: number[],
      idxArr: number[]
    ) => {
      const rings = 5;
      const segs = 8;
      const base = posArr.length / 3;
      for (let r = 0; r <= rings; r += 1) {
        const phi = (r / rings) * Math.PI;
        const sp = Math.sin(phi);
        const cp = Math.cos(phi);
        for (let s = 0; s <= segs; s += 1) {
          const theta = (s / segs) * Math.PI * 2;
          const wobble = 0.86 + 0.24 * Math.sin(theta * 3 + seed) * Math.cos(phi * 2 + seed);
          posArr.push(
            cx + Math.cos(theta) * sp * rx * wobble,
            cy + cp * ry * wobble,
            cz + Math.sin(theta) * sp * rx * wobble
          );
          uvArr.push(s / segs * 2.0, r / rings * 2.0);
        }
      }
      const stride = segs + 1;
      for (let r = 0; r < rings; r += 1) {
        for (let s = 0; s < segs; s += 1) {
          const a = base + r * stride + s;
          const b = a + 1;
          const c = a + stride;
          const d = c + 1;
          idxArr.push(a, c, b, b, c, d);
        }
      }
    };

    // Scatter street trees cleanly along residential nature strips (every ~22m, offset 6.8m from centerline)
    const placed: { x: number; z: number }[] = [];
    let seed = 1337;
    const rand = () => {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      return seed / 4294967296;
    };

    const maxTrees = this.preset.tier === 'low' ? 65 : 175;
    for (const r of osmRoads) {
      if (placed.length >= maxTrees) break;
      if (r.highway !== 'residential' && r.highway !== 'secondary') continue;
      for (let i = 0; i < r.pointsXZ.length - 1; i += 1) {
        if (placed.length >= maxTrees) break;
        const a = r.pointsXZ[i]!;
        const b = r.pointsXZ[i + 1]!;
        const segLen = Math.hypot(b[0] - a[0], b[1] - a[1]);
        if (segLen < 8) continue;
        const nx = -(b[1] - a[1]) / segLen;
        const nz = (b[0] - a[0]) / segLen;
        const side = i % 2 === 0 ? 1 : -1;
        const tx = (a[0] + b[0]) * 0.5 + nx * 6.8 * side;
        const tz = (a[1] + b[1]) * 0.5 + nz * 6.8 * side;

        // Avoid blocking 1 Dorritt St driveway directly or crowding another tree
        if (Math.hypot(tx - 131, tz - 74) < 11) continue;
        if (placed.some((p) => Math.hypot(p.x - tx, p.z - tz) < 16)) continue;
        placed.push({ x: tx, z: tz });

        const ty = sampleElevation(tx, tz);
        const h = 6.2 + rand() * 4.5;
        addTrunk(tx, ty, tz, h, 0.22 + rand() * 0.12);

        const isJacaranda = rand() < 0.16; // Iconic purple Sydney Jacarandas in Lane Cove!
        const pArr = isJacaranda ? jacarandaPos : greenCanopyPos;
        const uArr = isJacaranda ? jacarandaUv : greenCanopyUv;
        const iArr = isJacaranda ? jacarandaIdx : greenCanopyIdx;
        const sVal = rand() * 10;
        addOrganicCrownBlob(tx, ty + h * 0.80, tz, h * 0.36, h * 0.25, sVal, pArr, uArr, iArr);
        addOrganicCrownBlob(tx + h * 0.16, ty + h * 0.72, tz - h * 0.12, h * 0.26, h * 0.19, sVal + 2, pArr, uArr, iArr);
        addOrganicCrownBlob(tx - h * 0.15, ty + h * 0.75, tz + h * 0.14, h * 0.25, h * 0.18, sVal + 4, pArr, uArr, iArr);
      }
    }

    const buildTreeLayer = (pos: number[], uvArr: number[], idx: number[], mat: THREE.Material, name: string) => {
      if (idx.length === 0) return;
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvArr, 2));
      geo.setIndex(idx);
      geo.computeVertexNormals();
      const mesh = new THREE.Mesh(geo, mat);
      mesh.name = name;
      mesh.castShadow = this.preset.tier !== 'low';
      mesh.receiveShadow = true;
      this.root.add(mesh);
    };

    buildTreeLayer(
      trunkPos,
      trunkUv,
      trunkIdx,
      new THREE.MeshStandardNodeMaterial({
        name: 'LaneCove_StreetTree_Bark',
        map: barkTex.albedo,
        normalMap: barkTex.normal,
        roughness: 0.9,
        metalness: 0.0,
      }),
      'LaneCove_StreetTree_Trunks'
    );
    buildTreeLayer(
      greenCanopyPos,
      greenCanopyUv,
      greenCanopyIdx,
      new THREE.MeshStandardNodeMaterial({
        name: 'LaneCove_StreetTree_EucalyptusFoliage',
        map: foliageTex.albedo,
        normalMap: foliageTex.normal,
        color: '#88a870',
        roughness: 0.86,
        metalness: 0.0,
      }),
      'LaneCove_StreetTree_Canopies'
    );
    buildTreeLayer(
      jacarandaPos,
      jacarandaUv,
      jacarandaIdx,
      new THREE.MeshStandardNodeMaterial({
        name: 'LaneCove_StreetTree_JacarandaBlossom',
        map: foliageTex.albedo,
        color: '#8e6bd6',
        roughness: 0.84,
        metalness: 0.0,
      }),
      'LaneCove_StreetTree_Jacarandas'
    );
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
    await Promise.all(tasks);
  }

  public syncFromSnapshot(
    snapshot: LiveWorldSnapshotInput,
    hidePlayerForFirstPerson: boolean
  ): void {
    // 1. Player character
    const py = Math.max(
      this.sampleElevation(snapshot.player.x, snapshot.player.z),
      snapshot.player.y
    );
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

    // 2. Spawned Vehicles (Blender +Y front -> glTF -Z -> +PI aligns nose with +sin/+cos headingRad)
    for (const v of snapshot.vehicles) {
      const vy = Math.max(this.sampleElevation(v.x, v.z) + 0.30, v.y);
      this.ensureDynamicEntity(
        `veh_${v.id}`,
        v.spec.assetId,
        v.x,
        vy,
        v.z,
        v.headingRad + Math.PI
      );
    }

    // 3. Live Rideable TfNSW Busways Buses & Sydney Ferry F8
    for (const svc of snapshot.transitServices) {
      const assetId =
        svc.mode === 'ferry' ? 'veh_sydney_ferry_f8' : 'veh_busways_city_bus';
      const sy =
        svc.mode === 'ferry' ? 0.0 : this.sampleElevation(svc.x, svc.z) + 0.32;
      this.ensureDynamicEntity(
        `transit_${svc.serviceId}`,
        assetId,
        svc.x,
        sy,
        svc.z,
        (svc.headingRad ?? 0) + Math.PI
      );
    }

    // 4. Nearby LHD AI Traffic Cars
    const maxTrafficDistSq = 260 * 260;
    for (const car of snapshot.trafficCars) {
      const dx = car.x - snapshot.player.x;
      const dz = car.z - snapshot.player.z;
      const near = dx * dx + dz * dz <= maxTrafficDistSq;
      if (!near && !this.dynamicGroups.has(`car_${car.id}`)) continue;
      const cy = this.sampleElevation(car.x, car.z) + 0.32;
      const carKey = car.specId ?? car.vehicleClass ?? '';
      this.ensureDynamicEntity(
        `car_${car.id}`,
        TRAFFIC_CLASS_TO_ASSET[carKey] ?? 'veh_electric_hatch',
        car.x,
        cy,
        car.z,
        (car.headingRad ?? 0) + Math.PI,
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

    void this.streamParcelsAround(snapshot.player.x, snapshot.player.z);
  }
}
