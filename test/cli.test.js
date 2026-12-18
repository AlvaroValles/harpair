import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import {
  mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, truncateSync, writeFileSync,
} from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { MAX_BYTES } from '../src/core.js';

const root = fileURLToPath(new URL('../', import.meta.url));
const cli = join(root, 'bin', 'harpair.js');
const marker = 'private-Identifier-022';

function workspace(t) {
  const base = join(root, '.artifacts');
  mkdirSync(base, { recursive: true });
  const cwd = mkdtempSync(join(base, 'cli-'));
  t.after(() => rmSync(cwd, { recursive: true, force: true }));
  return cwd;
}

function run(cwd, args, expected = 0) {
  const { stdout, stderr, status, error } = spawnSync(process.execPath, [cli, ...args], {
    cwd, encoding: 'utf8', timeout: 10000,
  });
  assert.ifError(error);
  assert.equal(status, expected, stderr);
  assert.ok(!stdout.includes(marker) && !stderr.includes(marker), 'private text reached output');
  if (expected === 0) {
    assert.equal(stderr, '');
    assert.ok(stdout.endsWith('\n'));
    return stdout;
  }
  assert.equal(stdout, '');
  assert.ok(stderr.length > 0);
  return stderr;
}

function capture(id, status) {
  const entry = {
    request: {
      method: 'GET', url: `https://test.invalid/${marker}?key=${id}`,
      headers: [{ name: 'X-Private', value: marker }],
    },
    response: { status, content: { text: marker } },
    time: 231, timings: { wait: 211 },
  };
  return JSON.stringify({ log: { version: '1.2', entries: [entry] } });
}

test('help and version work outside the project root', t => {
  const cwd = workspace(t);
  const pkg = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8'));
  assert.equal(run(cwd, ['--version']).trim(), pkg.version);
  assert.match(run(cwd, ['--help']), /harpair compare/);
  for (const args of [[], ['demo', '--exact'], ['read'], ['compare', 'one'], [`--${marker}`]]) {
    assert.match(run(cwd, args, 2), /harpair compare/);
  }
});

test('demo returns the same portable report as comparing the packaged fixtures', t => {
  const cwd = workspace(t);
  const report = run(cwd, ['demo', '--json']);
  const fixtures = ['baseline.har', 'incident.har'].map(name => join(root, 'examples', name));
  assert.equal(report, run(cwd, ['compare', ...fixtures, '--json']));
  writeFileSync(join(cwd, 'demo.json'), report);
  assert.equal(report, run(cwd, ['read', 'demo.json', '--json']));
  assert.equal(run(cwd, ['demo']), run(cwd, ['read', 'demo.json']));
});

test('query matching is optional, output excludes private strings and inputs stay intact', t => {
  const cwd = workspace(t);
  const files = ['-first.har', 'another capture.har'];
  const raw = [capture(1, 200), capture(2, 503)];
  files.forEach((name, i) => writeFileSync(join(cwd, name), raw[i]));
  const args = ['compare', '--json', '--', ...files];
  const report = JSON.parse(run(cwd, args));
  assert.equal(report.exact, false);
  assert.deepEqual(report.b[0], { route: 1, host: 1, method: 'GET', status: 503, ms: 231, wait: 211 });
  const exact = JSON.parse(run(cwd, ['--exact', ...args]));
  assert.equal(exact.exact, true);
  assert.notEqual(exact.a[0].route, exact.b[0].route);
  assert.match(run(cwd, ['compare', '--', ...files]), /503/);
  files.forEach((name, i) => assert.equal(readFileSync(join(cwd, name), 'utf8'), raw[i]));
});

test('missing files, malformed HARs and modified reports never echo input or paths', t => {
  const cwd = workspace(t);
  const path = join(cwd, marker);
  assert.match(run(cwd, ['read', marker], 1), /Report/);
  writeFileSync(path, `{ "${marker}"`);
  assert.match(run(cwd, ['compare', marker, marker], 1), /Baseline/);
  const report = JSON.parse(run(cwd, ['demo', '--json']));
  writeFileSync(path, JSON.stringify({ ...report, note: marker }));
  assert.match(run(cwd, ['read', marker, '--json'], 1), /Report/);
  writeFileSync(path, Buffer.from([0xff, 0x80]));
  assert.match(run(cwd, ['compare', 'good.har', marker], 1), /Baseline/);
  writeFileSync(join(cwd, 'good.har'), capture(1, 200));
  assert.match(run(cwd, ['compare', 'good.har', marker], 1), /Incident.*UTF-8/);
});

test('file checks apply to both import modes before parsing', t => {
  const cwd = workspace(t);
  assert.match(run(cwd, ['read', '.'], 1), /regular file/);
  writeFileSync(join(cwd, marker), '');
  truncateSync(join(cwd, marker), MAX_BYTES + 1);
  assert.match(run(cwd, ['read', marker], 1), /size limit/);
  assert.match(run(cwd, ['compare', marker, marker], 1), /size limit/);
  if (process.platform !== 'win32') {
    symlinkSync(marker, join(cwd, 'link'));
    assert.match(run(cwd, ['read', 'link'], 1), /regular file/);
  }
});

test('Spanish help, commands and usage errors keep JSON language-independent', t => {
  const cwd = workspace(t);
  assert.match(run(cwd, ['--lang=es', '--help']), /Compara dos capturas/);
  assert.match(run(cwd, ['--lang', 'es', '--bad'], 2), /Compara dos capturas/);
  assert.match(run(cwd, ['demo', '--lang', marker], 2), /--lang es\|en/);
  const md = run(cwd, ['demo', '--lang', 'es']);
  assert.match(md, /comparación de red/);
  assert.match(md, /Emparejamiento ambiguo/);
  assert.match(md, /Errores de B sin pareja/);
  assert.doesNotMatch(md, /New error|Median A|Estimated pairs/);
  const json = run(cwd, ['demo', '--json', '--lang=es']);
  assert.equal(json, run(cwd, ['demo', '--json']));
  writeFileSync(join(cwd, 'demo.json'), json);
  assert.equal(md, run(cwd, ['--lang=es', 'read', 'demo.json']));
});

test('Spanish diagnostics retain the index but never echo the path or file contents', t => {
  const cwd = workspace(t);
  const file = join(cwd, marker);
  assert.match(run(cwd, ['read', marker, '--lang=es'], 1), /Informe · No se pudo abrir/);
  writeFileSync(file, '{' + marker);
  assert.match(run(cwd, ['read', marker, '--lang=es'], 1), /JSON no válido/);
  const sample = JSON.parse(capture(1, 200));
  sample.log.entries.push({ request: { url: marker, method: 'GET' } });
  writeFileSync(file, JSON.stringify(sample));
  const args = ['compare', marker, marker, '--lang', 'es'];
  assert.match(run(cwd, args, 1), /Referencia · La entrada 2 necesita una URL/);
  sample.log.entries[1].request = { url: 'https://test.invalid/', method: 'bad ' + marker };
  writeFileSync(file, JSON.stringify(sample));
  assert.match(run(cwd, args, 1), /La entrada 2 necesita un método HTTP/);
});

test('mixed captures keep evidence of late unmatched errors beyond the Markdown preview', t => {
  const cwd = workspace(t);
  const sample = JSON.parse(capture(1, 200));
  const first = sample.log.entries[0];
  const gap = { request: { url: 'data:text/plain,' + marker } };
  sample.log.entries = [gap, ...Array(8).fill(first)];
  writeFileSync(join(cwd, 'a.har'), '\uFEFF' + JSON.stringify(sample));
  sample.log.entries.push({ ...first, response: { status: 503 } });
  writeFileSync(join(cwd, 'b.har'), JSON.stringify(sample));
  const args = ['compare', 'a.har', 'b.har'];
  const json = run(cwd, [...args, '--json']);
  assert.equal(JSON.parse(json).version, 2);
  assert.equal(JSON.parse(json).b[0], null);
  const md = run(cwd, args);
  assert.match(md, /Skipped non-HTTP\(S\) entries · A 1 · B 1/);
  assert.match(md, /Unmatched errors in B · 1 \(first `#10 503`\)/);
  writeFileSync(join(cwd, 'pair.json'), json);
  const es = run(cwd, ['read', 'pair.json', '--lang=es']);
  assert.match(es, /Entradas no HTTP\(S\) omitidas · A 1 · B 1/);
  assert.match(es, /Errores de B sin pareja · 1 \(primero `#10 503`\)/);
});
