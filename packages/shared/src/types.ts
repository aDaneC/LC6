import type { QualityTier } from './quality.js';

export type DistrictId = 'village-core' | 'arterial-corridors' | 'peninsula-waterfront';
export type AssetTier = 'hero' | 'modular-kit' | 'prop' | 'vehicle' | 'weapon' | 'npc';

export interface AddressRecord {
  readonly id: string;
  readonly streetNumber: string;
  readonly streetName: string;
  readonly suburb: 'Lane Cove' | 'Longueville' | 'Riverview';
  readonly state: 'NSW';
  readonly postcode: '2066';
  readonly landmarkName?: string;
  readonly localNickname?: string;
  readonly district: DistrictId;
  readonly geo: {
    readonly lat: number;
    readonly lng: number;
    readonly elevationAHD: number;
  };
  readonly assetTier: AssetTier;
  readonly assetId: string;
  readonly enterable?: boolean;
}

export interface TransitRouteRecord {
  readonly routeNumber: string;
  readonly operator: 'Busways / TfNSW' | 'Sydney Ferries / TfNSW';
  readonly mode: 'bus' | 'ferry';
  readonly summary: string;
  readonly stops: readonly string[];
}

export interface GameMetrics {
  readonly fps: number;
  readonly frameTimeMs: number;
  readonly drawCalls: number;
  readonly triangles: number;
  readonly qualityTier: QualityTier;
  readonly rendererBackend: 'webgpu' | 'webgl2';
  readonly cameraMode: string;
  readonly currentAddress: string;
  readonly shaderErrors: number;
}

export interface ScenePrimitiveAudit {
  readonly totalMeshes: number;
  readonly bannedPrimitivesFound: number;
  readonly violations: readonly string[];
}

export type CameraMode = 'third-person' | 'first-person' | 'cinematic-auto' | 'qa-locked';

export interface CameraCheckpoint {
  readonly id: string;
  readonly label: string;
  readonly address: string;
  readonly position: readonly [number, number, number];
  readonly target: readonly [number, number, number];
  readonly fov: number;
  readonly timeOfDay: number;
  readonly weather: 'clear' | 'rain' | 'overcast';
}
