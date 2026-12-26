import { findAddressById } from '@cove-vi/world-data';

export interface RaceCheckpoint {
  readonly index: number;
  readonly label: string;
  readonly position: readonly [number, number, number];
  readonly radiusM: number;
}

export interface StreetRaceCourse {
  readonly id: string;
  readonly name: string;
  readonly description: string;
  readonly prizeAud: number;
  readonly recommendedVehicle: string;
  readonly checkpoints: readonly RaceCheckpoint[];
}

export interface StuntJumpSpec {
  readonly id: string;
  readonly name: string;
  readonly addressId: string;
  readonly minDistanceM: number;
  readonly rewardAud: number;
}

export interface ActiveRaceState {
  readonly raceId: string;
  currentCheckpointIndex: number;
  elapsedSeconds: number;
  completed: boolean;
}

function posOf(addressId: string): readonly [number, number, number] {
  const rec = findAddressById(addressId);
  return rec
    ? ([rec.worldPosition.x, rec.worldPosition.y, rec.worldPosition.z] as const)
    : ([0, 80, 0] as const);
}

export const LANE_COVE_STREET_RACES: readonly StreetRaceCourse[] = [
  {
    id: 'race-burns-bay-sprint',
    name: 'Burns Bay Sprint',
    description: 'High-speed loop from The Longy down Burns Bay Rd to Burns Bay Reserve & back via Epping Rd.',
    prizeAud: 650,
    recommendedVehicle: 'v8-sedan',
    checkpoints: [
      { index: 0, label: 'Start: 80 Longueville Rd (The Longy)', position: posOf('lc-longueville-080'), radiusM: 18 },
      { index: 1, label: 'Burns Bay Rd Commercial Strip', position: posOf('lc-burns-bay-road-022'), radiusM: 18 },
      { index: 2, label: 'Burns Bay Reserve Foreshore', position: posOf('lc-burns-bay-reserve'), radiusM: 24 },
      { index: 3, label: 'Finish: 48 Longueville Rd (Civic Centre)', position: posOf('lc-longueville-048'), radiusM: 20 },
    ],
  },
  {
    id: 'race-epping-bus-dash',
    name: 'Epping Bus-Lane Dash',
    description: 'Flat-out drag along the Epping Rd 24-hour bus lane toward the Lane Cove Tunnel portal.',
    prizeAud: 800,
    recommendedVehicle: 'coastal-gt',
    checkpoints: [
      { index: 0, label: 'Start: Pacific Hwy & Gore Hill Junction', position: posOf('lc-pacific-hwy-gore-hill'), radiusM: 22 },
      { index: 1, label: 'Lane Cove Interchange Flyby', position: posOf('lc-epping-interchange'), radiusM: 20 },
      { index: 2, label: 'Finish: Lane Cove Tunnel Portal', position: posOf('lc-epping-tunnel-portal'), radiusM: 22 },
    ],
  },
  {
    id: 'race-tambourine-drift',
    name: 'Tambourine Hairpin Drift',
    description: 'Technical sandstone-valley descent from Lane Cove Village down Tambourine Bay Rd to the harbour.',
    prizeAud: 720,
    recommendedVehicle: 'sports-bike',
    checkpoints: [
      { index: 0, label: 'Start: The Canopy (2 Rosenthal Ave)', position: posOf('lc-rosenthal-002'), radiusM: 18 },
      { index: 1, label: 'Riverview Village Sweep', position: posOf('lc-riverview-shops'), radiusM: 20 },
      { index: 2, label: 'Finish: Tambourine Bay Reserve Jetty', position: posOf('lc-tambourine-bay-reserve'), radiusM: 24 },
    ],
  },
];

export const LANE_COVE_STUNT_JUMPS: readonly StuntJumpSpec[] = [
  { id: 'stunt-canopy-ramp', name: 'The Canopy Underground Exit Launch', addressId: 'lc-rosenthal-002', minDistanceM: 22, rewardAud: 250 },
  { id: 'stunt-market-deck', name: 'Market Square Carpark Deck Leap', addressId: 'lc-austin-024', minDistanceM: 18, rewardAud: 200 },
  { id: 'stunt-aquatic-slope', name: 'Little Street Pool Ridge Drop', addressId: 'lc-little-002', minDistanceM: 25, rewardAud: 300 },
];

export class RaceAndStuntManager {
  public activeRace: ActiveRaceState | null = null;
  public readonly bestRaceTimes = new Map<string, number>();
  public readonly completedStunts = new Set<string>();
  public readonly discoveredLandmarks = new Set<string>(['lc-dorritt-001']);

  public startRace(raceId: string): ActiveRaceState | null {
    const course = LANE_COVE_STREET_RACES.find((r) => r.id === raceId);
    if (!course) return null;
    this.activeRace = {
      raceId,
      currentCheckpointIndex: 0,
      elapsedSeconds: 0,
      completed: false,
    };
    return this.activeRace;
  }

  public updateRace(
    x: number,
    z: number,
    dtSeconds: number
  ): { finished: boolean; prizeAud: number; checkpointLabel?: string } {
    if (!this.activeRace || this.activeRace.completed) {
      return { finished: false, prizeAud: 0 };
    }
    const course = LANE_COVE_STREET_RACES.find((r) => r.id === this.activeRace!.raceId)!;
    this.activeRace.elapsedSeconds += dtSeconds;

    const cp = course.checkpoints[this.activeRace.currentCheckpointIndex];
    if (!cp) return { finished: false, prizeAud: 0 };

    const dist = Math.hypot(x - cp.position[0], z - cp.position[2]);
    if (dist <= cp.radiusM) {
      this.activeRace.currentCheckpointIndex += 1;
      if (this.activeRace.currentCheckpointIndex >= course.checkpoints.length) {
        this.activeRace.completed = true;
        const prevBest = this.bestRaceTimes.get(course.id);
        const time = Number(this.activeRace.elapsedSeconds.toFixed(2));
        if (prevBest === undefined || time < prevBest) {
          this.bestRaceTimes.set(course.id, time);
        }
        return { finished: true, prizeAud: course.prizeAud, checkpointLabel: cp.label };
      }
      return { finished: false, prizeAud: 0, checkpointLabel: cp.label };
    }

    return { finished: false, prizeAud: 0 };
  }

  public recordStuntJump(stuntId: string, jumpDistanceM: number): { landed: boolean; rewardAud: number } {
    const spec = LANE_COVE_STUNT_JUMPS.find((s) => s.id === stuntId);
    if (!spec || jumpDistanceM < spec.minDistanceM) {
      return { landed: false, rewardAud: 0 };
    }
    const firstTime = !this.completedStunts.has(stuntId);
    this.completedStunts.add(stuntId);
    return { landed: true, rewardAud: firstTime ? spec.rewardAud : Math.round(spec.rewardAud * 0.25) };
  }

  public discoverLandmark(addressId: string): { newlyDiscovered: boolean; totalDiscovered: number } {
    const newlyDiscovered = !this.discoveredLandmarks.has(addressId);
    this.discoveredLandmarks.add(addressId);
    return { newlyDiscovered, totalDiscovered: this.discoveredLandmarks.size };
  }
}
