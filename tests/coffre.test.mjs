import assert from 'node:assert/strict';
import test from 'node:test';
import { preparerOperations } from '../src/moteur/calculs.js';
import { appliquer, coffreVide, ecrireSauvegarde, lireSauvegarde, rapprocher } from '../src/moteur/coffre.js';
import { donneesExemple } from '../src/moteur/exemple.js';
import { aVenir, budgetDuMois, conseils, libre, paysage } from '../src/moteur/horizon.js';

const o = (id, date, montant, source, plus) => ({ id, date, montant, libelle: id, compte: 'c', source, ...plus });
test('un relevé importé puis reçu de la banque ne compte qu’une fois', () => {
  const connues = [o('f1', '2026-12-10', -12.5, 'fichier'), o('f2', '2026-12-10', -3, 'fichier')];
  const r = rapprocher([o('b1', '2026-12-11', -12.5, 'banque'), o('b2', '2026-12-20', -3, 'banque')], connues);
  assert.deepEqual(
    r.ajoutees.map((x) => x.id),
    ['b2'],
  );
  assert.deepEqual(r.alias, { f1: 'b1' });
  let c = { ...coffreVide(), operations: connues };
  const cmd = [{ t: 'ajouterOps', lignes: [o('b1', '2026-12-11', -12.5, 'banque')] }];
  c = appliquer(c, cmd);
  c = appliquer(c, cmd);
  assert.equal(c.operations.length, 2);
});
test('deux cafés au même prix restent deux opérations', () => {
  const connues = [o('f1', '2026-12-10', -2.5, 'fichier')];
  const r = rapprocher([o('b1', '2026-12-10', -2.5, 'banque'), o('b2', '2026-12-11', -2.5, 'banque')], connues);
  assert.deepEqual(
    r.ajoutees.map((x) => x.id),
    ['b2'],
  );
});
test('les commandes ne modifient pas l’ancien coffre et refusent l’inconnu', () => {
  const a = coffreVide();
  const b = appliquer(a, [
    { t: 'poser', liste: 'comptes', valeur: { id: 'x', nom: 'X' } },
    { t: 'fusionner', cle: 'profil', valeur: { revenu: 1000 } },
    { t: 'enveloppes', valeur: { courses: 150, restos: 0 } },
  ]);
  assert.equal(a.comptes.length, 0);
  assert.equal(b.profil.revenu, 1000);
  assert.deepEqual(b.enveloppes, { courses: 150 });
  assert.throws(() => appliquer(a, [{ t: 'poser', liste: '__proto__', valeur: { id: '1' } }]));
  assert.throws(() => appliquer(a, [{ t: 'autre' }]));
  assert.equal(
    appliquer({ ...b, operations: [o('1', '2026-01-01', 1), { ...o('2', '2026-01-01', 1), compte: 'x' }] }, [
      { t: 'retirer', liste: 'comptes', id: 'x' },
    ]).operations.length,
    1,
  );
});
test('la sauvegarde se relit, y compris celle de la première version', () => {
  const c = appliquer(coffreVide(), [{ t: 'fusionner', cle: 'profil', valeur: { revenu: 5 } }]);
  assert.deepEqual(lireSauvegarde(ecrireSauvegarde(c, '2026-12-26')), c);
  const v1 = lireSauvegarde(
    JSON.stringify({
      application: 'palier',
      version: 1,
      docs: {
        'reglages/pret': { capital: 10 },
        'reglages/budget': { enveloppes: { courses: 9 } },
        'comptes/a': { nom: 'A' },
        'operations/a__2026-12': { compte: 'a', lignes: [{ id: '1', date: '2026-12-01', montant: -1 }] },
      },
    }),
  );
  assert.equal(v1.pret.capital, 10);
  assert.equal(v1.comptes[0].id, 'a');
  assert.equal(v1.operations[0].compte, 'a');
  assert.equal(v1.enveloppes.courses, 9);
  assert.throws(() => lireSauvegarde('{}'));
});
test('le paysage du mois passe par le solde réel aujourd’hui et couvre tous les jours', () => {
  const e = { ...coffreVide(), ...donneesExemple('2026-12-20') };
  const ops = preparerOperations(e);
  const p = paysage(e, ops, '2026-12-20');
  assert.equal(p.jours.length, 31);
  assert.equal(p.jours[19].solde, p.actuel);
  assert.equal(p.jours[19].prevu, false);
  assert.equal(p.jours[20].prevu, true);
  assert.equal(paysage({ ...e, comptes: [] }, ops, '2026-12-20'), null);
});
test('le reste à dépenser ne dépasse jamais l’argent présent', () => {
  const c = {
    ...coffreVide(),
    profil: { revenu: 1000, jourRevenu: 1, moisCoussin: 3 },
    comptes: [{ id: 'c', type: 'courant', solde: 80, dateSolde: '2026-12-20' }],
    operations: [o('s', '2026-12-01', 1000, 'main', { choix: 'salaire' })],
  };
  const l = libre(c, preparerOperations(c), '2026-12-20');
  assert.equal(l.limite, 'solde');
  assert.equal(l.montant, 80);
  assert.equal(l.jours, 12);
  const riche = { ...c, comptes: [{ ...c.comptes[0], solde: 5000 }] };
  assert.equal(libre(riche, preparerOperations(riche), '2026-12-20').montant, 1000);
  assert.equal(libre(coffreVide(), [], '2026-12-20'), null);
});
test('le reste à dépenser dit aussi ce que laisse le budget, pour que l’écran explique l’écart', () => {
  const c = {
    ...coffreVide(),
    profil: { revenu: 1000, jourRevenu: 1, moisCoussin: 3 },
    comptes: [{ id: 'c', type: 'courant', solde: 5000, dateSolde: '2026-12-20' }],
    operations: [
      o('s', '2026-12-01', 1000, 'main', { choix: 'salaire' }),
      o('d', '2026-12-05', -150, 'main', { choix: 'courses' }),
    ],
  };
  assert.equal(libre(c, preparerOperations(c), '2026-12-20').resteBudget, null);
  const avec = { ...c, enveloppes: { courses: 200 } };
  const l = libre(avec, preparerOperations(avec), '2026-12-20');
  assert.equal(l.resteBudget, 50);
  assert.equal(l.montant, 850);
});
test('à venir : le revenu déjà reçu n’est pas annoncé deux fois', () => {
  const c = {
    ...coffreVide(),
    profil: { revenu: 1000, jourRevenu: 28 },
    comptes: [{ id: 'c', type: 'courant', solde: 80, dateSolde: '2026-12-20' }],
  };
  assert.equal(aVenir(c, [], '2026-12-20', 11).length, 1);
  c.operations = [o('s', '2026-12-18', 1000, 'main', { choix: 'salaire' })];
  assert.equal(aVenir(c, preparerOperations(c), '2026-12-20', 11).length, 0);
});
test('budget et conseils', () => {
  const c = {
    ...coffreVide(),
    enveloppes: { courses: 50 },
    comptes: [{ id: 'c', type: 'courant', solde: 500, dateSolde: '2026-12-20' }],
    operations: [o('a', '2026-12-05', -60, 'main', { choix: 'courses' }), o('b', '2026-12-06', -10, 'main', { choix: 'restos' })],
  };
  const ops = preparerOperations(c);
  const b = budgetDuMois(c, ops, '2026-12');
  assert.equal(b.lignes[0].reste, -10);
  assert.equal(b.hors[0].id, 'restos');
  assert.ok(conseils(c, ops, '2026-12-20').some((x) => x.id === 'budget-courses-2026-12'));
  assert.equal(conseils(coffreVide(), [], '2026-12-20')[0].id, 'comptes');
});

test('le paysage ne dessine rien avant la première opération connue', () => {
  const e = {
    ...coffreVide(),
    comptes: [{ id: 'a', nom: 'A', type: 'courant', solde: 100, dateSolde: '2026-12-20' }],
    operations: [{ id: '1', date: '2026-12-15', montant: 80, libelle: 'X', compte: 'a' }],
  };
  const p = paysage(e, preparerOperations(e), '2026-12-20');
  assert.equal(p.jours[0].date, '2026-12-15');
  assert.equal(p.jours[p.aujourdhui].date, '2026-12-20');
  assert.equal(p.jours[p.aujourdhui].solde, 100);
});
test('un compte repris de la première version reste libre, pour que la banque le complète au lieu d’en créer un second', () => {
  const v1 = lireSauvegarde(
    JSON.stringify({
      application: 'palier',
      version: 1,
      docs: { 'comptes/bnp': { nom: 'BNP', type: 'courant', banque: 'bnp', ordre: 1, solde: 12 } },
    }),
  );
  assert.equal(v1.comptes[0].banque, undefined);
  assert.equal(v1.comptes[0].solde, 12);
});
test('sans dépense connue ce mois-ci ni solde, l’accueil n’annonce aucun montant à dépenser', () => {
  const c = {
    ...coffreVide(),
    profil: { revenu: 1000, moisCoussin: 3 },
    comptes: [{ id: 'c', nom: 'C', type: 'courant', solde: null }],
  };
  assert.equal(libre(c, [], '2026-12-20'), null);
  const vieux = { ...c, operations: [o('n', '2026-11-12', -20, 'c')] };
  assert.equal(libre(vieux, preparerOperations(vieux), '2026-12-20'), null);
  const frais = { ...c, operations: [o('d', '2026-12-12', -20, 'c')] };
  assert.equal(libre(frais, preparerOperations(frais), '2026-12-20').montant, 980);
});
test('l’app prévient quand le dernier relevé date de plus d’une semaine, sauf si une banque est reliée', () => {
  const c = {
    ...coffreVide(),
    profil: { revenu: 1000, moisCoussin: 3 },
    comptes: [{ id: 'c', nom: 'C', type: 'courant', solde: 500, dateSolde: '2026-11-30' }],
    operations: [o('n', '2026-11-30', -20, 'c')],
  };
  const ids = (x, d) => conseils(x, preparerOperations(x), d).map((k) => k.id);
  assert.ok(ids(c, '2026-12-20').includes('a-jour'));
  assert.ok(!ids(c, '2026-12-05').includes('a-jour'));
  assert.ok(
    !ids(
      { ...c, comptes: [{ ...c.comptes[0], banque: 'b' }], banques: [{ id: 'b', nom: 'B', comptes: [{ compte: 'c' }] }] },
      '2026-12-20',
    ).includes('a-jour'),
  );
});
