import test from 'node:test';
import assert from 'node:assert/strict';
import { preparerOperations, projeter } from '../src/moteur/calculs.js';
import { completer } from '../src/moteur/coffre.js';
import { parCategorie } from '../src/moteur/commerces.js';
import { interetsDuMois, livretDe, livretsDe } from '../src/moteur/livrets.js';
import { abonnementsSuivis, aRanger } from '../src/moteur/veille.js';

const D = '2027-01-10';
const op = (id, date, montant, libelle, plus = {}) => ({ id, date, montant, libelle, compte: 'c', ...plus });
const coffre = (operations = [], plus = {}) =>
  completer({ comptes: [{ id: 'c', nom: 'Courant', type: 'courant', solde: 0, dateSolde: D }], operations, ...plus });

test('un livret suit son taux légal, ou celui que la personne écrit', () => {
  assert.equal(livretDe({ nom: 'Livret A' }).taux, 1.7);
  assert.equal(livretDe({ nom: 'Livret Jeune', taux: 3 }).taux, 3);
  assert.equal(livretDe({ nom: 'Livret Jeune', taux: 0 }).taux, 0);
  assert.equal(livretDe({ nom: 'Livret Jeune' }).plafond, 1600);
  assert.equal(livretDe({ nom: 'Tirelire' }).taux, 0);
});
test('l’argent va d’abord là où il rapporte le plus, jusqu’au plafond', () => {
  const L = livretsDe({
    comptes: [
      { id: 'a', nom: 'Livret A', type: 'epargne' },
      { id: 'j', nom: 'Livret Jeune', type: 'epargne', taux: 3 },
    ],
  });
  assert.deepEqual(
    L.map((l) => l.id),
    ['j', 'a'],
  );
  assert.equal(Math.round(interetsDuMois(L, 2800) * 1200), 1600 * 3 + 1200 * 1.7);
  assert.equal(interetsDuMois(L, -50), 0);
});
test('les intérêts arrivent en décembre et restent sur le livret', () => {
  const c = coffre([], {
    comptes: [
      { id: 'c', nom: 'Courant', type: 'courant', solde: 0, dateSolde: D },
      { id: 'a', nom: 'Livret A', type: 'epargne', solde: 1200, dateSolde: D },
    ],
    profil: { vieCourante: 1 },
  });
  const p = projeter(c, [], D, { nbMois: 12, essai: { vie: 0 } });
  const m = Object.fromEntries(p.lignes.map((l) => [l.mois, l]));
  assert.equal(m['2027-11'].solde, 1200);
  assert.equal(m['2027-12'].interets, 18.7); // 11 mois à 1,7 % sur 1 200 €
  assert.equal(m['2027-12'].solde, 1218.7);
  assert.equal(m['2027-12'].cote, 1218.7);
  assert.ok(p.interets > 18.7 && p.interets < 21);
});
test('la carte PASS sans la ville rejoint le commerce connu, sauf s’il y en a deux', () => {
  const com = (id) => ({ id, nom: 'Chez Zed', categorie: 'restos', sur: true });
  const o = [op('1', '2027-01-04', -12, 'Zedy', { pass: true }), op('2', '2027-01-05', -9, 'Zedy')];
  const lire = (commercants) =>
    Object.fromEntries(preparerOperations(coffre(o, { commercants })).map((x) => [x.id, [x.libelle, x.categorie]]));
  assert.deepEqual(lire([com('ZEDY NANCY')])[1], ['Chez Zed', 'restos']);
  assert.equal(lire([com('ZEDY NANCY')])[2][1], 'a-classer');
  assert.equal(lire([com('ZEDY NANCY'), com('ZEDY LILLE')])[1][1], 'a-classer');
});
test('ce qui reste à ranger va du plus récent au plus ancien', () => {
  const c = coffre([
    op('1', '2027-01-02', -500, 'Zorglub'),
    op('2', '2027-01-08', -2, 'Plougastel'),
    op('3', '2026-12-20', -90, 'Wibble'),
  ]);
  assert.deepEqual(
    aRanger(c, preparerOperations(c), D).map((q) => q.op.id),
    ['2', '1', '3'],
  );
});
test('un abonnement marqué terminé n’est plus proposé, sauf s’il reprend', () => {
  const L = ['2025-09-21', '2026-03-23', '2026-09-21'].map((d, i) => op(`t${i}`, d, -29.88, 'Toonix'));
  const charges = [
    { id: 'x', nom: 'Toonix', montant: 29.88, categorie: 'abonnements', rythme: 'semestre', debut: '2026-03', fin: '2026-09' },
  ];
  const suivis = (ops, k) => {
    const c = coffre(ops, { charges: k, regles: [{ id: 'TOONIX', cle: 'TOONIX', categorie: 'abonnements' }] });
    return abonnementsSuivis(c, preparerOperations(c)).length;
  };
  const fin = op('z', '2027-01-09', -1, 'Autre');
  assert.equal(suivis([...L, fin], []), 1);
  assert.equal(suivis([...L, fin], charges), 0);
  assert.equal(suivis([...L, op('t3', '2027-03-21', -29.88, 'Toonix')], charges), 1);
});
test('la vue par catégorie compte tout, au centime', () => {
  const c = coffre([
    op('1', '2027-01-02', -10.1, 'x', { choix: 'restos' }),
    op('2', '2027-01-03', -0.2, 'y', { choix: 'restos' }),
    op('3', '2027-01-04', 4, 'z', { choix: 'shopping' }),
  ]);
  assert.deepEqual(parCategorie(preparerOperations(c)), [
    { id: 'restos', nb: 2, total: -10.3 },
    { id: 'shopping', nb: 1, total: 4 },
  ]);
});
