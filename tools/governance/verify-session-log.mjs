#!/usr/bin/env node
import { execSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const REQUIRED_HEADINGS = [
  '## 1. Objective',
  '## 2. What Was Achieved & Completed',
  '## 3. Files & Custom Assets Touched',
  '## 4. Verification, Anti-Primitive Audit & Playwright Visual QA',
  '## 5. Known Issues, Limitations & Tech Debt',
  '## 6. Next Agent Handoff',
];

const SESSION_FILE_REGEX =
  /^docs\/sessions\/\d{4}-\d{2}-\d{2}_(ari|sol)_[a-z0-9-]+_\d{2}\.md$/;

function getChangedFiles() {
  const baseRef = process.env.COVE_BASE_REF;
  const cmd = baseRef
    ? `git diff --name-only ${baseRef}...HEAD`
    : 'git status --porcelain -uall';

  const raw = execSync(cmd, { encoding: 'utf8' }).trim();
  if (!raw) return [];

  if (baseRef) {
    return raw.split('\n').map((l) => l.trim()).filter(Boolean);
  }

  // Combine tracked diff against main (if main exists) + staged/untracked files
  const files = new Set();
  for (const line of raw.split('\n')) {
    const trimmed = line.slice(3).trim();
    if (trimmed) files.add(trimmed);
  }
  try {
    const branchDiff = execSync('git diff --name-only main...HEAD', {
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'ignore'],
    }).trim();
    for (const f of branchDiff.split('\n')) {
      if (f.trim()) files.add(f.trim());
    }
  } catch {
    // Initial commit before main exists
  }
  return [...files];
}

const changed = getChangedFiles();
const sessionFiles = changed.filter((f) => SESSION_FILE_REGEX.test(f));

if (sessionFiles.length === 0) {
  console.error(
    '[verify:session] ERROR: No valid session sign-off Markdown found in this branch.'
  );
  console.error(
    'Create docs/sessions/YYYY-MM-DD_<ari|sol>_<branch-slug>_<nn>.md using docs/sessions/TEMPLATE.md.'
  );
  process.exit(1);
}

for (const file of sessionFiles) {
  const fullPath = path.resolve(file);
  if (!fs.existsSync(fullPath)) {
    console.error(`[verify:session] ERROR: Session file missing on disk: ${file}`);
    process.exit(1);
  }
  const content = fs.readFileSync(fullPath, 'utf8');
  for (const heading of REQUIRED_HEADINGS) {
    if (!content.includes(heading)) {
      console.error(
        `[verify:session] ERROR: "${file}" is missing required section "${heading}".`
      );
      process.exit(1);
    }
  }
  if (content.includes('<Concise Descriptive Title>')) {
    console.error(
      `[verify:session] ERROR: "${file}" still contains unedited TEMPLATE placeholders.`
    );
    process.exit(1);
  }
}

const indexContent = fs.readFileSync(path.resolve('docs/sessions/INDEX.md'), 'utf8');
for (const file of sessionFiles) {
  const basename = path.basename(file);
  if (!indexContent.includes(basename)) {
    console.error(
      `[verify:session] ERROR: docs/sessions/INDEX.md does not reference "${basename}".`
    );
    process.exit(1);
  }
}

console.log(
  `[verify:session] PASS: Validated ${sessionFiles.length} session sign-off report(s): ${sessionFiles.join(', ')}`
);
