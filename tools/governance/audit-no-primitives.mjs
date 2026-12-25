#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';

const SCAN_ROOTS = ['apps', 'packages'];
const BANNED_CONSTRUCTORS = [
  'BoxGeometry',
  'SphereGeometry',
  'CylinderGeometry',
  'ConeGeometry',
  'TorusGeometry',
  'DodecahedronGeometry',
  'IcosahedronGeometry',
  'OctahedronGeometry',
  'TetrahedronGeometry',
];

const ALLOW_TAG = '// @allow-primitive:';
const violations = [];

function walk(dir) {
  if (!fs.existsSync(dir)) return;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (entry.name === 'node_modules' || entry.name === 'dist') continue;
    const fullPath = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      walk(fullPath);
    } else if (/\.(ts|tsx|js|mjs)$/.test(entry.name)) {
      const lines = fs.readFileSync(fullPath, 'utf8').split('\n');
      lines.forEach((line, idx) => {
        for (const geom of BANNED_CONSTRUCTORS) {
          const regex = new RegExp(`new\\s+(?:THREE\\.)?${geom}\\b`);
          if (regex.test(line) && !line.includes(ALLOW_TAG)) {
            violations.push(`${fullPath}:${idx + 1} -> Banned primitive "${geom}"`);
          }
        }
      });
    }
  }
}

for (const root of SCAN_ROOTS) walk(path.resolve(root));

if (violations.length > 0) {
  console.error('[audit:no-primitives] FAIL: Basic Three.js primitive shapes detected!');
  for (const v of violations) console.error(`  - ${v}`);
  console.error(
    'All visible geometry must be authored as custom PBR .glb models in Blender (or explicitly tagged with // @allow-primitive: <sky|debug|vfx>).'
  );
  process.exit(1);
}

console.log('[audit:no-primitives] PASS: 0 banned primitive shapes in rendered code.');
