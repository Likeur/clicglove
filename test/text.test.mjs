// Every text in use must exist in both languages, with no missing or unused key.
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import test from 'node:test';

const root = new URL('../extension/', import.meta.url);
const read = (name) => readFileSync(new URL(name, root), 'utf8');
const locale = (language) => JSON.parse(read(`_locales/${language}/messages.json`));
const [en, fr] = [locale('en'), locale('fr')];
const sources = readdirSync(root).filter((name) => /\.(js|html|json)$/.test(name)).map(read).join('\n');

test('same texts and same values in both languages', () => {
  assert.deepEqual(Object.keys(en).sort(), Object.keys(fr).sort());
  const values = (text) => [...new Set(text.match(/\$\d/g) ?? [])].sort();
  for (const key of Object.keys(en)) assert.deepEqual(values(en[key].message), values(fr[key].message), key);
});

test('no missing or unused text', () => {
  const quoted = new Set([...sources.matchAll(/['"`@]([a-zA-Z0-9]+)['"`]/g)].map((m) => m[1]));
  const built = ['cameraTimeout', 'micTimeout', 'cameraBlocked', 'micBlocked', 'cameraBusy', 'micBusy', 'description', 'togglePause'];
  for (const key of Object.keys(en)) assert.ok(quoted.has(key) || built.includes(key), `unused: ${key}`);
  const used = [...sources.matchAll(/data-t(?:-title|-aria-label)?="(\w+)"|\b(?:t|failure|coded)\('(\w+)'/g)].map((m) => m[1] ?? m[2]);
  assert.ok(used.length > 50);
  for (const key of used) assert.ok(en[key], `missing: ${key}`);
});

test('description accepted by the Chrome Web Store', () => {
  for (const words of [en, fr]) assert.ok(words.description.message.length <= 132);
});
