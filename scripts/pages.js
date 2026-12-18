import assert from 'node:assert/strict';
import { copyFileSync, lstatSync, mkdirSync, readdirSync, readFileSync } from 'node:fs';
import './build.js';

// Pages uploads dereference links. Refuse an unexpected output tree instead
// of clearing it or uploading anything besides the standalone application.
for (const dir of ['dist', 'dist/pages']) {
  mkdirSync(dir, { recursive: true });
  assert.ok(lstatSync(dir).isDirectory(), 'Expected a real directory: ' + dir);
}
const output = 'dist/pages/index.html';
for (const file of readdirSync('dist/pages')) {
  assert.equal(file, 'index.html', 'Move unexpected contents out of dist/pages before building');
  const stat = lstatSync(output);
  assert.ok(stat.isFile() && stat.nlink === 1, 'Refusing to overwrite links in dist/pages');
  assert.match(readFileSync(output, 'utf8'), /<title[^>]*>[^<]*Harpair/i,
    'Refusing to overwrite an unrelated index.html');
}
copyFileSync('Harpair.html', output);
assert.deepEqual(readdirSync('dist/pages'), ['index.html']);
assert.ok(readFileSync(output).equals(readFileSync('Harpair.html')));
console.log('Verified dist/pages/index.html. No deployment was performed.');
