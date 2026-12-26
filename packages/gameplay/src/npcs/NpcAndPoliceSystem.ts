import { findAddressById } from '@cove-vi/world-data';

export type NpcArchetype =
  | 'dorritt-resident'
  | 'pottery-green-jogger'
  | 'canopy-cafe-local'
  | 'cbd-bus-commuter'
  | 'tradie-hivis'
  | 'nsw-police-officer';

export type NpcEmotionState = 'routine' | 'chatting' | 'filming-phone' | 'calling-000' | 'fleeing' | 'hostile';
export type ContextualInteraction = 'greet' | 'chat' | 'compliment' | 'antagonize' | 'rob' | 'help';

export interface LivingNpc {
  readonly id: string;
  readonly name: string;
  readonly archetype: NpcArchetype;
  readonly homeAddressId: string;
  x: number;
  y: number;
  z: number;
  emotion: NpcEmotionState;
  witnessReportTimerSec: number;
  remembersPlayerHostility: boolean;
}

export interface WantedStatus {
  readonly stars: 0 | 1 | 2 | 3 | 4 | 5;
  readonly responseTierLabel: string;
  readonly activeUnits: readonly string[];
  readonly searchCooldownSec: number;
  readonly playerInLineOfSight: boolean;
}

const WANTED_TIERS: Record<0 | 1 | 2 | 3 | 4 | 5, { label: string; units: readonly string[] }> = {
  0: { label: 'Clear', units: [] },
  1: { label: 'Local Foot Patrol', units: ['NSW Police Constable (Lane Cove Plaza)'] },
  2: { label: 'Patrol Cruisers', units: ['General Duties Patrol Cruiser x2'] },
  3: { label: 'Highway Patrol & Roadblocks', units: ['NSW HWP Interceptor x2', 'Longueville Rd Roadblock'] },
  4: { label: 'Tactical Operations', units: ['Tactical Response Van', 'Epping Rd Spike Strip Unit'] },
  5: { label: 'Full Lower North Shore Lockdown', units: ['PolAir Searchlight Helicopter', 'HWP Interceptors x4', 'Tactical Squad'] },
};

/**
 * Living Lane Cove NPC Daily Schedules, RDR2/GTA 6 Contextual Interactions,
 * Witness 000 Reporting & 5-Star NSW Police Wanted System (ARI-06).
 */
export class NpcAndPoliceSystem {
  private readonly npcs: LivingNpc[] = [];
  private stars: 0 | 1 | 2 | 3 | 4 | 5 = 0;
  private searchCooldownSec = 0;
  private playerInLos = false;

  constructor() {
    const seeds: { id: string; name: string; archetype: NpcArchetype; addr: string }[] = [
      { id: 'npc-01', name: 'Lachlan', archetype: 'dorritt-resident', addr: 'lc-dorritt-014' },
      { id: 'npc-02', name: 'Chloe', archetype: 'pottery-green-jogger', addr: 'lc-phoenix-001' },
      { id: 'npc-03', name: 'Marcus', archetype: 'canopy-cafe-local', addr: 'lc-rosenthal-002' },
      { id: 'npc-04', name: 'Priya', archetype: 'cbd-bus-commuter', addr: 'lc-epping-interchange' },
      { id: 'npc-05', name: 'Dazza', archetype: 'tradie-hivis', addr: 'lc-longueville-080' },
      { id: 'npc-06', name: 'Constable Reid', archetype: 'nsw-police-officer', addr: 'lc-longueville-104' },
    ];

    for (const s of seeds) {
      const rec = findAddressById(s.addr);
      const pos = rec?.worldPosition ?? { x: 0, y: 80, z: 0 };
      this.npcs.push({
        id: s.id,
        name: s.name,
        archetype: s.archetype,
        homeAddressId: s.addr,
        x: pos.x,
        y: pos.y,
        z: pos.z,
        emotion: 'routine',
        witnessReportTimerSec: 0,
        remembersPlayerHostility: false,
      });
    }
  }

  public getNpcs(): readonly LivingNpc[] {
    return this.npcs;
  }

  public getWantedStatus(): WantedStatus {
    const tier = WANTED_TIERS[this.stars];
    return {
      stars: this.stars,
      responseTierLabel: tier.label,
      activeUnits: tier.units,
      searchCooldownSec: Number(this.searchCooldownSec.toFixed(1)),
      playerInLineOfSight: this.playerInLos,
    };
  }

  public interactWithNpc(
    npcId: string,
    action: ContextualInteraction
  ): { dialogue: string; alertedPolice: boolean; lootAud: number } {
    const npc = this.npcs.find((n) => n.id === npcId);
    if (!npc) return { dialogue: '', alertedPolice: false, lootAud: 0 };

    if (action === 'greet' || action === 'compliment' || action === 'chat') {
      npc.emotion = 'chatting';
      return {
        dialogue: `${npc.name}: "Morning mate! Gorgeous day down by ${npc.archetype === 'pottery-green-jogger' ? 'Pottery Green' : 'Lane Cove Village'}."`,
        alertedPolice: false,
        lootAud: 0,
      };
    }

    if (action === 'help') {
      npc.emotion = 'chatting';
      return {
        dialogue: `${npc.name}: "Legend, thanks heaps for lending a hand!"`,
        alertedPolice: false,
        lootAud: 20,
      };
    }

    if (action === 'antagonize') {
      npc.emotion = npc.archetype === 'nsw-police-officer' ? 'hostile' : 'filming-phone';
      npc.remembersPlayerHostility = true;
      if (npc.archetype === 'nsw-police-officer') {
        this.escalateWanted(1);
        return { dialogue: `${npc.name}: "Step back immediately, NSW Police!"`, alertedPolice: true, lootAud: 0 };
      }
      return { dialogue: `${npc.name}: "Oi settle down, I'm putting this straight on CoveLife!"`, alertedPolice: false, lootAud: 0 };
    }

    // 'rob'
    npc.emotion = 'calling-000';
    npc.witnessReportTimerSec = 4.5;
    npc.remembersPlayerHostility = true;
    return {
      dialogue: `${npc.name}: "Take the cash — don't hurt me! Calling 000!"`,
      alertedPolice: false, // Player has 4.5s window before 000 call completes!
      lootAud: 85,
    };
  }

  public notifyCrimeNoise(x: number, z: number, radiusM: number, severityStars: 1 | 2 | 3): number {
    let witnesses = 0;
    for (const npc of this.npcs) {
      const dist = Math.hypot(npc.x - x, npc.z - z);
      if (dist <= radiusM) {
        witnesses += 1;
        if (npc.archetype === 'nsw-police-officer') {
          this.escalateWanted(severityStars);
        } else {
          npc.emotion = dist < radiusM * 0.45 ? 'fleeing' : 'calling-000';
          npc.witnessReportTimerSec = 3.5;
        }
      }
    }
    if (witnesses > 0 && severityStars >= 2) {
      this.escalateWanted(severityStars);
    }
    return witnesses;
  }

  public escalateWanted(targetMinStars: 1 | 2 | 3 | 4 | 5): void {
    if (targetMinStars > this.stars) {
      this.stars = targetMinStars;
    }
    this.playerInLos = true;
    this.searchCooldownSec = 25 + this.stars * 12;
  }

  public setPlayerLineOfSight(inLos: boolean): void {
    this.playerInLos = inLos;
    if (inLos && this.stars > 0) {
      this.searchCooldownSec = 25 + this.stars * 12;
    }
  }

  public step(dtSeconds: number): void {
    for (const npc of this.npcs) {
      if (npc.emotion === 'calling-000' && npc.witnessReportTimerSec > 0) {
        npc.witnessReportTimerSec -= dtSeconds;
        if (npc.witnessReportTimerSec <= 0) {
          this.escalateWanted(1);
          npc.emotion = 'fleeing';
        }
      }
    }

    // Evading police (e.g. hiding in The Canopy underground carpark or Bushcare creek)
    if (this.stars > 0 && !this.playerInLos) {
      this.searchCooldownSec = Math.max(0, this.searchCooldownSec - dtSeconds);
      if (this.searchCooldownSec === 0) {
        this.stars = 0;
      }
    }
  }
}
