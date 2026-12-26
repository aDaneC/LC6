import { describe, expect, it } from 'vitest';
import {
  QUALITY_PRESETS,
  resolveQualityTier,
  wgs84ToLocalENU,
} from '../../packages/shared/src/index.js';
import {
  LANE_COVE_ANCHOR_ADDRESSES,
  LANE_COVE_TRANSIT_ROUTES,
  findAddressById,
  formatStreetAddress,
  getAddressWorldPosition,
} from '../../packages/world-data/src/index.js';

describe('Dual-Machine Quality Profiles (ARI Low vs SOL Ultra/Medium)', () => {
  it('defaults ARI COMPUTER to low and SOL COMPUTER to ultra', () => {
    expect(resolveQualityTier(undefined, 'ari')).toBe('low');
    expect(resolveQualityTier(undefined, 'sol')).toBe('ultra');
    expect(resolveQualityTier('medium', 'sol')).toBe('medium');
  });

  it('keeps ARI low tier VRAM budget within 8GB unified memory limits', () => {
    expect(QUALITY_PRESETS.low.vramBudgetMB).toBeLessThanOrEqual(384);
    expect(QUALITY_PRESETS.ultra.vramBudgetMB).toBeGreaterThanOrEqual(2048);
  });
});

describe('Lane Cove NSW Geospatial & Dorritt Street Registry', () => {
  it('maps Dorritt Street 12 into realistic local meters relative to Lane Cove Village', () => {
    const dorritt = findAddressById('lc-dorritt-012');
    expect(dorritt).toBeDefined();
    expect(formatStreetAddress(dorritt!)).toBe(
      '12 Dorritt Street, Lane Cove NSW 2066'
    );
    const pos = getAddressWorldPosition(dorritt!);
    // Roughly 150-260m east/south of Village origin
    expect(Math.hypot(pos.x, pos.z)).toBeGreaterThan(100);
    expect(Math.hypot(pos.x, pos.z)).toBeLessThan(400);
    expect(pos.y).toBeGreaterThan(55);
    expect(pos.y).toBeLessThan(75);
  });

  it('includes iconic Lane Cove landmarks and real Busways/Ferry routes', () => {
    const ids = LANE_COVE_ANCHOR_ADDRESSES.map((a) => a.id);
    expect(ids).toContain('lc-dorritt-012');
    expect(ids).toContain('lc-phoenix-001');
    expect(ids).toContain('lc-longueville-080');
    expect(ids).toContain('lc-rosenthal-002');
    expect(LANE_COVE_TRANSIT_ROUTES.map((r) => r.routeNumber)).toContain('261');
    expect(LANE_COVE_TRANSIT_ROUTES.map((r) => r.routeNumber)).toContain('F8');
  });

  it('projects Lane Cove origin to (0, 0, 0)', () => {
    expect(wgs84ToLocalENU(-33.8148, 151.1686, 0)).toEqual({ x: 0, y: 0, z: 0 });
  });
});
