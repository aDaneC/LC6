/**
 * Complete Australian & Lane Cove Vehicle Roster + GTA 6 Grounded Mechanics (ARI-04).
 * Supports every real-life vehicle class: sedans, utes, SUVs, motorbikes, e-bikes,
 * skateboards, council garbage trucks, tow trucks, taxis, emergency vehicles,
 * TfNSW buses, Sydney Ferries, kayaks, speedboats, and helicopters.
 */
export type VehicleClass =
  | 'sedan'
  | 'ute'
  | 'suv'
  | 'hatch'
  | 'supercar'
  | 'motorbike'
  | 'bicycle'
  | 'skateboard'
  | 'commercial'
  | 'emergency'
  | 'public-bus'
  | 'watercraft'
  | 'aircraft';

export interface VehicleSpec {
  readonly specId: string;
  readonly displayName: string;
  readonly vehicleClass: VehicleClass;
  readonly assetId: string;
  readonly seats: number;
  readonly maxSpeedKmh: number;
  readonly accelerationMs2: number;
  readonly dryGrip: number;
  readonly wetGrip: number;
  readonly bootCapacitySlots: number;
  readonly hasSirens: boolean;
  readonly hasWorkingInterior: boolean;
  readonly fuelTankLiters: number;
}

export const LANE_COVE_VEHICLE_CATALOG: readonly VehicleSpec[] = [
  { specId: 'v8-sedan', displayName: 'Southern V8 Sports Sedan', vehicleClass: 'sedan', assetId: 'veh_v8_aussie_sedan', seats: 5, maxSpeedKmh: 235, accelerationMs2: 7.4, dryGrip: 0.92, wetGrip: 0.62, bootCapacitySlots: 6, hasSirens: false, hasWorkingInterior: true, fuelTankLiters: 68 },
  { specId: 'tradie-ute', displayName: 'Tradie Dual-Cab 4x4 Ute', vehicleClass: 'ute', assetId: 'veh_tradie_4x4_ute', seats: 5, maxSpeedKmh: 185, accelerationMs2: 5.8, dryGrip: 0.88, wetGrip: 0.72, bootCapacitySlots: 10, hasSirens: false, hasWorkingInterior: true, fuelTankLiters: 80 },
  { specId: 'euro-suv', displayName: 'North Shore Euro Luxury SUV', vehicleClass: 'suv', assetId: 'veh_north_shore_euro_suv', seats: 5, maxSpeedKmh: 220, accelerationMs2: 6.9, dryGrip: 0.94, wetGrip: 0.76, bootCapacitySlots: 8, hasSirens: false, hasWorkingInterior: true, fuelTankLiters: 75 },
  { specId: 'ev-hatch', displayName: 'Urban Electric Hatch', vehicleClass: 'hatch', assetId: 'veh_electric_hatch', seats: 4, maxSpeedKmh: 175, accelerationMs2: 7.8, dryGrip: 0.91, wetGrip: 0.74, bootCapacitySlots: 4, hasSirens: false, hasWorkingInterior: true, fuelTankLiters: 55 },
  { specId: 'coastal-gt', displayName: 'Coastal GT Supercar', vehicleClass: 'supercar', assetId: 'veh_coastal_gt_supercar', seats: 2, maxSpeedKmh: 310, accelerationMs2: 10.6, dryGrip: 1.05, wetGrip: 0.64, bootCapacitySlots: 2, hasSirens: false, hasWorkingInterior: true, fuelTankLiters: 64 },
  { specId: 'sports-bike', displayName: 'Pacific Street Motorbike', vehicleClass: 'motorbike', assetId: 'veh_sports_motorbike', seats: 2, maxSpeedKmh: 265, accelerationMs2: 11.2, dryGrip: 0.96, wetGrip: 0.58, bootCapacitySlots: 1, hasSirens: false, hasWorkingInterior: true, fuelTankLiters: 18 },
  { specId: 'share-ebike', displayName: 'Lane Cove Share E-Bike', vehicleClass: 'bicycle', assetId: 'veh_share_ebike', seats: 1, maxSpeedKmh: 32, accelerationMs2: 3.6, dryGrip: 0.85, wetGrip: 0.68, bootCapacitySlots: 1, hasSirens: false, hasWorkingInterior: false, fuelTankLiters: 0 },
  { specId: 'skateboard', displayName: 'Cruiser Skateboard', vehicleClass: 'skateboard', assetId: 'veh_skateboard', seats: 1, maxSpeedKmh: 26, accelerationMs2: 2.8, dryGrip: 0.8, wetGrip: 0.5, bootCapacitySlots: 0, hasSirens: false, hasWorkingInterior: false, fuelTankLiters: 0 },
  { specId: 'courier-van', displayName: 'Express Courier Van', vehicleClass: 'commercial', assetId: 'veh_courier_van', seats: 2, maxSpeedKmh: 155, accelerationMs2: 4.4, dryGrip: 0.82, wetGrip: 0.65, bootCapacitySlots: 16, hasSirens: false, hasWorkingInterior: true, fuelTankLiters: 85 },
  { specId: 'garbage-truck', displayName: 'Lane Cove Council Waste Truck', vehicleClass: 'commercial', assetId: 'veh_council_garbage_truck', seats: 2, maxSpeedKmh: 105, accelerationMs2: 2.9, dryGrip: 0.78, wetGrip: 0.62, bootCapacitySlots: 12, hasSirens: false, hasWorkingInterior: true, fuelTankLiters: 180 },
  { specId: 'tow-truck', displayName: 'North Shore Recovery Tow Truck', vehicleClass: 'commercial', assetId: 'veh_tow_truck', seats: 2, maxSpeedKmh: 135, accelerationMs2: 3.9, dryGrip: 0.82, wetGrip: 0.65, bootCapacitySlots: 6, hasSirens: false, hasWorkingInterior: true, fuelTankLiters: 120 },
  { specId: 'sydney-taxi', displayName: 'Sydney Metro Taxi', vehicleClass: 'sedan', assetId: 'veh_sydney_taxi', seats: 5, maxSpeedKmh: 195, accelerationMs2: 5.9, dryGrip: 0.88, wetGrip: 0.7, bootCapacitySlots: 6, hasSirens: false, hasWorkingInterior: true, fuelTankLiters: 65 },
  { specId: 'nsw-hwp', displayName: 'NSW Highway Patrol Interceptor', vehicleClass: 'emergency', assetId: 'veh_nsw_highway_patrol', seats: 4, maxSpeedKmh: 268, accelerationMs2: 8.9, dryGrip: 0.99, wetGrip: 0.76, bootCapacitySlots: 6, hasSirens: true, hasWorkingInterior: true, fuelTankLiters: 72 },
  { specId: 'nsw-ambulance', displayName: 'NSW Ambulance Paramedic Van', vehicleClass: 'emergency', assetId: 'veh_nsw_ambulance', seats: 4, maxSpeedKmh: 175, accelerationMs2: 5.1, dryGrip: 0.84, wetGrip: 0.68, bootCapacitySlots: 8, hasSirens: true, hasWorkingInterior: true, fuelTankLiters: 90 },
  { specId: 'fire-pumper', displayName: 'Fire & Rescue NSW Pumper', vehicleClass: 'emergency', assetId: 'veh_fire_rescue_pumper', seats: 6, maxSpeedKmh: 130, accelerationMs2: 3.6, dryGrip: 0.8, wetGrip: 0.64, bootCapacitySlots: 12, hasSirens: true, hasWorkingInterior: true, fuelTankLiters: 210 },
  { specId: 'busways-bus', displayName: 'Busways / TfNSW City Bus', vehicleClass: 'public-bus', assetId: 'veh_busways_city_bus', seats: 44, maxSpeedKmh: 100, accelerationMs2: 2.7, dryGrip: 0.8, wetGrip: 0.66, bootCapacitySlots: 0, hasSirens: false, hasWorkingInterior: true, fuelTankLiters: 280 },
  { specId: 'sydney-ferry', displayName: 'Sydney Ferries F8 RiverCat', vehicleClass: 'watercraft', assetId: 'veh_sydney_ferry_f8', seats: 120, maxSpeedKmh: 48, accelerationMs2: 1.8, dryGrip: 0.7, wetGrip: 0.7, bootCapacitySlots: 0, hasSirens: false, hasWorkingInterior: true, fuelTankLiters: 600 },
  { specId: 'harbour-boat', displayName: 'Tambourine Bay Speedboat', vehicleClass: 'watercraft', assetId: 'veh_harbour_speedboat', seats: 4, maxSpeedKmh: 82, accelerationMs2: 5.4, dryGrip: 0.75, wetGrip: 0.75, bootCapacitySlots: 4, hasSirens: false, hasWorkingInterior: true, fuelTankLiters: 110 },
  { specId: 'polair-heli', displayName: 'NSW PolAir Searchlight Helicopter', vehicleClass: 'aircraft', assetId: 'veh_polair_helicopter', seats: 4, maxSpeedKmh: 245, accelerationMs2: 6.5, dryGrip: 1.0, wetGrip: 1.0, bootCapacitySlots: 4, hasSirens: true, hasWorkingInterior: true, fuelTankLiters: 500 },
];

export type EntryMethod = 'unlock-owned' | 'lockpick-stealth' | 'break-window-alarm' | 'pull-driver-out';

export interface VehicleInstance {
  readonly id: string;
  readonly spec: VehicleSpec;
  x: number;
  y: number;
  z: number;
  headingRad: number;
  speedMs: number;
  fuelLiters: number;
  bodyHealth01: number;
  puncturedTires: number;
  locked: boolean;
  alarmActive: boolean;
  sirensActive: boolean;
  headlightsOn: boolean;
  ownedByPlayer: boolean;
  occupantIds: string[];
  bootItems: string[];
}

export class VehicleManager {
  private readonly vehicles = new Map<string, VehicleInstance>();

  public spawnVehicle(
    id: string,
    specId: string,
    position: readonly [number, number, number],
    options: { ownedByPlayer?: boolean; locked?: boolean; headingRad?: number } = {}
  ): VehicleInstance {
    const spec = LANE_COVE_VEHICLE_CATALOG.find((v) => v.specId === specId);
    if (!spec) throw new Error(`Unknown vehicle spec "${specId}"`);

    const instance: VehicleInstance = {
      id,
      spec,
      x: position[0],
      y: position[1],
      z: position[2],
      headingRad: options.headingRad ?? 0,
      speedMs: 0,
      fuelLiters: spec.fuelTankLiters,
      bodyHealth01: 1.0,
      puncturedTires: 0,
      locked: options.locked ?? !options.ownedByPlayer,
      alarmActive: false,
      sirensActive: false,
      headlightsOn: false,
      ownedByPlayer: Boolean(options.ownedByPlayer),
      occupantIds: [],
      bootItems: [],
    };
    this.vehicles.set(id, instance);
    return instance;
  }

  public getVehicle(id: string): VehicleInstance | undefined {
    return this.vehicles.get(id);
  }

  public getAllVehicles(): readonly VehicleInstance[] {
    return [...this.vehicles.values()];
  }

  /**
   * GTA 6 grounded vehicle entry: owned unlock, silent lockpick, smash window (alarm!), or carjack.
   */
  public attemptEnterVehicle(
    vehicleId: string,
    actorId: string,
    method: EntryMethod
  ): { entered: boolean; triggeredAlarm: boolean; witnessAlertRadiusM: number } {
    const v = this.vehicles.get(vehicleId);
    if (!v) return { entered: false, triggeredAlarm: false, witnessAlertRadiusM: 0 };

    if (v.locked) {
      if (method === 'unlock-owned' && !v.ownedByPlayer) {
        return { entered: false, triggeredAlarm: false, witnessAlertRadiusM: 0 };
      }
      v.locked = false;
      if (method === 'break-window-alarm') {
        v.alarmActive = true;
      }
    }

    if (!v.occupantIds.includes(actorId)) {
      v.occupantIds.push(actorId);
    }

    const witnessAlertRadiusM =
      method === 'pull-driver-out'
        ? 45
        : method === 'break-window-alarm'
          ? 35
          : method === 'lockpick-stealth'
            ? 10
            : 0;

    return { entered: true, triggeredAlarm: v.alarmActive, witnessAlertRadiusM };
  }

  public storeItemInBoot(vehicleId: string, itemId: string): boolean {
    const v = this.vehicles.get(vehicleId);
    if (!v || v.bootItems.length >= v.spec.bootCapacitySlots) return false;
    v.bootItems.push(itemId);
    return true;
  }

  public retrieveItemFromBoot(vehicleId: string, itemId: string): boolean {
    const v = this.vehicles.get(vehicleId);
    if (!v) return false;
    const idx = v.bootItems.indexOf(itemId);
    if (idx === -1) return false;
    v.bootItems.splice(idx, 1);
    return true;
  }

  public stepDriving(
    vehicleId: string,
    input: { throttle: number; steer: number; handbrake: boolean; isRaining: boolean },
    dtSeconds: number
  ): void {
    const v = this.vehicles.get(vehicleId);
    if (!v) return;

    const grip = input.isRaining ? v.spec.wetGrip : v.spec.dryGrip;
    const tirePenalty = Math.max(0.35, 1 - v.puncturedTires * 0.22);
    const maxSpeedMs = (v.spec.maxSpeedKmh / 3.6) * tirePenalty;

    if (v.spec.fuelTankLiters > 0 && v.fuelLiters <= 0) {
      v.speedMs *= Math.max(0, 1 - 1.5 * dtSeconds);
    } else {
      const accel = input.throttle * v.spec.accelerationMs2 * grip;
      const brakeDrag = input.handbrake ? 6.5 * grip : 0.45;
      v.speedMs += accel * dtSeconds;
      v.speedMs -= Math.sign(v.speedMs) * Math.min(Math.abs(v.speedMs), brakeDrag * dtSeconds);
      v.speedMs = Math.max(-maxSpeedMs * 0.35, Math.min(maxSpeedMs, v.speedMs));

      if (v.spec.fuelTankLiters > 0 && Math.abs(input.throttle) > 0.05) {
        v.fuelLiters = Math.max(0, v.fuelLiters - 0.004 * Math.abs(input.throttle) * dtSeconds);
      }
    }

    const driftFactor = input.handbrake ? 1.55 : 1.0;
    const steerRate = input.steer * 1.9 * grip * driftFactor * Math.min(1, Math.abs(v.speedMs) / 4);
    v.headingRad += steerRate * dtSeconds * (v.speedMs >= 0 ? 1 : -1);

    v.x += Math.sin(v.headingRad) * v.speedMs * dtSeconds;
    v.z += Math.cos(v.headingRad) * v.speedMs * dtSeconds;
  }
}
