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
  LANE_COVE_OSM,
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
    // Full Playable Live Open-World Lane Cove 3D Assembly (SOL WebGPU + ARI Real OSM & Sandbox)!
    const liveWorld = new LiveLaneCoveWorld(
      engine.scene,
      engine.preset,
      engine.tslUniforms,
      {
        ...LANE_COVE_TERRAIN,
        sampleElevation: sampleTerrainElevation,
      },
      LANE_COVE_ROAD_GRAPH.roads,
      LANE_COVE_ALL_ADDRESSES,
      LANE_COVE_OSM
    );

    const initialSnap = hudHandles.sandbox.getRenderSnapshot();
    // Position player on the front footpath & Tradie Ute cleanly (QA driveway vs live Dorritt St kerb)
    const dorrittHome = initialSnap.nearestParcel;
    const homeGroundY = dorrittHome
      ? sampleTerrainElevation(dorrittHome.worldPosition.x, dorrittHome.worldPosition.z)
      : sampleTerrainElevation(initialSnap.player.x, initialSnap.player.z);

    const sampleWalkableY = (wx: number, wz: number): number => {
      const demY = sampleTerrainElevation(wx, wz);
      if (dorrittHome?.id === 'lc-dorritt-001') {
        const dx = wx - dorrittHome.worldPosition.x;
        const dz = wz - dorrittHome.worldPosition.z;
        if (Math.abs(dx) < 19 && Math.abs(dz) < 16) {
          return Math.max(demY, homeGroundY + 0.14);
        }
      }
      return demY;
    };

    if (dorrittHome?.id === 'lc-dorritt-001') {
      const pState = hudHandles.sandbox.player.state;
      pState.x = dorrittHome.worldPosition.x + 11.4;
      pState.z = dorrittHome.worldPosition.z + 2.4;
      pState.y = sampleWalkableY(pState.x, pState.z);
      pState.yawRad = Math.PI * 0.45;
      const homeUte = hudHandles.sandbox.vehicles
        .getAllVehicles()
        .find((v) => v.id === 'veh-player-dorritt-ute');
      if (homeUte) {
        if (qaMode) {
          homeUte.x = dorrittHome.worldPosition.x + 7.4;
          homeUte.z = dorrittHome.worldPosition.z - 6.3;
          homeUte.y = homeGroundY + 0.14;
          homeUte.headingRad = Math.PI * 0.46;
        } else {
          homeUte.x = dorrittHome.worldPosition.x + 16.2;
          homeUte.z = dorrittHome.worldPosition.z - 1.5;
          homeUte.y = sampleWalkableY(homeUte.x, homeUte.z);
          homeUte.headingRad = 0.22;
        }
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
      // driveway Tradie 4x4 Ute, Player character, OSM Dorritt St asphalt & leafy Lane Cove!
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
          'Live Lane Cove Open World • 1 Dorritt St Safehouse, Real OSM Streets & 255 Buildings';
      }
    } else {
      // Unified Playable Camera + Single Authoritative Input Loop (Zero duplicate listeners!)
      engine.director.setMode('third-person');
      const startY = sampleWalkableY(px, pz);
      const subjectPos = new THREE.Vector3(px, startY, pz);
      const prevSubjectPos = subjectPos.clone();
      const subjectVel = new THREE.Vector3();
      engine.director.snapToSubject(subjectPos, readySnap.player.yawRad, false);
      if (camEl) {
        camEl.textContent = 'CAM: THIRD-PERSON (Click/Drag Mouse Look • Scroll Zoom • C Switch)';
      }

      // 3D Muzzle Flash & Bullet Tracer VFX (zero basic primitives!)
      const muzzleLight = new THREE.PointLight('#ffbb55', 0, 14, 2);
      engine.scene.add(muzzleLight);
      const tracerGeo = new THREE.BufferGeometry().setFromPoints([
        new THREE.Vector3(0, 0, 0),
        new THREE.Vector3(0, 0, 1),
      ]);
      const tracerMat = new THREE.LineBasicMaterial({ color: '#ffe082', transparent: true, opacity: 0.9 });
      const tracerLine = new THREE.Line(tracerGeo, tracerMat);
      tracerLine.visible = false;
      engine.scene.add(tracerLine);
      let flashRemainingSec = 0;

      const triggerShotVfx = () => {
        const msg = hudHandles.sandbox.fireActiveWeapon();
        const p = hudHandles.sandbox.player.state;
        const lookYaw = engine.director.getLookYaw();
        const fx = Math.sin(lookYaw);
        const fz = Math.cos(lookYaw);
        p.yawRad = lookYaw;

        const origin = new THREE.Vector3(p.x + fx * 0.6, p.y + 1.48, p.z + fz * 0.6);
        const end = new THREE.Vector3(p.x + fx * 38, p.y + 1.42, p.z + fz * 38);
        muzzleLight.position.copy(origin);
        muzzleLight.intensity = 18;
        tracerGeo.setFromPoints([origin, end]);
        tracerLine.visible = true;
        flashRemainingSec = 0.09;
        hudHandles.refresh(msg);
      };

      let isDragging = false;
      let lastMouseX = 0;
      let lastMouseY = 0;

      viewport.addEventListener('mousedown', (e) => {
        if (hudHandles.isOverlayOpen()) return;
        if (document.pointerLockElement === viewport && e.button === 0) {
          triggerShotVfx();
          return;
        }
        if (e.button !== 0) return;
        isDragging = true;
        lastMouseX = e.clientX;
        lastMouseY = e.clientY;
      });
      viewport.addEventListener('dblclick', () => {
        if (!hudHandles.isOverlayOpen() && document.pointerLockElement !== viewport) {
          viewport.requestPointerLock?.();
        }
      });
      window.addEventListener('mouseup', () => {
        isDragging = false;
      });
      window.addEventListener('mousemove', (e) => {
        if (hudHandles.isOverlayOpen()) return;
        if (document.pointerLockElement === viewport) {
          engine.director.addLookDelta(e.movementX, e.movementY);
        } else if (isDragging) {
          const dx = e.clientX - lastMouseX;
          const dy = e.clientY - lastMouseY;
          lastMouseX = e.clientX;
          lastMouseY = e.clientY;
          engine.director.addLookDelta(dx, dy, 0.0045);
        }
      });
      viewport.addEventListener(
        'wheel',
        (e) => {
          if (hudHandles.isOverlayOpen()) return;
          e.preventDefault();
          engine.director.addZoomDelta(e.deltaY);
        },
        { passive: false }
      );

      const keys = new Set<string>();
      const isTyping = (target: EventTarget | null) =>
        target instanceof HTMLInputElement || target instanceof HTMLTextAreaElement;

      window.addEventListener('keydown', (e) => {
        if (isTyping(e.target)) return;
        const k = e.key.toLowerCase();
        keys.add(k);

        if (k === 'f') {
          const msg = hudHandles.sandbox.enterOrExitNearestVehicleOrTransit();
          const p = hudHandles.sandbox.player.state;
          const wy = sampleWalkableY(p.x, p.z);
          p.y = Math.max(p.y, wy);
          engine.director.snapToSubject(
            new THREE.Vector3(p.x, p.y, p.z),
            p.yawRad,
            Boolean(p.currentVehicleId || p.currentTransitServiceId)
          );
          hudHandles.refresh(msg);
        } else if (k === 'e') {
          hudHandles.refresh(hudHandles.sandbox.interactContext());
        } else if (k === 'x') {
          triggerShotVfx();
        } else if (k === 'p') {
          hudHandles.togglePhone();
        } else if (k === 'tab') {
          e.preventDefault();
          hudHandles.toggleWeaponWheel();
        } else if (k === 'r') {
          const st = hudHandles.sandbox.audio.cycleRadioStation();
          hudHandles.refresh(`RADIO: ${st.name} (${st.frequencyMHz})`);
        }
      });
      window.addEventListener('keyup', (e) => {
        keys.delete(e.key.toLowerCase());
      });

      engine.setFrameCallback((dt) => {
        if (flashRemainingSec > 0) {
          flashRemainingSec -= dt;
          if (flashRemainingSec <= 0) {
            muzzleLight.intensity = 0;
            tracerLine.visible = false;
          }
        }

        const overlayOpen = hudHandles.isOverlayOpen();
        const forward = overlayOpen
          ? 0
          : (keys.has('w') || keys.has('arrowup') ? 1 : 0) -
            (keys.has('s') || keys.has('arrowdown') ? 1 : 0);
        const strafe = overlayOpen
          ? 0
          : (keys.has('d') || keys.has('arrowright') ? 1 : 0) -
            (keys.has('a') || keys.has('arrowleft') ? 1 : 0);

        const lookYaw = engine.director.getLookYaw();
        hudHandles.sandbox.applyControlInput(
          {
            forward,
            strafe,
            sprint: keys.has('shift'),
            handbrake: keys.has(' '),
            cameraForwardX: Math.sin(lookYaw),
            cameraForwardZ: Math.cos(lookYaw),
          },
          dt
        );
        hudHandles.sandbox.step(dt);

        const pState = hudHandles.sandbox.player.state;
        const driving = Boolean(pState.currentVehicleId);
        const onTransit = Boolean(pState.currentTransitServiceId);

        const walkY = sampleWalkableY(pState.x, pState.z);
        if (!onTransit) {
          pState.y = Math.max(pState.y, walkY);
        }
        if (driving && pState.currentVehicleId) {
          const activeVeh = hudHandles.sandbox.vehicles.getVehicle(pState.currentVehicleId);
          if (activeVeh) {
            activeVeh.y = Math.max(activeVeh.y, walkY);
            pState.y = activeVeh.y + 0.6;
          }
        }

        const snap = hudHandles.sandbox.getRenderSnapshot();
        const curY = Math.max(walkY, snap.player.y);
        subjectPos.set(snap.player.x, curY, snap.player.z);
        if (dt > 0.0001) {
          subjectVel.copy(subjectPos).sub(prevSubjectPos).divideScalar(dt);
        }
        prevSubjectPos.copy(subjectPos);

        const horizSpeed = Math.hypot(subjectVel.x, subjectVel.z);
        liveWorld.syncFromSnapshot(snap, engine.director.getMode() === 'first-person');
        engine.atmosphere.setFocusCenter(snap.player.x, curY, snap.player.z);
        engine.director.update(dt, false, {
          subjectPosition: subjectPos,
          subjectVelocity: subjectVel,
          subjectYawRad: snap.player.yawRad,
          isDriving: driving || onTransit,
          sampleGroundY: sampleWalkableY,
          walkCadence: !driving && !onTransit && horizSpeed > 0.4 ? 1 : 0,
        });
        hudHandles.refresh();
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
