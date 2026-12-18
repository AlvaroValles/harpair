import { pairOccurrences } from './pairing.js';
import { compare, skippedCount, validateReport } from './core.js';

export function alias(id, prefix = 'R') {
  return prefix + String(id).padStart(2, '0');
}

export function median(values) {
  const sorted = values.filter(v => v !== null).sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  if (!sorted.length) return null;
  return sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
}

export function duration(ms) {
  return ms === null ? '—' : ms + ' ms';
}

export function delta(ms) {
  return (ms > 0 ? '+' : '') + duration(ms);
}

function classify(route) {
  const { a, b } = route;
  const before = median(a.map(x => x.ms));
  const after = median(b.map(x => x.ms));
  const change = before === null || after === null ? null : after - before;
  const slower = change !== null && change >= 200 && after >= before * 1.5;
  const { pairs, mode, ambiguous } = pairOccurrences(a, b);
  const changed = pairs.some(({ a, b }) => a && b && a.status !== b.status);
  const unmatchedErrors = pairs.filter(({ a, b }) => !a && b?.status >= 400).length;
  const errors = b.filter(x => x.status >= 400).length;
  const newError = pairs.findIndex(({ a, b }) =>
    b?.status >= 400 && a?.status > 0 && a.status < 400);
  const flags = [];
  if (newError >= 0) flags.push('New error');
  else if (errors) flags.push('HTTP error');
  if (!a.length) flags.push('Added');
  else if (!b.length) flags.push('Missing');
  else {
    if (changed && newError < 0) flags.push('Status');
    if (a.length !== b.length) flags.push('Count');
    if (slower) flags.push('Slower');
  }
  if (a.some(x => !x.status) || b.some(x => !x.status)) flags.push('Unknown');
  return { ...route, before, after, change, newError, errors, flags,
    pairs, mode, ambiguous, unmatchedErrors };
}

// Pair only within the same route, by occurrence in the HAR array. Sorting
// results for display must not change this order or the evidence references.
export function analyze(report, lang = 'en') {
  validateReport(report);
  const byId = new Map();
  for (const side of ['a', 'b']) {
    report[side].forEach((row, i) => {
      if (row === null) return;
      const { route: id, method, host } = row;
      if (!byId.has(id)) byId.set(id, { id, method, host, a: [], b: [] });
      byId.get(id)[side].push({ ...row, index: i + 1 });
    });
  }
  const routes = Array.from(byId.values(), classify);
  const rank = r => r.newError >= 0 ? 0 : r.errors ? 1 : r.flags.includes('Slower') ? 2
    : r.flags.length ? 3 : 4;
  routes.sort((x, y) => rank(x) - rank(y)
    || (x.newError >= 0 && y.newError >= 0 ? x.pairs[x.newError].b.index - y.pairs[y.newError].b.index : 0)
    || (y.change ?? 0) - (x.change ?? 0) || x.id - y.id);

  const first = routes[0];
  const i = first.newError;
  const es = lang === 'es';
  let headline = es ? 'Ningún par pasó de 100–399 a un error HTTP 4xx/5xx.'
    : 'No matched request changed from a known non-error to HTTP 4xx/5xx.';
  if (i >= 0) {
    const { a, b } = first.pairs[i];
    const what = first.mode !== 'ordinal'
      ? (es ? 'Posible error nuevo' : 'Possible new error')
      : (es ? 'Primer error HTTP nuevo' : 'First new HTTP error');
    headline = `${what}: ${alias(first.id)} ${first.method} · A #${a.index} (${a.status}) → B #${b.index} (${b.status}).`;
  }
  const skipped = { a: skippedCount(report.a), b: skippedCount(report.b) };
  return { routes, headline, skipped };
}

const signalsEs = {
  'New error': 'Error nuevo', 'HTTP error': 'Error HTTP', Added: 'Añadida', Missing: 'Ausente',
  Status: 'Estado', Count: 'Cantidad', Slower: 'Más lenta', Unknown: 'Desconocido',
};

export function signalName(flag, lang = 'en') {
  return lang === 'es' ? signalsEs[flag] : flag;
}

// Project both views in the original session. Discard the private handles and
// query values once projected. Neither the alternate view nor this map ships
// in a report. A HAR position, unlike a route number, survives a mode change.
export function compareViews(a, b) {
  const loose = compare(a, b);
  const exact = compare(a, b, { exact: true });
  const variants = new Map();
  for (const side of ['a', 'b']) {
    loose.report[side].forEach((row, i) => {
      if (!row) return;
      if (!variants.has(row.route)) variants.set(row.route, new Set());
      variants.get(row.route).add(exact.report[side][i].route);
    });
  }
  const split = new Set(), parts = new Set();
  for (const [id, ids] of variants) {
    if (ids.size === 1) continue;
    split.add(id);
    for (const part of ids) parts.add(part);
  }
  return {
    loose: { ...loose, affected: split },
    exact: { ...exact, affected: parts },
    splitCount: split.size,
  };
}
