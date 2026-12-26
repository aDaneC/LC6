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
  getEnterableInteriors,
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
    readonly currentVehicleId: string | null;
    readonly currentTransitServiceId: string | null;
    readonly activeWeaponId: string;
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

    // Spawn player-owned Tradie 4x4 Ute cleanly on the Dorritt St roadside apron facing down Dorritt St
    // (clear of the 1 Dorritt St Safehouse brick walls so F + W drives smoothly right away!)
    const home = findAddressById('lc-dorritt-001')!;
    const canopy = findAddressById('lc-rosenthal-002')!;
    const longy = findAddressById('lc-longueville-080')!;

    this.vehicles.spawnVehicle(
      'veh-player-dorritt-ute',
      'tradie-ute',
      [home.worldPosition.x + 15.5, home.worldPosition.y, home.worldPosition.z - 2.0],
      { ownedByPlayer: true, locked: false, headingRad: 0.22 }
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

  public applyControlInput(
    input: {
      forward: number;
      strafe: number;
      sprint: boolean;
      handbrake: boolean;
      isRaining?: boolean;
      cameraForwardX?: number;
      cameraForwardZ?: number;
    },
    dtSeconds: number
  ): void {
    if (this.player.state.currentVehicleId) {
      const vid = this.player.state.currentVehicleId;
      this.vehicles.stepDriving(
        vid,
        {
          throttle: input.forward,
          steer: -input.strafe,
          handbrake: input.handbrake,
          isRaining: Boolean(input.isRaining),
        },
        dtSeconds
      );
      const veh = this.vehicles.getVehicle(vid);
      if (veh) {
        veh.y = sampleTerrainElevation(veh.x, veh.z);
        this.player.state.x = veh.x;
        this.player.state.y = veh.y + 0.9;
        this.player.state.z = veh.z;
        this.player.state.yawRad = veh.headingRad;
        this.player.state.posture = 'driving';
        const rpm = 900 + Math.abs(veh.speedMs) * 185;
        this.audio.setVehicleEngineRpm(rpm, true);
      }
      return;
    }

    if (this.player.state.currentTransitServiceId) {
      return;
    }

    const mag = Math.hypot(input.forward, input.strafe);
    if (mag > 0.01 && input.cameraForwardX !== undefined && input.cameraForwardZ !== undefined) {
      // Camera-relative GTA movement: W walks forward along camera look direction!
      const fx = input.cameraForwardX;
      const fz = input.cameraForwardZ;
      const flen = Math.hypot(fx, fz) || 1;
      const nfx = fx / flen;
      const nfz = fz / flen;
      // Right vector in Three.js Y-up: (-nfz, nfx)
      const rx = -nfz;
      const rz = nfx;

      const moveX = (nfx * input.forward + rx * input.strafe) / mag;
      const moveZ = (nfz * input.forward + rz * input.strafe) / mag;
      const canSprint = input.sprint && this.player.state.stamina > 5;
      const speedMs = canSprint ? 7.2 : 3.6;

      this.player.state.x += moveX * speedMs * dtSeconds;
      this.player.state.z += moveZ * speedMs * dtSeconds;
      this.player.state.yawRad = Math.atan2(moveX, moveZ);
      this.player.state.posture = canSprint ? 'jogging' : 'walking';
      this.player.state.stamina = canSprint
        ? Math.max(0, this.player.state.stamina - 14 * dtSeconds)
        : Math.min(100, this.player.state.stamina + 8 * dtSeconds);
    } else {
      this.player.moveOnFoot(input.forward, input.strafe, input.sprint, dtSeconds);
    }

    const water = queryWaterAt(this.player.state.x, this.player.state.z);
    if (water && water.depthM >= 1.2) {
      this.player.state.y = water.surfaceY;
      this.player.state.posture = 'swimming';
    } else {
      this.player.state.y = sampleTerrainElevation(
        this.player.state.x,
        this.player.state.z
      );
    }
  }

  public getContextPrompt(): string {
    if (this.player.state.currentVehicleId) {
      const veh = this.vehicles.getVehicle(this.player.state.currentVehicleId);
      const kmh = Math.round(Math.abs((veh?.speedMs ?? 0) * 3.6));
      return `${veh?.spec.displayName ?? 'Vehicle'} (${kmh} km/h) • WASD Drive • Space Handbrake • F Exit`;
    }
    if (this.player.state.currentTransitServiceId) {
      const svc = this.transit
        .getServices()
        .find((s) => s.serviceId === this.player.state.currentTransitServiceId);
      return `On Route ${svc?.routeNumber ?? 'Bus'} • ${svc?.nextStopAnnouncement ?? ''} • F ${svc?.doorsOpen ? 'Alight' : 'Ring Bell'}`;
    }

    for (const svc of this.transit.getServices()) {
      const dist = Math.hypot(svc.x - this.player.state.x, svc.z - this.player.state.z);
      if (dist <= 22 && svc.doorsOpen) {
        return `[F] Tap Opal & Board Route ${svc.routeNumber} (${svc.operator})`;
      }
    }

    for (const v of this.vehicles.getAllVehicles()) {
      const dist = Math.hypot(v.x - this.player.state.x, v.z - this.player.state.z);
      if (dist <= 14) {
        return `[F] ${v.ownedByPlayer ? 'Drive' : 'Enter'} ${v.spec.displayName} • Drag Mouse Look • WASD Move • E Interact • X Fire`;
      }
    }

    return 'Drag or Double-Click Canvas for Mouse Look • WASD Move • Shift Sprint • F Car/Bus • E Interact • X Fire • P Phone • Tab Weapons';
  }

  public boardRouteDirect(routeNumber = '261'): string {
    const svc = this.transit.getServices().find((s) => s.routeNumber === routeNumber);
    if (!svc) return `Route ${routeNumber} not active`;
    svc.doorsOpen = true;
    const res = this.transit.boardService(
      svc.serviceId,
      true,
      this.player.state.opalBalanceAud
    );
    if (!res.success) return res.message;
    this.player.state.currentVehicleId = null;
    this.player.state.currentTransitServiceId = svc.serviceId;
    this.player.state.opalBalanceAud = Number(
      (this.player.state.opalBalanceAud - res.fareChargedAud).toFixed(2)
    );
    this.player.state.x = svc.x;
    this.player.state.y = svc.y + 1.1;
    this.player.state.z = svc.z;
    this.player.state.posture = 'riding-transit';
    this.audio.playOpalTapBeep();
    return res.message;
  }

  /**
   * Press F: Enter/exit nearest vehicle OR tap Opal & board/alight nearest TfNSW Bus/Ferry.
   */
  public enterOrExitNearestVehicleOrTransit(): string {
    if (this.player.state.currentVehicleId) {
      const vid = this.player.state.currentVehicleId;
      const veh = this.vehicles.getVehicle(vid);
      this.player.state.currentVehicleId = null;
      this.player.state.posture = 'standing';
      if (veh) {
        // Step out cleanly 3.2m beside the vehicle (Australian driver side, clear of chassis!)
        const sideX = Math.cos(veh.headingRad) * 3.2;
        const sideZ = -Math.sin(veh.headingRad) * 3.2;
        this.player.state.x = veh.x + sideX;
        this.player.state.z = veh.z + sideZ;
        this.player.state.y = sampleTerrainElevation(this.player.state.x, this.player.state.z);
      }
      this.audio.setVehicleEngineRpm(800, false);
      return `Exited ${veh?.spec.displayName ?? 'vehicle'}`;
    }

    if (this.player.state.currentTransitServiceId) {
      const sid = this.player.state.currentTransitServiceId;
      const alighted = this.transit.alightService(sid);
      if (alighted.alighted) {
        this.player.state.currentTransitServiceId = null;
        this.player.state.posture = 'standing';
        this.audio.playOpalTapBeep();
        return `Tapped off Opal & alighted at ${alighted.stopName}`;
      }
      this.transit.pressStopBell(sid);
      this.audio.playBusStopBell();
      return 'Stop bell pressed — alighting at next stop';
    }

    // Check nearby open-door TfNSW bus/ferry within 22m
    for (const svc of this.transit.getServices()) {
      const dist = Math.hypot(svc.x - this.player.state.x, svc.z - this.player.state.z);
      if (dist <= 22 && svc.doorsOpen) {
        const res = this.transit.boardService(
          svc.serviceId,
          true,
          this.player.state.opalBalanceAud
        );
        if (res.success) {
          this.player.state.opalBalanceAud = Number(
            (this.player.state.opalBalanceAud - res.fareChargedAud).toFixed(2)
          );
          this.player.state.currentTransitServiceId = svc.serviceId;
          this.player.state.posture = 'riding-transit';
          this.audio.playOpalTapBeep();
          return res.message;
        }
      }
    }

    // Check nearest parked vehicle within 14m
    let bestVeh = null;
    let bestDist = 14;
    for (const v of this.vehicles.getAllVehicles()) {
      const dist = Math.hypot(v.x - this.player.state.x, v.z - this.player.state.z);
      if (dist < bestDist) {
        bestDist = dist;
        bestVeh = v;
      }
    }

    if (bestVeh) {
      const method = bestVeh.ownedByPlayer ? 'unlock-owned' : 'break-window-alarm';
      const entry = this.vehicles.attemptEnterVehicle(bestVeh.id, 'player', method);
      if (entry.entered) {
        this.player.state.currentVehicleId = bestVeh.id;
        this.player.state.posture = 'driving';
        this.audio.setVehicleEngineRpm(1100, true);
        if (entry.witnessAlertRadiusM > 0) {
          this.npcs.notifyCrimeNoise(bestVeh.x, bestVeh.z, entry.witnessAlertRadiusM, 1);
        }
        return `Entered ${bestVeh.spec.displayName}${entry.triggeredAlarm ? ' (ALARM!)' : ''}`;
      }
    }

    return 'No vehicle or open bus doors nearby';
  }

  /**
   * Press E: Context-sensitive real-life interaction (interior venue activity or NPC greeting).
   */
  public interactContext(): string {
    const interiors = getEnterableInteriors();
    for (const z of interiors) {
      const dist = Math.hypot(
        z.entryPosition[0] - this.player.state.x,
        z.entryPosition[2] - this.player.state.z
      );
      if (dist <= z.triggerRadiusM + 4) {
        const act: EverydayActivityId =
          z.category === 'safehouse'
            ? 'sleep_advance_time'
            : z.category === 'pub'
              ? 'order_schooner_and_meal'
              : z.category === 'aquatic'
                ? 'swim_50m_laps'
                : 'order_flat_white';
        const out = this.runActivity(act);
        if (out.success) this.audio.playCoffeeChime();
        return out.summary;
      }
    }

    for (const npc of this.npcs.getNpcs()) {
      const dist = Math.hypot(npc.x - this.player.state.x, npc.z - this.player.state.z);
      if (dist <= 12) {
        return this.npcs.interactWithNpc(npc.id, 'greet').dialogue;
      }
    }

    const out = this.runActivity('order_flat_white');
    if (out.success) this.audio.playCoffeeChime();
    return out.summary;
  }

  public fireActiveWeapon(): string {
    const yaw = this.player.state.yawRad;
    const spec = this.weapons.getActiveWeapon();
    const res = this.weapons.fireShot(
      this.physics,
      [this.player.state.x, this.player.state.y + 1.55, this.player.state.z],
      [Math.sin(yaw), 0, Math.cos(yaw)]
    );
    if (!res.fired) return `${spec.name}: Out of ammo!`;

    this.audio.playGunshot(spec.slot === 'heavy-boot');
    const prevStars = this.npcs.getWantedStatus().stars;
    const witnesses = this.npcs.notifyCrimeNoise(
      this.player.state.x,
      this.player.state.z,
      res.noiseRadiusM,
      2
    );
    const nextStars = this.npcs.getWantedStatus().stars;
    if (nextStars > prevStars) {
      this.audio.playPoliceSirenPulse();
      this.phone.publishWitnessViralPost(
        this.getRenderSnapshot().currentAddress,
        `Shots heard near ${this.getRenderSnapshot().currentAddress} — NSW Police responding!`,
        nextStars
      );
    }
    return `Fired ${spec.name} (${res.ammoRemaining} left${witnesses > 0 ? `, ${witnesses} witness` : ''})`;
  }

  public runActivity(activity: EverydayActivityId): ActivityOutcome {
    const out = performEverydayActivity(this.player, activity);
    if (out.success) this.audio.playCoffeeChime();
    return out;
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
        currentVehicleId: this.player.state.currentVehicleId,
        currentTransitServiceId: this.player.state.currentTransitServiceId,
        activeWeaponId: this.weapons.getActiveWeapon().id,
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
