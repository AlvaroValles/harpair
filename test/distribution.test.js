import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { parseReport, parseHar, compare } from '../src/core.js';
import { markdown } from '../src/report.js';

const read = file => readFileSync(new URL('../' + file, import.meta.url), 'utf8');

test('packaged example round trips exactly across all formats', () => {
  const { report } = compare(...['baseline', 'incident'].map(name => parseHar(read('examples/' + name + '.har'))));
  assert.deepEqual(report, parseReport(read('examples/report.json')));
  assert.equal(markdown(report), read('examples/report.md'));
});

test('standalone document only permits its own embedded script and stylesheet', () => {
  const html = read('Harpair.html');
  assert.match(html, /default-src 'none'/);
  assert.match(html, /connect-src 'none'/);
  assert.doesNotMatch(html, /unsafe-inline|unsafe-eval|<script[^>]+src=|@import /);
  for (const tag of ['script', 'style']) {
    const contents = [...html.matchAll(new RegExp('<' + tag + '>([^]*?)</' + tag + '>', 'g'))];
    assert.equal(contents.length, 1);
    const hash = createHash('sha256').update(contents[0][1]).digest('base64');
    assert.ok(html.includes(tag + "-src 'sha256-" + hash + "'"));
  }
});

test('aliases stay invariant to changes outside the allowlist across varied captures', () => {
  for (let i = 1; i <= 50; i++) {
    const generate = token => parseHar(JSON.stringify({ log: {
      entries: Array.from({ length: i }, (_, j) => ({
        request: { method: 'GET', url: `https://${token}.invalid/${j % 5}?token=${token}`,
          headers: [{ name: 'X-Email', value: token }] },
        response: { status: j % 3 === 0 ? 500 : 204, content: { text: token } },
        time: i * j, comment: token,
      })),
    } }));
    const first = generate('first-marker'), other = generate('other-marker');
    assert.deepEqual(compare(first, first).report, compare(other, other).report);
  }
});
