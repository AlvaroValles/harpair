// Treat every input as private. Only the closed report schema may cross the
// sharing boundary. In particular, never spread HAR objects into a report.
export const MAX_BYTES = 20 * 1024 * 1024;
const MAX_ENTRIES = 10_000;
const MAX_MS = 3_600_000;
const METHODS = new Set([
  'GET', 'HEAD', 'POST', 'PUT', 'DELETE', 'CONNECT', 'OPTIONS', 'TRACE', 'PATCH',
]);
// Browser exports can interleave these resources with HTTP exchanges. Keep
// their positions but never their protocols, messages, URLs or measurements.
const SKIP_PROTOCOLS = new Set([
  'data:', 'blob:', 'file:', 'filesystem:', 'ws:', 'wss:', 'ftp:', 'about:',
  'chrome:', 'chrome-untrusted:', 'chrome-extension:', 'moz-extension:',
  'resource:', 'edge:', 'devtools:', 'safari-web-extension:',
]);
const captures = new WeakMap();

export class InputError extends Error {}

function readJSON(text) {
  if (typeof text !== 'string') throw new InputError('Expected JSON text.');
  if (text.length > MAX_BYTES || new TextEncoder().encode(text).length > MAX_BYTES) {
    throw new InputError('File exceeds the 20 MiB limit.');
  }
  try {
    // TextDecoder strips an initial UTF-8 BOM, but callers using readFile
    // directly may still have one. Count it toward the limit before removal.
    return JSON.parse(text.replace(/^\uFEFF/, ''));
  } catch {
    // Native parser messages may quote the contents of the private file.
    throw new InputError('Invalid JSON. Check the file format and encoding.');
  }
}

function validStatus(value) {
  return Number.isInteger(value) && value >= 100 && value <= 599;
}

function milliseconds(value) {
  return Number.isFinite(value) && value >= 0 && value <= MAX_MS
    ? Math.round(value) || 0
    : null;
}

function readEntry(entry, index) {
  const { method, url } = entry?.request ?? {};
  let parsed;
  try {
    // URL alone accepts e.g. "https:example.com" and backslash separators.
    if (typeof url !== 'string' || !/^[a-z][a-z0-9+.-]*:\S/i.test(url)
        || /[\x00-\x1f\x7f]/.test(url)) {
      throw new Error();
    }
    parsed = new URL(url);
    if (['http:', 'https:', 'ws:', 'wss:', 'ftp:'].includes(parsed.protocol)
        && (!/^[a-z]+:\/\/[^/?#\s]/i.test(url) || url.includes('\\'))) {
      throw new Error();
    }
    if (SKIP_PROTOCOLS.has(parsed.protocol)) return null;
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') throw new Error();
  } catch {
    throw new InputError(`Entry ${index + 1} needs an absolute HTTP or HTTPS URL.`);
  }
  if (typeof method !== 'string' || !/^[!#$%&'*+.^_`|~0-9A-Za-z-]+$/.test(method)) {
    throw new InputError(`Entry ${index + 1} needs an HTTP method.`);
  }

  const status = entry.response?.status;
  return {
    method,
    origin: parsed.origin,
    path: parsed.pathname,
    query: parsed.search,
    status: validStatus(status) ? status : 0,
    ms: milliseconds(entry.time),
    wait: milliseconds(entry.timings?.wait),
  };
}

export function skippedCount(rows) {
  return rows.reduce((count, row) => count + Number(row === null), 0);
}

export function parseHar(text) {
  const entries = readJSON(text)?.log?.entries;
  if (!Array.isArray(entries) || !entries.length) {
    throw new InputError('Expected a HAR file with a non-empty log.entries array.');
  }
  if (entries.length > MAX_ENTRIES) {
    throw new InputError('Capture exceeds the 10,000 request limit.');
  }
  const rows = entries.map(readEntry);
  const skipped = skippedCount(rows);
  if (skipped === rows.length) throw new InputError('Capture has no HTTP or HTTPS requests.');
  // An opaque handle prevents accidental serialization of private URLs.
  const handle = Object.freeze({ count: rows.length - skipped, skipped });
  captures.set(handle, rows);
  return handle;
}

function allocate(ids, key) {
  if (!ids.has(key)) ids.set(key, ids.size + 1);
  return ids.get(key);
}

export function compare(a, b, { exact = false } = {}) {
  if (!captures.has(a) || !captures.has(b) || typeof exact !== 'boolean') {
    throw new InputError('Expected two parsed captures and a boolean matching mode.');
  }
  const hosts = new Map();
  const routes = new Map();
  const lookup = new Map();

  function project(row) {
    if (row === null) return null;
    const { method, origin, path, query, status, ms, wait } = row;
    const host = allocate(hosts, origin);
    const label = origin + path;
    // The method is a token and URL.pathname escapes '?'. No ambiguity at
    // either boundary. Unknown methods still get distinct local identities.
    const route = allocate(routes, method + ' ' + label + (exact ? query : ''));
    lookup.set(route, label);
    return {
      route, host,
      method: METHODS.has(method) ? method : 'OTHER',
      status, ms, wait,
    };
  }

  const report = {
    version: a.skipped || b.skipped ? 2 : 1,
    exact,
    a: captures.get(a).map(project),
    b: captures.get(b).map(project),
  };
  return { report, lookup };
}

const REPORT_KEYS = ['version', 'exact', 'a', 'b'];
const ROW_KEYS = ['route', 'host', 'method', 'status', 'ms', 'wait'];

function hasShape(obj, keys) {
  return obj !== null && typeof obj === 'object'
    && Object.getPrototypeOf(obj) === Object.prototype
    && Reflect.ownKeys(obj).length === keys.length
    && keys.every(key => Object.hasOwn(obj, key));
}

function integer(value, min, max) {
  return Number.isInteger(value) && value >= min && value <= max && !Object.is(value, -0);
}

function validTime(value) {
  return value === null || integer(value, 0, MAX_MS);
}

// This checks structure and internal consistency, not authenticity.
export function validateReport(report) {
  if (!hasShape(report, REPORT_KEYS) || ![1, 2].includes(report.version) || typeof report.exact !== 'boolean') {
    throw new InputError('Expected a Harpair v1 or v2 report.');
  }
  // Encounter order is always all of A, then all of B.
  const routes = [];
  let hosts = 0;
  let mixed = false;
  for (const rows of [report.a, report.b]) {
    if (!Array.isArray(rows) || !rows.length || rows.length > MAX_ENTRIES
        || Reflect.ownKeys(rows).length !== rows.length + 1) {
      throw new InputError('Invalid report request list.');
    }
    let skipped = 0;
    for (const row of rows) {
      if (row === null) {
        skipped++;
        continue;
      }
      if (!hasShape(row, ROW_KEYS)
          || !integer(row.route, 1, routes.length + 1)
          || !integer(row.host, 1, hosts + 1)
          || !(METHODS.has(row.method) || row.method === 'OTHER')
          || !(validStatus(row.status) || Object.is(row.status, 0))
          || !validTime(row.ms) || !validTime(row.wait)) {
        throw new InputError('Invalid report request fields.');
      }
      const previous = routes[row.route - 1];
      if (!previous) {
        routes.push(row);
        hosts = Math.max(hosts, row.host);
      } else if (row.host !== previous.host || row.method !== previous.method) {
        throw new InputError('Inconsistent route identity in report.');
      }
    }
    if (skipped === rows.length) throw new InputError('Invalid report request list.');
    if (skipped > 0) mixed = true;
  }
  // One portable representation per input. Old readers still accept every
  // comparison that has no gaps. A v1 reader must never see a null slot.
  if (mixed !== (report.version === 2)) throw new InputError('Invalid report request list.');
  return report;
}

export function parseReport(text) {
  const report = validateReport(readJSON(text));
  // JSON.parse silently discards duplicate keys. Require a byte-for-byte
  // re-encoding (apart from line endings) to catch hidden or overwritten data.
  const normalized = text.replace(/^\uFEFF/, '').replaceAll('\r\n', '\n').replace(/\n$/, '');
  const keys = [...REPORT_KEYS, ...ROW_KEYS];
  if (normalized !== JSON.stringify(report, keys)
      && normalized !== JSON.stringify(report, keys, 2)) {
    throw new InputError('Unexpected report encoding. Use an unedited Harpair JSON export.');
  }
  return report;
}
