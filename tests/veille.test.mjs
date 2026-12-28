import test from 'node:test';
import assert from 'node:assert/strict';
import {
  abonnements,
  abonnementsSuivis,
  encorePreleves,
  questions,
  repondreAbonnement,
  repondreClassement,
} from '../src/moteur/veille.js';
import { appliquer, coffreVide } from '../src/moteur/coffre.js';
import { preparerOperations, projeter } from '../src/moteur/calculs.js';
import { auRythme, conseils } from '../src/moteur/horizon.js';
const D = '2027-04-20';
let n = 0;
const op = (date, montant, libelle, x = {}) => ({
  id: `o${n++}`,
  compte: 'c',
  date,
  montant: -montant,
  libelle,
  brut: libelle,
  ...x,
});
const coffre = (operations, x = {}) => ({
  ...coffreVide(),
  comptes: [{ id: 'c', type: 'courant', solde: 900, dateSolde: D }],
  operations,
  ...x,
});
const prets = (c) => preparerOperations(c);
const mensuel = (nom, prix, jours = ['2027-01-12', '2027-02-12', '2027-03-12', '2027-04-12']) =>
  jours.map((d, i) => op(d, Array.isArray(prix) ? prix[i] : prix, nom));
test('repère un abonnement par le nom, le prix proche et le rythme', () => {
  const [a] = abonnements(prets(coffre(mensuel('SPOTIFY P1A2B3', 10.99))));
  assert.equal(a.rythme, 'mois');
  assert.equal(a.fois, 4);
  assert.equal(a.parAn, 131.88);
  assert.equal(a.actif, true);
  assert.equal(abonnements(prets(coffre([op('2026-04-02', 49, 'ADOBE'), op('2027-04-02', 49, 'ADOBE')])))[0].rythme, 'an');
});
test('un service inconnu est repéré dès trois prélèvements réguliers', () => {
  const j = ['2027-02-05', '2027-03-05', '2027-04-06'];
  assert.equal(abonnements(prets(coffre(mensuel('ZORGLUB SERVICES', 6.5, j)))).length, 1);
  assert.equal(abonnements(prets(coffre(mensuel('ZORGLUB SERVICES', 6.5, j.slice(1))))).length, 0);
});
test('deux abonnements chez le même marchand restent séparés', () => {
  const L = abonnements(prets(coffre([...mensuel('APPLE.COM/BILL', 2.99), ...mensuel('APPLE.COM/BILL', 9.99)])));
  assert.deepEqual(
    L.map((a) => a.montant),
    [9.99, 2.99],
  );
  assert.notEqual(L[0].id, L[1].id);
});
test('les courses de tous les jours ne sont pas un abonnement', () => {
  const L = [];
  for (let i = 1; i < 28; i += 3)
    for (const m of ['01', '02', '03', '04']) L.push(op(`2027-${m}-${String(i).padStart(2, '0')}`, 20 + (i % 5), 'LIDL 123'));
  assert.equal(abonnements(prets(coffre(L))).length, 0);
});
test('un abonnement arrêté n’est plus signalé', () => {
  const c = coffre([...mensuel('NETFLIX', 13.49, ['2026-10-12', '2026-11-12', '2026-12-12']), op('2027-04-18', 5, 'LIDL')]);
  assert.equal(abonnementsSuivis(c, prets(c)).length, 0);
});
test('répondre : garder crée la dépense fixe, résilier surveille la suite', () => {
  let c = coffre(mensuel('SPOTIFY', 10.99));
  let [q] = questions(c, prets(c), D);
  assert.equal(q.type, 'abonnement');
  const g = appliquer(c, repondreAbonnement(q.abo, 'garde', D));
  assert.equal(g.charges[0].montant, 10.99);
  assert.equal(questions(g, prets(g), D).length, 0);
  c = appliquer(c, repondreAbonnement(q.abo, 'resilier', D));
  assert.equal(c.charges.length, 0);
  assert.equal(encorePreleves(c, prets(c)).length, 0);
  c = appliquer(c, [{ t: 'ajouterOps', lignes: [op('2027-05-12', 10.99, 'SPOTIFY')] }]);
  assert.equal(encorePreleves(c, prets(c)).length, 1);
  assert.ok(conseils(c, prets(c), '2027-05-14').some((x) => /Spotify/i.test(x.titre)));
});
test('une hausse de prix est signalée une fois', () => {
  let c = coffre(mensuel('NETFLIX', 13.49, ['2027-01-12', '2027-02-12', '2027-03-12']));
  c = appliquer(c, repondreAbonnement(abonnementsSuivis(c, prets(c))[0], 'garde', '2027-03-20'));
  c = appliquer(c, [{ t: 'ajouterOps', lignes: [op('2027-04-12', 14.99, 'NETFLIX')] }]);
  const [q] = questions(c, prets(c), D);
  assert.equal(q.type, 'hausse');
  c = appliquer(c, [{ t: 'poser', liste: 'reponses', valeur: { id: q.id, reponse: 'vu', date: D } }]);
  assert.equal(questions(c, prets(c), D).length, 0);
});
test('un abonnement inconnu : une seule question, puis rangé tout seul', () => {
  let c = coffre(mensuel('ZORGLUB SERVICES', [6, 6, 6, 6.5]));
  const L = questions(c, prets(c), D);
  assert.equal(L.length, 1);
  assert.match(L[0].texte, /6,00.*6,50/);
  c = appliquer(c, repondreAbonnement(L[0].abo, 'garde', D));
  assert.equal(questions(c, prets(c), D).length, 0);
  assert.equal(prets(c)[0].categorie, 'abonnements');
});
test('demande pour l’inconnu, retient la réponse', () => {
  let c = coffre([op('2027-04-10', 24, 'KDO TRUC'), op('2027-04-15', 12, 'KDO TRUC')]);
  const [q] = questions(c, prets(c), D);
  assert.equal(q.type, 'classer');
  c = appliquer(c, repondreClassement(q, prets(c), 'cadeaux', true));
  assert.equal(questions(c, prets(c), D).length, 0);
  c = appliquer(c, [{ t: 'ajouterOps', lignes: [op('2027-04-19', 30, 'KDO TRUC')] }]);
  assert.equal(prets(c)[0].categorie, 'cadeaux');
});
test('vérifie les enseignes où l’on achète de tout, sans insister', () => {
  let c = coffre([op('2027-04-10', 64, 'AMAZON FR'), op('2027-04-11', 8, 'BOULANGERIE X')]);
  const L = questions(c, prets(c), D);
  assert.equal(L.length, 1);
  assert.equal(L[0].type, 'verifier');
  c = appliquer(c, repondreClassement(L[0], prets(c), 'shopping', false));
  assert.equal(questions(c, prets(c), D).length, 0);
  c = appliquer(c, [{ t: 'ajouterOps', lignes: [op('2027-04-19', 30, 'AMAZON FR')] }]);
  assert.equal(questions(c, prets(c), D).length, 1);
});
test('annonce un dépassement avant qu’il arrive', () => {
  const c = coffre(
    [op('2027-04-02', 30, 'BRASSERIE A'), op('2027-04-06', 30, 'BRASSERIE B'), op('2027-04-09', 30, 'BRASSERIE C')],
    { enveloppes: { restos: 120 } },
  );
  const o = prets(c);
  assert.equal(auRythme(c, o, '2027-04-10').restos, 270);
  assert.ok(conseils(c, o, '2027-04-10').some((x) => x.id.startsWith('rythme-restos')));
});
test('scénario : alternance en septembre et crédit repoussé', () => {
  const c = coffre([], {
    profil: { revenu: 1100, finRevenu: '2027-07', moisCoussin: 3 },
    enveloppes: { courses: 300 },
    pret: {
      capital: 10000,
      taux: 2,
      moisDiffere: 24,
      moisRemboursement: 48,
      assuranceDiffere: 2,
      assuranceRemboursement: 3,
      debut: '2025-08-20',
    },
  });
  const m = (essai) => Object.fromEntries(projeter(c, [], D, { nbMois: 10, essai }).lignes.map((l) => [l.mois, l]));
  const a = m({ revenuApres: 1200, moisRevenuApres: '2027-09' });
  assert.equal(a['2027-08'].revenus, 0);
  assert.equal(a['2027-09'].revenus, 1200);
  const r = m({ report: 3 });
  assert.equal(r['2027-11'].credit, r['2027-08'].credit);
  assert.ok(r['2027-12'].credit > r['2027-11'].credit);
});
