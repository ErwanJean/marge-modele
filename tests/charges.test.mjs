import test from 'node:test';
import assert from 'node:assert/strict';
import { chargesDuMois, etatDesCharges, parMois } from '../src/moteur/charges.js';
import { appliquer, coffreVide, completer } from '../src/moteur/coffre.js';
import { preparerOperations, projeter, proposerBudget, vieCourante } from '../src/moteur/calculs.js';
import { aVenir, budgetDuMois, libre } from '../src/moteur/horizon.js';
const D = '2027-02-05';
const NET = { id: 'n', nom: 'Netflix', montant: 14, categorie: 'abonnements', jour: 12, rythme: 'mois', debut: '2027-01' };
const ASS = { id: 'a', nom: 'Assurance', montant: 120, categorie: 'assurance', jour: 3, rythme: 'an', debut: '2027-04' };
const coffre = (x = {}) => ({
  ...coffreVide(),
  profil: { revenu: 1000, jourRevenu: 28, moisCoussin: 3 },
  comptes: [{ id: 'c', type: 'courant', solde: 500, dateSolde: D }],
  ...x,
});
const op = (date, montant, libelle, categorie) => ({
  id: `${date}${libelle}`,
  compte: 'c',
  date,
  montant,
  libelle,
  brut: libelle,
  ...(categorie ? { categorieManuelle: categorie } : {}),
});
test('une dépense annuelle ne tombe que dans son mois', () => {
  const c = coffre({ charges: [NET, ASS] });
  assert.deepEqual(
    chargesDuMois(c, '2027-03').map((x) => x.id),
    ['n'],
  );
  assert.equal(chargesDuMois(c, '2027-04').length, 2);
  assert.equal(chargesDuMois(c, '2028-04').length, 2);
  assert.equal(chargesDuMois(c, '2026-12').length, 0);
  assert.equal(parMois(ASS), 10);
});
test('elle est retirée de ce qu’il reste, puis reconnue une fois payée', () => {
  const sans = libre(coffre(), [], D);
  const avec = libre(coffre({ charges: [NET] }), [], D);
  assert.equal(Math.round((sans.montant - avec.montant) * 100) / 100, 14);
  assert.ok(aVenir(coffre({ charges: [NET] }), [], D).some((x) => x.nom === 'Netflix' && x.date === '2027-02-12'));
  const c = coffre({ charges: [NET], operations: [op('2027-02-04', -13.49, 'NETFLIX.COM')] });
  const ops = preparerOperations(c);
  assert.equal(etatDesCharges(c, ops, '2027-02')[0].payee, true);
  assert.ok(!aVenir(c, ops, D, 20).some((x) => x.nom === 'Netflix'));
});
test('deux abonnements au même prix : un seul paiement n’en règle qu’un', () => {
  const c = coffre({ charges: [NET, { ...NET, id: 'z', nom: 'Musique' }], operations: [op('2027-02-04', -14, 'NETFLIX.COM')] });
  assert.deepEqual(
    etatDesCharges(c, preparerOperations(c), '2027-02').map((x) => x.payee),
    [true, false],
  );
});
test('un abonnement déclaré et repéré dans les relevés ne compte qu’une fois', () => {
  const c = coffre({
    charges: [NET],
    operations: ['2026-11', '2026-12', '2027-01'].map((m) => op(`${m}-12`, -14, 'NETFLIX.COM')),
  });
  const L = aVenir(c, preparerOperations(c), D, 20).filter((x) => /netflix/i.test(x.nom));
  assert.equal(L.length, 1);
});
test('sans relevé, la prévision part du budget et ajoute les dépenses fixes futures', () => {
  const c = coffre({
    enveloppes: { courses: 200, transport: 60 },
    charges: [
      NET,
      ASS,
      { id: 'l', nom: 'Loyer', montant: 400, categorie: 'logement', jour: 5, rythme: 'mois', debut: '2027-06' },
    ],
  });
  const v = vieCourante(c, [], '2027-02');
  assert.equal(v.source, 'budget');
  assert.equal(v.montant, 274);
  const m = Object.fromEntries(projeter(c, [], D, { nbMois: 6 }).lignes.map((l) => [l.mois, l.depenses]));
  assert.equal(m['2027-03'], 274);
  assert.equal(m['2027-04'], 394);
  assert.equal(m['2027-05'], 274);
  assert.equal(m['2027-06'], 674);
});
test('le budget couvre toujours les dépenses fixes de sa catégorie', () => {
  const c = coffre({ enveloppes: { courses: 200 }, charges: [NET] });
  const l = budgetDuMois(c, [], '2027-02').lignes;
  assert.equal(l.find((x) => x.id === 'abonnements').prevu, 14);
  const p = proposerBudget(coffre({ charges: [{ ...NET, montant: 60 }] }), [], D);
  assert.ok(p.enveloppes.abonnements >= 60);
  assert.ok(Object.values(p.enveloppes).reduce((a, b) => a + b, 0) <= p.libre);
});
test('un coffre d’avant accepte les dépenses fixes', () => {
  const { charges, ...ancien } = coffreVide();
  const c = appliquer(completer(ancien), [{ t: 'poser', liste: 'charges', valeur: NET }]);
  assert.equal(c.charges.length, 1);
  assert.equal(appliquer(ancien, [{ t: 'poser', liste: 'charges', valeur: NET }]).charges.length, 1);
  assert.equal(appliquer(c, [{ t: 'retirer', liste: 'charges', id: 'n' }]).charges.length, 0);
});
