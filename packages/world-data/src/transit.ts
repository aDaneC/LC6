import transitJson from '../data/transit-graph.json' with { type: 'json' };
import type { TransitRouteRecord } from '@cove-vi/shared';

export interface TransitStopNode {
  readonly id: string;
  readonly name: string;
  readonly geo: { readonly lat: number; readonly lng: number; readonly elevationAHD: number };
  readonly position: readonly [number, number, number];
  readonly routes: readonly string[];
  readonly shelterType: string;
  readonly hasOpalReader: boolean;
}

export interface LiveTransitRoute extends TransitRouteRecord {
  readonly headwayMinutes: number;
  readonly fareAud: number;
  readonly stopIds: readonly string[];
}

interface TransitGraphFile {
  readonly stops: readonly TransitStopNode[];
  readonly routes: readonly {
    readonly routeNumber: string;
    readonly operator: 'Busways / TfNSW' | 'Sydney Ferries / TfNSW';
    readonly mode: 'bus' | 'ferry';
    readonly summary: string;
    readonly headwayMinutes: number;
    readonly fareAud: number;
    readonly stopIds: readonly string[];
  }[];
}

const graph = transitJson as unknown as TransitGraphFile;

export const LANE_COVE_TRANSIT_STOPS: readonly TransitStopNode[] = graph.stops;

export const LANE_COVE_TRANSIT_ROUTES: readonly LiveTransitRoute[] = graph.routes.map(
  (r) => ({
    ...r,
    stops: r.stopIds.map(
      (sid) => graph.stops.find((s) => s.id === sid)?.name ?? sid
    ),
  })
);

export interface DepartureBoardEntry {
  readonly routeNumber: string;
  readonly mode: 'bus' | 'ferry';
  readonly destination: string;
  readonly minutesUntilArrival: number;
  readonly fareAud: number;
}

export function getStopDepartureBoard(
  stopId: string,
  simClockMinutes: number
): readonly DepartureBoardEntry[] {
  const stop = LANE_COVE_TRANSIT_STOPS.find((s) => s.id === stopId);
  if (!stop) return [];

  return stop.routes
    .map((routeNum) => {
      const route = LANE_COVE_TRANSIT_ROUTES.find(
        (r) => r.routeNumber === routeNum
      );
      if (!route) return null;
      const stopIndex = Math.max(0, route.stopIds.indexOf(stopId));
      const offset = stopIndex * 2.5;
      const rem =
        route.headwayMinutes -
        (((simClockMinutes - offset) % route.headwayMinutes) +
          route.headwayMinutes) %
          route.headwayMinutes;
      return {
        routeNumber: route.routeNumber,
        mode: route.mode,
        destination: route.summary,
        minutesUntilArrival: Number(rem.toFixed(1)),
        fareAud: route.fareAud,
      };
    })
    .filter((x): x is DepartureBoardEntry => x !== null)
    .sort((a, b) => a.minutesUntilArrival - b.minutesUntilArrival);
}
