import test from 'node:test';
import assert from 'node:assert/strict';
import { coffreVide } from '../src/moteur/coffre.js';
import { projeter } from '../src/moteur/calculs.js';
import { ajouterMois, arrondi } from '../src/moteur/outils.js';
import { comparerPlanB, coutDuReport, hypothesesPlanB, revenusIncertains } from '../src/moteur/planb.js';

// Une situation inventée : 5 000 € d'avance, une alternance espérée de septembre à août, un job d'été espéré lui aussi.
const D = '2026-12-10';
const coffre = (plus = {}) => ({
  ...coffreVide(),
  comptes: [{ id: 'a', type: 'courant', solde: 5000, dateSolde: D }],
  profil: { moisCoussin: 3, vieCourante: 100 },
  revenus: [
    {
      id: 'ete',
      nom: 'Job d’été',
      typeRevenu: 'job',
      revenu: 1800,
      debutContrat: '2027-07-01',
      finContrat: '2027-07-31',
      sur: false,
    },
    {
      id: 'alt',
      nom: 'Alternance',
      typeRevenu: 'alternance',
      revenu: 1000,
      debutContrat: '2027-09-01',
      finContrat: '2028-08-31',
      sur: false,
    },
  ],
  ...plus,
});
const PRET = {
  capital: 10000,
  taux: 2,
  moisDiffere: 24,
  moisRemboursement: 48,
  assuranceDiffere: 2,
  assuranceRemboursement: 3,
  debut: '2025-08-20',
};
const par = (c) => Object.fromEntries(c.lignes.map((l) => [l.mois, l]));

test('rien à comparer quand tout est signé', () => {
  assert.equal(comparerPlanB(coffre({ revenus: [] }), [], D), null);
  assert.equal(hypothesesPlanB(coffre({ revenus: [] }), D), null);
});
test('l’alternance passe avant les autres revenus incertains, et seule elle est retirée', () => {
  const c = coffre();
  assert.deepEqual(
    revenusIncertains(c).map((r) => r.id),
    ['alt', 'ete'],
  );
  const r = comparerPlanB(c, [], D);
  assert.equal(r.revenu.id, 'alt');
  assert.equal(r.jusque, '2028-08');
  assert.equal(par(r.avec)['2027-07'].revenus, par(r.sans)['2027-07'].revenus);
  assert.ok(par(r.sans)['2027-07'].revenus > 0);
  assert.equal(par(r.sans)['2027-10'].revenus, 0);
  assert.equal(arrondi(r.avec.fin.solde - r.sans.fin.solde), 12000);
});
test('le cas « avec » compte le revenu même s’il est décoché', () => {
  const c = coffre();
  c.revenus[1].actif = false;
  assert.equal(par(comparerPlanB(c, [], D).avec)['2027-10'].revenus, 1000);
});
test('l’école se paie en plusieurs fois, au centime près', () => {
  const nu = comparerPlanB(coffre(), [], D);
  const r = comparerPlanB(coffre(), [], D, { saisies: { ecole: 10000, ecoleDes: '2027-10', ecoleFois: 3 } });
  const d = (m) => arrondi(par(r.sans)[m].depenses - par(nu.sans)[m].depenses);
  assert.deepEqual(['2027-09', '2027-10', '2027-11', '2027-12', '2028-01'].map(d), [0, 3333.33, 3333.33, 3333.34, 0]);
  assert.equal(r.avec.fin.solde, nu.avec.fin.solde);
  assert.ok(r.sans.manque > 0);
  assert.equal(r.sans.manque, -r.sans.plusBas.solde);
});
test('le loyer du cas « sans » remplace celui prévu, sans date de fin', () => {
  const c = coffre({
    evenements: [{ id: 'logement', nom: 'Loyer', montant: -300, debut: '2027-09', fin: '2027-12', sur: false }],
  });
  const r = comparerPlanB(c, [], D, { saisies: { loyer: 500, loyerDes: '2027-09' } });
  assert.equal(par(r.avec)['2028-03'].depenses, 100);
  assert.equal(par(r.sans)['2027-10'].depenses, 600);
  assert.equal(par(r.sans)['2028-03'].depenses, 600);
  assert.equal(hypothesesPlanB(c, D).loyer, 300);
});
test('un loyer déjà dans les dépenses fixes n’est pas compté deux fois', () => {
  const c = coffre({
    charges: [{ id: 'l', nom: 'Loyer', categorie: 'logement', montant: 450, frequence: 'mois', debut: '2026-01' }],
  });
  const r = comparerPlanB(c, [], D, { saisies: { loyer: 500 } });
  assert.equal(par(r.sans)['2027-10'].depenses, par(r.avec)['2027-10'].depenses);
});
test('le second prêt entre, coûte ses intérêts, puis se rembourse', () => {
  const nu = comparerPlanB(coffre(), [], D);
  const r = comparerPlanB(coffre(), [], D, {
    saisies: { pret: 12000, pretTaux: 1, pretDes: '2027-09', pretDiffere: 6, pretDuree: 60 },
  });
  assert.equal(arrondi(par(r.sans)['2027-09'].revenus - par(nu.sans)['2027-09'].revenus), 12000);
  assert.equal(arrondi(par(r.sans)['2027-10'].depenses - par(nu.sans)['2027-10'].depenses), 10); // 12 000 × 1 % / 12
  assert.equal(arrondi(par(r.sans)['2028-04'].depenses - par(nu.sans)['2028-04'].depenses), r.sans.credits);
  const zero = comparerPlanB(coffre(), [], D, { saisies: { pret: 12000, pretDiffere: 0, pretDuree: 60 } });
  assert.equal(zero.sans.credits, 200);
});
test('un report garde ce que tu paies déjà, puis décale tout le remboursement', () => {
  const c = coffre({ pret: PRET });
  const m = (essai) => Object.fromEntries(projeter(c, [], D, { nbMois: 84, essai }).lignes.map((l) => [l.mois, l.credit]));
  const sans = m({});
  const avec = m({ report: 12 });
  assert.equal(avec['2028-08'], sans['2027-08']);
  assert.equal(avec['2028-09'], sans['2027-09']);
  const dernier = Object.keys(sans).findLast((k) => sans[k] > 0);
  assert.equal(
    Object.keys(avec).findLast((k) => avec[k] > 0),
    ajouterMois(dernier, 12),
  );
});
test('le report ne touche que le cas « sans », et son coût comprend l’indemnité', () => {
  const c = coffre({ pret: PRET });
  const r = comparerPlanB(c, [], D, { saisies: { report: 12, indemnite: 4 } });
  assert.ok(par(r.avec)['2027-10'].credit > 200);
  assert.ok(par(r.sans)['2027-10'].credit < 20);
  // 12 mois d'intérêts et d'assurance en plus, et 4 % de chaque mensualité reportée
  const i = coutDuReport(PRET, 12, 4);
  assert.equal(r.coutReport, i.total);
  assert.equal(i.total, arrondi(12 * (16.67 + 2) + 12 * i.indemniteParMois));
});
test('un crédit déjà en remboursement ne se repousse pas ici', () => {
  const c = coffre({ pret: { ...PRET, debut: '2024-01-20' } });
  const r = comparerPlanB(c, [], D, { saisies: { report: 12 } });
  assert.equal(r.reportable, false);
  assert.equal(r.coutReport, 0);
  assert.equal(par(r.sans)['2027-10'].credit, par(r.avec)['2027-10'].credit);
});
