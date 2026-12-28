import test from 'node:test';
import assert from 'node:assert/strict';
import { lire, personne, trouverTitulaire } from '../src/moteur/libelles.js';
import { preparerOperations, soldeCompte, vieCourante } from '../src/moteur/calculs.js';
import { coffreVide } from '../src/moteur/coffre.js';
import { aVenir, conseils } from '../src/moteur/horizon.js';
let n = 0;
const op = (date, montant, libelle, compte = 'c') => ({ id: `l${n++}`, compte, date, montant, libelle, brut: '' });
const coffre = (operations, x = {}) => ({
  ...coffreVide(),
  comptes: [
    { id: 'c', type: 'courant', solde: 500, dateSolde: '2027-04-20' },
    { id: 'r', type: 'courant', solde: 50, dateSolde: '2027-04-20' },
  ],
  operations,
  ...x,
});
const cat = (c) => Object.fromEntries(preparerOperations(c).map((o) => [o.id, o.categorie]));
test('nettoie les libellés étrangers', () => {
  assert.deepEqual(lire({ libelle: 'President Twn 128,00twd' }), {
    libelle: '7-Eleven',
    pays: 'Taïwan',
    etranger: true,
    rembourse: false,
    clair: true,
  });
  assert.equal(lire({ libelle: 'Aprr Fra 12,20eur' }).libelle, 'Aprr');
  assert.equal(lire({ libelle: 'Aprr Fra 12,20eur' }).etranger, false);
  assert.equal(lire({ libelle: 'Retrait DAB 04/12/26 Bank Tw Taipe Tw 5000twd' }).libelle, 'Retrait Taïwan');
  assert.equal(lire({ libelle: 'Virement à Lea B, Wero 45b27d44fd8c4fb8 Pizza' }).libelle, 'Virement à Lea B, Wero Pizza');
  assert.equal(lire({ libelle: 'Boulangerie Paul' }).libelle, 'Boulangerie Paul');
});
test('reconnaît le titulaire, ses comptes et ses livrets', () => {
  const L = [
    op('2027-04-02', -300, 'Virement à Mr Martin Paul, Virement Vers Livret A'),
    op('2027-04-08', 100, 'Virement de Mr Martin Paul, Virement Vers Compte De Cheques'),
    op('2027-04-09', -20, 'Virement à Paul Martin Autre Banque, Virement'),
    op('2027-04-10', 40, 'Virement de Mme Martin Julie, Bisous'),
    op('2027-04-11', 25, 'Virement de Lamarche Theo'),
  ];
  assert.deepEqual(trouverTitulaire(L), ['MARTIN', 'PAUL']);
  const k = cat(coffre(L));
  assert.deepEqual(
    L.map((o) => k[o.id]),
    ['epargne', 'epargne', 'virement', 'proches', 'proches'],
  );
});
test('suit le livret grâce aux virements', () => {
  const livret = { id: 'liv', type: 'epargne', solde: 1000, dateSolde: '2027-04-01' };
  const c = coffre([
    op('2027-04-02', -300, 'Virement à Mr Martin Paul, Virement Vers Livret A'),
    op('2027-04-08', 100, 'Virement de Mr Martin Paul, Virement Vers Compte De Cheques'),
  ]);
  c.comptes.push(livret);
  assert.equal(soldeCompte(livret, preparerOperations(c)), 1200);
});
test('distingue personnes et entreprises', () => {
  assert.equal(personne('Virement de Lea Durand'), true);
  assert.equal(personne('Virement de Mr Durand Leo, Pizza'), true);
  assert.equal(personne('Virement de Societe Exemple'), false);
  assert.equal(personne('Virement de CAF De Paris'), false);
  assert.equal(personne('Lidl'), false);
});
test('un remboursement réduit la dépense, un ami nommé Lamarche ne fait pas les courses', () => {
  const a = op('2027-04-03', 49.95, 'Rembourst CB Du Zara 3204');
  const b = op('2027-04-03', -12, 'Lea Prestation Services');
  const k = cat(coffre([a, b]));
  assert.equal(k[a.id], 'shopping');
  assert.notEqual(k[b.id], 'transport');
});
test('les mois passés à l’étranger ne servent pas de mois type', () => {
  const L = [];
  for (const m of ['2026-12', '2027-01', '2027-02', '2027-03'])
    for (let j = 1; j <= 28; j += 3)
      L.push(
        op(`${m}-${String(j).padStart(2, '0')}`, m > '2027-01' ? -90 : -20, m > '2027-01' ? `Zhong ${j} Twn 900,00twd` : 'Lidl'),
      );
  const c = coffre(L);
  const v = vieCourante(c, preparerOperations(c), '2027-04');
  assert.equal(v.montant, 200);
  assert.equal(v.ecartes, 2);
});
test('le prêt déjà prélevé n’est pas attendu une seconde fois, et l’écart est signalé', () => {
  const pret = {
    capital: 10000,
    taux: 2,
    moisDiffere: 24,
    moisRemboursement: 48,
    assuranceDiffere: 2,
    assuranceRemboursement: 3,
    debut: '2026-08-23',
  };
  const c = coffre([op('2027-03-04', -27.67, 'Echeance Pret 00001'), op('2027-04-05', -27.67, 'Echeance Pret 00001')], { pret });
  const o = preparerOperations(c);
  const L = aVenir(c, o, '2027-04-10', 40).filter((x) => x.categorie === 'credit');
  assert.deepEqual(
    L.map((x) => x.date),
    ['2027-05-05'],
  );
  assert.ok(conseils(c, o, '2027-04-10').some((x) => x.id.startsWith('pret-ecart')));
});
test('un contrat déjà fini est signalé', () => {
  const c = coffre([op('2027-04-05', -10, 'Lidl')], {
    profil: { revenu: 1100, finContrat: '2026-07-09', finRevenu: '2026-07', moisCoussin: 3 },
  });
  assert.ok(conseils(c, preparerOperations(c), '2027-04-10')[0].id.startsWith('contrat-'));
});
