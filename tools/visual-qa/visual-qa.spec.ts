import fs from 'node:fs';
import path from 'node:path';
import { expect, test } from '@playwright/test';

const machine = process.env.COVE_MACHINE || 'ari';
const quality = process.env.COVE_QUALITY || 'low';
const outDir = path.resolve(import.meta.dirname, 'output');
fs.mkdirSync(outDir, { recursive: true });

test(`P0 Visual QA [${machine.toUpperCase()} / ${quality.toUpperCase()}] — Dorritt St PBR Sandstone Plinth`, async ({
  page,
}) => {
  const consoleErrors: string[] = [];
  page.on('console', (msg) => {
    if (msg.type() === 'error') consoleErrors.push(msg.text());
  });
  page.on('pageerror', (err) => consoleErrors.push(err.message));

  await page.goto(`/?qa=1&machine=${machine}&quality=${quality}`);
  await page.waitForFunction(() => (window as unknown as { __GAME_READY__?: boolean }).__GAME_READY__ === true, {
    timeout: 25_000,
  });

  const audit = await page.evaluate(() =>
    (window as unknown as { __SCENE_AUDIT__: () => { totalMeshes: number; bannedPrimitivesFound: number; violations: string[] } }).__SCENE_AUDIT__()
  );
  const metrics = await page.evaluate(() =>
    (window as unknown as { __GAME_METRICS__: () => Record<string, unknown> }).__GAME_METRICS__()
  );

  expect(consoleErrors, `Console errors: ${consoleErrors.join('; ')}`).toEqual([]);
  expect(audit.totalMeshes).toBeGreaterThan(0);
  expect(audit.bannedPrimitivesFound, `Primitive violations: ${audit.violations.join('; ')}`).toBe(0);
  expect(metrics.currentAddress).toBe('12 Dorritt Street, Lane Cove NSW 2066');
  expect(metrics.qualityTier).toBe(quality);

  const shotPath = path.join(outDir, `p0_${machine}_${quality}_dorritt_plinth.png`);
  await page.screenshot({ path: shotPath, fullPage: false });

  const reportPath = path.join(outDir, `p0_${machine}_${quality}_metrics.json`);
  fs.writeFileSync(
    reportPath,
    JSON.stringify({ machine, quality, audit, metrics, screenshot: shotPath }, null, 2)
  );

  console.log(`[Visual QA] Captured ${shotPath}`);
  console.log(`[Visual QA] Metrics:`, JSON.stringify(metrics));
});

test(`P1 Visual QA [${machine.toUpperCase()} / ${quality.toUpperCase()}] — Master 2K PBR Material Calibration Strip`, async ({
  page,
}) => {
  const consoleErrors: string[] = [];
  page.on('console', (msg) => {
    if (msg.type() === 'error') consoleErrors.push(msg.text());
  });
  page.on('pageerror', (err) => consoleErrors.push(err.message));

  await page.goto(`/?qa=1&machine=${machine}&quality=${quality}&cam=cam_p1_material_calibration`);
  await page.waitForFunction(() => (window as unknown as { __GAME_READY__?: boolean }).__GAME_READY__ === true, {
    timeout: 25_000,
  });

  const audit = await page.evaluate(() =>
    (window as unknown as { __SCENE_AUDIT__: () => { totalMeshes: number; bannedPrimitivesFound: number; violations: string[] } }).__SCENE_AUDIT__()
  );
  const metrics = await page.evaluate(() =>
    (window as unknown as { __GAME_METRICS__: () => Record<string, unknown> }).__GAME_METRICS__()
  );

  expect(consoleErrors, `Console errors: ${consoleErrors.join('; ')}`).toEqual([]);
  expect(audit.totalMeshes).toBeGreaterThanOrEqual(11);
  expect(audit.bannedPrimitivesFound, `Primitive violations: ${audit.violations.join('; ')}`).toBe(0);
  expect(metrics.qualityTier).toBe(quality);

  const shotPath = path.join(outDir, `p1_${machine}_${quality}_material_calibration.png`);
  await page.screenshot({ path: shotPath, fullPage: false });

  const reportPath = path.join(outDir, `p1_${machine}_${quality}_material_calibration_metrics.json`);
  fs.writeFileSync(
    reportPath,
    JSON.stringify({ machine, quality, audit, metrics, screenshot: shotPath }, null, 2)
  );

  console.log(`[Visual QA] Captured ${shotPath}`);
  console.log(`[Visual QA] Metrics:`, JSON.stringify(metrics));
});
