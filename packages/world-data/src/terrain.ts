import terrainJson from '../data/terrain-grid.json' with { type: 'json' };
import type { Vec3Tuple } from '@cove-vi/shared';

export interface TerrainGridData {
  readonly source: string;
  readonly minX: number;
  readonly maxX: number;
  readonly minZ: number;
  readonly maxZ: number;
  readonly cellSizeM: number;
  readonly cols: number;
  readonly rows: number;
  readonly heights: readonly number[];
}

export const LANE_COVE_TERRAIN: TerrainGridData = terrainJson as TerrainGridData;

export function sampleTerrainElevation(x: number, z: number): number {
  const { minX, minZ, cellSizeM, cols, rows, heights } = LANE_COVE_TERRAIN;
  const fx = Math.max(0, Math.min(cols - 1.0001, (x - minX) / cellSizeM));
  const fz = Math.max(0, Math.min(rows - 1.0001, (z - minZ) / cellSizeM));
  const c0 = Math.floor(fx);
  const r0 = Math.floor(fz);
  const c1 = Math.min(cols - 1, c0 + 1);
  const r1 = Math.min(rows - 1, r0 + 1);
  const tx = fx - c0;
  const tz = fz - r0;

  const h00 = heights[r0 * cols + c0] ?? 75;
  const h10 = heights[r0 * cols + c1] ?? 75;
  const h01 = heights[r1 * cols + c0] ?? 75;
  const h11 = heights[r1 * cols + c1] ?? 75;

  const top = h00 + (h10 - h00) * tx;
  const bot = h01 + (h11 - h01) * tx;
  return Number((top + (bot - top) * tz).toFixed(3));
}

export function sampleTerrainNormal(x: number, z: number, step = 1.0): Vec3Tuple {
  const hL = sampleTerrainElevation(x - step, z);
  const hR = sampleTerrainElevation(x + step, z);
  const hD = sampleTerrainElevation(x, z - step);
  const hU = sampleTerrainElevation(x, z + step);
  const nx = hL - hR;
  const ny = 2 * step;
  const nz = hD - hU;
  const len = Math.hypot(nx, ny, nz) || 1;
  return {
    x: Number((nx / len).toFixed(4)),
    y: Number((ny / len).toFixed(4)),
    z: Number((nz / len).toFixed(4)),
  };
}

export function worldToChunkId(x: number, z: number, chunkSizeM = 128): string {
  const cx = Math.floor(x / chunkSizeM);
  const cz = Math.floor(z / chunkSizeM);
  return `chunk_${cx}_${cz}`;
}
