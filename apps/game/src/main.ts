import { CoveEngine } from '@cove-vi/engine';
import {
  resolveQualityTier,
  type CameraCheckpoint,
  type GameMetrics,
  type MachineProfile,
  type ScenePrimitiveAudit,
} from '@cove-vi/shared';
import {
  findAddressById,
  formatStreetAddress,
} from '@cove-vi/world-data';
import { mountLiveSandboxHud } from './ui/LiveSandboxHud.js';

declare global {
  interface Window {
    __GAME_READY__?: boolean;
    __GAME_METRICS__?: () => GameMetrics;
    __SCENE_AUDIT__?: () => ScenePrimitiveAudit;
  }
}

const P0_QA_CHECKPOINT: CameraCheckpoint = {
  id: 'cam_p0_dorritt_sandstone_plinth',
  label: 'Dorritt St Sandstone Marker & Kerb PBR Calibration',
  address: '12 Dorritt Street, Lane Cove NSW 2066',
  position: [2.75, 1.38, 2.95],
  target: [0, 0.52, 0],
  fov: 38,
  timeOfDay: 10.5,
  weather: 'clear',
};

async function boot(): Promise<void> {
  const params = new URLSearchParams(window.location.search);
  const qaMode = params.get('qa') === '1';
  const envMachine = (import.meta.env.VITE_MACHINE_PROFILE || 'ari') as MachineProfile;
  const machine: MachineProfile =
    params.get('machine') === 'sol' ? 'sol' : envMachine;
  const qualityTier = resolveQualityTier(
    params.get('quality') || import.meta.env.VITE_DEFAULT_QUALITY,
    machine
  );

  const dorritt = findAddressById('lc-dorritt-012');
  const addressText = dorritt
    ? formatStreetAddress(dorritt)
    : '12 Dorritt Street, Lane Cove NSW 2066';

  const viewport = document.getElementById('viewport');
  if (!viewport) throw new Error('Missing #viewport element');

  const addressEl = document.getElementById('hud-address');
  const tierEl = document.getElementById('hud-tier');
  const camEl = document.getElementById('hud-camera');
  const statusEl = document.getElementById('hud-status');

  if (addressEl) addressEl.textContent = addressText;
  if (tierEl) tierEl.textContent = `${machine.toUpperCase()} • ${qualityTier.toUpperCase()}`;

  const engine = new CoveEngine({
    container: viewport,
    qualityTier,
    qaMode,
    currentAddress: addressText,
  });

  if (qaMode) {
    engine.applyCheckpoint(P0_QA_CHECKPOINT);
    if (camEl) camEl.textContent = `CAM: QA-LOCKED (${P0_QA_CHECKPOINT.id})`;
  }

  await engine.loadCustomModel('/assets/p0_lane_cove_plinth.glb');
  mountLiveSandboxHud(qualityTier, qaMode);

  const audit = engine.auditScenePrimitives();
  if (audit.bannedPrimitivesFound > 0) {
    throw new Error(
      `Anti-primitive violation: ${audit.violations.join(', ')}`
    );
  }

  engine.renderWarmupFrames(5);
  engine.start();

  window.__GAME_METRICS__ = () => engine.getMetrics();
  window.__SCENE_AUDIT__ = () => engine.auditScenePrimitives();
  window.__GAME_READY__ = true;

  if (statusEl) {
    statusEl.textContent = `READY • PBR Meshes: ${audit.totalMeshes} • Basic Primitives: ${audit.bannedPrimitivesFound}`;
  }

  window.addEventListener('keydown', (e) => {
    if (e.key.toLowerCase() === 'c') {
      const next = engine.director.cycleMode();
      if (camEl) camEl.textContent = `CAM: ${next.toUpperCase()} (Press C)`;
    }
  });
}

boot().catch((err) => {
  console.error('[Cove VI Boot Error]', err);
  const statusEl = document.getElementById('hud-status');
  if (statusEl) statusEl.textContent = `BOOT ERROR: ${String(err)}`;
});
