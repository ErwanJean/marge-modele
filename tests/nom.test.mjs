import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';

const lire = (f) => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8');
const ancien = JSON.parse(lire('public/manifest.webmanifest'));
const nouveau = JSON.parse(lire('public/marge.webmanifest'));

test('l’app s’affiche sous le nom Marge et reste la même app installée', () => {
  assert.equal(nouveau.name, 'Marge');
  assert.match(lire('index.html'), /href="\/marge\.webmanifest"/);
  assert.equal(nouveau.id, ancien.id);
  assert.equal(nouveau.start_url, ancien.start_url);
});

test('la première app Windows reconnaît encore le site', () => {
  // Elle lit /manifest.webmanifest à chaque ouverture et refuse un nom qui ne commence pas par « Palier ».
  assert.ok(ancien.name.startsWith('Palier'));
});
