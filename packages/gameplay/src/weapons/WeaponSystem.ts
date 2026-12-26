import type { CovePhysicsWorld, RaycastHit } from '@cove-vi/engine';

export type WeaponSlot = 'concealed' | 'heavy-boot' | 'melee' | 'throwable';

export interface WeaponSpec {
  readonly id: string;
  readonly name: string;
  readonly slot: WeaponSlot;
  readonly assetId: string;
  readonly damage: number;
  readonly rangeM: number;
  readonly fireRateRpm: number;
  readonly magazineSize: number;
  readonly recoilKickDeg: number;
  readonly noiseRadiusM: number;
}

export const LANE_COVE_WEAPON_CATALOG: readonly WeaponSpec[] = [
  { id: 'pistol-9mm', name: '9mm Tactical Sidearm', slot: 'concealed', assetId: 'wpn_pistol_9mm', damage: 28, rangeM: 65, fireRateRpm: 360, magazineSize: 15, recoilKickDeg: 1.4, noiseRadiusM: 55 },
  { id: 'smg-compact', name: 'Compact Submachine Gun', slot: 'concealed', assetId: 'wpn_smg_compact', damage: 22, rangeM: 80, fireRateRpm: 780, magazineSize: 30, recoilKickDeg: 1.1, noiseRadiusM: 70 },
  { id: 'carbine-rifle', name: 'Tactical Carbine Rifle', slot: 'heavy-boot', assetId: 'wpn_carbine_rifle', damage: 38, rangeM: 180, fireRateRpm: 650, magazineSize: 30, recoilKickDeg: 1.8, noiseRadiusM: 110 },
  { id: 'pump-shotgun', name: '12-Gauge Pump Shotgun', slot: 'heavy-boot', assetId: 'wpn_pump_shotgun', damage: 84, rangeM: 32, fireRateRpm: 75, magazineSize: 8, recoilKickDeg: 4.2, noiseRadiusM: 120 },
  { id: 'sniper-rifle', name: 'Precision Marksman Rifle', slot: 'heavy-boot', assetId: 'wpn_sniper_rifle', damage: 115, rangeM: 420, fireRateRpm: 42, magazineSize: 5, recoilKickDeg: 4.8, noiseRadiusM: 160 },
  { id: 'cricket-bat', name: 'Willow Cricket Bat', slot: 'melee', assetId: 'wpn_cricket_bat', damage: 32, rangeM: 2.2, fireRateRpm: 90, magazineSize: 0, recoilKickDeg: 0.4, noiseRadiusM: 6 },
  { id: 'crowbar', name: 'Forged Steel Crowbar', slot: 'melee', assetId: 'wpn_crowbar', damage: 35, rangeM: 2.0, fireRateRpm: 95, magazineSize: 0, recoilKickDeg: 0.4, noiseRadiusM: 7 },
  { id: 'frag-grenade', name: 'Fragmentation Grenade', slot: 'throwable', assetId: 'wpn_frag_grenade', damage: 160, rangeM: 38, fireRateRpm: 30, magazineSize: 1, recoilKickDeg: 0.2, noiseRadiusM: 180 },
  { id: 'smoke-canister', name: 'Tactical Smoke Canister', slot: 'throwable', assetId: 'wpn_smoke_canister', damage: 0, rangeM: 40, fireRateRpm: 30, magazineSize: 1, recoilKickDeg: 0.2, noiseRadiusM: 25 },
];

export interface FireShotResult {
  readonly fired: boolean;
  readonly weaponId: string;
  readonly ammoRemaining: number;
  readonly noiseRadiusM: number;
  readonly hit: RaycastHit | null;
  readonly impactVfx: 'sandstone-chips' | 'asphalt-sparks' | 'metal-ricochet' | 'foliage-leaves' | 'none';
}

export class WeaponCombatSystem {
  public weaponWheelOpen = false;
  public activeWeaponId = 'pistol-9mm';
  private readonly ammo = new Map<string, number>();

  constructor() {
    for (const w of LANE_COVE_WEAPON_CATALOG) {
      this.ammo.set(w.id, w.magazineSize * 3);
    }
  }

  public getActiveWeapon(): WeaponSpec {
    return (
      LANE_COVE_WEAPON_CATALOG.find((w) => w.id === this.activeWeaponId) ??
      LANE_COVE_WEAPON_CATALOG[0]!
    );
  }

  public selectWeapon(weaponId: string): boolean {
    if (!LANE_COVE_WEAPON_CATALOG.some((w) => w.id === weaponId)) return false;
    this.activeWeaponId = weaponId;
    return true;
  }

  public fireShot(
    physics: CovePhysicsWorld,
    origin: readonly [number, number, number],
    direction: readonly [number, number, number]
  ): FireShotResult {
    const spec = this.getActiveWeapon();
    const currentAmmo = this.ammo.get(spec.id) ?? 0;

    if (spec.magazineSize > 0 && currentAmmo <= 0) {
      return {
        fired: false,
        weaponId: spec.id,
        ammoRemaining: 0,
        noiseRadiusM: 0,
        hit: null,
        impactVfx: 'none',
      };
    }

    const nextAmmo = spec.magazineSize > 0 ? currentAmmo - 1 : currentAmmo;
    this.ammo.set(spec.id, nextAmmo);

    const hit = physics.raycast(origin, direction, spec.rangeM);
    const impactVfx = !hit
      ? 'none'
      : hit.surfaceMaterial === 'sandstone'
        ? 'sandstone-chips'
        : hit.surfaceMaterial === 'asphalt'
          ? 'asphalt-sparks'
          : hit.surfaceMaterial === 'metal'
            ? 'metal-ricochet'
            : 'foliage-leaves';

    return {
      fired: true,
      weaponId: spec.id,
      ammoRemaining: nextAmmo,
      noiseRadiusM: spec.noiseRadiusM,
      hit,
      impactVfx,
    };
  }
}
