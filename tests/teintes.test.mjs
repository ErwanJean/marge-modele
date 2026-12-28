import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { COULEURS, teinte } from '../src/moteur/teintes.js';

const lum = (h) => {
  const [r, g, b] = [1, 3, 5]
    .map((i) => parseInt(h.slice(i, i + 2), 16) / 255)
    .map((v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
const surBlanc = (h) => 1.05 / (lum(h) + 0.05);

test('le texte blanc se lit sur chaque carte de banque', () => {
  for (const [r, ...bords] of [...COULEURS, teinte('Banque inconnue')])
    for (const c of bords) assert.ok(surBlanc(c) >= 4.5, `${r} ${c} : ${surBlanc(c).toFixed(2)}`);
});
test('le texte secondaire se lit sur le fond et sur un panneau, en clair et en sombre', () => {
  const css = readFileSync(new URL('../src/style.css', import.meta.url), 'utf8');
  const hexa = (h) => (h.length === 4 ? `#${[...h.slice(1)].map((x) => x + x).join('')}` : h);
  const lire = (nom) => [...css.matchAll(new RegExp(`\\n  --${nom}: (#[0-9a-f]{3,6});`, 'g'))].slice(0, 2).map((m) => hexa(m[1]));
  const ecart = (a, b) => (Math.max(lum(a), lum(b)) + 0.05) / (Math.min(lum(a), lum(b)) + 0.05);
  for (const surface of ['toile', 'panneau'])
    for (const texte of ['doux', 'accent', 'gain', 'alerte'])
      [0, 1].forEach((i) => {
        const [s, t] = [lire(surface)[i], lire(texte)[i]];
        assert.ok(ecart(t, s) >= 4.5, `${texte} ${t} sur ${surface} ${s} : ${ecart(t, s).toFixed(2)}`);
      });
});
