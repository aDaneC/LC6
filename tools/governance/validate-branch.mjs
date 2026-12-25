#!/usr/bin/env node
import { execSync } from 'node:child_process';

const BRANCH_REGEX =
  /^(ari|sol)\/(feat|asset|world|life|transit|fix|perf|qa|docs|chore)\/p[0-7]-[a-z0-9]+(-[a-z0-9]+)*$/;

const branch =
  process.env.COVE_BRANCH_NAME ||
  execSync('git branch --show-current', { encoding: 'utf8' }).trim();

if (branch === 'main') {
  if (process.env.COVE_ALLOW_MAIN === '1') {
    console.log('[verify:branch] On main (explicitly allowed).');
    process.exit(0);
  }
  console.error(
    '[verify:branch] ERROR: Direct work on "main" is forbidden. Create a machine-tagged branch like ari/chore/p0-foundation or sol/feat/p2-tsl-shaders.'
  );
  process.exit(1);
}

if (!BRANCH_REGEX.test(branch)) {
  console.error(`[verify:branch] ERROR: Invalid branch name "${branch}".`);
  console.error(
    'Expected pattern: <ari|sol>/<feat|asset|world|life|transit|fix|perf|qa|docs|chore>/p<0-7>-<kebab-slug>'
  );
  process.exit(1);
}

console.log(`[verify:branch] PASS: "${branch}" matches dual-machine naming policy.`);
