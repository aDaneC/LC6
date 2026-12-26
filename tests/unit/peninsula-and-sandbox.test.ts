import { describe, expect, it } from 'vitest';
import {
  LANE_COVE_STREET_RACES,
  RaceAndStuntManager,
  SandboxGameController,
  applySaveSlot,
  serializeSaveSlot,
} from '../../packages/gameplay/src/index.js';
import {
  LANE_COVE_ALL_ADDRESSES,
  LANE_COVE_OSM,
  LANE_COVE_ROAD_GRAPH,
  findAddressById,
  getOsmRoadsByName,
  queryWaterAt,
  sampleTerrainElevation,
} from '../../packages/world-data/src/index.js';

describe('ARI-07: Peninsula Districts B & C GIS, Waterfront Elevation & Water Zones', () => {
  it('covers Districts A, B (Epping Tunnel/Pacific Hwy) & C (Tambourine Bay/Valentia Wharf/Riverview)', () => {
    expect(LANE_COVE_ALL_ADDRESSES.length).toBeGreaterThanOrEqual(78);
    expect(LANE_COVE_ROAD_GRAPH.roads.length).toBeGreaterThanOrEqual(13);
    expect(findAddressById('lc-epping-tunnel-portal')?.district).toBe('arterial-corridors');
    expect(findAddressById('lc-tambourine-bay-reserve')?.district).toBe('peninsula-waterfront');
    expect(findAddressById('lc-valentia-wharf')?.suburb).toBe('Longueville');
    expect(findAddressById('lc-riverview-shops')?.suburb).toBe('Riverview');
  });

  it('drops elevation from Longueville Rd ridge to near sea level at Valentia Wharf & detects water zones', () => {
    const wharf = findAddressById('lc-valentia-wharf')!;
    const wharfElev = sampleTerrainElevation(wharf.worldPosition.x, wharf.worldPosition.z);
    expect(wharfElev).toBeLessThan(12);

    const pool = queryWaterAt(175, 62);
    expect(pool?.waterType).toBe('heated-pool');
    expect(pool?.allowsWatercraft).toBe(false);

    const bay = queryWaterAt(-500, 1250);
    expect(bay?.waterType).toBe('harbour-bay');
    expect(bay?.allowsWatercraft).toBe(true);
  });
});

describe('ARI-08: Street Races, Stunt Jumps, Landmark Discovery & Save/Load Persistence', () => {
  it('completes a Lane Cove street race, records stunt jumps, and round-trips save slots', () => {
    expect(LANE_COVE_STREET_RACES.length).toBe(3);
    const mgr = new RaceAndStuntManager();
    const course = LANE_COVE_STREET_RACES[1]!; // Epping Bus-Lane Dash
    mgr.startRace(course.id);

    let finished = false;
    let prize = 0;
    for (const cp of course.checkpoints) {
      const res = mgr.updateRace(cp.position[0], cp.position[2], 12.5);
      finished = res.finished;
      prize = res.prizeAud;
    }
    expect(finished).toBe(true);
    expect(prize).toBe(course.prizeAud);
    expect(mgr.bestRaceTimes.get(course.id)).toBeGreaterThan(0);

    const stunt = mgr.recordStuntJump('stunt-canopy-ramp', 28);
    expect(stunt.landed).toBe(true);
    expect(stunt.rewardAud).toBe(250);

    const sandboxA = new SandboxGameController('low');
    sandboxA.player.earnCash(500);
    sandboxA.player.changeOutfit('tradie-hivis');
    const saved = serializeSaveSlot(sandboxA.player, mgr);

    const sandboxB = new SandboxGameController('low');
    const mgrB = new RaceAndStuntManager();
    applySaveSlot(saved, sandboxB.player, mgrB);
    expect(sandboxB.player.state.cashAud).toBe(sandboxA.player.state.cashAud);
    expect(sandboxB.player.state.outfit).toBe('tradie-hivis');
    expect(mgrB.completedStunts.has('stunt-canopy-ramp')).toBe(true);
  });
});

describe('ARI-09: Unified 60Hz SandboxGameController & Render Snapshot Contract for SOL', () => {
  it('ticks all systems together cleanly on ARI low tier and exposes live snapshot for SOL renderer', () => {
    const sandbox = new SandboxGameController('low');
    expect(sandbox.vehicles.getVehicle('veh-player-dorritt-ute')?.bootItems).toContain('carbine-rifle');

    const ticks = sandbox.step(1 / 15);
    expect(ticks).toBe(4);

    const snap = sandbox.getRenderSnapshot();
    expect(snap.currentAddress).toBe('1 Dorritt Street, Lane Cove NSW 2066');
    expect(snap.chunks.withinBudget).toBe(true);
    expect(snap.transitServices.length).toBe(6);
    expect(snap.trafficCars.length).toBeGreaterThanOrEqual(20);
    expect(snap.npcs.length).toBe(6);

    // Real OpenStreetMap footprints & road polylines for Dorritt St & Longueville Rd
    expect(LANE_COVE_OSM.buildingCount).toBeGreaterThan(200);
    expect(getOsmRoadsByName('Dorritt Street').length).toBeGreaterThan(0);
    expect(getOsmRoadsByName('Longueville Road').length).toBeGreaterThan(0);

    // Interactive enter/drive/exit Ute + Opal audio + weapon firing
    const enterMsg = sandbox.enterOrExitNearestVehicleOrTransit();
    expect(enterMsg).toContain('Tradie Dual-Cab 4x4 Ute');
    sandbox.applyControlInput({ forward: 1, strafe: 0, sprint: false, handbrake: false }, 0.5);
    const exitMsg = sandbox.enterOrExitNearestVehicleOrTransit();
    expect(exitMsg).toContain('Exited');

    sandbox.audio.playOpalTapBeep();
    expect(sandbox.audio.getTelemetry().lastPlayedEffect).toBe('opal-tap');

    const fireMsg = sandbox.fireActiveWeapon();
    expect(fireMsg).toContain('Fired');
  });
});
