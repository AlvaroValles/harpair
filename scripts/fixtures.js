// Rebuild the fictional checkout in examples/. Never record a real customer.
import { writeFileSync } from 'node:fs';

function capture(incident) {
  const entries = [];
  let elapsed = 0;
  function add(host, method, path, status, time, wait) {
    const url = 'https://' + host + '.example.test/' + path;
    entries.push({
      startedDateTime: new Date(Date.UTC(2025, 0, incident ? 2 : 1) + elapsed).toISOString(),
      time,
      request: {
        method, url, httpVersion: 'HTTP/2', cookies: [], headers: [],
        queryString: Array.from(new URL(url).searchParams, ([name, value]) => ({ name, value })),
        headersSize: -1, bodySize: 0,
      },
      response: {
        status, statusText: '', httpVersion: 'HTTP/2', cookies: [], headers: [],
        content: { size: 0, mimeType: 'application/octet-stream' },
        redirectURL: '', headersSize: -1, bodySize: 0,
      },
      cache: {}, timings: { send: 1, wait, receive: time - wait - 1 },
    });
    elapsed += time + 10;
  }
  add('store', 'GET', 'checkout', 200, incident ? 161 : 146, 111);
  add('static', 'GET', 'styles.css', 200, 58, 21);
  add('static', 'GET', 'cart.js', 200, incident ? 104 : 127, 40);
  add('api', 'GET', incident ? 'cart?id=beta' : 'cart?id=alpha', 200,
      incident ? 650 : 210, incident ? 602 : 166);
  add('api', 'POST', 'shipping', 200, incident ? 332 : 310, 285);
  add('api', 'GET', 'tax', 200, 92, 82);
  if (incident) {
    add('api', 'POST', 'payment', 503, 1280, 1230);
    add('api', 'POST', 'payment', 503, 1120, 1080);
    add('api', 'GET', 'health', 200, 240, 197);
  } else {
    add('api', 'POST', 'payment', 200, 180, 140);
    add('api', 'GET', 'receipt', 200, 287, 244);
  }
  add('store', 'POST', 'event', 204, 76, 75);
  return { log: { version: '1.2', creator: { name: 'Fictional checkout', version: '1' }, entries } };
}

for (const name of ['baseline', 'incident']) {
  writeFileSync(new URL('../examples/' + name + '.har', import.meta.url),
    JSON.stringify(capture(name === 'incident'), null, 2) + '\n');
}
