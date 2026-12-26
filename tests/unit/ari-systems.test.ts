import { describe, expect, it } from 'vitest';
import {
  CovePhysicsWorld,
  LaneCoveNavGraph,
  SimulationWorld,
  SpatialAudioDirector,
  WorldChunkStreamer,
} from '../../packages/engine/src/index.js';
import {
  LANE_COVE_VEHICLE_CATALOG,
  LANE_COVE_WEAPON_CATALOG,
  LhdTrafficSimulator,
  NpcAndPoliceSystem,
  PlayerLifeController,
  PublicTransportSimulator,
  SmartphoneOS,
  VehicleManager,
  WeaponCombatSystem,
  performEverydayActivity,
} from '../../packages/gameplay/src/index.js';
import {
  LANE_COVE_ALL_ADDRESSES,
  LANE_COVE_ROAD_GRAPH,
  buildChunkParcelManifest,
  evaluateTrafficLight,
  findAddressById,
  findNearestAddress,
  getDorrittStreetAddresses,
  getEnterableInteriors,
  getStopDepartureBoard,
  sampleRoadLanePoint,
  sampleTerrainElevation,
  worldToChunkId,
} from '../../packages/world-data/src/index.js';

describe('ARI-01 & ARI-03: Lane Cove GIS, Dorritt Street (1-36), Terrain, Roads & Interiors', () => {
  it('contains all 36 Dorritt Street addresses including 12 Dorritt St Safehouse', () => {
    const dorritt = getDorrittStreetAddresses();
    expect(dorritt.length).toBe(36);
    const home = findAddressById('lc-dorritt-012');
    expect(home?.landmarkName).toContain('Safehouse');
    expect(home?.enterable).toBe(true);
    expect(LANE_COVE_ALL_ADDRESSES.length).toBeGreaterThanOrEqual(70);
  });

  it('models real Lane Cove slope from Longueville Rd ridge down to Pottery Green creek', () => {
    const longy = findAddressById('lc-longueville-080')!;
    const pottery = findAddressById('lc-phoenix-001')!;
    const elevLongy = sampleTerrainElevation(longy.worldPosition.x, longy.worldPosition.z);
    const elevPottery = sampleTerrainElevation(pottery.worldPosition.x, pottery.worldPosition.z);
    expect(elevLongy).toBeGreaterThan(elevPottery + 10);
  });

  it('uses Australian left-hand drive lanes and alternating NSW traffic signals', () => {
    expect(LANE_COVE_ROAD_GRAPH.driveSide).toBe('left');
    const longyRd = LANE_COVE_ROAD_GRAPH.roads.find((r) => r.id === 'road-longueville-rd')!;
    const fwd = sampleRoadLanePoint(longyRd, 0.5, 1, 0);
    const rev = sampleRoadLanePoint(longyRd, 0.5, -1, 0);
    expect(Math.hypot(fwd.position.x - rev.position.x, fwd.position.z - rev.position.z)).toBeGreaterThan(2.5);

    const inter = LANE_COVE_ROAD_GRAPH.intersections.find((i) => i.id === 'int-longueville-epping')!;
    expect(evaluateTrafficLight(inter, 5, 0)).toBe('green');
    expect(evaluateTrafficLight(inter, 5, 1)).toBe('red');
  });

  it('resolves nearest address, chunk parcel manifests, and enterable interiors', () => {
    const canopy = findAddressById('lc-rosenthal-002')!;
    expect(findNearestAddress(canopy.worldPosition.x, canopy.worldPosition.z).id).toBe('lc-rosenthal-002');
    const chunkId = worldToChunkId(canopy.worldPosition.x, canopy.worldPosition.z, 128);
    expect(buildChunkParcelManifest(chunkId, 128).some((p) => p.parcelId === 'lc-rosenthal-002')).toBe(true);
    expect(getEnterableInteriors().length).toBeGreaterThanOrEqual(7);
  });
});

describe('ARI-02: ECS 60Hz Loop, Chunk Streamer (Low VRAM Cap), Physics, Navmesh & Audio', () => {
  it('steps deterministic 60Hz ticks and enforces <= 384 MB VRAM budget on ARI low tier', () => {
    const ecs = new SimulationWorld();
    const e = ecs.createEntity('player');
    ecs.setTransform(e, { x: 0, y: 80, z: 0, yawRad: 0 });
    expect(ecs.step(1 / 30)).toBe(2);
    expect(ecs.getTickCount()).toBe(2);

    const lowStreamer = new WorldChunkStreamer('low', 128);
    const delta = lowStreamer.update(160, 200);
    expect(delta.activeCount).toBeGreaterThan(0);
    expect(delta.withinBudget).toBe(true);
    expect(delta.estimatedVramMB).toBeLessThanOrEqual(384);
  });

  it('resolves terrain ground contact, building raycast, A* nav path, and Sydney radio cycling', () => {
    const physics = new CovePhysicsWorld(sampleTerrainElevation);
    physics.addStaticBox({ id: 'longy-wall', minX: 10, maxX: 20, minY: 70, maxY: 95, minZ: -5, maxZ: 5 });
    physics.addDynamicBody({ id: 'ball', x: 0, y: 95, z: 0, vx: 0, vy: 0, vz: 0, radius: 0.5, massKg: 1, grounded: false, restitution: 0, drag: 0.1 });
    for (let i = 0; i < 180; i += 1) physics.step(1 / 60);
    expect(physics.getBody('ball')!.grounded).toBe(true);

    const hit = physics.raycast([0, 86, 0], [1, 0, 0], 50);
    expect(hit?.colliderId).toBe('longy-wall');

    const nav = new LaneCoveNavGraph([
      { id: 'dorritt', x: 0, y: 68, z: 0, zone: 'footpath', neighbors: ['pottery'] },
      { id: 'pottery', x: 50, y: 62, z: 0, zone: 'oval', neighbors: ['dorritt', 'plaza'] },
      { id: 'plaza', x: 100, y: 80, z: 0, zone: 'plaza', neighbors: ['pottery'] },
    ]);
    expect(nav.findPath('dorritt', 'plaza').map((n) => n.id)).toEqual(['dorritt', 'pottery', 'plaza']);

    const audio = new SpatialAudioDirector();
    expect(audio.cycleRadioStation().id).toBe('cove-fm-talkback');
  });
});

describe('ARI-04: All Vehicle Classes, Trunk Storage, LHD Traffic & Live Rideable TfNSW Transit', () => {
  it('supports every vehicle class, car-boot weapon storage, and break-window alarms', () => {
    expect(LANE_COVE_VEHICLE_CATALOG.length).toBeGreaterThanOrEqual(19);
    const vm = new VehicleManager();
    const ute = vm.spawnVehicle('my-ute', 'tradie-ute', [160, 68, 200], { ownedByPlayer: true });
    expect(vm.storeItemInBoot(ute.id, 'carbine-rifle')).toBe(true);
    expect(vm.retrieveItemFromBoot(ute.id, 'carbine-rifle')).toBe(true);

    const suv = vm.spawnVehicle('parked-suv', 'euro-suv', [44, 82, 66], { ownedByPlayer: false, locked: true });
    const steal = vm.attemptEnterVehicle(suv.id, 'player', 'break-window-alarm');
    expect(steal.entered).toBe(true);
    expect(steal.triggeredAlarm).toBe(true);
    expect(steal.witnessAlertRadiusM).toBeGreaterThan(20);
  });

  it('runs live Busways Route 261 with Opal tap-on, stop travel, bell & alighting + LHD traffic', () => {
    const transit = new PublicTransportSimulator();
    const board = getStopDepartureBoard('stop-longy-south', 540);
    expect(board.some((b) => b.routeNumber === '261')).toBe(true);

    const res = transit.boardService('svc-261-01', true, 32.5);
    expect(res.success).toBe(true);
    expect(res.fareChargedAud).toBeCloseTo(3.79, 2);
    expect(transit.pressStopBell('svc-261-01')).toBe(true);

    // Advance bus through dwell + travel to next stop
    for (let i = 0; i < 60; i += 1) transit.step(1);
    const svc = transit.getServices().find((s) => s.serviceId === 'svc-261-01')!;
    expect(svc.currentStopIndex).toBeGreaterThanOrEqual(1);

    const traffic = new LhdTrafficSimulator();
    traffic.step(0.5, 10);
    expect(traffic.getCars().length).toBeGreaterThanOrEqual(12);
  });
});

describe('ARI-05 & ARI-06: Player Life-Sim, Smartphone OS, Weapons, NPCs & 5-Star NSW Police', () => {
  it('spawns player on Dorritt St, runs real-life activities, Smartphone GPS & CoveLife feed', () => {
    const player = new PlayerLifeController();
    const coffee = performEverydayActivity(player, 'order_flat_white');
    expect(coffee.success).toBe(true);
    expect(player.state.heldProp).toBe('flat-white-coffee-cup');

    const delivery = performEverydayActivity(player, 'ebike_delivery_job');
    expect(delivery.cashDeltaAud).toBe(18.5);

    const phone = new SmartphoneOS();
    const wp = phone.searchAndSetGps('The Longy');
    expect(wp?.formattedAddress).toBe('80 Longueville Road, Lane Cove NSW 2066');
    const viral = phone.publishWitnessViralPost('Longueville Rd', 'V8 sedan drifting past The Longy!', 3);
    expect(viral.likes).toBeGreaterThan(1000);
  });

  it('handles weapon ballistics, witness 000 reporting, 5-star escalation & carpark evasion', () => {
    expect(LANE_COVE_WEAPON_CATALOG.length).toBeGreaterThanOrEqual(9);
    const physics = new CovePhysicsWorld(sampleTerrainElevation);
    physics.addStaticBox({ id: 'canopy-pillar', minX: 5, maxX: 8, minY: 70, maxY: 90, minZ: -2, maxZ: 2 });

    const combat = new WeaponCombatSystem();
    const shot = combat.fireShot(physics, [0, 86, 0], [1, 0, 0]);
    expect(shot.fired).toBe(true);
    expect(shot.impactVfx).toBe('sandstone-chips');

    const worldAi = new NpcAndPoliceSystem();
    const rob = worldAi.interactWithNpc('npc-01', 'rob');
    expect(rob.lootAud).toBe(85);
    expect(worldAi.getWantedStatus().stars).toBe(0); // 4.5s witness window!
    worldAi.step(5.0);
    expect(worldAi.getWantedStatus().stars).toBe(1);

    worldAi.escalateWanted(5);
    expect(worldAi.getWantedStatus().activeUnits).toContain('PolAir Searchlight Helicopter');
    worldAi.setPlayerLineOfSight(false);
    worldAi.step(120);
    expect(worldAi.getWantedStatus().stars).toBe(0); // Escaped in The Canopy underground carpark!
  });
});
