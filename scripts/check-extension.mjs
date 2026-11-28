#!/usr/bin/env node
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';

const root = path.resolve(import.meta.dirname, '..');
const extDir = path.join(root, 'extension');

const manifestPath = path.join(extDir, 'manifest.json');
const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));

assert.equal(manifest.manifest_version, 3, 'manifest_version must be 3');
assert.ok(manifest.name && manifest.version, 'name and version required');

const referencedFiles = [
  manifest.background?.service_worker,
  manifest.side_panel?.default_path,
  manifest.options_page,
  ...Object.values(manifest.icons || {}),
  ...Object.values(manifest.action?.default_icon || {}),
].filter(Boolean);

for (const rel of referencedFiles) {
  const full = path.join(extDir, rel);
  assert.ok(fs.existsSync(full), `Missing referenced file: ${rel}`);
}

const commandCount = Object.keys(manifest.commands || {}).length;
assert.ok(commandCount <= 4, `Chrome allows max 4 suggested shortcuts, found ${commandCount}`);

function walkJsFiles(dir) {
  const entries = fs.readdirSync(dir, { withFileTypes: true });
  const files = [];
  for (const e of entries) {
    const full = path.join(dir, e.name);
    if (e.isDirectory()) files.push(...walkJsFiles(full));
    else if (e.isFile() && e.name.endsWith('.js')) files.push(full);
  }
  return files;
}

const jsFiles = walkJsFiles(extDir);
for (const file of jsFiles) {
  execFileSync(process.execPath, ['--check', file], { stdio: 'inherit' });
}

console.log(`Checked manifest.json + ${jsFiles.length} JS files cleanly.`);
