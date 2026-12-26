import {
  LANE_COVE_TRANSIT_ROUTES,
  LANE_COVE_TRANSIT_STOPS,
  getStopDepartureBoard,
  type DepartureBoardEntry,
} from '@cove-vi/world-data';

export interface ActiveTransitService {
  readonly serviceId: string;
  readonly routeNumber: string;
  readonly mode: 'bus' | 'ferry';
  readonly operator: string;
  currentStopIndex: number;
  segmentProgress01: number;
  x: number;
  y: number;
  z: number;
  doorsOpen: boolean;
  dwellRemainingSec: number;
  stopBellPressed: boolean;
  passengerBoarded: boolean;
  farePaid: boolean;
  hijacked: boolean;
  nextStopAnnouncement: string;
}

export interface BoardingResult {
  readonly success: boolean;
  readonly serviceId?: string;
  readonly fareChargedAud: number;
  readonly fareEvaded: boolean;
  readonly message: string;
}

/**
 * Live Rideable Lane Cove Public Transport Simulator (ARI-04).
 * Runs active Busways Routes (261, 253, 254, 288, 292) & Sydney Ferry (F8).
 * Players can tap Opal (or fare-evade), ride inside as a seated passenger with stop
 * announcements, press the stop bell to alight, or hijack the vehicle.
 */
export class PublicTransportSimulator {
  private readonly services: ActiveTransitService[] = [];
  private simClockMinutes = 9 * 60; // 09:00 AM Sydney time

  constructor() {
    for (const route of LANE_COVE_TRANSIT_ROUTES) {
      const firstStop = LANE_COVE_TRANSIT_STOPS.find(
        (s) => s.id === route.stopIds[0]
      );
      if (!firstStop) continue;
      this.services.push({
        serviceId: `svc-${route.routeNumber}-01`,
        routeNumber: route.routeNumber,
        mode: route.mode,
        operator: route.operator,
        currentStopIndex: 0,
        segmentProgress01: 0,
        x: firstStop.position[0],
        y: firstStop.position[1],
        z: firstStop.position[2],
        doorsOpen: true,
        dwellRemainingSec: 8,
        stopBellPressed: false,
        passengerBoarded: false,
        farePaid: false,
        hijacked: false,
        nextStopAnnouncement: `Now boarding Route ${route.routeNumber} at ${firstStop.name}`,
      });
    }
  }

  public getServices(): readonly ActiveTransitService[] {
    return this.services;
  }

  public getDepartureBoard(stopId: string): readonly DepartureBoardEntry[] {
    return getStopDepartureBoard(stopId, this.simClockMinutes);
  }

  public boardService(
    serviceId: string,
    tapOpalCard: boolean,
    playerBalanceAud: number
  ): BoardingResult {
    const svc = this.services.find((s) => s.serviceId === serviceId);
    if (!svc) {
      return { success: false, fareChargedAud: 0, fareEvaded: false, message: 'Service not found' };
    }
    if (!svc.doorsOpen) {
      return { success: false, fareChargedAud: 0, fareEvaded: false, message: 'Wait for doors to open at a stop' };
    }

    const route = LANE_COVE_TRANSIT_ROUTES.find((r) => r.routeNumber === svc.routeNumber)!;
    let fareChargedAud = 0;
    let fareEvaded = !tapOpalCard;

    if (tapOpalCard) {
      if (playerBalanceAud < route.fareAud) {
        return {
          success: false,
          fareChargedAud: 0,
          fareEvaded: false,
          message: `Insufficient Opal balance ($${route.fareAud.toFixed(2)} required)`,
        };
      }
      fareChargedAud = route.fareAud;
    }

    svc.passengerBoarded = true;
    svc.farePaid = !fareEvaded;
    return {
      success: true,
      serviceId: svc.serviceId,
      fareChargedAud,
      fareEvaded,
      message: fareEvaded
        ? `Boarded Route ${svc.routeNumber} without tapping Opal (fare evasion risk!)`
        : `Opal tapped ($${fareChargedAud.toFixed(2)}) — Seated on Route ${svc.routeNumber}`,
    };
  }

  public pressStopBell(serviceId: string): boolean {
    const svc = this.services.find((s) => s.serviceId === serviceId);
    if (!svc || !svc.passengerBoarded) return false;
    svc.stopBellPressed = true;
    return true;
  }

  public alightService(serviceId: string): { alighted: boolean; stopName: string } {
    const svc = this.services.find((s) => s.serviceId === serviceId);
    if (!svc || !svc.passengerBoarded || !svc.doorsOpen) {
      return { alighted: false, stopName: '' };
    }
    const route = LANE_COVE_TRANSIT_ROUTES.find((r) => r.routeNumber === svc.routeNumber)!;
    const stopId = route.stopIds[svc.currentStopIndex];
    const stop = LANE_COVE_TRANSIT_STOPS.find((s) => s.id === stopId);
    svc.passengerBoarded = false;
    svc.stopBellPressed = false;
    return { alighted: true, stopName: stop?.name ?? 'Lane Cove Stop' };
  }

  public step(dtSeconds: number): void {
    this.simClockMinutes += dtSeconds / 60;

    for (const svc of this.services) {
      if (svc.hijacked) continue;
      const route = LANE_COVE_TRANSIT_ROUTES.find((r) => r.routeNumber === svc.routeNumber);
      if (!route || route.stopIds.length < 2) continue;

      if (svc.doorsOpen) {
        svc.dwellRemainingSec -= dtSeconds;
        if (svc.dwellRemainingSec <= 0) {
          svc.doorsOpen = false;
          svc.segmentProgress01 = 0;
        }
        continue;
      }

      const nextIdx = (svc.currentStopIndex + 1) % route.stopIds.length;
      const fromStop = LANE_COVE_TRANSIT_STOPS.find((s) => s.id === route.stopIds[svc.currentStopIndex])!;
      const toStop = LANE_COVE_TRANSIT_STOPS.find((s) => s.id === route.stopIds[nextIdx])!;

      const dist = Math.max(
        10,
        Math.hypot(
          toStop.position[0] - fromStop.position[0],
          toStop.position[2] - fromStop.position[2]
        )
      );
      const speedMs = svc.mode === 'bus' ? 11.5 : 8.0; // ~41 km/h urban bus
      svc.segmentProgress01 += (speedMs * dtSeconds) / dist;

      if (svc.segmentProgress01 >= 1) {
        svc.currentStopIndex = nextIdx;
        svc.segmentProgress01 = 0;
        svc.x = toStop.position[0];
        svc.y = toStop.position[1];
        svc.z = toStop.position[2];
        svc.doorsOpen = true;
        svc.dwellRemainingSec = 8;
        svc.nextStopAnnouncement = `Arrived at ${toStop.name} — Doors Opening`;
      } else {
        const t = svc.segmentProgress01;
        svc.x = fromStop.position[0] + (toStop.position[0] - fromStop.position[0]) * t;
        svc.y = fromStop.position[1] + (toStop.position[1] - fromStop.position[1]) * t;
        svc.z = fromStop.position[2] + (toStop.position[2] - fromStop.position[2]) * t;
        svc.nextStopAnnouncement = `Next stop: ${toStop.name}`;
      }
    }
  }
}
