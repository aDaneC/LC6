import type { OutfitId, PlayerLifeController } from '../player/PlayerLifeController.js';
import type { RaceAndStuntManager } from '../activities/RaceAndStuntManager.js';

export interface CoveSaveSlotV1 {
  readonly schemaVersion: 1;
  readonly savedAtIso: string;
  readonly player: {
    readonly x: number;
    readonly y: number;
    readonly z: number;
    readonly cashAud: number;
    readonly bankAud: number;
    readonly opalBalanceAud: number;
    readonly outfit: OutfitId;
    readonly heldProp: string | null;
    readonly slungHeavyWeapon: string | null;
    readonly safehouseLockerItems: readonly string[];
  };
  readonly progress: {
    readonly discoveredLandmarks: readonly string[];
    readonly completedStunts: readonly string[];
    readonly bestRaceTimes: Record<string, number>;
  };
}

export const DEFAULT_SAVE_STORAGE_KEY = 'cove-vi-lane-cove-save-v1';

export function serializeSaveSlot(
  player: PlayerLifeController,
  activities: RaceAndStuntManager
): CoveSaveSlotV1 {
  return {
    schemaVersion: 1,
    savedAtIso: new Date().toISOString(),
    player: {
      x: Number(player.state.x.toFixed(2)),
      y: Number(player.state.y.toFixed(2)),
      z: Number(player.state.z.toFixed(2)),
      cashAud: player.state.cashAud,
      bankAud: player.state.bankAud,
      opalBalanceAud: player.state.opalBalanceAud,
      outfit: player.state.outfit,
      heldProp: player.state.heldProp,
      slungHeavyWeapon: player.state.slungHeavyWeapon,
      safehouseLockerItems: [...player.state.safehouseLockerItems],
    },
    progress: {
      discoveredLandmarks: [...activities.discoveredLandmarks],
      completedStunts: [...activities.completedStunts],
      bestRaceTimes: Object.fromEntries(activities.bestRaceTimes.entries()),
    },
  };
}

export function applySaveSlot(
  save: CoveSaveSlotV1,
  player: PlayerLifeController,
  activities: RaceAndStuntManager
): void {
  if (save.schemaVersion !== 1) return;
  player.state.x = save.player.x;
  player.state.y = save.player.y;
  player.state.z = save.player.z;
  player.state.cashAud = save.player.cashAud;
  player.state.bankAud = save.player.bankAud;
  player.state.opalBalanceAud = save.player.opalBalanceAud;
  player.state.outfit = save.player.outfit;
  player.state.heldProp = save.player.heldProp;
  player.state.slungHeavyWeapon = save.player.slungHeavyWeapon;
  player.state.safehouseLockerItems = [...save.player.safehouseLockerItems];

  activities.discoveredLandmarks.clear();
  for (const id of save.progress.discoveredLandmarks) activities.discoveredLandmarks.add(id);
  activities.completedStunts.clear();
  for (const id of save.progress.completedStunts) activities.completedStunts.add(id);
  activities.bestRaceTimes.clear();
  for (const [k, v] of Object.entries(save.progress.bestRaceTimes)) {
    activities.bestRaceTimes.set(k, v);
  }
}

export function saveToLocalStorage(
  player: PlayerLifeController,
  activities: RaceAndStuntManager,
  key = DEFAULT_SAVE_STORAGE_KEY
): boolean {
  if (typeof globalThis.localStorage === 'undefined') return false;
  const payload = serializeSaveSlot(player, activities);
  globalThis.localStorage.setItem(key, JSON.stringify(payload));
  return true;
}

export function loadFromLocalStorage(
  player: PlayerLifeController,
  activities: RaceAndStuntManager,
  key = DEFAULT_SAVE_STORAGE_KEY
): boolean {
  if (typeof globalThis.localStorage === 'undefined') return false;
  const raw = globalThis.localStorage.getItem(key);
  if (!raw) return false;
  try {
    const parsed = JSON.parse(raw) as CoveSaveSlotV1;
    applySaveSlot(parsed, player, activities);
    return true;
  } catch {
    return false;
  }
}
