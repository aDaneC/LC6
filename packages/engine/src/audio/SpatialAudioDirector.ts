/**
 * Spatial Sydney Soundscape, Procedural Web Audio FX & 3-Channel In-Car Radio (ARI-02 / ARI-06).
 * Lazily unlocks Web Audio API on first user gesture; safely no-ops in headless Vitest/Node.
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

export type SoundEffectId =
  | 'opal-tap'
  | 'bus-bell'
  | 'gunshot-pistol'
  | 'gunshot-heavy'
  | 'police-siren'
  | 'coffee-chime';

export class SpatialAudioDirector {
  private station: RadioStationId = 'off';
  private engineRpm = 800;
  private weatherIntensity = 0;
  private muted = false;
  private lastPlayedEffect: SoundEffectId | null = null;

  private ctx: AudioContext | null = null;
  private engineOsc: OscillatorNode | null = null;
  private engineGain: GainNode | null = null;

  private ensureContext(): AudioContext | null {
    if (this.muted || typeof globalThis.window === 'undefined') return null;
    const AudioCtx =
      globalThis.window.AudioContext ||
      (globalThis.window as unknown as { webkitAudioContext?: typeof AudioContext })
        .webkitAudioContext;
    if (!AudioCtx) return null;
    if (!this.ctx) {
      try {
        this.ctx = new AudioCtx();
      } catch {
        return null;
      }
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  public setMuted(muted: boolean): void {
    this.muted = muted;
    if (muted && this.engineGain && this.ctx) {
      this.engineGain.gain.setTargetAtTime(0, this.ctx.currentTime, 0.05);
    }
  }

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
    this.playTone(next.id === 'off' ? 280 : 620, 0.06, 'sine', 0.04);
    return next;
  }

  public setVehicleEngineRpm(rpm: number, activeInVehicle = false): void {
    this.engineRpm = Math.max(600, Math.min(8500, rpm));
    const ctx = this.ensureContext();
    if (!ctx) return;

    if (activeInVehicle && !this.engineOsc) {
      const osc = ctx.createOscillator();
      const filter = ctx.createBiquadFilter();
      const gain = ctx.createGain();
      osc.type = 'sawtooth';
      filter.type = 'lowpass';
      filter.frequency.value = 260;
      gain.gain.value = 0.0;
      osc.connect(filter);
      filter.connect(gain);
      gain.connect(ctx.destination);
      osc.start();
      this.engineOsc = osc;
      this.engineGain = gain;
    }

    if (this.engineOsc && this.engineGain) {
      const freq = 34 + (this.engineRpm / 8500) * 140;
      this.engineOsc.frequency.setTargetAtTime(freq, ctx.currentTime, 0.05);
      this.engineGain.gain.setTargetAtTime(
        activeInVehicle ? 0.035 : 0.0,
        ctx.currentTime,
        0.08
      );
    }
  }

  public setWeatherIntensity(intensity01: number): void {
    this.weatherIntensity = Math.max(0, Math.min(1, intensity01));
  }

  /**
   * Authentic Sydney Opal Card reader double-chirp (1480 Hz -> 1860 Hz).
   */
  public playOpalTapBeep(): void {
    this.lastPlayedEffect = 'opal-tap';
    this.playTone(1480, 0.07, 'sine', 0.07, 0);
    this.playTone(1860, 0.09, 'sine', 0.07, 0.08);
  }

  /**
   * Crisp TfNSW bus stop-request bell ding.
   */
  public playBusStopBell(): void {
    this.lastPlayedEffect = 'bus-bell';
    this.playTone(2093, 0.22, 'triangle', 0.08, 0);
  }

  public playCoffeeChime(): void {
    this.lastPlayedEffect = 'coffee-chime';
    this.playTone(587.3, 0.08, 'sine', 0.05, 0);
    this.playTone(880.0, 0.14, 'sine', 0.05, 0.08);
  }

  public playPoliceSirenPulse(): void {
    this.lastPlayedEffect = 'police-siren';
    const ctx = this.ensureContext();
    if (!ctx) return;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(640, ctx.currentTime);
    osc.frequency.exponentialRampToValueAtTime(1240, ctx.currentTime + 0.35);
    osc.frequency.exponentialRampToValueAtTime(640, ctx.currentTime + 0.7);
    gain.gain.setValueAtTime(0.03, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + 0.72);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.75);
  }

  public playGunshot(heavy = false): void {
    this.lastPlayedEffect = heavy ? 'gunshot-heavy' : 'gunshot-pistol';
    const ctx = this.ensureContext();
    if (!ctx) return;

    const dur = heavy ? 0.22 : 0.12;
    const bufferSize = Math.floor(ctx.sampleRate * dur);
    const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i += 1) {
      data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (bufferSize * 0.28));
    }

    const noise = ctx.createBufferSource();
    noise.buffer = buffer;

    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = heavy ? 720 : 1250;

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(heavy ? 0.16 : 0.1, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + dur);

    noise.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);
    noise.start();
  }

  private playTone(
    freqHz: number,
    durationSec: number,
    type: OscillatorType,
    volume: number,
    delaySec = 0
  ): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const t0 = ctx.currentTime + delaySec;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freqHz, t0);
    gain.gain.setValueAtTime(volume, t0);
    gain.gain.exponentialRampToValueAtTime(0.0001, t0 + durationSec);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(t0);
    osc.stop(t0 + durationSec + 0.02);
  }

  public getTelemetry(): {
    station: RadioStationId;
    engineRpm: number;
    weatherIntensity: number;
    lastPlayedEffect: SoundEffectId | null;
  } {
    return {
      station: this.station,
      engineRpm: this.engineRpm,
      weatherIntensity: this.weatherIntensity,
      lastPlayedEffect: this.lastPlayedEffect,
    };
  }
}
