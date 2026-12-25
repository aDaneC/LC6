export type MachineProfile = 'ari' | 'sol';
export type QualityTier = 'low' | 'medium' | 'ultra';

export interface QualityPreset {
  readonly tier: QualityTier;
  readonly label: string;
  readonly renderScale: number;
  readonly maxPixelRatio: number;
  readonly shadowMapSize: number;
  readonly shadowCascades: number;
  readonly enableGTAO: boolean;
  readonly enableSSR: boolean;
  readonly enableVolumetrics: boolean;
  readonly enableBokehDoF: boolean;
  readonly vramBudgetMB: number;
  readonly maxDrawCalls: number;
  readonly maxTriangles: number;
  readonly defaultLod: 0 | 1 | 2;
  readonly chunkRadiusMeters: number;
}

export const QUALITY_PRESETS: Record<QualityTier, QualityPreset> = {
  low: {
    tier: 'low',
    label: 'Low (ARI Dev / Light)',
    renderScale: 0.75,
    maxPixelRatio: 1.0,
    shadowMapSize: 1024,
    shadowCascades: 2,
    enableGTAO: false,
    enableSSR: false,
    enableVolumetrics: false,
    enableBokehDoF: false,
    vramBudgetMB: 384,
    maxDrawCalls: 180,
    maxTriangles: 450_000,
    defaultLod: 1,
    chunkRadiusMeters: 192,
  },
  medium: {
    tier: 'medium',
    label: 'Medium (Mid Desktop GPU)',
    renderScale: 1.0,
    maxPixelRatio: 1.0,
    shadowMapSize: 2048,
    shadowCascades: 3,
    enableGTAO: true,
    enableSSR: false,
    enableVolumetrics: false,
    enableBokehDoF: false,
    vramBudgetMB: 1024,
    maxDrawCalls: 320,
    maxTriangles: 1_600_000,
    defaultLod: 0,
    chunkRadiusMeters: 352,
  },
  ultra: {
    tier: 'ultra',
    label: 'Ultra (SOL RX 9070 AAA Reference)',
    renderScale: 1.0,
    maxPixelRatio: 1.5,
    shadowMapSize: 2048,
    shadowCascades: 4,
    enableGTAO: true,
    enableSSR: true,
    enableVolumetrics: true,
    enableBokehDoF: true,
    vramBudgetMB: 3072,
    maxDrawCalls: 500,
    maxTriangles: 4_000_000,
    defaultLod: 0,
    chunkRadiusMeters: 512,
  },
};

export function resolveQualityTier(
  requested?: string | null,
  machine?: MachineProfile
): QualityTier {
  if (requested === 'low' || requested === 'medium' || requested === 'ultra') {
    return requested;
  }
  return machine === 'sol' ? 'ultra' : 'low';
}
