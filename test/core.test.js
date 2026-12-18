import assert from 'node:assert/strict';
import test from 'node:test';
import {
  compare, InputError, MAX_BYTES, parseHar, parseReport, skippedCount, validateReport,
} from '../src/core.js';

function entry(url = 'https://app.example/items', method = 'GET') {
  return { request: { url, method }, response: { status: 200 }, time: 23.8, timings: { wait: 19.2 } };
}

function har(...entries) {
  return parseHar(JSON.stringify({ log: { entries } }));
}

function pair() {
  const capture = har(entry());
  return compare(capture, capture).report;
}

test('IDs follow first encounter across captures and retain retries in file order', () => {
  const home = 'https://app.example/';
  const a = har(entry(), entry(home), entry(), entry(home, 'POST'));
  const b = har(entry('https://api.example/'), entry(home, 'POST'), entry(), entry('http://app.example/'));
  const { report, lookup } = compare(a, b);
  assert.deepEqual(report.a[0], { route: 1, host: 1, method: 'GET', status: 200, ms: 24, wait: 19 });
  assert.deepEqual(report.a.map(r => [r.route, r.host]), [[1, 1], [2, 1], [1, 1], [3, 1]]);
  assert.deepEqual(report.b.map(r => [r.route, r.host]), [[4, 2], [3, 1], [1, 1], [5, 3]]);
  assert.equal(lookup.get(3), home);
  assert.equal(lookup.size, 5);
  assert.equal(validateReport(report), report);
  assert.equal(compare(b, a).report.a[0].route, 1);
});

test('URL normalization drops credentials and fragments, exact mode compares serialized queries', () => {
  const a = har(entry('HTTPS://user:pass@APP.Example:443/a/../items?x=1#heading'));
  const b = har(entry('https://app.example/items?x=2'), entry('https://app.example/items?x=1'));
  const loose = compare(a, b);
  const strict = compare(a, b, { exact: true });
  assert.deepEqual(loose.report.b.map(r => r.route), [1, 1]);
  assert.deepEqual(strict.report.b.map(r => r.route), [2, 1]);
  assert.equal(strict.report.exact, true);
  assert.deepEqual([...strict.lookup.values()], Array(2).fill('https://app.example/items'));
  assert.deepEqual(compare(a, b), loose);
});

test('no HAR strings survive in report, even in unusual extension fields or method names', () => {
  const secret = 'DO-NOT-SHARE';
  const address = 'https://DO-NOT-SHARE.example/DO-NOT-SHARE?q=DO-NOT-SHARE';
  const request = entry(address, secret);
  request.request.headers = [{ name: 'Authorization', value: secret }];
  request.request.postData = { text: secret };
  request.response.content = { text: secret };
  request.response.statusText = secret;
  request.response.status = secret;
  request.time = secret;
  request.timings.wait = secret;
  request._initiator = { stack: secret };
  const capture = har(request, entry(address, 'PROPFIND'), entry(address, 'GET'), request);
  const { report } = compare(capture, capture);
  assert.deepEqual(report.a[0], { route: 1, host: 1, method: 'OTHER', status: 0, ms: null, wait: null });
  assert.deepEqual(report.a.map(r => r.route), [1, 2, 3, 1]);
  assert.equal(JSON.stringify(capture), '{"count":4,"skipped":0}');
  assert.doesNotMatch(JSON.stringify(report), /do-not-share|propfind|url|headers|content/i);
  assert.deepEqual(parseReport(JSON.stringify(report)), report);
});

test('unknowns and out-of-range values are distinct from zero', () => {
  const values = [
    [0, 0, -1], [100, 0.5, 0], [599, 3_600_000, 3_600_001],
    [600, null, '1'], [300.5, undefined, {}], ['200', -0.5, 42],
  ];
  const capture = har(...values.map(([status, time, wait]) => ({
    ...entry(), response: { status }, time, timings: { wait },
  })), { request: entry().request });
  const { report } = compare(capture, capture);
  assert.deepEqual(report.a.map(r => [r.status, r.ms, r.wait]), [
    [0, 0, null], [100, 1, 0], [599, 3_600_000, null],
    [0, null, null], [0, null, null], [0, null, 42], [0, null, null],
  ]);
});

test('bad HAR data is rejected with a safe, one-based position and no parser context', () => {
  for (const text of ['<SECRET>', 'null', '[]', '{}', '{"log":{"entries":[]}}']) {
    assert.throws(() => parseHar(text), e => e instanceof InputError && !e.message.includes('SECRET'));
  }
  for (const invalid of [
    null, {}, entry('foo:SECRET'), entry('https:///SECRET'), entry('SECRET'),
    entry('https://SECRET:99999/'), entry('https://a.example/\nSECRET'), entry({}, 'GET'),
    entry('javascript:SECRET'), entry('https:\\\\SECRET'), entry('http:SECRET'),
    entry('ws:SECRET'), entry('wss://SECRET:99999/'), entry('data:'), entry('file:'),
    entry(undefined, ['SECRET']), entry(undefined, 'GET SECRET'),
  ]) {
    assert.throws(() => har(entry(), invalid), e =>
      e instanceof InputError && e.message.startsWith('Entry 2 ') && !e.message.includes('SECRET'));
  }
  assert.throws(() => compare({}, har(entry())), InputError);
  assert.throws(() => compare(har(entry()), har(entry()), { exact: 'true' }), InputError);
});

test('mixed browser captures keep original positions and omit all non-HTTP fields', () => {
  const marker = 'private-marker';
  const ws = {
    request: { url: 'wss://socket.invalid/' + marker },
    _webSocketMessages: [{ type: 'receive', data: marker }], response: { status: 101 },
  };
  const mixed = har(ws, entry(), entry('data:text/plain,' + marker), entry('https://other.invalid/'));
  const regular = har(entry('https://other.invalid/'), entry());
  assert.deepEqual(mixed, { count: 2, skipped: 2 });
  const { report, lookup } = compare(mixed, regular);
  assert.equal(report.version, 2);
  assert.deepEqual(report.a.map(row => row?.route ?? null), [null, 1, null, 2]);
  assert.deepEqual(report.b.map(row => row.route), [2, 1]);
  assert.equal(skippedCount(report.a), mixed.skipped);
  assert.equal(skippedCount(report.b), 0);
  assert.doesNotMatch(JSON.stringify([report, ...lookup]), /private-marker|socket|data:|101/);
  assert.deepEqual(parseReport(JSON.stringify(report, null, 2)), report);
  assert.equal(compare(regular, mixed).report.version, 2);
  assert.equal(compare(regular, regular).report.version, 1);
});

test('recognized non-HTTP schemes are never parsed as HTTP exchanges', () => {
  const urls = [
    'data:image/gif;base64,QQ==', 'blob:https://example.invalid/marker', 'file:///local/marker',
    'filesystem:https://example.invalid/temporary/marker', 'about:blank', 'chrome://settings/',
    'chrome-untrusted://new-tab-page/', 'chrome-extension://marker/page', 'moz-extension://marker/path',
    'resource://gre/modules/marker', 'edge://settings/', 'devtools://devtools/bundled/marker',
    'safari-web-extension://marker/file', 'FTP://example.invalid/', 'ws://socket.invalid/', 'wss://socket.invalid/',
  ];
  const gaps = urls.map(url => ({ request: { url } }));
  const capture = har(entry(), ...gaps);
  assert.equal(capture.skipped, gaps.length);
  assert.deepEqual(compare(capture, capture).report.b.slice(1), Array(gaps.length).fill(null));
  assert.throws(() => har(...gaps), /no HTTP or HTTPS/);
  assert.throws(() => har(...gaps, entry('not a url')), e =>
    e instanceof InputError && e.message.startsWith('Entry ' + (gaps.length + 1) + ' '));
  assert.throws(() => har(entry(), ...Array(10_000).fill(gaps[0])), /10,000/);
});

test('v2 requires genuine gaps, at least one request per side and no free-text placeholders', () => {
  const mixed = compare(har(entry(), entry('about:blank')), har(entry())).report;
  for (const mutate of [
    r => { r.version = 1; }, r => { r.version = 3; }, r => { r.a.pop(); },
    r => { r.a[1] = 'ignored'; }, r => { r.a[1] = { skipped: true }; },
    r => { r.a[1] = false; }, r => { r.b = [null]; }, r => { r.a = [null, null]; },
    r => { r.b[0].route = 3; }, r => { r.b[0].host = 2; },
  ]) {
    const data = structuredClone(mixed);
    mutate(data);
    assert.throws(() => parseReport(JSON.stringify(data)), InputError);
  }
});

test('UTF-8 BOM, unknown status, missing timings and CRLF preserve strict import', () => {
  const text = JSON.stringify({ log: { entries: [
    { request: entry().request, response: { status: 0 }, timings: {} },
    { request: entry().request, time: -1, timings: { wait: -1 } },
  ] } });
  const parsed = parseHar('\uFEFF' + text);
  assert.throws(() => parseHar('\uFEFF\uFEFF' + text), InputError);
  const { report } = compare(parsed, parsed);
  for (const row of report.a) {
    assert.equal(row.status, 0);
    assert.equal(row.ms, null);
    assert.equal(row.wait, null);
  }
  const portable = '\uFEFF' + JSON.stringify(report, null, 2).replaceAll('\n', '\r\n') + '\r\n';
  assert.deepEqual(parseReport(portable), report);
  assert.throws(() => parseReport(portable.replace('{', '{"version":"PRIVATE",')), InputError);
});

test('limits count UTF-8 bytes and requests per file', () => {
  assert.equal(MAX_BYTES, 20 * 1024 * 1024);
  assert.throws(() => parseHar('é'.repeat(MAX_BYTES / 2 + 1)), /20 MiB/);
  assert.throws(() => parseReport(' '.repeat(MAX_BYTES + 1)), /20 MiB/);
  const requests = Array(10_000).fill(entry());
  const capture = har(...requests);
  const { report } = compare(capture, capture);
  assert.equal(parseReport(JSON.stringify(report, null, 2)).b.length, 10_000);
  assert.throws(() => har(...requests, entry()), /10,000/);
  report.a.push(report.a[0]);
  assert.throws(() => validateReport(report), InputError);
});

test('report validation closes every field and checks sequential, stable IDs', () => {
  for (const mutate of [
    r => { r.secret = ''; }, r => { r.exact = 'false'; }, r => { r.version = 2; },
    r => { r.b = []; }, r => { r.a = null; }, r => { r.a[0] = []; },
    r => { r.b[0].extra = 1; }, r => { delete r.a[0].wait; },
    r => { r.a[0].method = 'GET '; }, r => { r.a[0].method = ['POST']; },
    r => { r.b[0].method = 'POST'; }, r => { r.a[0].route = 2; },
    r => { r.a[0].host = 2; }, r => { r.b[0].host = 2; },
    r => { r.b[0].route = 3; }, r => { r.b[0].route = 1.5; },
    r => { r.b[0].route = 0; }, r => { r.b[0].host = '1'; },
    r => { r.a[0].status = null; }, r => { r.a[0].status = 99; },
    r => { r.a[0].status = 600; }, r => { r.b[0].status = 200.5; },
    r => { r.b[0].wait = -1; }, r => { r.b[0].ms = 3_600_001; },
    r => { r.b[0].ms = '5'; }, r => { r.b[0].wait = 0.5; },
  ]) {
    const report = pair();
    mutate(report);
    assert.throws(() => validateReport(report), InputError, String(mutate));
    assert.throws(() => parseReport(JSON.stringify(report)), InputError, String(mutate));
  }
});

test('only canonical compact and two-space report JSON can be reopened', () => {
  const report = pair();
  const compact = JSON.stringify(report);
  const pretty = JSON.stringify(report, null, 2);
  for (const text of [compact, pretty, pretty + '\n', compact + '\r\n', pretty.replaceAll('\n', '\r\n')]) {
    assert.deepEqual(parseReport(text), report);
  }
  for (const text of [
    compact.replace('{', '{"version":"SECRET",'),
    compact.replace('"route":1', '"route":"SECRET","route":1'),
    compact.replace('200', '2e2'),
    compact.replace('GET', '\\u0047ET'),
    compact.replace('{', '{"__proto__":"SECRET",'),
    compact.replace('"version":1,"exact":false', '"exact":false,"version":1'),
    ' ' + compact, compact + '\n\n', compact + 'SECRET',
  ]) {
    assert.throws(() => parseReport(text), e => e instanceof InputError && !e.message.includes('SECRET'));
  }
});
