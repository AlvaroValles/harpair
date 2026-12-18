import { createHash } from 'node:crypto';
import { lstatSync, readFileSync, writeFileSync } from 'node:fs';
import { Script } from 'node:vm';

const read = file => readFileSync(new URL('../' + file, import.meta.url), 'utf8').replaceAll('\r\n', '\n');
const hash = text => createHash('sha256').update(text).digest('base64');

// These modules use one-line named imports and top-level export declarations.
// Keep the HTML executable from file:// without an HTTP server or runtime fetch.
const modules = ['core', 'pairing', 'analysis', 'messages', 'report', 'language', 'app'].map(name =>
  read('src/' + name + '.js')
    .replace(/^import \{[^}]+\} from '\.\/(core|pairing|analysis|messages|report|language)\.js';$/gm, '')
    .replace(/^export (?=function |class |const )/gm, ''));
const demo = ['baseline', 'incident'].map(name => JSON.stringify(JSON.parse(read('examples/' + name + '.har'))));
const content = JSON.stringify(demo).replaceAll('<', '\\u003c');
const js = `'use strict';\n(() => {\nconst demoFiles = ${content};\n${modules.join('\n')}\n})();`;
new Script(js); // Fail on collisions or unsupported module syntax.
const css = read('src/style.css');
const mark = read('docs/images/mark.svg');
if (/<\/script/i.test(js) || /<\/style/i.test(css)) throw Error('Unexpected closing tag');
const parts = {
  VERSION: JSON.parse(read('package.json')).version, STYLE: css, SCRIPT: js, HASH: hash(js), STYLEHASH: hash(css),
  LOGO: mark, ICON: Buffer.from(mark).toString('base64'),
};
let html = read('src/index.html').replace(/@([A-Z]+)@/g, (_, key) => {
  if (!Object.hasOwn(parts, key)) throw Error('Unknown template part ' + key);
  return parts[key];
});
// A standalone download must carry the license when one is adopted.
if (JSON.parse(read('package.json')).license === 'Apache-2.0') {
  const license = read('LICENSE');
  if (license.includes('-->')) throw Error('Invalid license comment');
  html += '<!--\n' + license + '\n-->\n';
}
const output = new URL('../Harpair.html', import.meta.url);
const existing = lstatSync(output, { throwIfNoEntry: false });
if (existing && (!existing.isFile() || existing.nlink !== 1)) throw Error('Unsafe HTML destination');
writeFileSync(output, html);
