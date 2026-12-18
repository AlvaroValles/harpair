import { strict as assert } from 'node:assert';
import { compare, parseHar, parseReport } from '../src/core.js';
import { markdown } from '../src/report.js';
import { median } from '../src/analysis.js';

function synthetic(count, groups) {
  return JSON.stringify({ log: { entries: Array.from({ length: count }, (_, i) => ({
    request: { url: 'https://bench.invalid/path/' + i % groups, method: 'GET' },
    response: { status: 200 }, time: 12, timings: { wait: 10 },
  })) } });
}

for (const groups of [1, 10000]) {
  const input = synthetic(10000, groups);
  const runs = [];
  for (let i = 0; i < 6; i++) {
    const start = performance.now();
    const { report } = compare(parseHar(input), parseHar(input));
    const text = markdown(parseReport(JSON.stringify(report, null, 2)));
    if (i) runs.push(performance.now() - start);
    assert.ok(text.includes('· ' + groups + ' routes'));
    assert.ok(!text.includes('bench.invalid'));
  }
  console.log(`${process.version} ${process.platform} ${process.arch} · 2 × 10000 entries · ${groups} groups · median of 5: ${median(runs).toFixed(1)} ms`);
}
