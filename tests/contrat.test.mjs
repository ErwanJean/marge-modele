import test from 'node:test';
import assert from 'node:assert/strict';
import { moisPayes, objectifMarche, preparerOperations, projeter, proposerBudget, revenuDuMois } from '../src/moteur/calculs.js';
import { coffreVide } from '../src/moteur/coffre.js';
import { conseils, libre } from '../src/moteur/horizon.js';
const CONTRAT = { typeRevenu: 'stage', revenu: 1000, moisCoussin: 3, debutContrat: '2027-01-11', finContrat: '2027-07-09' };
const avec = (p) => ({ ...p, ...moisPayes(p) });
const PRET = {
  capital: 10000,
  taux: 2,
  moisDiffere: 24,
  moisRemboursement: 48,
  assuranceDiffere: 2,
  assuranceRemboursement: 3,
  debut: '2025-08-20',
};
const D = '2026-12-27';
const coffre = (x = {}) => ({ ...coffreVide(), profil: avec({ ...CONTRAT, jourCloture: 15 }), pret: PRET, ...x });
test('mois incomplets payés au prorata des jours ouvrés', () => {
  const p = avec(CONTRAT);
  assert.equal(p.debutRevenu, '2027-01');
  assert.equal(p.finRevenu, '2027-07');
  assert.equal(revenuDuMois(p, '2026-12'), 0);
  assert.equal(revenuDuMois(p, '2027-01'), 714.29);
  assert.equal(revenuDuMois(p, '2027-03'), 1000);
  assert.equal(revenuDuMois(p, '2027-07'), 318.18);
  assert.equal(revenuDuMois(p, '2027-08'), 0);
});
test('paie arrêtée le 15 : la première ne couvre que cinq jours', () => {
  const p = avec({ ...CONTRAT, jourCloture: 15 });
  assert.equal(revenuDuMois(p, '2027-01'), 217.39);
  assert.equal(revenuDuMois(p, '2027-02'), 1000);
  assert.equal(revenuDuMois(p, '2027-07'), 818.18);
  assert.equal(revenuDuMois(p, '2027-08'), 0);
  const tard = avec({ ...CONTRAT, jourCloture: 15, debutContrat: '2027-01-18', finContrat: '2027-07-23' });
  assert.equal(tard.debutRevenu, '2027-02');
  assert.equal(tard.finRevenu, '2027-08');
  assert.ok(revenuDuMois(tard, '2027-08') > 0);
  assert.equal(revenuDuMois(tard, '2027-01'), 0);
});
test('un ancien réglage au mois près garde des mois entiers', () => {
  const p = { revenu: 1000, debutRevenu: '2027-01', finRevenu: '2027-07' };
  assert.equal(revenuDuMois(p, '2027-01'), 1000);
  assert.equal(revenuDuMois(p, '2027-08'), 0);
  assert.equal(revenuDuMois({ revenu: 1000 }, '2030-01'), 1000);
});
test('l’épargne pour le crédit se répartit sur les mois réellement payés', () => {
  const c = coffre({ comptes: [{ id: 'c', type: 'courant', solde: 0, dateSolde: D }] });
  const o = objectifMarche(c, [], D);
  const parts = 217.39 / 1000 + 5 + 818.18 / 1000;
  assert.ok(Math.abs(o.parMois - o.manque / parts) < 0.02);
  assert.equal(o.ceMois, 0);
  assert.equal(o.finAvant, true);
  const k = conseils(c, [], D).find((x) => x.id === 'marche');
  assert.match(k.titre, /dès janvier/);
  assert.match(k.texte, /avant/);
  const p = projeter(c, [], D, { nbMois: 9 });
  assert.equal(p.lignes.find((l) => l.mois === '2027-01').revenus, 217.39);
});
test('avant la première paie, l’argent des comptes doit tenir jusque-là', () => {
  const c = coffre({
    comptes: [{ id: 'c', type: 'courant', solde: 400, dateSolde: D }],
    operations: [{ id: 'x', date: '2026-12-10', montant: -300, libelle: 'X', compte: 'c' }],
  });
  const l = libre(c, preparerOperations(c), D);
  assert.equal(l.limite, 'attente');
  assert.equal(l.jusqua, '2027-01-31');
  assert.equal(l.jours, 35);
  assert.ok(l.montant < 400 && l.montant > 350);
  assert.equal(l.parJour, Math.round((l.montant / 35) * 100) / 100);
  const sansSolde = { ...c, comptes: [{ id: 'c', type: 'courant', solde: null }] };
  assert.equal(libre(sansSolde, preparerOperations(sansSolde), D), null);
});
test('en cours de mois, la paie du 31 ne se dépense pas avant d’être reçue', () => {
  const c = coffre({ pret: null, comptes: [{ id: 'c', type: 'courant', solde: 200, dateSolde: '2027-02-05' }] });
  const l = libre(c, [], '2027-02-05');
  assert.equal(l.limite, 'attente');
  assert.equal(l.montant, 200);
  assert.equal(l.jusqua, '2027-02-28');
});
test('le budget de départ se base sur un mois normal, même avant le début du contrat', () => {
  assert.ok(proposerBudget(coffre(), [], D).libre > 900);
});
