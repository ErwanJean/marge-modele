import test from 'node:test';
import assert from 'node:assert/strict';
import { doublonsPossibles, moisVides, rapprocherSolde, santeDesDonnees, suivreSolde } from '../src/moteur/sante.js';
import { coffreVide } from '../src/moteur/coffre.js';
const o = (date, montant, libelle = 'Lidl', plus = {}) => ({
  id: `${date}${montant}${libelle}${plus.source || ''}`,
  date,
  montant,
  libelle,
  compte: 'b',
  categorie: 'courses',
  ...plus,
});
test('garde un solde par jour, sur trois mois', () => {
  let S = [];
  S = suivreSolde(S, { solde: 100, dateSolde: '2027-01-01' });
  S = suivreSolde(S, { solde: 90, dateSolde: '2027-01-02' });
  S = suivreSolde(S, { solde: 80, dateSolde: '2027-01-02' });
  assert.deepEqual(
    S.map((x) => x.solde),
    [100, 80],
  );
  assert.equal(suivreSolde(S, { solde: 5, dateSolde: '2027-06-01' }).length, 1);
  assert.equal(suivreSolde(S, { solde: 'x', dateSolde: '2027-01-03' }), S);
});
test('dit si les opérations expliquent le solde de la banque', () => {
  const c = {
    id: 'b',
    soldes: [
      { date: '2027-01-01', solde: 100 },
      { date: '2027-01-10', solde: 70 },
    ],
  };
  assert.deepEqual(rapprocherSolde(c, [o('2027-01-05', -30)]), { depuis: '2027-01-01', jusqua: '2027-01-10', ecart: 0 });
  assert.equal(rapprocherSolde(c, [o('2027-01-05', -20)]).ecart, -10);
  assert.equal(rapprocherSolde(c, [o('2027-01-01', -99), o('2027-01-05', -30)]).ecart, 0, 'le solde du 1er contient déjà le 1er');
  assert.equal(rapprocherSolde({ id: 'b' }, []), null);
});
test('repère les doublons venus de deux chemins, pas deux vrais achats identiques', () => {
  assert.equal(
    doublonsPossibles([o('2027-01-05', -3, 'Café', { source: 'banque' }), o('2027-01-05', -3, 'Café', { source: 'fichier' })])
      .length,
    1,
  );
  assert.equal(
    doublonsPossibles([
      o('2027-01-05', -3, 'Café', { source: 'banque' }),
      { ...o('2027-01-05', -3, 'Café', { source: 'banque' }), id: 'autre' },
    ]).length,
    0,
  );
});
test('voit un mois sans relevé', () => {
  assert.deepEqual(
    moisVides(
      { id: 'b' },
      ['2026-09', '2026-10', '2026-12'].map((m) => o(`${m}-05`, -1)),
    ),
    ['2026-11'],
  );
  assert.deepEqual(moisVides({ id: 'b' }, [o('2026-09-01', -1), o('2026-12-01', -1)]), []);
});
test('le bilan de santé compte tout', () => {
  const S = santeDesDonnees(
    { ...coffreVide(), comptes: [{ id: 'b', nom: 'BNP', type: 'courant' }] },
    [o('2027-03-01', -1), o('2027-01-01', -2, 'X', { compte: 'perdu', categorie: 'a-classer' })],
    '2027-02-01',
  );
  assert.equal(S.futures.length, 1);
  assert.equal(S.orphelines, 1);
  assert.equal(S.aClasser, 1);
  assert.equal(S.comptes[0].nb, 1);
});
