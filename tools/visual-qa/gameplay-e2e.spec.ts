import { expect, test } from '@playwright/test';

const machine = process.env.COVE_MACHINE || 'ari';
const quality = process.env.COVE_QUALITY || 'low';

interface SandboxSnap {
  currentAddress: string;
  player: {
    x: number;
    z: number;
    cashAud: number;
    currentVehicleId: string | null;
    activeWeaponId: string;
  };
}

test(`Interactive Gameplay E2E [${machine.toUpperCase()} / ${quality.toUpperCase()}] — Dorritt St Walk, Drive Ute, Smartphone GPS, Coffee, Weapon Wheel & Save`, async ({
  page,
}) => {
  const consoleErrors: string[] = [];
  page.on('console', (msg) => {
    if (msg.type() === 'error') consoleErrors.push(msg.text());
  });
  page.on('pageerror', (err) => consoleErrors.push(err.message));

  // Boot interactive free-roam (not ?qa=1)
  await page.goto(`/?machine=${machine}&quality=${quality}`);
  await page.waitForFunction(
    () => (window as unknown as { __GAME_READY__?: boolean }).__GAME_READY__ === true,
    { timeout: 25_000 }
  );

  // Verify real OSM Radar minimap mounted
  await expect(page.locator('#cove-minimap')).toBeVisible();
  await expect(page.locator('#cove-minimap svg path').first()).toBeVisible();

  const getSnap = () =>
    page.evaluate(() =>
      (window as unknown as { __SANDBOX_STATE__: () => SandboxSnap }).__SANDBOX_STATE__()
    );

  const beforeWalk = await getSnap();
  expect(beforeWalk.currentAddress).toBe('1 Dorritt Street, Lane Cove NSW 2066');

  // 1. Hold W across real animation frames to walk down Dorritt Street
  await page.keyboard.down('w');
  await page.evaluate(
    () =>
      new Promise<void>((resolve) => {
        let frames = 0;
        const step = () => {
          frames += 1;
          if (frames >= 12) resolve();
          else requestAnimationFrame(step);
        };
        requestAnimationFrame(step);
      })
  );
  await page.keyboard.up('w');
  const afterWalk = await getSnap();
  expect(
    Math.hypot(afterWalk.player.x - beforeWalk.player.x, afterWalk.player.z - beforeWalk.player.z)
  ).toBeGreaterThan(0.2);

  // 2. Press F to enter the player-owned Tradie 4x4 Ute at 1 Dorritt St kerb, drive, then exit
  await page.keyboard.press('f');
  const inCar = await getSnap();
  expect(inCar.player.currentVehicleId).toBe('veh-player-dorritt-ute');
  await page.keyboard.down('w');
  await page.evaluate(
    () =>
      new Promise<void>((resolve) => {
        let frames = 0;
        const step = () => {
          frames += 1;
          if (frames >= 12) resolve();
          else requestAnimationFrame(step);
        };
        requestAnimationFrame(step);
      })
  );
  await page.keyboard.up('w');
  await page.keyboard.press('f');
  const exitedCar = await getSnap();
  expect(exitedCar.player.currentVehicleId).toBeNull();

  // 3. Open CoveLife Smartphone (P), GPS route to The Longy, order Flat White ($5.50), Save
  await page.keyboard.press('p');
  await expect(page.locator('#cove-phone-drawer')).toBeVisible();
  await page.fill('#cove-gps-input', 'The Longy');
  await page.click('#cove-gps-go');
  await expect(page.locator('#cove-gps-status')).toContainText('80 Longueville Road, Lane Cove NSW 2066');

  await page.click('#cove-act-coffee');
  const afterCoffee = await getSnap();
  expect(afterCoffee.player.cashAud).toBeCloseTo(239.5, 2);

  await page.click('#cove-act-save');
  await expect(page.locator('#hud-status')).toContainText('Progress saved');
  await page.keyboard.press('p');

  // 4. Open Weapon Wheel (Tab) and equip Tactical Carbine Rifle
  await page.keyboard.press('Tab');
  await expect(page.locator('#cove-weapon-wheel')).toBeVisible();
  await page.click('button[data-wpn="carbine-rifle"]');
  const afterWeapon = await getSnap();
  expect(afterWeapon.player.activeWeaponId).toBe('carbine-rifle');

  // Zero console errors throughout full interactive gameplay flow
  expect(consoleErrors).toEqual([]);
});
