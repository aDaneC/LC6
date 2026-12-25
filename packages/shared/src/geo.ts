/**
 * Local Tangent Plane (ENU — East, North, Up in meters) anchored at
 * Lane Cove Village Core (-33.814800 S, 151.168600 E).
 * Prevents WebGPU f32 vertex jitter across the peninsula.
 */
export const LANE_COVE_ORIGIN = {
  lat: -33.8148,
  lng: 151.1686,
  elevationAHD: 0,
} as const;

const METERS_PER_DEG_LAT = 111_132.92;
const METERS_PER_DEG_LNG_AT_ORIGIN =
  111_412.84 * Math.cos((LANE_COVE_ORIGIN.lat * Math.PI) / 180);

export interface Vec3Tuple {
  readonly x: number;
  readonly y: number;
  readonly z: number;
}

export function wgs84ToLocalENU(
  lat: number,
  lng: number,
  elevationAHD = 0
): Vec3Tuple {
  const eastX = (lng - LANE_COVE_ORIGIN.lng) * METERS_PER_DEG_LNG_AT_ORIGIN;
  const northMeters = (lat - LANE_COVE_ORIGIN.lat) * METERS_PER_DEG_LAT;
  // Three.js right-handed Y-up: +X = East, +Y = Up, -Z = North
  return {
    x: Number(eastX.toFixed(3)) || 0,
    y: Number((elevationAHD - LANE_COVE_ORIGIN.elevationAHD).toFixed(3)) || 0,
    z: Number((-northMeters).toFixed(3)) || 0,
  };
}
