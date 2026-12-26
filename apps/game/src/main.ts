import * as THREE from 'three/webgpu';
import {
  CoveEngine,
  LiveLaneCoveWorld,
  type CinematicShotRig,
} from '@cove-vi/engine';
import {
  resolveQualityTier,
  type CameraCheckpoint,
  type GameMetrics,
  type MachineProfile,
  type ScenePrimitiveAudit,
} from '@cove-vi/shared';
import {
  LANE_COVE_ALL_ADDRESSES,
  LANE_COVE_ROAD_GRAPH,
  LANE_COVE_TERRAIN,
  findAddressById,
  formatStreetAddress,
  sampleTerrainElevation,
} from '@cove-vi/world-data';
import { mountLiveSandboxHud } from './ui/LiveSandboxHud.js';

declare global {
  interface Window {
    __GAME_READY__?: boolean;
    __GAME_METRICS__?: () => GameMetrics;
    __SCENE_AUDIT__?: () => ScenePrimitiveAudit;
  }
}

const P0_QA_CHECKPOINT: CameraCheckpoint = {
  id: 'cam_p0_dorritt_sandstone_plinth',
  label: 'Dorritt St Sandstone Marker & Kerb PBR Calibration',
  address: '1 Dorritt Street, Lane Cove NSW 2066',
  position: [2.75, 1.38, 2.95],
  target: [0, 0.52, 0],
  fov: 38,
  timeOfDay: 10.5,
  weather: 'clear',
};

const P1_MATERIAL_CALIBRATION_CHECKPOINT: CameraCheckpoint = {
  id: 'cam_p1_material_calibration',
  label: 'Lane Cove Master 2K PBR Material Library Calibration Strip',
  address: '1 Dorritt Street, Lane Cove NSW 2066',
  position: [0.0, 2.45, 6.45],
  target: [0.0, 0.48, -0.2],
  fov: 38,
  timeOfDay: 10.5,
  weather: 'clear',
};

const P3_DORRITT_SAFEHOUSE_CHECKPOINT: CameraCheckpoint = {
  id: 'cam_00_dorritt_morning',
  label: '1 Dorritt St — Player Safehouse Federation Brick Morning Shot',
  address: '1 Dorritt Street, Lane Cove NSW 2066',
  position: [10.5, 5.2, 22.0],
  target: [0.0, 2.6, -1.5],
  fov: 40,
  timeOfDay: 8.5,
  weather: 'clear',
};

const P3_POTTERY_GREEN_CHECKPOINT: CameraCheckpoint = {
  id: 'cam_00b_pottery_creek',
  label: '1 Phoenix St — Pottery Green Oval & Bushcare Sandstone Creek',
  address: '1 Phoenix Street, Lane Cove NSW 2066',
  position: [6.0, 16.5, 44.0],
  target: [2.0, 1.2, 4.0],
  fov: 42,
  timeOfDay: 10.25,
  weather: 'clear',
};

const P3_CANOPY_GOLDEN_CHECKPOINT: CameraCheckpoint = {
  id: 'cam_02_canopy_golden',
  label: '2 Rosenthal Ave — The Canopy Village Green & Timber Amphitheatre',
  address: '2 Rosenthal Avenue, Lane Cove NSW 2066',
  position: [-14.0, 12.5, 34.0],
  target: [1.0, 4.5, 1.0],
  fov: 40,
  timeOfDay: 17.35,
  weather: 'clear',
};

const P3_LONGY_DUSK_RAIN_CHECKPOINT: CameraCheckpoint = {
  id: 'cam_03_longy_dusk_rain',
  label: '80 Longueville Rd — The Longueville Hotel ("The Longy") Dusk Rain',
  address: '80 Longueville Road, Lane Cove NSW 2066',
  position: [13.5, 5.2, 26.5],
  target: [1.5, 4.2, 0.0],
  fov: 40,
  timeOfDay: 19.75,
  weather: 'rain',
};

const P3_AQUATIC_CHECKPOINT: CameraCheckpoint = {
  id: 'cam_06_aquatic_little_st',
  label: '2 Little St — Lane Cove Aquatic Centre 50m Heated Pool & Grandstand',
  address: '2 Little Street, Lane Cove NSW 2066',
  position: [-18.0, 18.0, 36.0],
  target: [0.0, 2.0, 0.0],
  fov: 42,
  timeOfDay: 15.5,
  weather: 'clear',
};

const P4_VEHICLE_STUDIO_CHECKPOINT: CameraCheckpoint = {
  id: 'cam_07_vehicle_studio',
  label: 'Lane Cove Vehicle Studio — Bus 261, NSW Highway Patrol, Ute, V8 & E-Bike',
  address: '48 Longueville Road, Lane Cove NSW 2066',
  position: [6.8, 3.6, 14.5],
  target: [0.5, 1.15, -0.4],
  fov: 38,
  timeOfDay: 19.6,
  weather: 'rain',
};

interface QaSceneSpec {
  readonly checkpoint: CameraCheckpoint;
  readonly assetUrl: string;
  readonly landmark: string;
}

const DEFAULT_QA_SCENE: QaSceneSpec = {
  checkpoint: P0_QA_CHECKPOINT,
  assetUrl: '/assets/p0_lane_cove_plinth.glb',
  landmark: 'Player Safehouse (1 Dorritt St) • Phase 0 PBR Harness',
};

const QA_SCENES: Record<string, QaSceneSpec> = {
  cam_p0_dorritt_sandstone_plinth: DEFAULT_QA_SCENE,
  cam_p1_material_calibration: {
    checkpoint: P1_MATERIAL_CALIBRATION_CHECKPOINT,
    assetUrl: '/assets/p1_lane_cove_material_calibration.glb',
    landmark: 'Master 2K PBR Material Library • Look-Dev Strip (9 Materials)',
  },
  cam_00_dorritt_morning: {
    checkpoint: P3_DORRITT_SAFEHOUSE_CHECKPOINT,
    assetUrl: '/assets/models/bldg_hero_dorritt_01_safehouse.glb',
    landmark: '1 Dorritt Street — Enterable Federation Brick Safehouse',
  },
  cam_00b_pottery_creek: {
    checkpoint: P3_POTTERY_GREEN_CHECKPOINT,
    assetUrl: '/assets/models/env_hero_pottery_green_oval.glb',
    landmark: 'Pottery Green Oval, Speed Cushions & Bushcare Sandstone Creek',
  },
  cam_02_canopy_golden: {
    checkpoint: P3_CANOPY_GOLDEN_CHECKPOINT,
    assetUrl: '/assets/models/bldg_hero_the_canopy.glb',
    landmark: 'The Canopy (2 Rosenthal Ave) • Village Green, Amphitheatre & Underground Carpark',
  },
  cam_03_longy_dusk_rain: {
    checkpoint: P3_LONGY_DUSK_RAIN_CHECKPOINT,
    assetUrl: '/assets/models/bldg_hero_longueville_hotel.glb',
    landmark: 'The Longueville Hotel ("The Longy" • 80 Longueville Rd) • Heritage Pub & Terrace',
  },
  cam_06_aquatic_little_st: {
    checkpoint: P3_AQUATIC_CHECKPOINT,
    assetUrl: '/assets/models/bldg_hero_aquatic_centre.glb',
    landmark: 'Lane Cove Aquatic & Leisure Centre (2 Little St) • 50m Heated Pool & Grandstand',
  },
  cam_07_vehicle_studio: {
    checkpoint: P4_VEHICLE_STUDIO_CHECKPOINT,
    assetUrl: '/assets/models/p4_vehicle_studio_lineup.glb',
    landmark: 'Vehicle Studio • Busways Route 261, NSW Highway Patrol, Tradie Ute, V8 Sedan & E-Bike',
  },
};

async function boot(): Promise<void> {
  const params = new URLSearchParams(window.location.search);
  const qaMode = params.get('qa') === '1';
  const requestedCam = params.get('cam') || (qaMode ? 'cam_p0_dorritt_sandstone_plinth' : 'cam_live_open_world_dorritt');
  const isLiveWorld =
    requestedCam === 'cam_live_open_world_dorritt' || params.get('world') === 'live';

  const envMachine = (import.meta.env.VITE_MACHINE_PROFILE || 'ari') as MachineProfile;
  const machine: MachineProfile =
    params.get('machine') === 'sol' ? 'sol' : envMachine;
  const qualityTier = resolveQualityTier(
    params.get('quality') || import.meta.env.VITE_DEFAULT_QUALITY,
    machine
  );

  const dorritt = findAddressById('lc-dorritt-001');
  const addressText = dorritt
    ? formatStreetAddress(dorritt)
    : '1 Dorritt Street, Lane Cove NSW 2066';

  const viewport = document.getElementById('viewport');
  if (!viewport) throw new Error('Missing #viewport element');

  const addressEl = document.getElementById('hud-address');
  const landmarkEl = document.getElementById('hud-landmark');
  const tierEl = document.getElementById('hud-tier');
  const camEl = document.getElementById('hud-camera');
  const statusEl = document.getElementById('hud-status');

  const sceneSpec = QA_SCENES[requestedCam] ?? DEFAULT_QA_SCENE;

  if (addressEl) addressEl.textContent = addressText;
  if (landmarkEl) {
    landmarkEl.textContent = isLiveWorld
      ? 'Live Lane Cove Open World • 1 Dorritt St Safehouse (WASD Move • F Drive • P Phone • Tab Weapons)'
      : sceneSpec.landmark;
  }
  if (tierEl) tierEl.textContent = `${machine.toUpperCase()} • ${qualityTier.toUpperCase()}`;

  const engine = new CoveEngine({
    container: viewport,
    qualityTier,
    qaMode,
    currentAddress: addressText,
  });

  await engine.init();

  const todParam = params.get('tod');
  const weatherParam = params.get('weather');
  const resolvedTod =
    todParam !== null && !Number.isNaN(Number(todParam))
      ? Number(todParam)
      : isLiveWorld
      ? 9.2
      : sceneSpec.checkpoint.timeOfDay;
  const resolvedWeather =
    weatherParam === 'clear' || weatherParam === 'rain' || weatherParam === 'overcast'
      ? weatherParam
      : isLiveWorld
      ? 'clear'
      : sceneSpec.checkpoint.weather;

  const hudHandles = mountLiveSandboxHud(qualityTier, qaMode);

  if (isLiveWorld) {
    // Full Playable Live Open-World Lane Cove 3D Assembly!
    const liveWorld = new LiveLaneCoveWorld(
      engine.scene,
      engine.preset,
      engine.tslUniforms,
      {
        ...LANE_COVE_TERRAIN,
        sampleElevation: sampleTerrainElevation,
      },
      LANE_COVE_ROAD_GRAPH.roads,
      LANE_COVE_ALL_ADDRESSES
    );

    const initialSnap = hudHandles.sandbox.getRenderSnapshot();
    // Position player on the front footpath and Tradie 4x4 Ute cleanly in the 1 Dorritt St driveway
    const dorrittHome = initialSnap.nearestParcel;
    if (dorrittHome?.id === 'lc-dorritt-001') {
      const homeGroundY = sampleTerrainElevation(
        dorrittHome.worldPosition.x,
        dorrittHome.worldPosition.z
      );
      const pState = hudHandles.sandbox.player.state;
      pState.x = dorrittHome.worldPosition.x + 11.4;
      pState.z = dorrittHome.worldPosition.z + 2.4;
      pState.y = homeGroundY + 0.14;
      pState.yawRad = Math.PI * 0.28;
      const homeUte = hudHandles.sandbox.vehicles
        .getAllVehicles()
        .find((v) => v.id === 'veh-player-dorritt-ute');
      if (homeUte) {
        homeUte.x = dorrittHome.worldPosition.x + 7.4;
        homeUte.z = dorrittHome.worldPosition.z - 6.3;
        homeUte.y = homeGroundY + 0.14;
        homeUte.headingRad = Math.PI * 0.46;
      }
    }

    const readySnap = hudHandles.sandbox.getRenderSnapshot();
    await liveWorld.preloadSnapshot(readySnap);

    const px = readySnap.player.x;
    const py = sampleTerrainElevation(px, readySnap.player.z);
    const pz = readySnap.player.z;

    engine.atmosphere.setFocusCenter(px, py, pz);
    engine.setEnvironment({ timeOfDay: resolvedTod, weather: resolvedWeather });

    if (qaMode) {
      // Hero street view from Dorritt St looking squarely at 1 Dorritt St Safehouse facade,
      // driveway Tradie 4x4 Ute, Player character, Dorritt St asphalt & neighboring homes!
      const liveQaCheckpoint: CameraCheckpoint = {
        id: 'cam_live_open_world_dorritt',
        label: 'Live Open World — 1 Dorritt St Safehouse, Parked Tradie Ute & Dorritt Street',
        address: addressText,
        position: [148.5, py + 4.4, 57.5],
        target: [126.5, py + 2.1, 83.5],
        fov: 45,
        timeOfDay: resolvedTod,
        weather: resolvedWeather,
      };
      engine.applyCheckpoint(liveQaCheckpoint);
      if (camEl) camEl.textContent = 'CAM: QA-LOCKED (cam_live_open_world_dorritt)';
      if (landmarkEl) {
        landmarkEl.textContent =
          'Live Lane Cove Open World • 1 Dorritt St Safehouse, DEM Terrain & 13 LHD Roads';
      }
    } else {
      // Playable WASD / Driving / Third-Person Camera Loop
      const keys = new Set<string>();
      window.addEventListener('keydown', (e) => keys.add(e.key.toLowerCase()));
      window.addEventListener('keyup', (e) => keys.delete(e.key.toLowerCase()));

      engine.director.setMode('third-person');
      const subjectPos = new THREE.Vector3(px, py, pz);
      const subjectVel = new THREE.Vector3();

      window.addEventListener('keydown', (e) => {
        if (e.key.toLowerCase() === 'f') {
          const p = hudHandles.sandbox.player.state;
          if (p.currentVehicleId) {
            p.currentVehicleId = null;
            p.posture = 'standing';
          } else {
            const nearby = hudHandles.sandbox.vehicles
              .getAllVehicles()
              .find((v) => Math.hypot(v.x - p.x, v.z - p.z) < 12);
            if (nearby) {
              p.currentVehicleId = nearby.id;
              p.posture = 'driving';
            }
          }
        }
      });

      engine.setFrameCallback((dt) => {
        const p = hudHandles.sandbox.player.state;
        const driving = Boolean(p.currentVehicleId);
        const speed = driving
          ? keys.has('shift') ? 24 : 15
          : keys.has('shift') ? 7.5 : 4.2;

        let mx = 0;
        let mz = 0;
        if (keys.has('w') || keys.has('arrowup')) mz += 1;
        if (keys.has('s') || keys.has('arrowdown')) mz -= 1;
        if (keys.has('a') || keys.has('arrowleft')) mx -= 1;
        if (keys.has('d') || keys.has('arrowright')) mx += 1;

        const len = Math.hypot(mx, mz);
        if (len > 0) {
          mx /= len;
          mz /= len;
          p.x += mx * speed * dt;
          p.z += mz * speed * dt;
          p.y = sampleTerrainElevation(p.x, p.z);
          p.yawRad = Math.atan2(mx, mz);
          subjectVel.set(mx * speed, 0, mz * speed);
          if (driving && p.currentVehicleId) {
            const veh = hudHandles.sandbox.vehicles.getVehicle(p.currentVehicleId);
            if (veh) {
              veh.x = p.x;
              veh.y = p.y;
              veh.z = p.z;
              veh.headingRad = p.yawRad;
            }
          }
        } else {
          subjectVel.set(0, 0, 0);
        }

        const snap = hudHandles.sandbox.getRenderSnapshot();
        const curY = sampleTerrainElevation(snap.player.x, snap.player.z);
        subjectPos.set(snap.player.x, curY, snap.player.z);
        liveWorld.syncFromSnapshot(snap, engine.director.getMode() === 'first-person');
        engine.atmosphere.setFocusCenter(snap.player.x, curY, snap.player.z);
        engine.director.update(dt, false, {
          subjectPosition: subjectPos,
          subjectVelocity: subjectVel,
          walkCadence: len > 0 && !driving ? 1 : 0,
        });
      });
    }
  } else {
    const resolvedCheckpoint: CameraCheckpoint = {
      ...sceneSpec.checkpoint,
      timeOfDay: resolvedTod,
      weather: resolvedWeather,
    };

    const rigParam = params.get('rig') as CinematicShotRig | null;
    const validRig: CinematicShotRig | undefined =
      rigParam === 'low-kerbside-track' ||
      rigParam === 'telephoto-bokeh' ||
      rigParam === 'wheel-arch-chase' ||
      rigParam === 'aerial-crane-glide'
        ? rigParam
        : undefined;
    const enableDoF = params.get('dof') === '1';

    if (qaMode) {
      engine.applyCheckpoint(resolvedCheckpoint, {
        rig: validRig,
        enableDoF: enableDoF || Boolean(validRig),
      });
      if (camEl) {
        const rigTag = validRig ? ` • ${validRig.toUpperCase()} DoF` : '';
        camEl.textContent = `CAM: QA-LOCKED (${resolvedCheckpoint.id}${rigTag})`;
      }
    } else {
      engine.setEnvironment({
        timeOfDay: resolvedCheckpoint.timeOfDay,
        weather: resolvedCheckpoint.weather,
      });
    }

    await engine.loadCustomModel(sceneSpec.assetUrl);
    if (qaMode && landmarkEl) {
      landmarkEl.textContent = sceneSpec.landmark;
    }
  }

  const audit = engine.auditScenePrimitives();
  if (audit.bannedPrimitivesFound > 0) {
    throw new Error(
      `Anti-primitive violation: ${audit.violations.join(', ')}`
    );
  }

  engine.renderWarmupFrames(5);
  engine.start();

  window.__GAME_METRICS__ = () => engine.getMetrics();
  window.__SCENE_AUDIT__ = () => engine.auditScenePrimitives();
  window.__GAME_READY__ = true;

  if (statusEl) {
    const metrics = engine.getMetrics();
    statusEl.textContent = `READY • ${metrics.rendererBackend.toUpperCase()} • PBR Meshes: ${audit.totalMeshes} • Basic Primitives: ${audit.bannedPrimitivesFound}`;
  }

  window.addEventListener('keydown', (e) => {
    const key = e.key.toLowerCase();
    if (key === 'c') {
      const next = engine.director.cycleMode();
      if (camEl) camEl.textContent = `CAM: ${next.toUpperCase()} (C: Mode • V: Rig • O: Photo)`;
    } else if (key === 'v') {
      const rig = engine.director.cycleAutoShotRig();
      if (camEl) camEl.textContent = `CAM: AUTO-DIRECTOR [${rig.toUpperCase()}]`;
    } else if (key === 'o') {
      const photo = engine.director.togglePhotoMode();
      const s = engine.director.getPhotoModeSettings();
      if (camEl) {
        camEl.textContent = photo
          ? `PHOTO MODE • ${s.focalLengthMm}mm f/${s.fStop.toFixed(1)}`
          : `CAM: ${engine.director.getMode().toUpperCase()} (C: Mode • V: Rig • O: Photo)`;
      }
    }
  });
}

boot().catch((err) => {
  console.error('[Cove VI Boot Error]', err);
  const statusEl = document.getElementById('hud-status');
  if (statusEl) statusEl.textContent = `BOOT ERROR: ${String(err)}`;
});
