import path from 'node:path';
import { defineConfig } from '@playwright/test';

const repoRoot = path.resolve(import.meta.dirname, '../..');

const quality = process.env.COVE_QUALITY || 'low';
const machine = process.env.COVE_MACHINE || 'ari';

export default defineConfig({
  testDir: '.',
  timeout: 45_000,
  retries: 0,
  reporter: [['list']],
  outputDir: './output/test-results',
  use: {
    baseURL: 'http://127.0.0.1:4173',
    viewport: quality === 'low' ? { width: 1280, height: 720 } : { width: 1920, height: 1080 },
    deviceScaleFactor: 1,
    channel: process.platform === 'darwin' || process.platform === 'win32' ? 'chrome' : undefined,
    launchOptions: {
      args: [
        '--enable-unsafe-webgpu',
        '--ignore-gpu-blocklist',
        ...(process.platform === 'linux'
          ? ['--enable-features=Vulkan', '--use-angle=vulkan']
          : []),
      ],
    },
  },
  metadata: {
    machine,
    quality,
  },
  webServer: {
    command: 'node ./node_modules/vite/bin/vite.js preview apps/game --host 127.0.0.1 --port 4173 --strictPort',
    cwd: repoRoot,
    url: 'http://127.0.0.1:4173',
    reuseExistingServer: !process.env.CI,
    timeout: 20_000,
  },
});
