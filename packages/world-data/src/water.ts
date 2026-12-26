/**
 * Water Body Zones across Lane Cove NSW (ARI-07):
 * Enables swimming/diving at Lane Cove Aquatic Centre 50m pool, kayaking/speedboats in
 * Tambourine Bay & Burns Bay, and Sydney Ferries F8 buoyancy along Lane Cove River.
 */
export interface WaterZoneRecord {
  readonly id: string;
  readonly name: string;
  readonly waterType: 'heated-pool' | 'harbour-bay' | 'tidal-river' | 'bush-creek';
  readonly minX: number;
  readonly maxX: number;
  readonly minZ: number;
  readonly maxZ: number;
  readonly surfaceY: number;
  readonly depthM: number;
  readonly allowsWatercraft: boolean;
}

export const LANE_COVE_WATER_ZONES: readonly WaterZoneRecord[] = [
  {
    id: 'water-aquatic-50m-pool',
    name: 'Lane Cove Aquatic Centre 50m Outdoor Pool',
    waterType: 'heated-pool',
    minX: 152,
    maxX: 204,
    minZ: 48,
    maxZ: 78,
    surfaceY: 71.8,
    depthM: 2.1,
    allowsWatercraft: false,
  },
  {
    id: 'water-pottery-bushcare-creek',
    name: 'Dorritt / Phoenix Bushcare Sandstone Creek',
    waterType: 'bush-creek',
    minX: 215,
    maxX: 285,
    minZ: 120,
    maxZ: 240,
    surfaceY: 60.5,
    depthM: 0.45,
    allowsWatercraft: false,
  },
  {
    id: 'water-tambourine-bay',
    name: 'Tambourine Bay (Lane Cove River Inlet)',
    waterType: 'harbour-bay',
    minX: -950,
    maxX: -280,
    minZ: 1050,
    maxZ: 1650,
    surfaceY: 0.0,
    depthM: 5.5,
    allowsWatercraft: true,
  },
  {
    id: 'water-lane-cove-river',
    name: 'Lane Cove River & Valentia St Ferry Channel',
    waterType: 'tidal-river',
    minX: -1400,
    maxX: 600,
    minZ: 1500,
    maxZ: 2100,
    surfaceY: 0.0,
    depthM: 9.0,
    allowsWatercraft: true,
  },
  {
    id: 'water-burns-bay',
    name: 'Burns Bay & Figtree Foreshore',
    waterType: 'harbour-bay',
    minX: -1450,
    maxX: -1150,
    minZ: 480,
    maxZ: 1150,
    surfaceY: 0.0,
    depthM: 4.2,
    allowsWatercraft: true,
  },
];

export function queryWaterAt(x: number, z: number): WaterZoneRecord | null {
  for (const w of LANE_COVE_WATER_ZONES) {
    if (x >= w.minX && x <= w.maxX && z >= w.minZ && z <= w.maxZ) {
      return w;
    }
  }
  return null;
}
