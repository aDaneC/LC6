import {
  CovePhysicsWorld,
  SimulationWorld,
  SpatialAudioDirector,
  WorldChunkStreamer,
  type ChunkStreamDelta,
} from '@cove-vi/engine';
import type { QualityTier } from '@cove-vi/shared';
import {
  findAddressById,
  findNearestAddress,
  formatStreetAddress,
  queryWaterAt,
  sampleTerrainElevation,
  type LaneCoveParcelRecord,
  type WaterZoneRecord,
} from '@cove-vi/world-data';
import {
  RaceAndStuntManager,
  type ActiveRaceState,
} from './activities/RaceAndStuntManager.js';
import {
  performEverydayActivity,
  type ActivityOutcome,
  type EverydayActivityId,
} from './life-sim/EverydayLifeActivities.js';
import {
  NpcAndPoliceSystem,
  type LivingNpc,
  type WantedStatus,
} from './npcs/NpcAndPoliceSystem.js';
import {
  loadFromLocalStorage,
  saveToLocalStorage,
} from './persistence/SaveGameManager.js';
import { SmartphoneOS } from './phone/SmartphoneOS.js';
import { PlayerLifeController } from './player/PlayerLifeController.js';
import {
  LhdTrafficSimulator,
  type AiTrafficCar,
} from './transit/LhdTrafficSimulator.js';
import {
  PublicTransportSimulator,
  type ActiveTransitService,
} from './transit/PublicTransportSimulator.js';
import {
  VehicleManager,
  type VehicleInstance,
} from './vehicles/VehicleSystem.js';
import { WeaponCombatSystem } from './weapons/WeaponSystem.js';

export interface SandboxRenderSnapshot {
  readonly simTimeSeconds: number;
  readonly player: {
    readonly x: number;
    readonly y: number;
    readonly z: number;
    readonly yawRad: number;
    readonly posture: string;
    readonly cashAud: number;
    readonly opalBalanceAud: number;
    readonly heldProp: string | null;
  };
  readonly currentAddress: string;
  readonly nearestParcel: LaneCoveParcelRecord;
  readonly waterZone: WaterZoneRecord | null;
  readonly wanted: WantedStatus;
  readonly activeRace: ActiveRaceState | null;
  readonly chunks: ChunkStreamDelta;
  readonly vehicles: readonly VehicleInstance[];
  readonly transitServices: readonly ActiveTransitService[];
  readonly trafficCars: readonly AiTrafficCar[];
  readonly npcs: readonly LivingNpc[];
}

/**
 * Unified 60 Hz Sandbox Coordinator (ARI-09).
 * Drives all Lane Cove simulation systems and exposes a clean read-only render snapshot
 * so SOL COMPUTER's WebGPU/TSL renderer can bind custom Blender PBR meshes effortlessly.
 */
export class SandboxGameController {
  public readonly ecs = new SimulationWorld();
  public readonly physics = new CovePhysicsWorld(sampleTerrainElevation);
  public readonly streamer: WorldChunkStreamer;
  public readonly player = new PlayerLifeController();
  public readonly vehicles = new VehicleManager();
  public readonly transit = new PublicTransportSimulator();
  public readonly traffic = new LhdTrafficSimulator();
  public readonly phone = new SmartphoneOS();
  public readonly weapons = new WeaponCombatSystem();
  public readonly npcs = new NpcAndPoliceSystem();
  public readonly activities = new RaceAndStuntManager();
  public readonly audio = new SpatialAudioDirector();

  private lastChunkDelta: ChunkStreamDelta;

  constructor(qualityTier: QualityTier) {
    this.streamer = new WorldChunkStreamer(qualityTier, 128);

    // Spawn player-owned Tradie 4x4 Ute in the 12 Dorritt St Safehouse driveway
    // and an e-bike outside The Canopy!
    const home = findAddressById('lc-dorritt-012')!;
    const canopy = findAddressById('lc-rosenthal-002')!;
    const longy = findAddressById('lc-longueville-080')!;

    this.vehicles.spawnVehicle(
      'veh-player-dorritt-ute',
      'tradie-ute',
      [home.worldPosition.x - 4, home.worldPosition.y, home.worldPosition.z + 3],
      { ownedByPlayer: true, locked: false, headingRad: 0.1 }
    );
    this.vehicles.storeItemInBoot('veh-player-dorritt-ute', 'carbine-rifle');
    this.vehicles.storeItemInBoot('veh-player-dorritt-ute', 'skateboard');

    this.vehicles.spawnVehicle(
      'veh-canopy-ebike',
      'share-ebike',
      [canopy.worldPosition.x + 6, canopy.worldPosition.y, canopy.worldPosition.z],
      { ownedByPlayer: false, locked: false }
    );
    this.vehicles.spawnVehicle(
      'veh-longy-v8',
      'v8-sedan',
      [longy.worldPosition.x - 8, longy.worldPosition.y, longy.worldPosition.z],
      { ownedByPlayer: false, locked: true }
    );

    this.lastChunkDelta = this.streamer.update(
      this.player.state.x,
      this.player.state.z
    );

    this.ecs.registerSystem({
      name: 'lane-cove-world-sim',
      priority: 10,
      update: (_world, dt, simTime) => {
        this.physics.step(dt);
        this.transit.step(dt);
        this.traffic.step(dt, simTime);
        this.npcs.step(dt);

        // If riding a live Busways bus or F8 ferry, sync player position to the moving vehicle
        if (this.player.state.currentTransitServiceId) {
          const svc = this.transit
            .getServices()
            .find((s) => s.serviceId === this.player.state.currentTransitServiceId);
          if (svc && svc.passengerBoarded) {
            this.player.state.x = svc.x;
            this.player.state.y = svc.y + 1.1;
            this.player.state.z = svc.z;
            this.player.state.posture = 'riding-transit';
          }
        }

        // Update active street race checkpoints & discover landmarks dynamically
        const raceTick = this.activities.updateRace(
          this.player.state.x,
          this.player.state.z,
          dt
        );
        if (raceTick.finished && raceTick.prizeAud > 0) {
          this.player.earnCash(raceTick.prizeAud);
          this.phone.publishWitnessViralPost(
            raceTick.checkpointLabel ?? 'Lane Cove',
            `Insane street race finish — local driver just smashed the Lane Cove record!`,
            2
          );
        }

        const nearest = findNearestAddress(this.player.state.x, this.player.state.z);
        if (nearest.assetTier === 'hero') {
          this.activities.discoverLandmark(nearest.id);
        }

        this.lastChunkDelta = this.streamer.update(
          this.player.state.x,
          this.player.state.z
        );
      },
    });
  }

  public step(frameDeltaSeconds: number): number {
    return this.ecs.step(frameDeltaSeconds);
  }

  public runActivity(activity: EverydayActivityId): ActivityOutcome {
    return performEverydayActivity(this.player, activity);
  }

  public saveProgress(): boolean {
    return saveToLocalStorage(this.player, this.activities);
  }

  public loadProgress(): boolean {
    return loadFromLocalStorage(this.player, this.activities);
  }

  public getRenderSnapshot(): SandboxRenderSnapshot {
    const nearestParcel = findNearestAddress(
      this.player.state.x,
      this.player.state.z
    );
    const waterZone = queryWaterAt(this.player.state.x, this.player.state.z);

    return {
      simTimeSeconds: Number(this.ecs.getSimTimeSeconds().toFixed(2)),
      player: {
        x: this.player.state.x,
        y: this.player.state.y,
        z: this.player.state.z,
        yawRad: this.player.state.yawRad,
        posture: this.player.state.posture,
        cashAud: this.player.state.cashAud,
        opalBalanceAud: this.player.state.opalBalanceAud,
        heldProp: this.player.state.heldProp,
      },
      currentAddress: formatStreetAddress(nearestParcel),
      nearestParcel,
      waterZone,
      wanted: this.npcs.getWantedStatus(),
      activeRace: this.activities.activeRace,
      chunks: this.lastChunkDelta,
      vehicles: this.vehicles.getAllVehicles(),
      transitServices: this.transit.getServices(),
      trafficCars: this.traffic.getCars(),
      npcs: this.npcs.getNpcs(),
    };
  }
}
