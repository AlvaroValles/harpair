import { test } from 'node:test';
import assert from 'node:assert/strict';
import { analyze, median } from '../src/analysis.js';
import { markdown } from '../src/report.js';
import { compare, parseHar, parseReport } from '../src/core.js';

function har(rows) {
  return parseHar(JSON.stringify({ log: { entries: rows.map(([path, status, time]) => ({
    request: { url: 'https://marker.invalid/' + path, method: 'GET' },
    response: { status }, time,
  })) } }));
}

function pair(a, b) {
  return compare(har(a), har(b)).report;
}

test('earliest new error in B takes precedence over existing errors and A order', () => {
  const report = pair([['x', 500], ['y', 300], ['z', 201]], [['x', 500], ['z', 404], ['y', 502]]);
  const { routes, headline } = analyze(report);
  assert.deepEqual(routes.map(r => r.id), [3, 2, 1]);
  assert.match(headline, /R03 GET · A #3 \(201\) → B #2 \(404\)/);
  assert.deepEqual(routes[2].flags, ['HTTP error']);
  assert.doesNotMatch(markdown(report), /marker/);
});

test('occurrence alignment keeps original indices and ignores unrelated insertions', () => {
  const report = pair([['x', 200], ['x', 201]], [['x', 200], ['y', 500], ['x', 502], ['x', 500]]);
  const { routes, headline } = analyze(report);
  assert.match(headline, /A #2 .* B #3/);
  assert.deepEqual(routes[0].flags, ['New error', 'Count']);
  assert.deepEqual(routes[1].flags, ['HTTP error', 'Added']);
  assert.equal(markdown(parseReport(JSON.stringify(report))), markdown(report));
});

test('missing statuses and unmatched errors do not imply a regression', () => {
  const { routes, headline } = analyze(pair([['x', 0], ['y', 404]], [['x', 500], ['z', 401]]));
  assert.match(headline, /^No matched/);
  assert.deepEqual(routes[0].flags, ['HTTP error', 'Status', 'Unknown']);
  assert.deepEqual(routes[2].flags, ['Missing']);
});

test('both inclusive thresholds must hold and medians ignore unknowns', () => {
  assert.equal(median([null]), null);
  assert.equal(median([2, null, 0, 3, 1]), 1.5);
  for (const [a, b, expected] of [[400, 600, true], [401, 601, false], [0, 199, false],
    [0, 200, true], [null, 999, false], [100, undefined, false]]) {
    const { routes: [r] } = analyze(pair([['x', 200, a]], [['x', 200, b]]));
    assert.equal(r.flags.includes('Slower'), expected);
  }
});

test('Markdown bounds long sequences but keeps counts and full medians', () => {
  const report = pair([['x', 200]], Array.from({ length: 10 }, (_, i) => ['x', 204, i]));
  const output = markdown(report);
  assert.match(output, /#6 204, … \+4/);
  assert.match(output, /4.5 ms/);
  assert.throws(() => markdown({ ...report, arbitrary: 'marker' }));
});
