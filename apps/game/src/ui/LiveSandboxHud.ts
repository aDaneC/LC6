import {
  LANE_COVE_STREET_RACES,
  LANE_COVE_WEAPON_CATALOG,
  SandboxGameController,
} from '@cove-vi/gameplay';
import type { QualityTier } from '@cove-vi/shared';

export interface SandboxHudHandles {
  readonly sandbox: SandboxGameController;
  readonly dispose: () => void;
}

/**
 * ARI-owned Interactive Diegetic HUD & Live Simulation Bridge (`apps/game/src/ui/`).
 * - In `?qa=1` mode: keeps the frame completely clean & deterministic for Playwright baselines.
 * - In interactive mode: ticks `SandboxGameController` at 60 Hz and provides live Lane Cove
 *   GPS minimap, tabbed CoveLife Smartphone (`P`), Radial Weapon Wheel (`Tab`), Radio (`R`),
 *   and quick real-life actions (`E`).
 */
export function mountLiveSandboxHud(
  qualityTier: QualityTier,
  qaMode: boolean
): SandboxHudHandles {
  const sandbox = new SandboxGameController(qualityTier);
  const snap = sandbox.getRenderSnapshot();

  const addressEl = document.getElementById('hud-address');
  const landmarkEl = document.getElementById('hud-landmark');
  const statusEl = document.getElementById('hud-status');

  const updateTopBanner = () => {
    const s = sandbox.getRenderSnapshot();
    if (addressEl) addressEl.textContent = s.currentAddress;
    if (landmarkEl) {
      const nextBus = sandbox.transit.getDepartureBoard('stop-longy-south')[0];
      const busSummary = nextBus
        ? `Route ${nextBus.routeNumber} in ${nextBus.minutesUntilArrival}m`
        : 'TfNSW Live';
      const stars = s.wanted.stars > 0 ? ` • ${'★'.repeat(s.wanted.stars)}` : '';
      landmarkEl.textContent = `${s.nearestParcel.landmarkName ?? 'Lane Cove Village'} • ${busSummary} • Cash $${s.player.cashAud.toFixed(0)} • Opal $${s.player.opalBalanceAud.toFixed(2)}${stars}`;
    }
  };

  updateTopBanner();

  if (qaMode) {
    return { sandbox, dispose: () => {} };
  }

  // Interactive Mode: Live Smartphone OS Drawer (P) + Weapon Wheel (Tab) + Minimap Radar
  const phoneDrawer = document.createElement('div');
  phoneDrawer.id = 'cove-phone-drawer';
  phoneDrawer.style.cssText =
    'position:fixed;right:24px;bottom:74px;width:330px;background:rgba(12,18,26,0.92);backdrop-filter:blur(14px);border:1px solid rgba(255,255,255,0.16);border-radius:16px;padding:14px;color:#f4f7fb;font-size:12px;display:none;pointer-events:auto;box-shadow:0 16px 40px rgba(0,0,0,0.5);z-index:20;';
  document.body.appendChild(phoneDrawer);

  const minimap = document.createElement('div');
  minimap.id = 'cove-minimap';
  minimap.style.cssText =
    'position:fixed;left:24px;bottom:74px;width:170px;height:124px;background:rgba(12,18,26,0.78);backdrop-filter:blur(10px);border:1px solid rgba(255,255,255,0.16);border-radius:12px;padding:8px;color:#dce7f5;font-size:10px;pointer-events:none;z-index:15;';
  document.body.appendChild(minimap);

  let weaponWheelVisible = false;
  const weaponWheel = document.createElement('div');
  weaponWheel.id = 'cove-weapon-wheel';
  weaponWheel.style.cssText =
    'position:fixed;left:50%;top:50%;transform:translate(-50%,-50%);width:320px;background:rgba(12,18,26,0.92);backdrop-filter:blur(14px);border:1px solid rgba(245,185,91,0.45);border-radius:16px;padding:14px;color:#f4f7fb;font-size:12px;display:none;pointer-events:auto;z-index:25;';
  document.body.appendChild(weaponWheel);

  const renderMinimap = () => {
    const s = sandbox.getRenderSnapshot();
    const px = s.player.x;
    const pz = s.player.z;
    const mapDot = (wx: number, wz: number, color: string, r = 3) => {
      const mx = Math.max(6, Math.min(148, 77 + (wx - px) * 0.22));
      const my = Math.max(6, Math.min(92, 49 + (wz - pz) * 0.22));
      return `<circle cx="${mx.toFixed(1)}" cy="${my.toFixed(1)}" r="${r}" fill="${color}"/>`;
    };
    const busDots = s.transitServices
      .filter((b) => b.mode === 'bus')
      .map((b) => mapDot(b.x, b.z, '#4dc3ff', 3.5))
      .join('');
    const npcDots = s.npcs.map((n) => mapDot(n.x, n.z, '#9de3b0', 2)).join('');
    const wp = sandbox.phone.activeWaypoint;
    const wpDot = wp ? mapDot(wp.destination[0], wp.destination[2], '#f5b95b', 4) : '';
    minimap.innerHTML = `<div style="display:flex;justify-content:space-between;margin-bottom:4px;opacity:.8"><span>LANE COVE RADAR</span><span>${s.chunks.activeCount} chunks</span></div><svg width="154" height="96" viewBox="0 0 154 96" style="background:rgba(255,255,255,0.05);border-radius:8px">${npcDots}${busDots}${wpDot}<circle cx="77" cy="49" r="4" fill="#ffffff" stroke="#f5b95b" stroke-width="1.5"/></svg>`;
  };

  const renderWeaponWheel = () => {
    weaponWheel.style.display = weaponWheelVisible ? 'block' : 'none';
    if (!weaponWheelVisible) return;
    const active = sandbox.weapons.getActiveWeapon().id;
    const items = LANE_COVE_WEAPON_CATALOG.map(
      (w) =>
        `<button data-wpn="${w.id}" style="display:block;width:100%;text-align:left;margin-top:4px;padding:6px 8px;border-radius:8px;border:1px solid ${w.id === active ? '#f5b95b' : 'rgba(255,255,255,0.12)'};background:${w.id === active ? 'rgba(245,185,91,0.2)' : 'rgba(255,255,255,0.05)'};color:#fff;cursor:pointer">${w.name} <span style="opacity:.6">(${w.slot})</span></button>`
    ).join('');
    weaponWheel.innerHTML = `<div style="font-weight:700;color:#f5b95b;margin-bottom:6px">WEAPON WHEEL (Tab)</div>${items}`;
    weaponWheel.querySelectorAll('button[data-wpn]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const id = btn.getAttribute('data-wpn');
        if (id) sandbox.weapons.selectWeapon(id);
        weaponWheelVisible = false;
        renderWeaponWheel();
        if (statusEl) statusEl.textContent = `EQUIPPED: ${sandbox.weapons.getActiveWeapon().name}`;
      });
    });
  };

  const renderPhone = () => {
    if (!sandbox.phone.isOpen) {
      phoneDrawer.style.display = 'none';
      return;
    }
    phoneDrawer.style.display = 'block';
    const posts = sandbox.phone
      .getSocialFeed()
      .slice(0, 2)
      .map(
        (p) =>
          `<div style="margin-top:6px;padding-top:6px;border-top:1px solid rgba(255,255,255,0.1)"><strong>${p.handle}</strong> <span style="opacity:.6">• ${p.locationTag}</span><div style="margin-top:2px;opacity:.9">${p.caption}</div></div>`
      )
      .join('');
    const raceButtons = LANE_COVE_STREET_RACES.map(
      (r) => `<button data-race="${r.id}" style="margin-top:4px;margin-right:4px;padding:4px 7px;border-radius:6px;border:1px solid rgba(255,255,255,0.18);background:rgba(245,185,91,0.16);color:#fff;cursor:pointer;font-size:11px">${r.name}</button>`
    ).join('');

    phoneDrawer.innerHTML = `
      <div style="font-weight:700;color:#f5b95b;letter-spacing:.08em;text-transform:uppercase">CoveLife OS • Smartphone (P)</div>
      <div style="margin-top:4px;opacity:.8">Radio (R): ${sandbox.audio.getStation().name} • Discovered: ${sandbox.activities.discoveredLandmarks.size} landmarks</div>
      <div style="margin-top:8px;display:flex;gap:6px">
        <input id="cove-gps-input" placeholder="GPS Address (e.g. 18 Dorritt St, The Longy)" style="flex:1;padding:5px 8px;border-radius:6px;border:1px solid rgba(255,255,255,0.2);background:rgba(0,0,0,0.4);color:#fff;font-size:11px"/>
        <button id="cove-gps-go" style="padding:5px 8px;border-radius:6px;border:none;background:#f5b95b;color:#111;font-weight:700;cursor:pointer;font-size:11px">GPS</button>
      </div>
      <div style="margin-top:6px;opacity:.85">${sandbox.phone.activeWaypoint ? `Waypoint: ${sandbox.phone.activeWaypoint.formattedAddress}` : 'No GPS waypoint set'}</div>
      <div style="margin-top:8px">${raceButtons}</div>
      <div style="margin-top:8px;display:flex;gap:6px">
        <button id="cove-act-coffee" style="flex:1;padding:5px;border-radius:6px;border:1px solid rgba(255,255,255,0.18);background:rgba(255,255,255,0.08);color:#fff;cursor:pointer;font-size:11px">Flat White ($5.50)</button>
        <button id="cove-act-save" style="flex:1;padding:5px;border-radius:6px;border:1px solid rgba(139,226,176,0.4);background:rgba(139,226,176,0.15);color:#fff;cursor:pointer;font-size:11px">Save Progress</button>
      </div>
      ${posts}
    `;

    phoneDrawer.querySelector('#cove-gps-go')?.addEventListener('click', () => {
      const input = phoneDrawer.querySelector('#cove-gps-input') as HTMLInputElement | null;
      const wp = sandbox.phone.searchAndSetGps(input?.value || 'The Longy');
      if (statusEl && wp) statusEl.textContent = `GPS ROUTING -> ${wp.formattedAddress}`;
      renderPhone();
      renderMinimap();
    });
    phoneDrawer.querySelector('#cove-act-coffee')?.addEventListener('click', () => {
      const out = sandbox.runActivity('order_flat_white');
      if (statusEl) statusEl.textContent = out.summary;
      updateTopBanner();
    });
    phoneDrawer.querySelector('#cove-act-save')?.addEventListener('click', () => {
      sandbox.saveProgress();
      if (statusEl) statusEl.textContent = 'Progress saved to localStorage (Lane Cove Slot 1).';
    });
    phoneDrawer.querySelectorAll('button[data-race]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const rid = btn.getAttribute('data-race');
        if (rid) sandbox.activities.startRace(rid);
        if (statusEl) statusEl.textContent = `STREET RACE ACTIVE: ${rid}`;
      });
    });
  };

  const onKeyDown = (e: KeyboardEvent) => {
    const k = e.key.toLowerCase();
    if (k === 'p') {
      sandbox.phone.toggleOpen();
      renderPhone();
    } else if (k === 'tab') {
      e.preventDefault();
      weaponWheelVisible = !weaponWheelVisible;
      renderWeaponWheel();
    } else if (k === 'r') {
      const st = sandbox.audio.cycleRadioStation();
      if (statusEl) statusEl.textContent = `RADIO: ${st.name} (${st.frequencyMHz})`;
      renderPhone();
    } else if (k === 'e') {
      const out = sandbox.runActivity('order_flat_white');
      if (statusEl) statusEl.textContent = out.summary;
      updateTopBanner();
    }
  };
  window.addEventListener('keydown', onKeyDown);

  let lastTs = performance.now();
  const intervalId = window.setInterval(() => {
    const now = performance.now();
    sandbox.step((now - lastTs) / 1000);
    lastTs = now;
    updateTopBanner();
    renderMinimap();
  }, 250);

  renderMinimap();

  return {
    sandbox,
    dispose: () => {
      window.clearInterval(intervalId);
      window.removeEventListener('keydown', onKeyDown);
      phoneDrawer.remove();
      minimap.remove();
      weaponWheel.remove();
    },
  };
}
