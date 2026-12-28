// Budget par mois, revenus multiples, trajet, moments clés, cours, journal. Données inventées.
import test from 'node:test';
import assert from 'node:assert/strict';
import { appliquer, coffreVide, completer } from '../src/moteur/coffre.js';
import {
  ecartPret,
  moisPayes,
  objectifMarche,
  preparerOperations,
  projeter,
  proposerBudget,
  resteAVivre,
  revenuTotal,
} from '../src/moteur/calculs.js';
import { aVenir, budgetDuMois, conseils, momentsCles } from '../src/moteur/horizon.js';
import { pointDuMois } from '../src/moteur/budget.js';
import { enveloppesDe } from '../src/moteur/enveloppes.js';
import { coutTrajet, joursTravailles } from '../src/moteur/trajet.js';
import { coursDe } from '../serveur/cours.mjs';
import { traiterMcp } from '../serveur/claude.mjs';
import { lireLot } from '../src/moteur/lot.js';
import { resumer } from '../src/moteur/resume.js';
const D = '2027-02-10';
const dates = { debutContrat: '2027-01-11', finContrat: '2027-07-09', jourCloture: null };
const base = (x = {}) =>
  completer({
    ...coffreVide(),
    profil: { moisCoussin: 3, typeRevenu: 'stage', revenu: 1000, ...dates, ...moisPayes(dates) },
    comptes: [{ id: 'c', nom: 'Banque', type: 'courant', solde: 500, dateSolde: D }],
    ...x,
  });
const op = (date, montant, libelle, plus = {}) => ({
  id: `${date}${montant}${libelle}`,
  date,
  montant,
  libelle,
  brut: libelle,
  compte: 'c',
  source: 'banque',
  ...plus,
});
const job = {
  id: 'j',
  nom: 'Job d’été',
  typeRevenu: 'job',
  revenu: 1500,
  debutContrat: '2027-07-12',
  finContrat: '2027-08-31',
  debutRevenu: '2027-07',
  finRevenu: '2027-08',
  sur: false,
  actif: true,
};
const PRET = {
  capital: 10000,
  taux: 2,
  moisDiffere: 20,
  moisRemboursement: 48,
  assuranceDiffere: 2,
  assuranceRemboursement: 3,
  debut: '2026-01-05',
};
const mcp = async (etat, name, args) => {
  let e = etat;
  const r = await traiterMcp(
    { jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name, arguments: args } },
    { lire: async () => e, modifier: async (k) => (e = appliquer(e, k)), date: D },
  );
  return { texte: r.result.content[0].text, erreur: !!r.result.isError, etat: e };
};

test('un revenu pas signé compte dans les prévisions, jamais dans ce qu’on peut dépenser', () => {
  const c = base({ revenus: [job] });
  assert.equal(revenuTotal(c, '2027-08'), 0);
  assert.equal(revenuTotal(c, '2027-08', true), 1500);
  assert.equal(revenuTotal({ ...c, revenus: [{ ...job, actif: false }] }, '2027-08', true), 0);
  const avec = projeter(c, [], D, { nbMois: 8, essai: { vie: 500 } });
  const sans = projeter(c, [], D, { nbMois: 8, essai: { vie: 500 }, prevus: false });
  const aout = (p) => p.lignes.find((l) => l.mois === '2027-08').revenus;
  assert.equal(aout(avec), 1500);
  assert.equal(aout(sans), 0);
  assert.ok(!aVenir({ ...c }, [], '2027-08-01', 35).some((x) => x.categorie === 'salaire'));
  assert.ok(aVenir({ ...c, revenus: [{ ...job, sur: true }] }, [], '2027-08-01', 35).some((x) => x.nom === 'Job d’été'));
});
test('juillet additionne la fin du stage et le début du job, chacun au prorata', () => {
  const c = base({ revenus: [{ ...job, sur: true }] });
  const t = revenuTotal(c, '2027-07');
  assert.ok(t > 1000 && t < 1500, String(t));
});
test('un budget vaut dès son mois, les mois d’avant gardent le leur', () => {
  let c = appliquer(base(), [{ t: 'enveloppes', valeur: { restos: 100 }, mois: '2027-02', remplacer: true }]);
  c = appliquer(c, [{ t: 'enveloppes', valeur: { restos: 60 }, mois: '2027-04' }]);
  assert.deepEqual(enveloppesDe(c, '2027-01'), {});
  assert.equal(enveloppesDe(c, '2027-03').restos, 100);
  assert.equal(enveloppesDe(c, '2027-12').restos, 60);
  assert.equal(budgetDuMois(c, [], '2027-02').prevu, 100);
  const p = projeter(c, [], D, { nbMois: 4 });
  assert.equal(p.lignes[1].depenses, 100);
  assert.equal(p.lignes[3].depenses, 60);
  assert.deepEqual(appliquer(c, [{ t: 'budgets', valeur: {} }]).budgets, {});
});
test('la proposition d’un mois incomplet suit la paie et les jours travaillés', () => {
  const c = base({ profil: { ...base().profil, trajet: { mode: 'voiture', km: 100, conso: 5, prix: 2 } } });
  const j = proposerBudget(c, [], '2026-12-28', { mois: '2027-01' });
  const f = proposerBudget(c, [], '2026-12-28', { mois: '2027-02' });
  assert.equal(joursTravailles([{ ...c.profil }], '2027-01'), 15);
  assert.equal(j.enveloppes.voiture, 150);
  assert.equal(f.enveloppes.voiture, 200);
  assert.ok(j.libre < f.libre);
  assert.match(j.pourquoi.voiture, /15 allers-retours de 100 km/);
  const t = coutTrajet({ mode: 'navigo', km: 100, conso: 5, prix: 2 }, 20);
  assert.equal(t.choisi, 46.7);
  assert.equal(t.ecart, 153.3);
  assert.equal(coutTrajet(null, 20), null);
});
test('la proposition explique chaque ligne et met à part ce qui n’est pas mensuel', () => {
  const L = [];
  for (const m of ['2026-11', '2026-12', '2027-01'])
    for (const [j, x, n] of [
      ['01', -1, 'Lidl'],
      ['03', -60, 'Burger King'],
      ['09', -50, 'Zara'],
      ['12', -30, 'Lidl'],
      ['17', -80, 'Airbnb'],
      ['22', -6, 'Pharmacie'],
      ['30', -1, 'Lidl'],
    ])
      L.push(op(`${m}-${j}`, x, n));
  const c = base({ operations: L });
  const p = proposerBudget(c, preparerOperations(c), D, { mois: '2027-03' });
  assert.equal(p.source, 'relevés');
  assert.match(p.pourquoi.restos, /Burger King/);
  assert.ok(!p.enveloppes.voyages && p.aPart.some((x) => x.id === 'voyages'));
  assert.ok(!p.enveloppes.sante && p.petits > 0);
});
test('les dates importantes : grosses dépenses, fin de contrat, hausse du crédit', () => {
  const c = base({
    pret: PRET,
    revenus: [job],
    charges: [
      { id: 'a', nom: 'Vidéo', montant: 90, rythme: 'an', categorie: 'abonnements', jour: 20, debut: '2027-03' },
      { id: 'b', nom: 'Petit', montant: 12, rythme: 'an', debut: '2027-03' },
      { id: 'd', nom: 'Payé par un proche', montant: 900, rythme: 'an', debut: '2027-03', payeur: 'un proche' },
    ],
  });
  const M = momentsCles(c, [], D);
  assert.deepEqual(
    M.map((x) => x.nom),
    ['Vidéo', 'Fin : Stage', 'Début : Job d’été', 'Fin : Job d’été', 'Hausse du crédit'],
  );
  assert.ok(M.find((x) => /Job/.test(x.nom)).incertain);
  assert.ok(conseils(c, [op('2027-03-01', -5, 'Lidl')], '2027-03-13').some((x) => x.sorte === 'gros'));
});
test('le point du mois met le crédit en premier et nomme ce qui dépasse', () => {
  const O = [op('2027-02-02', -70, 'Burger King'), op('2027-02-05', -20, 'Lidl')];
  const c = appliquer(base({ pret: PRET, operations: O }), [
    { t: 'enveloppes', valeur: { restos: 40, courses: 100 }, mois: '2027-02' },
  ]);
  const P = pointDuMois(c, preparerOperations(c), D);
  assert.equal(P[0].genre, 'credit');
  const d = P.find((x) => x.genre === 'depasse');
  assert.match(d.titre, /Restos : 30/);
  assert.match(d.texte, /Burger King/);
});
test('la mensualité vraiment prélevée remplace celle de l’offre jusqu’à la hausse', () => {
  const O = [op('2027-02-04', -30, 'ECHEANCE PRET'), op('2027-01-04', -30, 'ECHEANCE PRET')];
  const c = base({ pret: PRET, operations: O });
  const ops = preparerOperations(c);
  assert.ok(ecartPret(c, ops, D) > 5);
  const p = projeter(c, ops, D, { nbMois: 12, essai: { vie: 1 } });
  assert.equal(p.lignes[1].credit, 30);
  assert.ok(p.lignes[10].credit > 200);
  assert.equal(resteAVivre(c, ops, D).credit, 30);
});
test('un compte sans nom ni type disparaît, un raccourci ne crée pas de compte', () => {
  const c = completer({
    ...coffreVide(),
    comptes: [
      { id: '@bnp', attente: [{ montant: 5 }] },
      { id: 'c', nom: 'Banque', type: 'courant' },
    ],
  });
  assert.equal(c.comptes.length, 1);
  assert.equal(appliquer(c, [{ t: 'poser', liste: 'comptes', valeur: { id: '@x', solde: 1 } }]).comptes.length, 1);
});
test('le fichier d’installation peut retirer une dépense fixe et ajouter un revenu', () => {
  const c = base({
    charges: [{ id: 'z', nom: 'Assurance X', montant: 10 }],
    regles: [{ id: 'r', cle: 'LEA WERO', categorie: 'transport' }],
  });
  const l = lireLot(
    JSON.stringify({
      application: 'palier-lot',
      commandes: [
        { t: 'retirer', liste: 'charges', nom: 'assurance x' },
        { t: 'retirer', liste: 'regles', nom: 'LEA WERO' },
        { t: 'retirer', liste: 'taches', nom: 'inconnue' },
        { t: 'poser', liste: 'revenus', valeur: job },
      ],
    }),
    c,
  );
  const e = appliquer(c, l.commandes);
  assert.equal(e.charges.length + e.regles.length, 0);
  assert.equal(e.revenus.length, 1);
  assert.ok(l.resume.includes('1 dépense fixe retirée'));
});
test('les cours : conversion en euros, recherche par code, garde-fou', async () => {
  const P = {
    NVDA: [140, 'USD'],
    'EURUSD=X': [1.12, 'USD'],
    'AA.PA': [50, 'EUR'],
    'BTC-EUR': [40000, 'EUR'],
    'BAD.DE': [900, 'EUR'],
  };
  const appels = [];
  const f = async (u) => {
    appels.push(u);
    const s = decodeURIComponent(u.match(/chart\/([^?]+)/)?.[1] || '');
    const j = s
      ? { chart: { result: P[s] ? [{ meta: { regularMarketPrice: P[s][0], currency: P[s][1] } }] : null } }
      : {
          quotes: [
            { symbol: 'ZZ.L', exchange: 'LSE' },
            { symbol: 'AA.PA', exchange: 'PAR' },
          ],
        };
    return { ok: true, json: async () => j };
  };
  const R = await coursDe(
    [
      { id: '1', symbole: 'NVDA', quantite: 2, valeur: 240 },
      { id: '2', isin: 'FR0000121014', quantite: 0.5, valeur: 24 },
      { id: '3', isin: 'BTC', quantite: 0.001, valeur: 39 },
      { id: '4', symbole: 'BAD.DE', quantite: 1, valeur: 10 },
      { id: '5', isin: 'FR0000121014', valeur: 9 },
      { id: '6', symbole: 'RIEN', quantite: 1, valeur: 1 },
    ],
    { fetch: f, date: D },
  );
  assert.deepEqual(
    R.map((x) => [x.id, x.valeur]),
    [
      ['1', 250],
      ['2', 25],
      ['3', 40],
    ],
  );
  assert.ok(appels.every((u) => !/quantite|valeur/.test(u)));
  assert.deepEqual(
    await coursDe([{ id: '1', symbole: 'X', quantite: 1 }], {
      fetch: async () => {
        throw new Error('panne');
      },
      date: D,
    }),
    [],
  );
});
test('Claude annote, propose un budget sans l’appliquer et ajoute un revenu non signé', async () => {
  const c = base({ operations: [op('2027-02-03', -18, 'Virement à Lea B, Wero')], preferences: { claudeEcrit: true } });
  const id = c.operations[0].id;
  const n = await mcp(c, 'annoter_operations', { notes: [{ id, note: 'Billet de train' }] });
  assert.equal(n.etat.operations[0].note, 'Billet de train');
  assert.match((await mcp(n.etat, 'chercher_operations', { texte: 'billet' })).texte, /Billet de train/);
  const b = await mcp(c, 'proposer_budget', {
    mois: '2027-03',
    montants: { restos: 80, inconnu: 5 },
    explication: 'Le crédit d’abord.',
  });
  assert.deepEqual(b.etat.conseils[0].budget, { mois: '2027-03', montants: { restos: 80 } });
  assert.deepEqual(b.etat.budgets, {});
  assert.ok((await mcp(c, 'proposer_budget', { mois: '2026-01', montants: { restos: 1 }, explication: 'x' })).erreur);
  const r = await mcp(c, 'ajouter_revenu', { nom: 'Alternance', net_par_mois: 1700, debut: '2027-09-01', type: 'alternance' });
  assert.equal(r.etat.revenus[0].sur, false);
  assert.match(resumer(r.etat, [], D), /PAS ENCORE SIGNÉ/);
  assert.ok(
    (await mcp({ ...c, preferences: { claudeEcrit: false } }, 'ajouter_revenu', { nom: 'x', net_par_mois: 1, debut: D })).erreur,
  );
  assert.match((await mcp(c, 'fixer_budget', { montants: { restos: 50 }, mois: '2027-05' })).texte, /mai 2027/);
});
test('sans solde ni achat, objectif et résumé restent lisibles', () => {
  const c = base({ pret: PRET });
  assert.ok(objectifMarche(c, [], D).parMois > 0);
  assert.ok(!/undefined|NaN/.test(resumer(c, [], D)));
});
import { bilanFictif, chances, score } from '../src/moteur/bourse.js';
import { chercherTitre, etatMarche, placerFictif, suivreFictifs } from '../serveur/cours.mjs';
const J0 = Math.floor(Date.parse('2022-01-03') / 864e5);
const marcheFaux =
  (prix = {}) =>
  async (u) => {
    const s = decodeURIComponent(u.match(/chart\/([^?]+)/)?.[1] || '');
    const n = /range=5y/.test(u) ? 1200 : 300;
    const p = prix[s] ?? 100;
    const j = s
      ? {
          chart: {
            result: p
              ? [
                  {
                    meta: { regularMarketPrice: p, currency: 'EUR', longName: `Titre ${s}` },
                    timestamp: Array.from({ length: n }, (_, i) => (J0 + i) * 86400),
                    indicators: {
                      quote: [{ close: Array.from({ length: n }, (_, i) => (i === 5 ? null : p * (1 + (i % 100) / 1000))) }],
                    },
                  },
                ]
              : null,
          },
        }
      : {
          quotes: [
            { symbol: 'AIR.PA', quoteType: 'EQUITY', longname: 'Airbus' },
            { symbol: 'X', quoteType: 'MUTUALFUND' },
          ],
        };
    return { ok: true, json: async () => j };
  };
test('les chances comptent les périodes passées qui ont atteint l’objectif', () => {
  const P = Array.from({ length: 400 }, (_, i) => [i, 100 * 1.001 ** i]);
  assert.equal(chances(P, 30, 0.01).part, 1);
  assert.equal(chances(P, 30, 0.5).part, 0);
  assert.equal(chances(P.slice(0, 40), 30, 0.01), null);
});
test('un placement fictif suit le cours, se ferme à sa date et se compare au fonds monde', async () => {
  const r = await placerFictif(
    { symbole: 'AIR.PA', montant: 100, cible: 150, jours: 47, raison: 'Commandes', siFaux: 'Grève' },
    { fetch: marcheFaux(), date: D, id: 'f1' },
  );
  const x = r.valeur;
  assert.equal(x.echeance, '2027-03-29');
  assert.equal(x.nom, 'Titre AIR.PA');
  assert.ok(x.chances.part < 0.05);
  assert.equal(bilanFictif(x, D).gain, -2);
  const [m] = await suivreFictifs([x], { fetch: marcheFaux({ 'AIR.PA': 130, 'EUNL.DE': 105 }), date: '2027-03-01' });
  assert.ok(!m.clos);
  const [z] = await suivreFictifs([{ ...x, ...m }], { fetch: marcheFaux({ 'AIR.PA': 160, 'EUNL.DE': 110 }), date: '2027-03-30' });
  const b = bilanFictif({ ...x, ...z }, '2027-04-10');
  assert.equal(b.etat, 'reussi');
  assert.equal(b.gain, 58);
  assert.equal(b.reference, 8);
  assert.deepEqual(score([{ ...x, ...z }, x], D), { nb: 1, reussis: 1, gagnants: 1, gain: 58, reference: 8 });
  assert.deepEqual(await suivreFictifs([{ ...x, ...z }], { fetch: marcheFaux(), date: D }), []);
  for (const mauvais of [
    { symbole: 'A B', montant: 100, cible: 150, jours: 3 },
    { symbole: 'A', montant: 100, cible: 90, jours: 3 },
    { symbole: 'A', montant: 100, cible: 150, jours: 0 },
  ])
    assert.equal((await placerFictif(mauvais, { fetch: marcheFaux(), date: D, id: 'x' })).erreur, 'format');
  assert.equal(
    (await placerFictif({ symbole: 'ZZ', montant: 10, cible: 11, jours: 9 }, { fetch: marcheFaux({ ZZ: 0 }), date: D, id: 'x' }))
      .erreur,
    'cours',
  );
});
test('état du marché et recherche de titres', async () => {
  const M = await etatMarche(marcheFaux());
  assert.ok(M.length >= 10 && M[0].points.length <= 80 && typeof M[0].an === 'number');
  assert.deepEqual(
    (await chercherTitre('airbus', marcheFaux())).map((x) => x.symbole),
    ['AIR.PA'],
  );
  assert.deepEqual(
    await etatMarche(async () => {
      throw new Error('panne');
    }),
    [],
  );
});
import { paysage } from '../src/moteur/horizon.js';
import { rythmeDuMois } from '../src/moteur/calculs.js';
test('à partir du 10, la fin du mois suit le rythme réel du mois, pas celui des mois passés', () => {
  const O = [];
  for (const m of ['2026-11', '2026-12', '2027-01'])
    for (let j = 1; j <= 28; j += 3) O.push(op(`${m}-${String(j).padStart(2, '0')}`, -100, `Magasin ${m}`));
  for (const j of ['02', '05', '08', '12', '15', '19']) O.push(op(`2027-02-${j}`, -10, 'Lidl'));
  const c = base({ operations: O });
  const ops = preparerOperations(c);
  const d = '2027-02-20';
  assert.equal(rythmeDuMois(c, ops, d), 3);
  assert.equal(rythmeDuMois(c, ops, '2027-02-08'), null);
  const p = paysage(c, ops, d);
  assert.equal(p.rythme, 3);
  assert.equal(projeter({ ...c, profil: { moisCoussin: 3 } }, ops, d, { nbMois: 1 }).lignes[0].depenses, 24);
});
