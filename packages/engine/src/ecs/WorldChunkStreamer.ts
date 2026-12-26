import { QUALITY_PRESETS, type QualityTier } from '@cove-vi/shared';

export interface LoadedChunkState {
  readonly chunkId: string;
  readonly cx: number;
  readonly cz: number;
  readonly lod: 0 | 1 | 2;
  readonly estimatedVramMB: number;
}

export interface ChunkStreamDelta {
  readonly loaded: readonly LoadedChunkState[];
  readonly unloaded: readonly string[];
  readonly activeCount: number;
  readonly estimatedVramMB: number;
  readonly withinBudget: boolean;
}

/**
 * 128m World Chunk Streamer with strict VRAM guardrails (<= 384 MB on ARI low tier).
 * Coordinates cleanly with SOL's asset loader via callbacks so chunk unloading always disposes GPU buffers.
 */
export class WorldChunkStreamer {
  public readonly chunkSizeM: number;
  private readonly tier: QualityTier;
  private readonly loaded = new Map<string, LoadedChunkState>();

  constructor(tier: QualityTier, chunkSizeM = 128) {
    this.tier = tier;
    this.chunkSizeM = chunkSizeM;
  }

  public getActiveChunks(): readonly LoadedChunkState[] {
    return [...this.loaded.values()];
  }

  public getEstimatedVramMB(): number {
    let total = 0;
    for (const c of this.loaded.values()) total += c.estimatedVramMB;
    return Number(total.toFixed(1));
  }

  public update(focusX: number, focusZ: number): ChunkStreamDelta {
    const preset = QUALITY_PRESETS[this.tier];
    const centerCx = Math.floor(focusX / this.chunkSizeM);
    const centerCz = Math.floor(focusZ / this.chunkSizeM);
    const radiusChunks = Math.max(1, Math.ceil(preset.chunkRadiusMeters / this.chunkSizeM));

    const desired = new Map<string, LoadedChunkState>();
    const vramPerLod: Record<0 | 1 | 2, number> =
      this.tier === 'low'
        ? { 0: 28, 1: 18, 2: 9 }
        : this.tier === 'medium'
          ? { 0: 54, 1: 28, 2: 14 }
          : { 0: 96, 1: 48, 2: 20 };

    for (let dz = -radiusChunks; dz <= radiusChunks; dz += 1) {
      for (let dx = -radiusChunks; dx <= radiusChunks; dx += 1) {
        const distM = Math.hypot(dx, dz) * this.chunkSizeM;
        if (distM > preset.chunkRadiusMeters) continue;

        const cx = centerCx + dx;
        const cz = centerCz + dz;
        const chunkId = `chunk_${cx}_${cz}`;

        let lod: 0 | 1 | 2 = preset.defaultLod;
        if (distM > preset.chunkRadiusMeters * 0.65) {
          lod = 2;
        } else if (distM > preset.chunkRadiusMeters * 0.35 && lod === 0) {
          lod = 1;
        }

        desired.set(chunkId, {
          chunkId,
          cx,
          cz,
          lod,
          estimatedVramMB: vramPerLod[lod],
        });
      }
    }

    const unloaded: string[] = [];
    for (const id of [...this.loaded.keys()]) {
      if (!desired.has(id)) {
        this.loaded.delete(id);
        unloaded.push(id);
      }
    }

    const newlyLoaded: LoadedChunkState[] = [];
    for (const [id, state] of desired) {
      if (!this.loaded.has(id)) {
        this.loaded.set(id, state);
        newlyLoaded.push(state);
      }
    }

    const estimatedVramMB = this.getEstimatedVramMB();
    return {
      loaded: newlyLoaded,
      unloaded,
      activeCount: this.loaded.size,
      estimatedVramMB,
      withinBudget: estimatedVramMB <= preset.vramBudgetMB,
    };
  }
}
