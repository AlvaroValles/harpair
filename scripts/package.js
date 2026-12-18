import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import {
  copyFileSync, lstatSync, mkdirSync, mkdtempSync, readFileSync,
  readdirSync, renameSync, rmSync, writeFileSync,
} from 'node:fs';
import { join, resolve } from 'node:path';
import './build.js';

const pkg = JSON.parse(readFileSync('package.json', 'utf8'));
const base = pkg.name + '-' + pkg.version;
assert.match(base, /^harpair-[0-9][0-9a-zA-Z.+-]*$/);
const output = resolve('dist', base);
const assets = ['Harpair.html', base + '.tgz'];
const inventory = [...assets, 'SHA256SUMS'];
for (const dir of ['dist', output]) {
  mkdirSync(dir, { recursive: true });
  assert.ok(lstatSync(dir).isDirectory(), 'Expected a real directory: ' + dir);
}
// Never delete older releases or mix unrelated files into one release.
for (const name of readdirSync(output)) {
  const stat = lstatSync(join(output, name));
  assert.ok(inventory.includes(name) && stat.isFile() && stat.nlink === 1,
    'Move unexpected files or links out of ' + output + ' before packaging');
}

// The build can run in a workspace with a read-only home directory.
const cache = resolve('.artifacts', 'npm-cache');
const npm = (...args) => execFileSync(process.execPath, [
  process.env.npm_execpath, '--cache', cache, '--offline', '--ignore-scripts', ...args,
], { encoding: 'utf8' });

const stage = mkdtempSync(resolve('dist', 'check-'));
try {
  const [packed] = JSON.parse(npm('pack', '--json', '--pack-destination', stage));
  assert.equal(packed.filename, assets[1]);
  const files = packed.files.map(item => item.path).sort();
  const expectedFiles = [...pkg.files, 'README.md', 'package.json'];
  if (pkg.license === 'Apache-2.0') expectedFiles.push('LICENSE');
  assert.deepEqual(files, expectedFiles.sort(), 'Review unexpected package contents');
  copyFileSync('Harpair.html', join(stage, assets[0]));

  // Run the installed CLI outside the checkout root, offline and without hooks.
  const prefix = join(stage, 'trial');
  mkdirSync(prefix);
  npm('install', '--no-audit', '--no-fund', '--prefix', prefix, join(stage, packed.filename));
  const entry = join(prefix, 'node_modules', pkg.name, pkg.bin.harpair);
  const run = (...args) => execFileSync(process.execPath, [entry, ...args], { encoding: 'utf8', cwd: prefix });
  assert.equal(run('--version').trim(), pkg.version);
  for (const ext of ['md', 'json']) {
    const args = ext === 'json' ? ['--json'] : [];
    const expected = readFileSync('examples/report.' + ext, 'utf8').replaceAll('\r\n', '\n');
    assert.equal(run('demo', ...args), expected);
  }

  function checksums(dir) {
    return assets.map(file => {
      const digest = createHash('sha256').update(readFileSync(join(dir, file))).digest('hex');
      return digest + '  ' + file + '\n';
    }).join('');
  }

  writeFileSync(join(stage, 'SHA256SUMS'), checksums(stage));
  for (const name of inventory) renameSync(join(stage, name), join(output, name));
  assert.deepEqual(readdirSync(output).sort(), inventory.sort());
  assert.equal(checksums(output), readFileSync(join(output, 'SHA256SUMS'), 'utf8'));
  console.log('Verified package inventory, offline installation, demo and checksums in ' + output);
} finally {
  rmSync(stage, { recursive: true, force: true });
}
