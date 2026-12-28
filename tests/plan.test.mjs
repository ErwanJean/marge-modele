import test from 'node:test';
import assert from 'node:assert/strict';
import { etatParBanque, origines } from '../src/moteur/comptes.js';
import { commerces, prixSuccessifs, rangerGroupe, renommer } from '../src/moteur/commerces.js';
import { appliquer, coffreVide } from '../src/moteur/coffre.js';
import {
  argentDisponible,
  bilanMois,
  habitudes,
  moisDeBase,
  preparerOperations,
  projeter,
  vieBudget,
  miseDuMois,
  miseDePeriode,
  periodeDeMise,
} from '../src/moteur/calculs.js';
import { contratsSansPeriode } from '../src/moteur/periodes.js';
import { proposerBudget } from '../src/moteur/budget.js';
import { coutTrajet } from '../src/moteur/trajet.js';
import { budgetDuMois, conseils, etatCagnotte, planDuMois, rappels } from '../src/moteur/horizon.js';
import { bilans, soldesParMois } from '../src/moteur/bilan.js';
import { periodesPret } from '../src/moteur/pret.js';
import { retirerRegle } from '../src/moteur/regles.js';
import { zones } from '../src/moteur/annuaire.js';
import { estArchive, essentiel } from '../src/moteur/documents.js';
import { logoDe } from '../src/moteur/logos.js';
let n = 0;
const op = (date, montant, libelle, compte = 'b', plus = {}) => ({
  id: `p${++n}`,
  date,
  montant,
  libelle,
  compte,
  source: 'fichier',
  ...plus,
});
const coffre = (operations, plus = {}) => ({
  ...coffreVide(),
  comptes: [
    { id: 'b', nom: 'Banque', type: 'courant', solde: 500, dateSolde: '2027-02-10' },
    { id: 'r', nom: 'Revolut', type: 'courant', solde: 50, dateSolde: '2027-02-10' },
  ],
  operations,
  ...plus,
});
const D = '2027-02-10';
const annuel = {
  id: 'cr',
  nom: 'Crunchyroll',
  montant: 120,
  rythme: 'an',
  categorie: 'abonnements',
  jour: 5,
  debut: '2027-02',
  fin: null,
};
const mensuel = {
  id: 'sp',
  nom: 'Spotify',
  montant: 12,
  rythme: 'mois',
  categorie: 'abonnements',
  jour: 3,
  debut: '2026-01',
  fin: null,
};

test('un abonnement annuel compte sa part chaque mois, et jamais deux fois le mois du paiement', () => {
  const c = coffre([op('2027-02-05', -120, 'Crunchyroll'), op('2027-02-03', -12, 'Spotify'), op('2027-01-03', -12, 'Spotify')], {
    charges: [annuel, mensuel],
    budgets: { '2027-01': { abonnements: 10, restos: 60 } },
  });
  const o = preparerOperations(c);
  const f = budgetDuMois(c, o, '2027-02').lignes.find((x) => x.id === 'abonnements');
  assert.equal(f.prevu, 22);
  assert.equal(f.depense, 22);
  assert.equal(f.etale, 10);
  assert.equal(f.releve, 10);
  const j = budgetDuMois(c, o, '2027-01').lignes.find((x) => x.id === 'abonnements');
  assert.equal(j.depense, 22);
  const v = vieBudget(c, '2027-03');
  assert.equal(v.total, 82);
  assert.equal(v.montant, 72);
  const p = projeter(c, o, D, { nbMois: 12 });
  assert.equal(p.lignes.find((l) => l.mois === '2027-03').depenses, 72);
  assert.equal(p.lignes.find((l) => l.mois === '2028-02').depenses, 192); // le montant entier à sa date
});
test('la proposition part de six mois de travail, sans le mois le plus cher, puis de la vie actuelle', () => {
  const L = [];
  const mois = ['2026-01', '2026-02', '2026-03', '2026-04', '2026-05', '2026-06', '2026-07', '2026-08'];
  for (const m of mois)
    for (let j = 1; j <= 28; j += 4) L.push(op(`${m}-${String(j).padStart(2, '0')}`, m === '2026-03' ? -100 : -20, 'Lidl'));
  const periodes = [{ id: 's', nom: 'Stage A', type: 'travail', debut: '2026-01-05', fin: '2026-07-03' }];
  const c = coffre(L, {
    periodes,
    profil: {
      revenu: 1000,
      debutContrat: '2027-01-11',
      finContrat: '2027-07-09',
      debutRevenu: '2027-01',
      finRevenu: '2027-07',
      moisCoussin: 3,
    },
  });
  const o = preparerOperations(c);
  const b = moisDeBase(c, o, '2027-01');
  assert.deepEqual(b.mois, mois.slice(0, 6));
  assert.equal(b.nom, 'Stage A');
  assert.equal(habitudes(c, o, '2027-01').moyennes.courses, 140);
  assert.deepEqual(moisDeBase({ ...c, profil: { ...c.profil, baseBudget: 'recents' } }, o, '2027-01').mois, mois.slice(-6));
  for (const m of ['2027-02', '2027-03'])
    for (let j = 1; j <= 28; j += 4) L.push(op(`${m}-${String(j).padStart(2, '0')}`, -30, 'Lidl'));
  const d = coffre(L, { periodes, profil: c.profil });
  assert.deepEqual(moisDeBase(d, preparerOperations(d), '2027-04'), { mois: ['2027-02', '2027-03'], source: 'actuelle' });
});
test('un mois sans paie part de l’argent présent et ne s’invente pas de revenu', () => {
  const c = coffre([op('2027-02-01', -5, 'Lidl')], {
    profil: { revenu: 1000, debutContrat: '2027-03-01', debutRevenu: '2027-03', moisCoussin: 3 },
  });
  const p = proposerBudget(c, preparerOperations(c), D, { mois: '2027-02' });
  assert.equal(p.sansRevenu, true);
  assert.equal(p.revenu, 0);
  assert.equal(p.present, 550);
  assert.equal(p.libre, 550);
});
test('les explications ne citent que des noms reconnus', () => {
  const L = [];
  for (const m of ['2026-11', '2026-12', '2027-01'])
    for (let j = 1; j <= 28; j += 3) L.push(op(`${m}-${String(j).padStart(2, '0')}`, -40, j % 2 ? 'Zara' : 'SP XYZ'));
  const c = coffre(L, { profil: { revenu: 2000, moisCoussin: 3 } });
  const t = proposerBudget(c, preparerOperations(c), D).pourquoi.shopping;
  assert.match(t, /Zara/);
  assert.doesNotMatch(t, /XYZ/i);
});
test('le plan du mois dit combien virer au quotidien et coche ce qui est fait', () => {
  const c = coffre(
    [
      op('2027-02-02', 1000, 'Virement de Societe Exemple, Salaire'),
      op('2027-02-03', -300, 'Virement vers Revolut'),
      op('2027-02-03', 300, 'Recharge du compte', 'r'),
      op('2027-02-03', -12, 'Spotify'),
    ],
    {
      charges: [mensuel],
      budgets: { '2027-02': { restos: 100, courses: 200 } },
      profil: { revenu: 1000, miseDeCote: 150, investir: 50, moisCoussin: 3 },
    },
  );
  const p = planDuMois(c, preparerOperations(c), D, '2027-02');
  assert.equal(p.compteQuotidien.id, 'r');
  assert.equal(p.principal.id, 'b');
  assert.equal(p.quotidien, 300);
  assert.equal(p.vire, 300);
  assert.equal(p.fixes, 12);
  assert.equal(p.livret, 100);
  assert.equal(p.investir, 50);
  assert.equal(p.marge, 538);
});
test('la prévision suit ce qui est mis de côté sans dépasser l’argent présent', () => {
  const c = coffre([], { profil: { revenu: 1000, miseDeCote: 100, moisCoussin: 3 }, budgets: { '2027-02': { courses: 500 } } });
  const p = projeter(c, [], D, { nbMois: 3 });
  assert.equal(p.lignes[0].cote, 100);
  assert.equal(p.lignes[3].cote, 400);
  const q = projeter(c, [], D, { nbMois: 3, essai: { mise: 900 } });
  assert.ok(q.lignes[3].cote <= q.lignes[3].solde);
  assert.ok(q.lignes[3].manqueCote > 0);
});
test('le bilan écarte les virements internes et le prêt reçu', () => {
  const pret = {
    capital: 10000,
    taux: 2,
    moisDiffere: 24,
    moisRemboursement: 48,
    assuranceDiffere: 2,
    assuranceRemboursement: 3,
    debut: '2026-09-01',
  };
  const c = coffre(
    [
      op('2026-09-02', 10000, 'Virt Recu Titulaire'),
      op('2026-09-05', -8000, 'Universite Exemple'),
      op('2026-10-02', 900, 'Virement de Societe Exemple, Salaire'),
      op('2026-10-03', -200, 'Virement vers Revolut'),
      op('2026-10-03', 200, 'Recharge du compte', 'r'),
      op('2026-10-08', -50, 'Lidl'),
    ],
    { pret },
  );
  const o = preparerOperations(c);
  const b = bilans(o);
  assert.equal(b.total.emprunte, 10000);
  assert.equal(b.total.entrees, 900);
  assert.equal(b.total.depenses, 8050);
  assert.equal(b.total.internes, 200);
  assert.equal(b.parMois['2026-10'].reste, 850);
  assert.equal(b.annees.length, 1);
  const s = soldesParMois(c, o, D);
  assert.equal(s.at(-1).solde, 550);
  assert.equal(s.find((x) => x.mois === '2026-09').solde, -300 + 0 + (550 - 850 + 300));
  assert.equal(s[0].mois, '2026-09');
});
test('le crédit a deux périodes datées', () => {
  const P = periodesPret(
    {
      capital: 20000,
      taux: 1.76,
      moisDiffere: 24,
      moisRemboursement: 60,
      assuranceDiffere: 3,
      assuranceRemboursement: 6,
      debut: '2025-08-23',
    },
    41.33,
  );
  assert.equal(P.avant.mensualite, 41.33);
  assert.equal(P.avant.horsAssurance, 29.33);
  assert.equal(P.avant.nb, 24);
  assert.equal(P.avant.au, '2027-08-23');
  assert.equal(P.pendant.du, '2027-09-23');
  assert.equal(P.pendant.mensualite, 354.46);
});
test('supprimer une règle laisse l’historique en place', () => {
  let c = coffre([op('2027-02-01', -9, 'Truc Muche'), op('2027-02-02', -8, 'Truc Muche')], {
    regles: [{ id: 'TRUC MUCHE|-', cle: 'TRUC MUCHE', sens: '-', categorie: 'sorties' }],
  });
  let o = preparerOperations(c);
  assert.equal(o[0].categorie, 'sorties');
  c = appliquer(c, retirerRegle(o, c.regles[0]));
  assert.equal(c.regles.length, 0);
  c = appliquer(c, [{ t: 'ajouterOps', lignes: [op('2027-02-08', -7, 'Truc Muche')] }]);
  o = preparerOperations(c);
  assert.deepEqual(
    o.map((x) => x.categorie),
    ['a-classer', 'sorties', 'sorties'],
  );
});
test('un virement à un ami n’est un cadeau que si son motif le dit', () => {
  const o = preparerOperations(
    coffre([
      op('2027-02-01', -9, 'Virement à Lea Durand, Wero Merci'),
      op('2027-02-02', -8, 'Virement à Lea Durand, Wero Cadeau Tom'),
    ]),
  );
  assert.deepEqual(
    o.map((x) => x.categorie),
    ['cadeaux', 'envoye'],
  );
});
test('rappel tous les trois mois, cagnottes, départements, documents', () => {
  assert.equal(
    rappels(
      { placements: [{ id: 'n', nom: 'Épargne', enveloppe: 'Épargne salariale', dateValeur: '2026-11-01' }], comptes: [] },
      D,
    ).length,
    1,
  );
  assert.equal(
    rappels(
      { placements: [{ id: 'n', nom: 'Épargne', enveloppe: 'Épargne salariale', dateValeur: '2027-01-01' }], comptes: [] },
      D,
    ).length,
    0,
  );
  assert.equal(etatCagnotte({ cible: 300, montant: 100, echeance: '2027-06' }, D).parMois, 50);
  assert.equal(zones({ departement: '77' }).length, 8);
  assert.deepEqual(zones({ departement: '69, 38' }), ['69', '38']);
  assert.deepEqual(zones({}), []);
  assert.equal(estArchive({ type: 'travail', champs: [['Au', '2026-08-30']] }, D), true);
  assert.equal(
    estArchive(
      {
        type: 'travail',
        champs: [
          ['Du', '2027-01-11'],
          ['Au', '2027-07-09'],
        ],
      },
      D,
    ),
    false,
  );
  assert.equal(estArchive({ type: 'paie', date: '2025-08-29' }, D), true);
  assert.match(
    essentiel({
      type: 'travail',
      champs: [
        ['Au', '2027-07-09'],
        ['Brut par mois', 1100],
      ],
    }),
    /jusqu’au 9/,
  );
});
test('les marques courantes ont leur logo, les personnes non', () => {
  for (const m of [
    'NVIDIA',
    '7-Eleven',
    'YouBike',
    'BNP Paribas',
    'Métro de Kaohsiung',
    'Starbucks Lyon',
    'Navigo',
    'Leclerc',
    'Boulanger',
  ])
    assert.ok(logoDe(m)?.image, m);
  assert.equal(logoDe('Virement à Zara Durand'), null);
  assert.equal(logoDe('Boulangerie du coin'), null);
});

test('le Navigo peut se mélanger à quelques trajets en voiture', () => {
  const c = coutTrajet({ mode: 'navigo', km: 100, conso: 5, prix: 2, navigo: 90, part: 50, enPlus: 3 }, 20);
  assert.equal(c.unAllerRetour, 10);
  assert.equal(c.choisi, 75);
  assert.equal(coutTrajet({ mode: 'navigo', navigo: 90, part: 50 }, 20).choisi, 45);
});
test('trois euros de trop ne font pas une alerte, dix si', () => {
  const c = coffre([op('2027-02-02', -63, 'Zara'), op('2027-02-03', -80, 'Lidl')], {
    budgets: { '2027-02': { shopping: 60, courses: 60 } },
  });
  const T = conseils(c, preparerOperations(c), D)
    .filter((x) => x.sorte === 'budget')
    .map((x) => x.titre);
  assert.equal(T.length, 1);
  assert.match(T[0], /Courses/);
});
test('les papiers déjà déclarés passent en archives', () => {
  assert.equal(estArchive({ type: 'paie', date: '2026-03-01' }, '2027-02-10'), false);
  assert.equal(estArchive({ type: 'paie', date: '2026-03-01' }, '2027-07-01'), true);
  assert.equal(estArchive({ type: 'epargne', titre: 'Attestation fiscale', date: '2026-03-05' }, '2027-02-10'), true);
});
test('les commerces se regroupent par marque, sans perdre un centime', () => {
  const c = coffre([
    op('2027-02-01', -10, 'Zara Lille'),
    op('2027-02-02', -20, 'Zara Lyon'),
    op('2027-02-03', 5, 'Zara Lyon'),
    op('2027-02-04', -7, 'Truc Muche'),
    op('2027-02-05', -50, 'Virement vers Revolut'),
    op('2027-02-06', -3, 'Truc Muche', 'b', { choix: 'sorties' }),
    op('2027-02-07', -2, 'Truc Muche', 'b', { choix: 'restos', choixPar: 'claude' }),
  ]);
  const o = preparerOperations(c);
  const G = commerces(o);
  assert.equal(G[0].nom, 'Truc Muche');
  assert.equal(G[0].nb, 3);
  const z = G.find((g) => g.nom === 'Zara' && g.sens === '-');
  assert.equal(z.total, 30);
  assert.equal(z.nb, 2);
  assert.ok(!G.some((g) => /revolut/i.test(g.nom)));
  assert.equal(commerces(o, 'total')[0].nom, 'Zara');
  const r = rangerGroupe(G[0], c.operations, 'shopping');
  assert.equal(r.nb, 2);
  assert.equal(r.aMoi, 1);
  const d = appliquer(c, r.commandes);
  assert.deepEqual(
    preparerOperations(d)
      .filter((x) => x.libelle === 'Truc Muche')
      .map((x) => x.categorie)
      .sort(),
    ['shopping', 'shopping', 'sorties'],
  );
  assert.deepEqual(
    preparerOperations(appliquer(d, r.inverse)).map((x) => x.categorie),
    o.map((x) => x.categorie),
  );
  assert.equal(rangerGroupe(G[0], c.operations, 'shopping', true).nb, 3);
});

test('les mêmes chiffres partout : bilan, budget, commerces, solde et prévision', () => {
  const L = [];
  let k = 0;
  const noms = [
    ['Zara Lille', -31],
    ['Lidl', -22.4],
    ['Truc Muche', -9.9],
    ['Truc Muche', 9.9],
    ['Spotify', -12],
    ['Virement de Societe Exemple, Salaire', 1200],
    ['Virement vers Revolut', -100],
    ['Uber Eats', -18.35],
    ['Zara Lyon', 31],
  ];
  for (const m of ['2026-10', '2026-11', '2026-12', '2027-01', '2027-02'])
    for (const [n, v] of noms) L.push(op(`${m}-${String((k++ % 9) + 1).padStart(2, '0')}`, v, n));
  const c = coffre(L, {
    charges: [annuel, mensuel],
    budgets: { '2027-02': { shopping: 60, courses: 40, abonnements: 22 } },
    profil: { revenu: 1200, miseDeCote: 100, moisCoussin: 3 },
  });
  c.comptes = [{ ...c.comptes[0], prevu: { montant: 480 } }, c.comptes[1]];
  const o = preparerOperations(c);
  const b = bilans(o);
  const S = (X, f) => X.reduce((a, x) => a + f(x), 0);
  const egal = (x, y) => assert.ok(Math.abs(x - y) < 0.02, `${x} et ${y}`);
  for (const m of b.mois) {
    const a = bilanMois(o, m);
    egal(a.revenus, b.parMois[m].entrees);
    egal(a.depenses, b.parMois[m].depenses + b.parMois[m].credit);
    egal(
      S(b.parMois[m].categories, (x) => x.montant),
      b.parMois[m].depenses,
    );
    egal(
      S(b.parMois[m].rentrees, (x) => x.montant),
      b.parMois[m].entrees,
    );
  }
  for (const a of b.annees) {
    egal(
      S(
        b.mois.filter((m) => m.startsWith(a)),
        (m) => b.parMois[m].depenses,
      ),
      b.parAnnee[a].depenses,
    );
    egal(
      S(b.parAnnee[a].categories, (x) => x.montant),
      b.parAnnee[a].depenses,
    );
  }
  egal(
    S(b.annees, (a) => b.parAnnee[a].reste),
    b.total.reste,
  );
  const B = budgetDuMois(c, o, '2027-02');
  egal(S(B.lignes, (x) => x.depense) + B.horsTotal - S(B.lignes, (x) => x.etale || 0), b.parMois['2027-02'].depenses);
  egal(
    S(commerces(o), (g) => (g.sens === '-' ? -1 : 1) * g.total),
    b.total.entrees - b.total.depenses,
  );
  egal(soldesParMois(c, o, D).at(-1).solde, 480 + 50);
  const P = planDuMois(c, o, D, '2027-02');
  egal(P.revenu, P.livret + P.investir + P.quotidien + P.fixes + P.credit + P.marge);
  const F = projeter(c, o, D, { nbMois: 6 }).lignes;
  for (let i = 1; i < F.length; i++) egal(F[i].solde - F[i - 1].solde, F[i].revenus - F[i].depenses - F[i].credit);
});

test('un abonnement qui change de prix reste un seul abonnement une fois renommé', () => {
  const L = ['2026-05', '2026-06', '2026-07'].map((m) => op(`${m}-06`, -2.99, 'Apple.com/Bill'));
  L.push(
    ...['2026-10', '2026-11', '2026-12'].map((m) => op(`${m}-23`, -9.99, 'Apple.com/Bill')),
    op('2026-11-11', -4.99, 'Apple.com/Bill'),
  );
  let c = coffre(L);
  let o = preparerOperations(c);
  assert.equal(commerces(o).length, 1);
  for (const m of [-2.99, -9.99])
    c = appliquer(c, [
      {
        t: 'poser',
        liste: 'commercants',
        valeur: renommer(
          o.find((x) => x.montant === m),
          'iCloud+',
          true,
        ),
      },
    ]);
  o = preparerOperations(c);
  const G = commerces(o);
  assert.equal(G.length, 2);
  assert.equal(G[0].nom, 'iCloud+');
  assert.equal(G[0].nb, 6);
  assert.equal(G[0].categories[0][0], 'abonnements');
  assert.deepEqual(
    prixSuccessifs(G[0].ops).map((x) => [x.montant, x.du, x.au]),
    [
      [2.99, '2026-05-06', '2026-07-06'],
      [9.99, '2026-10-23', '2026-12-23'],
    ],
  );
});

test('la banque d’une opération ne se montre que s’il y en a plusieurs', () => {
  const banques = [
    { id: 'u', nom: 'Banque Une' },
    { id: 'd', nom: 'Néo Deux' },
  ];
  const courant = { id: 'b', nom: 'Courant', banque: 'u', type: 'courant' };
  const livret = { id: 'l', nom: 'Livret A', etablissement: 'Banque Une', type: 'epargne' };
  const neo = { id: 'n', nom: 'Principal', banque: 'd', type: 'courant' };
  const carte = { id: 'c', nom: 'Carte', banque: 'd', type: 'carte' };
  assert.equal(origines({ banques, comptes: [courant, livret] }).size, 0);
  const O = origines({ banques, comptes: [courant, livret, neo, carte] });
  assert.deepEqual([...O.values()], ['Banque Une', 'Banque Une', 'Néo Deux', 'Néo Deux']);
});

test('la somme des banques est ce que la personne possède, sous-comptes compris', () => {
  const c = coffre([], {
    banques: [{ id: 'bq', nom: 'Banque Une' }],
    placements: [
      { id: 'a', nom: 'Action', enveloppe: 'Compte-titres', valeur: 30, cout: 20 },
      { id: 'k', nom: 'Jeton', enveloppe: 'Crypto', valeur: 5 },
      { id: 's', nom: 'PERCOL', enveloppe: 'Épargne salariale', valeur: 100 },
    ],
  });
  c.comptes = [
    { id: 'b', nom: 'BU', banque: 'bq', type: 'courant', solde: 100, dateSolde: D, prevu: { montant: 110 } },
    { id: 'l', nom: 'Livret A', etablissement: 'Banque Une', type: 'epargne', solde: 15, dateSolde: D },
    { id: 't', nom: 'Courtier X', type: 'courtier', solde: 1, dateSolde: D },
    { id: 'p', nom: 'Carte', type: 'carte' },
  ];
  const G = etatParBanque(c, []);
  assert.deepEqual(
    G.map((g) => [g.nom, g.total]),
    [
      ['Banque Une', 125],
      ['Courtier X', 36],
      ['Natixis', 100],
    ],
  );
  assert.deepEqual(
    G[0].lignes.map((l) => l.nom),
    ['Compte courant', 'Livret A'],
  );
  assert.deepEqual(
    G[1].lignes.map((l) => l.nom),
    ['Espèces', 'Actions et fonds', 'Crypto'],
  );
  assert.equal(
    G.reduce((a, g) => a + g.total, 0),
    argentDisponible(c, []) + 135,
  );
});

test('une période fixe sa propre épargne, au prorata des jours, même sans revenu signé', () => {
  const p = (id, debut, fin, mise) => ({ id, nom: id, type: 'travail', debut, fin, mise });
  const c = coffre([], {
    profil: { revenu: 1000, miseDeCote: 100, investir: 50, moisCoussin: 3 },
    periodes: [
      p('stage', '2027-01-11', '2027-07-09', 310),
      p('alternance', '2027-09-01', '2028-08-31', 600),
      p('sans', '2027-08-01', '2027-08-31', null),
    ],
  });
  assert.equal(miseDuMois(c, '2027-01'), 210); // 21 jours sur 31
  assert.equal(miseDuMois(c, '2027-03'), 310);
  assert.equal(miseDuMois(c, '2027-07'), 90);
  assert.equal(miseDuMois(c, '2027-08'), 100); // aucune période ne fixe ce mois : le montant habituel
  assert.equal(miseDuMois(c, '2027-09'), 600);
  assert.equal(miseDePeriode(c.periodes[0]), 210 + 5 * 310 + 90);
  assert.equal(miseDePeriode(p('x', '2027-01-01', null, 50)), null);
  assert.equal(periodeDeMise(c, '2027-03').id, 'stage');
  assert.equal(periodeDeMise(c, '2027-08'), null);
  assert.equal(planDuMois(c, [], D, '2027-03').mise, 310);
  const q = projeter(c, [], D, { nbMois: 10, essai: { vie: 1, mises: { stage: 0 } } });
  assert.equal(q.lignes.find((l) => l.mois === '2027-06').cote, 0);
});
test('deux périodes se chevauchent : la plus récente décide', () => {
  const c = coffre([], {
    periodes: [
      { id: 'a', nom: 'Stage', type: 'travail', debut: '2027-01-01', fin: '2027-06-30', mise: 300 },
      { id: 'v', nom: 'Voyage', type: 'voyage', debut: '2027-04-01', fin: '2027-04-15', mise: 0 },
    ],
  });
  assert.equal(miseDuMois(c, '2027-04'), 150);
});
test('un contrat à venir se propose comme période, une seule fois', () => {
  const c = coffre([], {
    revenus: [{ id: 'r', nom: 'Alternance', revenu: 1500, debutContrat: '2027-09-01', finContrat: '2028-08-31', sur: false }],
  });
  const L = contratsSansPeriode(c, D);
  assert.deepEqual(
    L.map((x) => [x.nom, x.debut, x.fin]),
    [['Alternance', '2027-09-01', '2028-08-31']],
  );
  assert.equal(contratsSansPeriode({ ...c, periodes: L }, D).length, 0);
});
