import {
  LANE_COVE_ROAD_GRAPH,
  evaluateTrafficLight,
  sampleRoadLanePoint,
} from '@cove-vi/world-data';

export interface AiTrafficCar {
  readonly id: string;
  readonly roadId: string;
  readonly specId: string;
  readonly direction: 1 | -1;
  tNormalized: number;
  speedMs: number;
  stoppedAtSignal: boolean;
  x: number;
  y: number;
  z: number;
  headingRad: number;
}

/**
 * Australian Left-Hand Drive (LHD) Lane Cove Traffic AI (ARI-04).
 * Obeys synchronized traffic lights at Longueville/Epping & Longueville/Burns Bay
 * and slows smoothly over Dorritt St / Phoenix St council speed cushions.
 */
export class LhdTrafficSimulator {
  private readonly cars: AiTrafficCar[] = [];

  constructor() {
    const specs = ['euro-suv', 'v8-sedan', 'ev-hatch', 'tradie-ute', 'sydney-taxi', 'courier-van'];
    let idx = 0;
    for (const road of LANE_COVE_ROAD_GRAPH.roads) {
      for (const direction of [1, -1] as const) {
        const tInit = (idx * 0.17) % 0.85;
        const sample = sampleRoadLanePoint(road, tInit, direction, 0);
        this.cars.push({
          id: `traffic-${road.id}-${direction === 1 ? 'fwd' : 'rev'}`,
          roadId: road.id,
          specId: specs[idx % specs.length]!,
          direction,
          tNormalized: tInit,
          speedMs: (road.speedLimitKmh * 0.75) / 3.6,
          stoppedAtSignal: false,
          x: sample.position.x,
          y: sample.position.y,
          z: sample.position.z,
          headingRad: sample.headingRad,
        });
        idx += 1;
      }
    }
  }

  public getCars(): readonly AiTrafficCar[] {
    return this.cars;
  }

  public step(dtSeconds: number, simTimeSeconds: number): void {
    for (const car of this.cars) {
      const road = LANE_COVE_ROAD_GRAPH.roads.find((r) => r.id === car.roadId);
      if (!road) continue;

      let mustStop = false;
      for (const inter of LANE_COVE_ROAD_GRAPH.intersections) {
        if (inter.type !== 'traffic-lights' || !inter.roads.includes(road.id)) continue;
        const dist = Math.hypot(car.x - inter.position[0], car.z - inter.position[2]);
        if (dist < 14) {
          const axis: 0 | 1 = inter.roads[0] === road.id ? 0 : 1;
          const color = evaluateTrafficLight(inter, simTimeSeconds, axis);
          if (color === 'red') {
            mustStop = true;
            break;
          }
        }
      }

      car.stoppedAtSignal = mustStop;
      const targetSpeedMs = mustStop
        ? 0
        : (road.speedLimitKmh * (road.hasSpeedCushions ? 0.55 : 0.82)) / 3.6;

      car.speedMs += (targetSpeedMs - car.speedMs) * Math.min(1, dtSeconds * 3.0);

      // Advance along spline normalized parameter (~240m average road segment)
      const deltaT = (car.speedMs * dtSeconds) / 240;
      car.tNormalized = (car.tNormalized + deltaT * car.direction + 1) % 1;

      const sample = sampleRoadLanePoint(road, car.tNormalized, car.direction, 0);
      car.x = sample.position.x;
      car.y = sample.position.y;
      car.z = sample.position.z;
      car.headingRad = sample.headingRad;
    }
  }
}
