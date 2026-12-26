import { findAddressById } from '@cove-vi/world-data';

export type PlayerPosture = 'standing' | 'walking' | 'jogging' | 'swimming' | 'sitting' | 'driving' | 'riding-transit';
export type OutfitId = 'north-shore-casual' | 'tradie-hivis' | 'activewear-runner' | 'longy-evening' | 'swimmers';

export interface PlayerState {
  x: number;
  y: number;
  z: number;
  yawRad: number;
  posture: PlayerPosture;
  health: number;
  stamina: number;
  cashAud: number;
  bankAud: number;
  opalBalanceAud: number;
  outfit: OutfitId;
  heldProp: string | null;
  concealedWeapons: string[]; // Max 2 on person (GTA 6 grounded realism)
  slungHeavyWeapon: string | null; // Max 1 visible heavy weapon; rest stored in car boot / Dorritt locker
  safehouseLockerItems: string[];
  currentVehicleId: string | null;
  currentTransitServiceId: string | null;
}

/**
 * Grounded Real-Life Player State & Movement Controller (ARI-05).
 * Spawns outside 1 Dorritt Street, Lane Cove NSW 2066.
 */
export class PlayerLifeController {
  public readonly state: PlayerState;

  constructor() {
    const home = findAddressById('lc-dorritt-001');
    const spawn = home
      ? {
          x: Number((home.worldPosition.x + 11.4).toFixed(2)),
          y: home.worldPosition.y,
          z: Number((home.worldPosition.z + 2.4).toFixed(2)),
        }
      : { x: 166, y: 68, z: 200 };
    this.state = {
      x: spawn.x,
      y: spawn.y,
      z: spawn.z,
      yawRad: 0,
      posture: 'standing',
      health: 100,
      stamina: 100,
      cashAud: 245.0,
      bankAud: 4250.0,
      opalBalanceAud: 32.5,
      outfit: 'north-shore-casual',
      heldProp: null,
      concealedWeapons: ['pistol-9mm', 'cricket-bat'],
      slungHeavyWeapon: null,
      safehouseLockerItems: ['carbine-rifle', 'pump-shotgun', 'frag-grenade'],
      currentVehicleId: null,
      currentTransitServiceId: null,
    };
  }

  public moveOnFoot(forward: number, strafe: number, sprinting: boolean, dtSeconds: number): void {
    const mag = Math.hypot(forward, strafe);
    if (mag < 0.01) {
      this.state.posture = 'standing';
      this.state.stamina = Math.min(100, this.state.stamina + 14 * dtSeconds);
      return;
    }

    const canSprint = sprinting && this.state.stamina > 5;
    const speedMs = canSprint ? 5.6 : 1.75;
    this.state.posture = canSprint ? 'jogging' : 'walking';
    if (canSprint) {
      this.state.stamina = Math.max(0, this.state.stamina - 16 * dtSeconds);
    } else {
      this.state.stamina = Math.min(100, this.state.stamina + 8 * dtSeconds);
    }

    const nf = forward / mag;
    const ns = strafe / mag;
    const sin = Math.sin(this.state.yawRad);
    const cos = Math.cos(this.state.yawRad);
    this.state.x += (sin * nf + cos * ns) * speedMs * dtSeconds;
    this.state.z += (cos * nf - sin * ns) * speedMs * dtSeconds;
  }

  public holdProp(propName: string | null): void {
    this.state.heldProp = propName;
  }

  public changeOutfit(outfit: OutfitId): void {
    this.state.outfit = outfit;
  }

  public equipHeavyFromLocker(weaponId: string): boolean {
    const idx = this.state.safehouseLockerItems.indexOf(weaponId);
    if (idx === -1) return false;
    if (this.state.slungHeavyWeapon) {
      this.state.safehouseLockerItems.push(this.state.slungHeavyWeapon);
    }
    this.state.safehouseLockerItems.splice(idx, 1);
    this.state.slungHeavyWeapon = weaponId;
    return true;
  }

  public spendCash(amountAud: number): boolean {
    if (this.state.cashAud < amountAud) return false;
    this.state.cashAud = Number((this.state.cashAud - amountAud).toFixed(2));
    return true;
  }

  public earnCash(amountAud: number): void {
    this.state.cashAud = Number((this.state.cashAud + amountAud).toFixed(2));
  }

  public withdrawAtm(amountAud: number): boolean {
    if (amountAud <= 0 || this.state.bankAud < amountAud) return false;
    this.state.bankAud = Number((this.state.bankAud - amountAud).toFixed(2));
    this.state.cashAud = Number((this.state.cashAud + amountAud).toFixed(2));
    return true;
  }
}
