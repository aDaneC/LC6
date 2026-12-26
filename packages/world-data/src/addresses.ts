import addressesJson from '../data/lane-cove-2066.json' with { type: 'json' };
import { wgs84ToLocalENU, type AddressRecord, type Vec3Tuple } from '@cove-vi/shared';

export interface LaneCoveParcelRecord extends AddressRecord {
  readonly worldPosition: Vec3Tuple;
  readonly facingYawDeg: number;
  readonly lotWidthM: number;
  readonly lotDepthM: number;
}

export const LANE_COVE_ALL_ADDRESSES: readonly LaneCoveParcelRecord[] =
  addressesJson as unknown as readonly LaneCoveParcelRecord[];

export const LANE_COVE_ANCHOR_ADDRESSES: readonly AddressRecord[] =
  LANE_COVE_ALL_ADDRESSES.filter((a) => a.assetTier === 'hero');

export function formatStreetAddress(record: AddressRecord): string {
  return `${record.streetNumber} ${record.streetName}, ${record.suburb} ${record.state} ${record.postcode}`;
}

export function findAddressById(id: string): LaneCoveParcelRecord | undefined {
  return LANE_COVE_ALL_ADDRESSES.find((a) => a.id === id);
}

export function getDorrittStreetAddresses(): readonly LaneCoveParcelRecord[] {
  return LANE_COVE_ALL_ADDRESSES.filter(
    (a) => a.streetName === 'Dorritt Street'
  );
}

export function searchAddresses(query: string): readonly LaneCoveParcelRecord[] {
  const q = query.trim().toLowerCase();
  if (!q) return LANE_COVE_ANCHOR_ADDRESSES as readonly LaneCoveParcelRecord[];
  return LANE_COVE_ALL_ADDRESSES.filter((a) => {
    const full = `${a.streetNumber} ${a.streetName} ${a.landmarkName ?? ''} ${a.localNickname ?? ''}`.toLowerCase();
    return full.includes(q);
  });
}

export function findNearestAddress(x: number, z: number): LaneCoveParcelRecord {
  let best = LANE_COVE_ALL_ADDRESSES[0]!;
  let bestDistSq = Infinity;
  for (const rec of LANE_COVE_ALL_ADDRESSES) {
    const dx = rec.worldPosition.x - x;
    const dz = rec.worldPosition.z - z;
    const d2 = dx * dx + dz * dz;
    if (d2 < bestDistSq) {
      bestDistSq = d2;
      best = rec;
    }
  }
  return best;
}

export function getAddressWorldPosition(record: AddressRecord): Vec3Tuple {
  return wgs84ToLocalENU(
    record.geo.lat,
    record.geo.lng,
    record.geo.elevationAHD
  );
}
