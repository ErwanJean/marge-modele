import test from 'node:test';
import assert from 'node:assert/strict';
import {
  preparerOperations,
  resteAVivre,
  projeter,
  objectifMarche,
  proposerBudget,
  paliers,
  recurrences,
  argentDisponible,
  vieCourante,
  bilanMois,
  soldeDuJour,
  enCours,
} from '../src/moteur/calculs.js';
import { aVenir } from '../src/moteur/horizon.js';
import { choisirSolde, convertir, soldePrevu } from '../serveur/banque.mjs';
import { donneesExemple } from '../src/moteur/exemple.js';
import { identifier } from '../src/moteur/imports.js';
const P = {
  capital: 20000,
  taux: 1.76,
  moisDiffere: 24,
  moisRemboursement: 60,
  assuranceDiffere: 3,
  assuranceRemboursement: 6,
  debut: '2025-08-23',
};
const D = '2026-12-26';
const vide = (x = {}) => ({
  profil: { revenu: 1100, jourRevenu: 28, moisCoussin: 3 },
  pret: P,
  comptes: [],
  operations: [],
  regles: [],
  evenements: [],
  placements: [],
  ...x,
});
test('sans relevé : rien ne casse, l’inconnu reste inconnu', () => {
  const e = vide();
  const ops = preparerOperations(e);
  assert.equal(argentDisponible(e, ops), null);
  assert.equal(vieCourante(e, ops, '2026-12').montant, null);
  const r = resteAVivre(e, ops, D);
  assert.equal(r.reste, 1067.67);
  assert.equal(r.jours, 6);
  const o = objectifMarche(e, ops, D);
  assert.equal(o.cible, 1063.38);
  assert.equal(o.moisAvantMarche, 9);
  assert.equal(o.parMois, 118.15);
  assert.equal(paliers(e, ops, D)[0].encours, true);
});
test('projection : la marche de septembre 2027 apparaît au bon mois', () => {
  const e = vide({
    comptes: [{ id: 'a', type: 'courant', solde: 100, dateSolde: D }],
    profil: { revenu: 1100, jourRevenu: 28, vieCourante: 800, finRevenu: '2027-06' },
  });
  const p = projeter(e, [], D, { nbMois: 12 });
  const m = Object.fromEntries(p.lignes.map((l) => [l.mois, l]));
  assert.equal(m['2027-01'].flux, 267.67);
  assert.equal(m['2027-08'].credit, 32.33);
  assert.equal(m['2027-09'].credit, 354.46);
  assert.equal(m['2027-07'].revenus, 0);
  assert.ok(p.premierNegatif);
  assert.equal(p.premierNegatif.mois, '2027-09');
  const mieux = projeter(e, [], D, { nbMois: 12, essai: { revenuApres: 1500 } });
  assert.equal(mieux.premierNegatif, null);
});
test('mois courant : l’échéance déjà passée n’est pas recomptée', () => {
  const p = projeter(vide({ comptes: [{ id: 'a', type: 'courant', solde: 0, dateSolde: D }], profil: {} }), [], D, { nbMois: 1 });
  assert.equal(p.lignes[0].credit, 0);
  assert.equal(p.lignes[1].credit, 32.33);
});
test('virement entre comptes neutralisé, dépense réelle conservée', () => {
  const e = vide({
    comptes: [
      { id: 'bnp', type: 'courant' },
      { id: 'rev', type: 'courant' },
    ],
    operations: [
      ...identifier(
        [
          { date: '2026-12-01', montant: -100, libelle: 'Virement', brut: 'VIR SEPA EMIS' },
          { date: '2026-12-02', montant: -30, libelle: 'Lidl', brut: 'LIDL' },
        ],
        'bnp',
      ),
      ...identifier([{ date: '2026-12-02', montant: 100, libelle: 'Dépôt', brut: '' }], 'rev'),
    ],
  });
  const b = bilanMois(preparerOperations(e), '2026-12');
  assert.equal(b.revenus, 0);
  assert.equal(b.depenses, 30);
});
test('carte PASS suivie en détail : pas de double comptage', () => {
  const base = {
    comptes: [
      { id: 'bnp', type: 'courant' },
      { id: 'pass', type: 'carte' },
    ],
  };
  const debit = identifier([{ date: '2026-12-05', montant: -80, libelle: 'Carrefour Banque', brut: 'CARREFOUR BANQUE' }], 'bnp');
  const achats = identifier([{ date: '2026-11-12', montant: -80, libelle: 'Carrefour', brut: 'CARREFOUR' }], 'pass');
  assert.equal(bilanMois(preparerOperations(vide({ ...base, operations: debit })), '2026-12').depenses, 80);
  const deux = preparerOperations(vide({ ...base, operations: [...debit, ...achats] }));
  assert.equal(bilanMois(deux, '2026-12').depenses, 0);
  assert.equal(bilanMois(deux, '2026-11').depenses, 80);
});
test('solde : seules les opérations après la date du solde s’ajoutent', () => {
  const e = vide({
    comptes: [{ id: 'a', type: 'courant', solde: 500, dateSolde: '2026-12-10' }],
    operations: identifier(
      [
        { date: '2026-12-09', montant: -50, libelle: 'x' },
        { date: '2026-12-11', montant: -20, libelle: 'y' },
      ],
      'a',
    ),
  });
  assert.equal(argentDisponible(e, preparerOperations(e)), 480);
});
test('exemple : budget, récurrences et paliers cohérents', () => {
  for (const d of ['2026-12-26', '2027-02-01', '2027-03-31']) {
    const e = donneesExemple(d);
    const ops = preparerOperations(e);
    const b = proposerBudget(e, ops, d);
    assert.equal(b.source, 'relevés');
    assert.ok(b.enveloppes.courses > 0);
    const noms = recurrences(ops, d.slice(0, 7)).map((r) => r.nom);
    assert.ok(noms.includes('Spotify') && noms.includes('Free Mobile'), noms.join());
    assert.ok(!noms.includes('Lidl'));
    assert.ok(ops.filter((o) => o.categorie === 'virement').length >= 10);
    assert.ok(ops.some((o) => o.categorie === 'a-classer'));
    assert.ok(paliers(e, ops, d)[0].atteint);
    assert.ok(projeter(e, ops, d).lignes.every((l) => Number.isFinite(l.solde)));
  }
});
test('une hypothèse remplace le changement déjà enregistré, sans s’y ajouter', () => {
  const e = vide({
    comptes: [{ id: 'a', type: 'courant', solde: 100, dateSolde: D }],
    profil: { revenu: 1100, jourRevenu: 28, vieCourante: 700, finRevenu: '2027-06' },
    evenements: [
      { id: 'revenu-apres', nom: 'Revenu suivant', montant: 1500, debut: '2027-07', fin: null },
      { id: 'logement', nom: 'Logement', montant: -400, debut: '2027-03', fin: null },
    ],
  });
  const ligne = (essai) => projeter(e, [], D, { nbMois: 12, essai }).lignes.find((l) => l.mois === '2027-10');
  assert.equal(ligne({}).revenus, 1500);
  assert.equal(ligne({}).depenses, 1100);
  const t = ligne({ revenuApres: 1300, logement: 500, moisLogement: '2027-03' });
  assert.equal(t.revenus, 1300);
  assert.equal(t.depenses, 1200);
  assert.equal(ligne({ logement: 0 }).depenses, 700);
});
const suite = (compte, debut, fin, montant) => {
  const l = [];
  for (let t = Date.parse(debut); t <= Date.parse(fin); t += 2 * 864e5) {
    const date = new Date(t).toISOString().slice(0, 10);
    l.push({ id: `${compte}${date}`, compte, date, montant, libelle: 'Lidl', brut: 'LIDL' });
  }
  return l;
};
test('un mois à moitié couvert ne sert jamais de mois type', () => {
  const comptes = [
    { id: 'bnp', type: 'courant' },
    { id: 'rev', type: 'courant' },
  ];
  const vie = (operations) => {
    const e = vide({ comptes, operations });
    return vieCourante(e, preparerOperations(e), '2026-12');
  };
  assert.equal(vie(suite('bnp', '2026-11-20', '2026-12-26', -20)).montant, null, 'export BNP de 31 jours : novembre est tronqué');
  assert.equal(
    vie([...suite('bnp', '2026-11-26', '2026-12-26', -40), ...suite('rev', '2026-01-02', '2026-12-26', -5)]).montant,
    null,
    'Revolut seul ne représente pas toutes les dépenses',
  );
  assert.equal(
    vie([...suite('bnp', '2026-01-02', '2026-10-14', -40), ...suite('rev', '2026-01-02', '2026-12-26', -5)]).nbMois,
    3,
  );
  assert.ok(
    vie([...suite('bnp', '2026-10-01', '2026-12-26', -40), ...suite('rev', '2026-01-02', '2026-12-26', -5)]).montant > 600,
  );
});

// Le mois en cours : ce qui est déjà passé ne compte pas deux fois, ce qui reste n'est pas oublié.
const enDecembre = (x, operations = []) => {
  const e = vide({
    pret: null,
    profil: { moisCoussin: 3, vieCourante: 1 },
    comptes: [{ id: 'c', nom: 'Compte', type: 'courant', solde: 1000, dateSolde: '2026-12-10' }],
    operations: operations.map(([date, montant, choix, libelle = 'EXEMPLE'], i) => ({
      id: `o${i}`,
      date,
      montant,
      choix,
      libelle,
      compte: 'c',
    })),
    ...x,
  });
  const ops = preparerOperations(e);
  return { liste: aVenir(e, ops, '2026-12-10', 21), mois: projeter(e, ops, '2026-12-10', { nbMois: 1 }).lignes[0] };
};
test('mois en cours : le premier revenu reçu n’efface pas le second', () => {
  const deux = {
    profil: { revenu: 1000, jourRevenu: 28, moisCoussin: 3, vieCourante: 1 },
    revenus: [{ id: 'b', nom: 'Job', revenu: 800, jourRevenu: 28, sur: true }],
  };
  const un = enDecembre(deux, [['2026-12-05', 1000, 'salaire']]);
  assert.equal(un.mois.revenus, 800);
  assert.deepEqual(
    un.liste.map((x) => [x.nom, x.montant]),
    [['Job', 800]],
  );
  const autre = enDecembre(deux, [['2026-12-05', 800, 'salaire']]);
  assert.equal(autre.mois.revenus, 1000); // celui qui ressemble à la paie reçue est barré, pas le premier de la liste
  assert.equal(autre.liste[0].montant, 1000);
  assert.equal(
    enDecembre(deux, [
      ['2026-12-05', 1000, 'salaire'],
      ['2026-12-06', 800, 'salaire'],
    ]).mois.revenus,
    0,
  );
});
test('mois en cours : une dépense ponctuelle déjà payée n’est pas comptée deux fois', () => {
  const billet = (jour) => ({
    evenements: [{ id: 'v', nom: 'Billet de train', montant: -300, unique: true, debut: '2026-12', jour }],
  });
  assert.ok(enDecembre(billet(3), [['2026-12-03', -300, 'voyages']]).mois.depenses < 2);
  assert.ok(enDecembre(billet(20), [['2026-12-08', -300, 'voyages']]).mois.depenses < 2); // payée en avance
  assert.equal(enDecembre(billet(20), [['2026-12-08', -300, 'voyages']]).liste.length, 0);
  const reste = enDecembre(billet(20), [['2026-12-08', -45, 'voyages']]);
  assert.ok(reste.mois.depenses > 300);
  assert.equal(reste.liste[0].montant, -300);
});
test('mois en cours : la mensualité suit le jour où la banque prélève', () => {
  const pret = { ...P, capital: 10000, taux: 2, debut: '2026-06-05' };
  const r = enDecembre({ pret }, [['2026-11-12', -19.67, 'credit']]);
  assert.equal(r.liste[0].date, '2026-12-12');
  assert.equal(r.mois.credit, -r.liste[0].montant);
  assert.equal(enDecembre({ pret }, [['2026-12-08', -19.67, 'credit']]).mois.credit, 0);
});
test('solde du jour : solde de la veille et solde prévu, les opérations du jour comptent une fois', () => {
  const eur = (amount) => ({ currency: 'EUR', amount: String(amount) });
  const j = '2026-12-10';
  const soldes = [
    { balance_type: 'CLBD', balance_amount: eur(1000), reference_date: '2026-12-09' },
    { balance_type: 'XPCD', balance_amount: eur(870) },
  ];
  const ops = convertir(
    [
      {
        status: 'BOOK',
        transaction_amount: eur(100),
        credit_debit_indicator: 'DBIT',
        booking_date: j,
        creditor: { name: 'EXEMPLE' },
      },
    ],
    'c',
  );
  const c = { id: 'c', type: 'courant', ...choisirSolde(soldes, j), prevu: soldePrevu(soldes, j) };
  assert.equal(soldeDuJour(c, ops), 870);
  assert.equal(enCours(c, ops), -30);
});
