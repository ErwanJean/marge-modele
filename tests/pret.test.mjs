import test from 'node:test';
import assert from 'node:assert/strict';
import { mensualite, echeancier, situation, rembourserAvance, echeanceDuMois } from '../src/moteur/pret.js';
import { ajouterMois, ecartMois, ecartJours, eur, normaliser } from '../src/moteur/outils.js';
// Chiffres recopiés d'une vraie offre : 20 000 EUR, 1,76 %, 24 mois de différé partiel puis 60 mois.
const P = {
  capital: 20000,
  taux: 1.76,
  moisDiffere: 24,
  moisRemboursement: 60,
  assuranceDiffere: 3,
  assuranceRemboursement: 6,
  debut: '2025-08-23',
};
test('mensualités identiques à celles de l’offre', () => {
  assert.equal(mensualite(20000, 1.76, 60), 348.46);
  const e = echeancier(P);
  assert.equal(e.length, 84);
  assert.equal(e[0].interets, 29.33);
  assert.equal(e[0].total, 32.33);
  assert.equal(e[23].date, '2027-08-23');
  assert.equal(e[24].date, '2027-09-23');
  assert.equal(e[24].total, 354.46);
});
test('coût total : 1 611,52 EUR d’intérêts, 432 EUR d’assurance, capital soldé', () => {
  const s = situation(P, '2026-12-26');
  assert.ok(Math.abs(s.interetsTotal - 1611.52) < 0.5, String(s.interetsTotal));
  assert.equal(s.assuranceTotal, 432);
  assert.equal(s.lignes.at(-1).restant, 0);
  assert.equal(s.restant, 20000);
  assert.equal(s.passees.length, 16);
  assert.equal(s.moisAvantMarche, 9);
  assert.equal(s.hausse, 322.13);
  assert.equal(s.fin, '2032-08-23');
});
test('échéance par mois', () => {
  const e = echeancier(P);
  assert.equal(echeanceDuMois(e, '2027-08'), 32.33);
  assert.equal(echeanceDuMois(e, '2027-09'), 354.46);
  assert.equal(echeanceDuMois(e, '2032-09'), 0);
});
test('remboursement anticipé : gain faible, livret comparable', () => {
  const r = rembourserAvance(P, 1000, '2026-12-26', 2.5);
  assert.ok(r.interetsEconomises > 60 && r.interetsEconomises < 110, String(r.interetsEconomises));
  assert.ok(r.gainLivret > r.interetsEconomises);
  assert.ok(r.moisGagnes >= 2 && r.moisGagnes <= 4, String(r.moisGagnes));
  const tout = rembourserAvance(P, 99999, '2026-12-26', 1.7);
  assert.equal(tout.verse, 20000);
  assert.ok(Math.abs(tout.interetsEconomises - situation(P, '2026-12-26').interetsRestants) < 0.01);
});
test('dates', () => {
  assert.equal(ajouterMois('2026-12', 1), '2027-01');
  assert.equal(ajouterMois('2026-01-31', 1), '2026-02-28');
  assert.equal(ajouterMois('2027-01', -1), '2026-12');
  assert.equal(ecartMois('2026-12', '2027-09'), 9);
  assert.equal(ecartJours('2026-12-26', '2027-01-01'), 6);
  assert.equal(normaliser('Café  Crème'), 'CAFE CREME');
  assert.equal(eur(-0.2), '0\u00a0€');
});
