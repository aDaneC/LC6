import type { PlayerLifeController } from '../player/PlayerLifeController.js';

export type EverydayActivityId =
  | 'order_flat_white'
  | 'order_schooner_and_meal'
  | 'swim_50m_laps'
  | 'jog_pottery_green'
  | 'sleep_advance_time'
  | 'ebike_delivery_job'
  | 'rideshare_fare_job'
  | 'busways_driver_shift';

export interface ActivityOutcome {
  readonly success: boolean;
  readonly summary: string;
  readonly cashDeltaAud: number;
  readonly staminaDelta: number;
  readonly healthDelta: number;
  readonly propGranted?: string;
}

/**
 * Everyday Real-Life Simulator Activities & Side Jobs across Lane Cove (ARI-06).
 * "If you can walk outside and do it in real life, you can do it here."
 */
export function performEverydayActivity(
  player: PlayerLifeController,
  activity: EverydayActivityId
): ActivityOutcome {
  switch (activity) {
    case 'order_flat_white': {
      if (!player.spendCash(5.5)) {
        return { success: false, summary: 'Not enough cash ($5.50) for a Flat White.', cashDeltaAud: 0, staminaDelta: 0, healthDelta: 0 };
      }
      player.holdProp('flat-white-coffee-cup');
      player.state.stamina = Math.min(100, player.state.stamina + 25);
      return {
        success: true,
        summary: 'Ordered a Flat White at Lane Cove Plaza / Eat Street (+25 stamina).',
        cashDeltaAud: -5.5,
        staminaDelta: 25,
        healthDelta: 5,
        propGranted: 'flat-white-coffee-cup',
      };
    }
    case 'order_schooner_and_meal': {
      if (!player.spendCash(28.0)) {
        return { success: false, summary: 'Not enough cash ($28.00) at The Longy.', cashDeltaAud: 0, staminaDelta: 0, healthDelta: 0 };
      }
      player.state.health = Math.min(100, player.state.health + 40);
      return {
        success: true,
        summary: 'Enjoyed a parmy & schooner on The Longueville Hotel terrace (+40 health).',
        cashDeltaAud: -28.0,
        staminaDelta: 10,
        healthDelta: 40,
      };
    }
    case 'swim_50m_laps': {
      player.state.posture = 'swimming';
      player.state.stamina = Math.min(100, player.state.stamina + 30);
      player.state.health = Math.min(100, player.state.health + 15);
      return {
        success: true,
        summary: 'Swam laps in the 50m heated outdoor pool at Lane Cove Aquatic Centre (2 Little St).',
        cashDeltaAud: 0,
        staminaDelta: 30,
        healthDelta: 15,
      };
    }
    case 'jog_pottery_green': {
      player.state.stamina = Math.min(100, player.state.stamina + 20);
      return {
        success: true,
        summary: 'Completed a scenic morning lap around Pottery Green Oval & Bushcare Creek.',
        cashDeltaAud: 0,
        staminaDelta: 20,
        healthDelta: 10,
      };
    }
    case 'sleep_advance_time': {
      player.state.health = 100;
      player.state.stamina = 100;
      return {
        success: true,
        summary: 'Rested at 12 Dorritt Street Safehouse — full health & stamina restored (+6h).',
        cashDeltaAud: 0,
        staminaDelta: 100,
        healthDelta: 100,
      };
    }
    case 'ebike_delivery_job': {
      player.earnCash(18.5);
      return {
        success: true,
        summary: 'Delivered Eat Street order via e-bike to Dorritt Street (+$18.50).',
        cashDeltaAud: 18.5,
        staminaDelta: -10,
        healthDelta: 0,
      };
    }
    case 'rideshare_fare_job': {
      player.earnCash(34.0);
      return {
        success: true,
        summary: 'Completed Lane Cove Village -> Tambourine Bay rideshare fare (+$34.00).',
        cashDeltaAud: 34.0,
        staminaDelta: 0,
        healthDelta: 0,
      };
    }
    case 'busways_driver_shift': {
      player.earnCash(65.0);
      return {
        success: true,
        summary: 'Completed scheduled Busways Route 261 loop from Lane Cove Interchange (+$65.00).',
        cashDeltaAud: 65.0,
        staminaDelta: 0,
        healthDelta: 0,
      };
    }
  }
}
