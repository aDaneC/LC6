import roadGraphJson from '../data/road-graph.json' with { type: 'json' };
import type { Vec3Tuple } from '@cove-vi/shared';

export interface RoadSegmentRecord {
  readonly id: string;
  readonly name: string;
  readonly classification: string;
  readonly driveSide: 'left';
  readonly lanesEachWay: number;
  readonly laneWidthM: number;
  readonly speedLimitKmh: number;
  readonly hasSpeedCushions: boolean;
  readonly hasBusLane24h?: boolean;
  readonly points: readonly (readonly [number, number, number])[];
}

export interface IntersectionRecord {
  readonly id: string;
  readonly name: string;
  readonly type: string;
  readonly cycleSeconds: number;
  readonly position: readonly [number, number, number];
  readonly roads: readonly string[];
}

export interface RoadGraphData {
  readonly driveSide: 'left';
  readonly country: 'AU-NSW';
  readonly roads: readonly RoadSegmentRecord[];
  readonly intersections: readonly IntersectionRecord[];
}

export const LANE_COVE_ROAD_GRAPH: RoadGraphData = roadGraphJson as unknown as RoadGraphData;

export type SignalColor = 'green' | 'amber' | 'red';

/**
 * Deterministic Australian NSW traffic light controller:
 * Axis 0 (N-S / Longueville Rd) vs Axis 1 (E-W / Epping Rd or Burns Bay Rd).
 */
export function evaluateTrafficLight(
  intersection: IntersectionRecord,
  simTimeSeconds: number,
  roadIndex: 0 | 1
): SignalColor {
  if (intersection.type !== 'traffic-lights' || intersection.cycleSeconds <= 0) {
    return 'green';
  }
  const t = ((simTimeSeconds % intersection.cycleSeconds) + intersection.cycleSeconds) % intersection.cycleSeconds;
  const half = intersection.cycleSeconds / 2;
  const greenLen = half - 5;
  const amberLen = 3;

  const localT = roadIndex === 0 ? t : (t + half) % intersection.cycleSeconds;
  if (localT < greenLen) return 'green';
  if (localT < greenLen + amberLen) return 'amber';
  return 'red';
}

/**
 * Samples a point along an Australian Left-Hand Drive (LHD) lane offset from road centerline.
 * direction = +1 keeps traffic on the LEFT side of forward travel vector.
 */
export function sampleRoadLanePoint(
  road: RoadSegmentRecord,
  tNormalized: number,
  direction: 1 | -1 = 1,
  laneIndex = 0
): { position: Vec3Tuple; headingRad: number } {
  const pts = road.points;
  const segCount = Math.max(1, pts.length - 1);
  const clampedT = Math.max(0, Math.min(1, tNormalized));
  const scaled = clampedT * segCount;
  const segIdx = Math.min(segCount - 1, Math.floor(scaled));
  const localT = scaled - segIdx;

  const a = pts[segIdx]!;
  const b = pts[Math.min(pts.length - 1, segIdx + 1)]!;

  const cx = a[0] + (b[0] - a[0]) * localT;
  const cy = a[1] + (b[1] - a[1]) * localT;
  const cz = a[2] + (b[2] - a[2]) * localT;

  const dx = (b[0] - a[0]) * direction;
  const dz = (b[2] - a[2]) * direction;
  const len = Math.hypot(dx, dz) || 1;
  const fx = dx / len;
  const fz = dz / len;

  // In Three.js Y-up (+X East, -Z North), LEFT of forward (fx, fz) is (fz, -fx)
  const leftX = fz;
  const leftZ = -fx;
  const lateralOffset = (laneIndex + 0.5) * road.laneWidthM;

  return {
    position: {
      x: Number((cx + leftX * lateralOffset).toFixed(3)),
      y: Number(cy.toFixed(3)),
      z: Number((cz + leftZ * lateralOffset).toFixed(3)),
    },
    headingRad: Math.atan2(fx, fz),
  };
}
