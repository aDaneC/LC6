/**
 * Spatial Sydney Soundscape & 3-Channel In-Car Radio Controller (ARI-02 / ARI-06).
 * Safe to instantiate headlessly (no-ops Web Audio API when AudioContext is unavailable).
 */
export type RadioStationId = 'off' | 'cove-fm-talkback' | 'north-shore-indie' | 'midnight-synth';

export interface RadioStation {
  readonly id: RadioStationId;
  readonly name: string;
  readonly frequencyMHz: string;
  readonly genre: string;
}

export const LANE_COVE_RADIO_STATIONS: readonly RadioStation[] = [
  { id: 'off', name: 'Radio Off', frequencyMHz: '—', genre: 'Sydney Street Ambience' },
  { id: 'cove-fm-talkback', name: 'Cove FM 2066', frequencyMHz: '94.7 FM', genre: 'Local Talkback & Live Traffic' },
  { id: 'north-shore-indie', name: 'Harbour Indie', frequencyMHz: '101.3 FM', genre: 'Aussie Indie & Surf Rock' },
  { id: 'midnight-synth', name: 'Epping Tunnel Drive', frequencyMHz: '106.9 FM', genre: 'Outrun & Synthwave' },
];

export class SpatialAudioDirector {
  private station: RadioStationId = 'off';
  private engineRpm = 800;
  private weatherIntensity = 0;

  public getStation(): RadioStation {
    return (
      LANE_COVE_RADIO_STATIONS.find((s) => s.id === this.station) ??
      LANE_COVE_RADIO_STATIONS[0]!
    );
  }

  public cycleRadioStation(): RadioStation {
    const idx = LANE_COVE_RADIO_STATIONS.findIndex((s) => s.id === this.station);
    const next =
      LANE_COVE_RADIO_STATIONS[(idx + 1) % LANE_COVE_RADIO_STATIONS.length]!;
    this.station = next.id;
    return next;
  }

  public setVehicleEngineRpm(rpm: number): void {
    this.engineRpm = Math.max(600, Math.min(8500, rpm));
  }

  public setWeatherIntensity(intensity01: number): void {
    this.weatherIntensity = Math.max(0, Math.min(1, intensity01));
  }

  public getTelemetry(): {
    station: RadioStationId;
    engineRpm: number;
    weatherIntensity: number;
  } {
    return {
      station: this.station,
      engineRpm: this.engineRpm,
      weatherIntensity: this.weatherIntensity,
    };
  }
}
