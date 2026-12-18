import { test } from 'node:test';
import assert from 'node:assert/strict';
import { compare, parseHar, parseReport } from '../src/core.js';
import { compareViews, analyze } from '../src/analysis.js';
import { markdown } from '../src/report.js';

function capture(rows) {
  return parseHar(JSON.stringify({ log: { entries: rows.map(([status, path = 'cart']) => ({
    request: { url: status === null ? 'data:,MARKER' : 'https://shop.invalid/' + path, method: 'GET' },
    response: { status }, time: 23,
  })) } }));
}

test('mode changes preserve file positions without adding query data to reports', () => {
  const a = capture([[null], [200, 'cart?id=MARKER'], [200, 'a']]);
  const b = capture([[503, 'cart?id=beta'], [200, 'a'], [null]]);
  const { loose, exact, splitCount } = compareViews(a, b);
  assert.equal(splitCount, 1);
  assert.deepEqual([...loose.affected], [1]);
  assert.deepEqual([...exact.affected], [1, 3]);
  assert.equal(exact.report.b[0].route, 3);
  assert.equal(exact.report.version, 2);
  assert.deepEqual(analyze(exact.report).skipped, { a: 1, b: 1 });
  for (const view of [loose, exact]) {
    const text = JSON.stringify(view.report);
    assert.doesNotMatch(text, /MARKER|beta/);
    assert.deepEqual(analyze(parseReport(text)), analyze(view.report));
    assert.doesNotMatch(markdown(view.report, 'es'), /MARKER|beta/);
  }
  assert.match(analyze(loose.report, 'es').headline, /A #2 .* B #1/);
  assert.equal(analyze(exact.report).routes[0].newError, -1);
});

test('unexpected intermediate failure remains visible without shifting a later change', () => {
  const a = capture([[200], [204], [200]]);
  const b = capture([[200], [503], [204], [401]]);
  const { report } = compare(a, b);
  const { routes: [r], headline } = analyze(report);
  assert.equal(r.errors, 2);
  assert.equal(r.unmatchedErrors, 1);
  assert.equal(r.newError, 3);
  assert.match(headline, /A #3 .* B #4/);
  assert.equal(r.pairs[1].a, null);
  assert.match(markdown(report), /#2 503/);
});

test('unmatched HTTP errors never imply a known transition', () => {
  const { report } = compare(capture([[200]]), capture([[503], [200]]));
  const { routes: [r] } = analyze(report);
  assert.equal(r.unmatchedErrors, 1);
  assert.equal(r.newError, -1);
  assert.equal(r.errors, 1);
  assert.equal(r.pairs[0].a, null);
  assert.ok(r.flags.includes('HTTP error'));
});
