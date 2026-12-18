import { test } from 'node:test';
import assert from 'node:assert/strict';
import { pairOccurrences } from '../src/pairing.js';

const rows = statuses => statuses.map((status, i) => ({ status, index: (i + 1) * 3 }));
const positions = pairs => pairs.map(({ a, b }) => [a?.index ?? null, b?.index ?? null]);

test('equal counts retain ordinal matches, including crossed status changes', () => {
  const a = rows([200, 503]);
  const b = rows([503, 200]);
  assert.deepEqual(pairOccurrences(a, b), {
    pairs: [{ a: a[0], b: b[0] }, { a: a[1], b: b[1] }], mode: 'ordinal', ambiguous: false,
  });
  assert.deepEqual(positions(pairOccurrences([], b).pairs), [[null, 3], [null, 6]]);
  assert.deepEqual(positions(pairOccurrences(a, []).pairs), [[3, null], [6, null]]);
  assert.deepEqual(pairOccurrences([], []).pairs, []);
});

test('an inserted failure stays visible without shifting later pairs, in either direction', () => {
  const a = rows([200, 200, 204]);
  const b = rows([200, 503, 200, 204]);
  const result = pairOccurrences(a, b);
  assert.equal(result.mode, 'aligned');
  assert.equal(result.ambiguous, false);
  assert.deepEqual(positions(result.pairs), [[3, 3], [null, 6], [6, 9], [9, 12]]);
  assert.equal(result.pairs[1].b.status, 503);
  assert.deepEqual(positions(pairOccurrences(b, a).pairs), [[3, 3], [6, null], [9, 6], [12, 9]]);
  const leading = pairOccurrences(rows([200]), rows([503, 200]));
  assert.deepEqual(positions(leading.pairs), [[null, 3], [3, 6]]);
});

test('earliest tied match, unknown status, and multiple failures remain explicit', () => {
  for (const [left, right] of [
    [[200], [503, 503]], [[200], [200, 200]], [[0], [200, 0]], [[0, 0], [0, 0, 0]],
  ]) {
    const { pairs, ambiguous } = pairOccurrences(rows(left), rows(right));
    assert.equal(ambiguous, true);
    assert.equal(pairs[0].a.index, 3);
    assert.equal(pairs[0].b.index, 3);
    assert.equal(pairs.at(-1).a, null);
  }
  const tied = pairOccurrences(rows([200, 204]), rows([503, 200, 204, 204]));
  assert.deepEqual(positions(tied.pairs), [[null, 3], [3, 6], [6, 9], [null, 12]]);
  assert.equal(tied.ambiguous, true);
});

test('timings do not influence pairing and original rows are retained untouched', () => {
  const a = Object.freeze([Object.freeze({ status: 200, ms: 10, wait: 0, index: 42 })]);
  const b = Object.freeze([
    Object.freeze({ status: 200, ms: 2500, wait: 2000, index: 8 }),
    Object.freeze({ status: 200, ms: 10, wait: 0, index: 50 }),
  ]);
  const { pairs } = pairOccurrences(a, b);
  assert.equal(pairs[0].a, a[0]);
  assert.equal(pairs[0].b, b[0]);
  assert.equal(pairs[1].b, b[1]);
});

// Independent oracle: enumerate all increasing choices of partners for A in B.
function bruteForce(a, b) {
  let optimal = -1, ties = 0, earliest;
  function visit(chosen, start, score) {
    const i = chosen.length;
    if (i === a.length) {
      if (score > optimal) {
        optimal = score;
        earliest = chosen;
        ties = 1;
      } else if (score === optimal) ties++;
      return;
    }
    for (let j = start; j <= b.length - (a.length - i); j++) {
      const bonus = a[i].status && a[i].status === b[j].status ? 1 : 0;
      visit([...chosen, b[j].index], j + 1, score + bonus);
    }
  }
  visit([], 0, 0);
  return { earliest, ambiguous: ties > 1 };
}

test('small status sequences agree with all possible monotone placements', () => {
  let arrays = [[]];
  for (let len = 1; len <= 4; len++) {
    arrays = arrays.concat(arrays.filter(x => x.length === len - 1)
      .flatMap(xs => [0, 200, 503].map(s => [...xs, s])));
  }
  const inputs = arrays.map(rows);
  for (const a of inputs) for (const b of inputs) {
    if (a.length > b.length) continue;
    const expected = bruteForce(a, b);
    const { pairs, ambiguous } = pairOccurrences(a, b);
    assert.deepEqual(pairs.filter(p => p.a).map(p => p.b.index), expected.earliest);
    assert.equal(ambiguous, expected.ambiguous);
    assert.deepEqual(pairs.filter(p => p.a).map(p => p.a), a);
    assert.deepEqual(pairs.map(p => p.b), b);
  }
});

test('10,000 rows use a bounded score table or anchored fallback and preserve every entry', () => {
  const b = rows([...Array(2500).fill(200), ...Array(5000).fill(429), ...Array(2500).fill(204)]);
  const a = rows([...Array(2500).fill(200), ...Array(2500).fill(204)]);
  const wide = pairOccurrences(a, b);
  assert.equal(wide.mode, 'fallback');
  assert.equal(wide.ambiguous, true);
  assert.equal(wide.pairs.length, 10000);
  assert.ok(wide.pairs.slice(2500, 7500).every(p => p.a === null && p.b.status === 429));
  assert.deepEqual(wide.pairs.map(p => p.a).filter(Boolean), a);
  assert.deepEqual(wide.pairs.map(p => p.b), b);

  const close = pairOccurrences(b.slice(0, 9873), b);
  assert.equal(close.mode, 'aligned');
  assert.equal(close.pairs.length, 10000);
  assert.equal(close.ambiguous, true);
  assert.equal(close.pairs.filter(p => !p.a).length, 127);
});
