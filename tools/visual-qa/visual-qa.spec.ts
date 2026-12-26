import fs from 'node:fs';
import path from 'node:path';
import { expect, test, type Page } from '@playwright/test';

const machine = process.env.COVE_MACHINE || 'ari';
const quality = process.env.COVE_QUALITY || 'low';
const outDir = path.resolve(import.meta.dirname, 'output');
fs.mkdirSync(outDir, { recursive: true });

interface VisualQaCase {
  readonly label: string;
  readonly query: string;
  readonly fileSlug: string;
  readonly minMeshes: number;
  readonly expectAddress?: string;
}

const CASES: readonly VisualQaCase[] = [
  {
    label: 'P0 — Dorritt St PBR Sandstone Plinth',
    query: `/?qa=1&machine=${machine}&quality=${quality}`,
    fileSlug: `p0_${machine}_${quality}_dorritt_plinth`,
    minMeshes: 1,
    expectAddress: '1 Dorritt Street, Lane Cove NSW 2066',
  },
  {
    label: 'P1 — Master 2K PBR Material Calibration Strip',
    query: `/?qa=1&machine=${machine}&quality=${quality}&cam=cam_p1_material_calibration`,
    fileSlug: `p1_${machine}_${quality}_material_calibration`,
    minMeshes: 11,
  },
  {
    label: 'P2 — Sydney Golden Hour & TSL Sandstone/Sky',
    query: `/?qa=1&machine=${machine}&quality=${quality}&cam=cam_p0_dorritt_sandstone_plinth&tod=17.35&weather=clear`,
    fileSlug: `p2_${machine}_${quality}_dorritt_golden_hour`,
    minMeshes: 1,
  },
  {
    label: 'P2 — Southerly Buster Dusk Rain & TSL Wet Asphalt',
    query: `/?qa=1&machine=${machine}&quality=${quality}&cam=cam_p0_dorritt_sandstone_plinth&tod=19.75&weather=rain`,
    fileSlug: `p2_${machine}_${quality}_dorritt_dusk_rain`,
    minMeshes: 1,
  },
  {
    label: 'P2 — Cinematic 95mm Telephoto Bokeh DoF (Auto-Director Rig)',
    query: `/?qa=1&machine=${machine}&quality=${quality}&cam=cam_p0_dorritt_sandstone_plinth&tod=17.35&weather=clear&rig=telephoto-bokeh&dof=1`,
    fileSlug: `p2_${machine}_${quality}_telephoto_bokeh_dof`,
    minMeshes: 1,
  },
  {
    label: 'P3 — 1 Dorritt Street Enterable Safehouse (cam_00_dorritt_morning)',
    query: `/?qa=1&machine=${machine}&quality=${quality}&cam=cam_00_dorritt_morning`,
    fileSlug: `p3_${machine}_${quality}_dorritt_01_safehouse`,
    minMeshes: 30,
  },
  {
    label: 'P3 — Pottery Green Oval & Bushcare Creek (cam_00b_pottery_creek)',
    query: `/?qa=1&machine=${machine}&quality=${quality}&cam=cam_00b_pottery_creek`,
    fileSlug: `p3_${machine}_${quality}_pottery_green_creek`,
    minMeshes: 30,
  },
  {
    label: 'P3 — The Canopy Village Green Golden Hour (cam_02_canopy_golden)',
    query: `/?qa=1&machine=${machine}&quality=${quality}&cam=cam_02_canopy_golden`,
    fileSlug: `p3_${machine}_${quality}_the_canopy_golden`,
    minMeshes: 30,
  },
  {
    label: 'P3 — The Longy Heritage Pub Dusk Rain (cam_03_longy_dusk_rain)',
    query: `/?qa=1&machine=${machine}&quality=${quality}&cam=cam_03_longy_dusk_rain`,
    fileSlug: `p3_${machine}_${quality}_longy_dusk_rain`,
    minMeshes: 30,
  },
  {
    label: 'P3 — Lane Cove Aquatic Centre 50m Pool (cam_06_aquatic_little_st)',
    query: `/?qa=1&machine=${machine}&quality=${quality}&cam=cam_06_aquatic_little_st`,
    fileSlug: `p3_${machine}_${quality}_aquatic_centre`,
    minMeshes: 20,
  },
  {
    label: 'P4 — Hero Vehicle Studio Lineup Wet Night (cam_07_vehicle_studio)',
    query: `/?qa=1&machine=${machine}&quality=${quality}&cam=cam_07_vehicle_studio`,
    fileSlug: `p4_${machine}_${quality}_vehicle_studio`,
    minMeshes: 40,
  },
  {
    label: 'P7 — Live Open-World Lane Cove at 1 Dorritt St (cam_live_open_world_dorritt)',
    query: `/?qa=1&machine=${machine}&quality=${quality}&cam=cam_live_open_world_dorritt`,
    fileSlug: `p7_${machine}_${quality}_live_open_world_dorritt`,
    minMeshes: 80,
    expectAddress: '1 Dorritt Street, Lane Cove NSW 2066',
  },
];

async function runVisualQaCase(page: Page, spec: VisualQaCase): Promise<void> {
  const consoleErrors: string[] = [];
  page.on('console', (msg) => {
    if (msg.type() === 'error') consoleErrors.push(msg.text());
  });
  page.on('pageerror', (err) => consoleErrors.push(err.message));

  await page.goto(spec.query);
  await page.waitForFunction(
    () => (window as unknown as { __GAME_READY__?: boolean }).__GAME_READY__ === true,
    { timeout: 25_000 }
  );

  const audit = await page.evaluate(() =>
    (
      window as unknown as {
        __SCENE_AUDIT__: () => {
          totalMeshes: number;
          bannedPrimitivesFound: number;
          violations: string[];
        };
      }
    ).__SCENE_AUDIT__()
  );
  const metrics = await page.evaluate(() =>
    (window as unknown as { __GAME_METRICS__: () => Record<string, unknown> }).__GAME_METRICS__()
  );

  expect(consoleErrors, `Console errors: ${consoleErrors.join('; ')}`).toEqual([]);
  expect(audit.totalMeshes).toBeGreaterThanOrEqual(spec.minMeshes);
  expect(
    audit.bannedPrimitivesFound,
    `Primitive violations: ${audit.violations.join('; ')}`
  ).toBe(0);
  expect(metrics.qualityTier).toBe(quality);
  if (spec.expectAddress) {
    expect(metrics.currentAddress).toBe(spec.expectAddress);
  }

  const shotPath = path.join(outDir, `${spec.fileSlug}.png`);
  await page.screenshot({ path: shotPath, fullPage: false });

  const reportPath = path.join(outDir, `${spec.fileSlug}_metrics.json`);
  fs.writeFileSync(
    reportPath,
    JSON.stringify({ machine, quality, audit, metrics, screenshot: shotPath }, null, 2)
  );

  console.log(`[Visual QA] Captured ${shotPath}`);
  console.log(`[Visual QA] Metrics:`, JSON.stringify(metrics));
}

for (const spec of CASES) {
  test(`[${machine.toUpperCase()} / ${quality.toUpperCase()}] ${spec.label}`, async ({ page }) => {
    await runVisualQaCase(page, spec);
  });
}
