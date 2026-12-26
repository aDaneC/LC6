import {
  SpatialAudioDirector,
  WorldChunkStreamer,
} from '@cove-vi/engine';
import {
  PlayerLifeController,
  PublicTransportSimulator,
  SmartphoneOS,
  NpcAndPoliceSystem,
  performEverydayActivity,
} from '@cove-vi/gameplay';
import type { QualityTier } from '@cove-vi/shared';
import { findNearestAddress, formatStreetAddress } from '@cove-vi/world-data';

export interface SandboxHudHandles {
  readonly player: PlayerLifeController;
  readonly transit: PublicTransportSimulator;
  readonly phone: SmartphoneOS;
  readonly npcs: NpcAndPoliceSystem;
  readonly audio: SpatialAudioDirector;
  readonly streamer: WorldChunkStreamer;
}

/**
 * ARI-owned Diegetic Live HUD Controller (`apps/game/src/ui/`).
 * Wires real Lane Cove addresses, live TfNSW Busways departures, Smartphone CoveLife feed,
 * Opal/cash balance, radio station, and everyday interactions without touching SOL's renderer.
 */
export function mountLiveSandboxHud(
  qualityTier: QualityTier,
  qaMode: boolean
): SandboxHudHandles {
  const player = new PlayerLifeController();
  const transit = new PublicTransportSimulator();
  const phone = new SmartphoneOS();
  const npcs = new NpcAndPoliceSystem();
  const audio = new SpatialAudioDirector();
  const streamer = new WorldChunkStreamer(qualityTier, 128);

  const streamInit = streamer.update(player.state.x, player.state.z);
  const nearest = findNearestAddress(player.state.x, player.state.z);

  const addressEl = document.getElementById('hud-address');
  const landmarkEl = document.getElementById('hud-landmark');
  const statusEl = document.getElementById('hud-status');

  if (addressEl) addressEl.textContent = formatStreetAddress(nearest);
  if (landmarkEl) {
    const nextBus = transit.getDepartureBoard('stop-longy-south')[0];
    const busSummary = nextBus
      ? `Route ${nextBus.routeNumber} in ${nextBus.minutesUntilArrival}m`
      : 'TfNSW Live';
    landmarkEl.textContent = `${nearest.landmarkName ?? 'Lane Cove Village'} • ${busSummary} • Cash $${player.state.cashAud.toFixed(0)} • Opal $${player.state.opalBalanceAud.toFixed(2)}`;
  }

  // Interactive Phone / Radio / Coffee hotkeys for free-roam (kept hidden in ?qa=1 screenshots)
  if (!qaMode) {
    const phoneDrawer = document.createElement('div');
    phoneDrawer.id = 'cove-phone-drawer';
    phoneDrawer.style.cssText =
      'position:fixed;right:24px;bottom:74px;width:300px;background:rgba(12,18,26,0.88);backdrop-filter:blur(12px);border:1px solid rgba(255,255,255,0.16);border-radius:14px;padding:14px;color:#f4f7fb;font-size:12px;display:none;pointer-events:auto;box-shadow:0 12px 32px rgba(0,0,0,0.45);';
    document.body.appendChild(phoneDrawer);

    const renderPhone = () => {
      if (!phone.isOpen) {
        phoneDrawer.style.display = 'none';
        return;
      }
      phoneDrawer.style.display = 'block';
      const posts = phone
        .getSocialFeed()
        .slice(0, 2)
        .map(
          (p) =>
            `<div style="margin-top:8px;padding-top:8px;border-top:1px solid rgba(255,255,255,0.1)"><strong>${p.handle}</strong> <span style="opacity:.65">• ${p.locationTag}</span><div style="margin-top:3px;opacity:.9">${p.caption}</div></div>`
        )
        .join('');
      phoneDrawer.innerHTML = `<div style="font-weight:700;color:#f5b95b;letter-spacing:.08em;text-transform:uppercase">CoveLife OS • Smartphone (P)</div><div style="margin-top:4px;opacity:.8">Chunks: ${streamInit.activeCount} (${streamInit.estimatedVramMB} MB est.) • Radio (R): ${audio.getStation().name}</div>${posts}`;
    };

    window.addEventListener('keydown', (e) => {
      const k = e.key.toLowerCase();
      if (k === 'p') {
        phone.toggleOpen();
        renderPhone();
      } else if (k === 'r') {
        const station = audio.cycleRadioStation();
        if (statusEl) statusEl.textContent = `RADIO: ${station.name} (${station.frequencyMHz}) • Press P for CoveLife Phone`;
        renderPhone();
      } else if (k === 'e') {
        const outcome = performEverydayActivity(player, 'order_flat_white');
        if (statusEl) statusEl.textContent = outcome.summary;
      }
    });
  }

  return { player, transit, phone, npcs, audio, streamer };
}
