import { LANE_COVE_ALL_ADDRESSES, type LaneCoveParcelRecord } from './addresses.js';
import { worldToChunkId } from './terrain.js';

export interface ParcelPlacementManifestEntry {
  readonly parcelId: string;
  readonly chunkId: string;
  readonly assetId: string;
  readonly addressLabel: string;
  readonly position: readonly [number, number, number];
  readonly rotationYRad: number;
  readonly boundsXZ: readonly [number, number];
  readonly enterable: boolean;
}

export interface EnterableInteriorZone {
  readonly id: string;
  readonly addressId: string;
  readonly displayName: string;
  readonly category:
    | 'safehouse'
    | 'cafe'
    | 'pub'
    | 'supermarket'
    | 'aquatic'
    | 'library'
    | 'civic'
    | 'carpark';
  readonly entryPosition: readonly [number, number, number];
  readonly triggerRadiusM: number;
  readonly activities: readonly string[];
}

export function buildChunkParcelManifest(
  chunkId: string,
  chunkSizeM = 128
): readonly ParcelPlacementManifestEntry[] {
  return LANE_COVE_ALL_ADDRESSES.filter(
    (p) => worldToChunkId(p.worldPosition.x, p.worldPosition.z, chunkSizeM) === chunkId
  ).map((p: LaneCoveParcelRecord) => ({
    parcelId: p.id,
    chunkId,
    assetId: p.assetId,
    addressLabel: `${p.streetNumber} ${p.streetName}`,
    position: [p.worldPosition.x, p.worldPosition.y, p.worldPosition.z] as const,
    rotationYRad: Number(((p.facingYawDeg * Math.PI) / 180).toFixed(4)),
    boundsXZ: [p.lotWidthM, p.lotDepthM] as const,
    enterable: Boolean(p.enterable),
  }));
}

export function getEnterableInteriors(): readonly EnterableInteriorZone[] {
  const byId = (id: string) => {
    const rec = LANE_COVE_ALL_ADDRESSES.find((a) => a.id === id);
    return rec
      ? ([rec.worldPosition.x, rec.worldPosition.y, rec.worldPosition.z] as const)
      : ([0, 80, 0] as const);
  };

  return [
    {
      id: 'int-dorritt-12-safehouse',
      addressId: 'lc-dorritt-012',
      displayName: '12 Dorritt Street — Home Safehouse',
      category: 'safehouse',
      entryPosition: byId('lc-dorritt-012'),
      triggerRadiusM: 4.5,
      activities: ['sleep_advance_time', 'wardrobe_change_outfit', 'gear_weapon_locker', 'garage_park_car', 'brew_coffee'],
    },
    {
      id: 'int-longueville-hotel',
      addressId: 'lc-longueville-080',
      displayName: 'The Longueville Hotel ("The Longy")',
      category: 'pub',
      entryPosition: byId('lc-longueville-080'),
      triggerRadiusM: 5.0,
      activities: ['order_schooner_and_meal', 'play_pool_minigame', 'play_darts', 'socialize_locals'],
    },
    {
      id: 'int-the-canopy-eat-street',
      addressId: 'lc-rosenthal-002',
      displayName: 'The Canopy — Eat Street & Underground Carpark',
      category: 'cafe',
      entryPosition: byId('lc-rosenthal-002'),
      triggerRadiusM: 7.0,
      activities: ['order_flat_white', 'sit_amphitheatre', 'buy_groceries', 'underground_carpark_hide', 'pet_dogs'],
    },
    {
      id: 'int-lane-cove-plaza-cafe',
      addressId: 'lc-longueville-104',
      displayName: 'Lane Cove Plaza — Outdoor Cafes & Arcades',
      category: 'cafe',
      entryPosition: byId('lc-longueville-104'),
      triggerRadiusM: 6.0,
      activities: ['order_flat_white', 'people_watch_bench', 'atm_withdraw_cash', 'browse_clothing_boutique'],
    },
    {
      id: 'int-aquatic-leisure-centre',
      addressId: 'lc-little-002',
      displayName: 'Lane Cove Aquatic & Leisure Centre (50m Pool)',
      category: 'aquatic',
      entryPosition: byId('lc-little-002'),
      triggerRadiusM: 6.5,
      activities: ['swim_50m_laps', 'dive_pool', 'gym_stamina_boost'],
    },
    {
      id: 'int-lane-cove-library',
      addressId: 'lc-library-walk',
      displayName: 'Lane Cove Library',
      category: 'library',
      entryPosition: byId('lc-library-walk'),
      triggerRadiusM: 4.5,
      activities: ['read_local_history', 'use_public_terminal'],
    },
    {
      id: 'int-market-square',
      addressId: 'lc-austin-024',
      displayName: 'Lane Cove Market Square & Undercover Carpark',
      category: 'supermarket',
      entryPosition: byId('lc-austin-024'),
      triggerRadiusM: 6.0,
      activities: ['buy_groceries', 'undercover_carpark_hide'],
    },
  ];
}
