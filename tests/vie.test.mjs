// Abonnements cachés, périodes, choses à régler, annuaire, fichier d'installation, opérations validées en retard. Données inventées.
import test from 'node:test';
import assert from 'node:assert/strict';
import { appliquer, coffreVide, completer, remplacees } from '../src/moteur/coffre.js';
import { abonnements, questions, renouvellements, repondreAnnuel } from '../src/moteur/veille.js';
import { argentDisponible, enCours, preparerOperations, soldeDuJour, titresVendus } from '../src/moteur/calculs.js';
import { paysage } from '../src/moteur/horizon.js';
import { chargesDuMois, etatDesCharges } from '../src/moteur/charges.js';
import { bilanPeriode, periodesDe, sejours } from '../src/moteur/periodes.js';
import { aIdentifier, choisir, requetes } from '../src/moteur/annuaire.js';
import { chercherCommerce, chercherSerie } from '../serveur/annuaire.mjs';
import { attenteSuivante, enAttente, soldePrevu } from '../serveur/banque.mjs';
import { lireLot } from '../src/moteur/lot.js';
import { versCSV } from '../src/moteur/export.js';
import { assembler, lireReleveBNP, operationsBNP } from '../src/moteur/releve-bnp.js';

const o = (id, date, montant, libelle, plus = {}) => ({
  id,
  date,
  montant,
  libelle,
  brut: '',
  compte: 'c',
  source: 'fichier',
  ...plus,
});
const etatAvec = (operations, plus = {}) => ({
  ...coffreVide(),
  comptes: [{ id: 'c', nom: 'BNP Paribas', type: 'courant', solde: 100, dateSolde: '2026-12-20' }],
  operations,
  ...plus,
});

test('deux abonnements au même prix chez le même commerçant sont comptés deux fois', () => {
  const L = [];
  for (const m of ['08', '09', '10', '11', '12'])
    L.push(o(`a${m}`, `2026-${m}-11`, -9.99, 'APPLE.COM/BILL'), o(`b${m}`, `2026-${m}-23`, -9.99, 'APPLE.COM/BILL'));
  const A = abonnements(preparerOperations(etatAvec(L))).filter((a) => /apple/i.test(a.nom));
  assert.equal(A.length, 2);
  assert.deepEqual(
    A.map((a) => a.jour).sort((x, y) => x - y),
    [11, 23],
  );
  assert.equal(new Set(A.map((a) => a.id)).size, 2);
  assert.ok(A.every((a) => a.fois === 5 && a.rythme === 'mois'));
});
test('un abonnement tous les six mois est vu', () => {
  const ops = preparerOperations(
    etatAvec([
      o('1', '2026-03-23', -29.88, 'Toonflix', { choix: 'abonnements' }),
      o('2', '2026-09-21', -29.88, 'Toonflix', { choix: 'abonnements' }),
      o('3', '2026-12-20', -5, 'Boulangerie'),
    ]),
  );
  const [a] = abonnements(ops);
  assert.equal(a.rythme, 'semestre');
  assert.equal(a.parAn, 59.76);
  assert.ok(a.actif);
  assert.equal(a.prochaine.slice(0, 7), '2027-03');
});
test('un paiement annuel est signalé avant sa date anniversaire, sauf s’il a été remboursé', () => {
  const e = etatAvec([
    o('1', '2026-01-12', -67.99, 'APPLE.COM/BILL', { choix: 'abonnements' }),
    o('2', '2026-02-01', -40, 'Antivirus', { choix: 'abonnements' }),
    o('3', '2026-02-10', 40, 'Antivirus'),
  ]);
  const ops = preparerOperations(e);
  const R = renouvellements(e, ops, '2026-12-27');
  assert.deepEqual(
    R.map((r) => [r.montant, r.prochaine, r.dans]),
    [[67.99, '2027-01-12', 16]],
  );
  assert.equal(questions(e, ops, '2026-12-27')[0].type, 'annuel');
  const apres = appliquer(e, repondreAnnuel(R[0], 'resilier', '2026-12-27'));
  assert.equal(apres.taches[0].echeance, '2027-01-07');
  assert.equal(renouvellements(apres, ops, '2026-12-27').length, 0);
});
test('une opération validée sous un autre nom remplace l’ancienne au lieu de s’ajouter', () => {
  const connues = [
    o('vieux', '2026-12-20', -9.13, 'PAIEMENT TWD', { source: 'banque', choix: 'restos', note: 'Dîner' }),
    o('stable', '2026-12-19', -5, 'BOULANGERIE', { source: 'banque' }),
    o('manuel', '2026-12-20', -9.13, 'Marché', { source: 'main' }),
  ];
  const lignes = [{ ...o('neuf', '2026-12-22', -9.18, 'NIGHT MARKET TAIPEI', { source: 'banque' }) }, { ...connues[1] }];
  const k = [...remplacees(connues, lignes, 'c', '2026-12-10'), { t: 'ajouterOps', lignes }];
  const r = appliquer(etatAvec(connues), k).operations;
  assert.deepEqual(r.map((x) => x.id).sort(), ['manuel', 'neuf', 'stable']);
  const n = r.find((x) => x.id === 'neuf');
  assert.equal(n.choix, 'restos');
  assert.equal(n.note, 'Dîner');
});
test('une opération absente du relevé suivant, sans remplaçante évidente, reste en place', () => {
  const connues = [o('x', '2026-12-20', -60, 'HOTEL', { source: 'banque' })];
  assert.deepEqual(remplacees(connues, [{ ...o('y', '2026-12-21', -12, 'BAR', { source: 'banque' }) }], 'c', '2026-12-10'), []);
  assert.deepEqual(remplacees(connues, [], 'c', null), []);
  assert.deepEqual(
    remplacees(
      [{ ...connues[0], date: '2026-12-10' }],
      [{ ...o('y', '2026-12-11', -60, 'HOTEL X', { source: 'banque' }) }],
      'c',
      '2026-12-10',
    ),
    [],
    'trop près du bord de la fenêtre',
  );
});
test('un fichier plus précis donne son nom à une opération muette, sans la doubler', () => {
  const e = etatAvec([o('b', '2026-12-01', -12, 'Opération sans libellé', { source: 'banque' })]);
  const r = appliquer(e, [{ t: 'ajouterOps', lignes: [o('f', '2026-12-01', -12, 'Achat Fonds exemple')] }]).operations;
  assert.equal(r.length, 1);
  assert.equal(r[0].id, 'b');
  assert.equal(r[0].libelle, 'Achat Fonds exemple');
});
test('les paiements en attente sont montrés à part', () => {
  const t = (status, n) => ({
    status,
    transaction_amount: { currency: 'EUR', amount: n },
    credit_debit_indicator: 'DBIT',
    creditor: { name: 'SHOP TW' },
    transaction_date: '2026-12-26',
  });
  assert.deepEqual(enAttente([t('BOOK', '4'), t('PDNG', '12.5')]), [
    { date: '2026-12-26', montant: -12.5, libelle: enAttente([t('PDNG', '1')])[0].libelle },
  ]);
});
test('une dépense payée par un proche ne touche pas au budget', () => {
  const e = etatAvec([], {
    charges: [
      {
        id: 'a',
        nom: 'Assurance auto',
        montant: 1200,
        rythme: 'an',
        categorie: 'assurance',
        debut: '2027-01',
        payeur: 'un proche',
      },
      { id: 'b', nom: 'Musique', montant: 12, rythme: 'mois', categorie: 'abonnements', debut: '2026-01' },
    ],
  });
  assert.deepEqual(
    chargesDuMois(e, '2027-01').map((c) => c.id),
    ['b'],
  );
});
test('une période compte ses dépenses, sans crédit ni virements', () => {
  const e = etatAvec([
    o('1', '2026-09-02', -50, 'Restaurant', { choix: 'restos' }),
    o('2', '2026-09-03', -30, 'Taxi', { choix: 'transport' }),
    o('3', '2026-09-04', -40, 'Prêt', { choix: 'credit' }),
    o('4', '2026-09-05', -500, 'Virement', { choix: 'virement' }),
    o('5', '2026-09-06', 200, 'Aide', { choix: 'aides' }),
    o('6', '2026-10-01', -999, 'Après', { choix: 'shopping' }),
  ]);
  const p = { id: 'p', nom: 'Échange', type: 'etudes', debut: '2026-09-01', fin: '2026-09-10' };
  const b = bilanPeriode(p, preparerOperations(e), '2026-12-27');
  assert.equal(b.depense, 80);
  assert.equal(b.recu, 200);
  assert.equal(b.jours, 10);
  assert.equal(b.parJour, 8);
  assert.equal(b.enCours, false);
  assert.equal(b.categories[0].id, 'restos');
  assert.equal(periodesDe({ periodes: [p] }, '2026-09-10').length, 1);
  assert.equal(periodesDe({ periodes: [p] }, '2026-09-11').length, 0);
  assert.equal(completer({}).periodes.length, 0);
});
test('les séjours à l’étranger sont repérés, et pas proposés deux fois', () => {
  const ops = ['2026-04-02', '2026-04-03', '2026-04-04', '2026-04-06'].map((d, i) => ({
    ...o(`e${i}`, d, -10, 'Shop'),
    etranger: true,
    pays: 'Pays-Bas',
    categorie: 'voyages',
  }));
  const [s] = sejours(etatAvec([]), ops);
  assert.equal(s.nom, 'Pays-Bas');
  assert.equal(s.debut, '2026-04-02');
  assert.equal(s.fin, '2026-04-06');
  assert.equal(sejours(etatAvec([], { periodes: [{ id: 'z', debut: '2026-04-01', fin: '2026-04-07' }] }), ops).length, 0);
});

const fiche = (nom, ville, plus = {}) => ({
  siren: nom + ville,
  nom_complet: nom,
  activite_principale: '56.10A',
  matching_etablissements: [
    {
      liste_enseignes: null,
      nom_commercial: null,
      adresse: `1 RUE DU TEST 54000 ${ville}`,
      libelle_commune: ville,
      activite_principale: '56.10A',
      etat_administratif: 'A',
    },
  ],
  ...plus,
});
test('un commerce est reconnu si le nom et la ville correspondent', () => {
  assert.deepEqual(requetes('X.y.z. Nancy'), ['X.Y.Z.', 'X.Y.Z. NANCY']);
  const r = choisir(
    [
      fiche('X.Y.Z.', 'NANCY', {
        matching_etablissements: [
          {
            liste_enseignes: ['LA BONNE PATE'],
            adresse: '1 RUE DU TEST 54000 NANCY',
            libelle_commune: 'NANCY',
            activite_principale: '10.71C',
            etat_administratif: 'A',
          },
        ],
      }),
    ],
    'X.y.z. Nancy',
  );
  assert.equal(r.nom, 'La Bonne Pate');
  assert.equal(r.categorie, 'courses');
  assert.equal(r.sur, true);
  assert.equal(choisir([fiche('AUTRE NOM', 'NANCY')], 'X.y.z. Nancy'), null);
  assert.equal(choisir([], 'X.y.z. Nancy'), null);
});
test('un nom porté par plusieurs entreprises reste une piste à confirmer', async () => {
  const f = async (u) =>
    new Response(
      JSON.stringify(
        new URL(u).searchParams.get('departement')
          ? { total_results: 1, results: [fiche('LA TERRASSE', 'MEAUX')] }
          : { total_results: 2, results: [fiche('LA TERRASSE', 'MEAUX'), fiche('LA TERRASSE', 'NICE')] },
      ),
    );
  const r = await chercherCommerce('La Terrasse', { departement: '77', fetch: f, attente: 0 });
  assert.equal(r.sur, false);
  const g = async () => new Response(JSON.stringify({ total_results: 1, results: [fiche('KARMOUTEST', 'REIMS')] }));
  assert.equal((await chercherCommerce('Karmoutest', { departement: '77', fetch: g, attente: 0 })).sur, true);
});
test('une panne de l’annuaire arrête la série sans rien retenir de faux', async () => {
  const f = async () => new Response('', { status: 429 });
  assert.deepEqual(await chercherSerie([{ cle: 'A', libelle: 'Commerce A' }], { fetch: f, attente: 0 }), []);
});
test('l’annuaire reçoit seulement des noms de commerces, jamais un virement ni un achat à l’étranger', () => {
  const e = etatAvec([
    o('1', '2026-12-01', -9, 'Zorgblat Test'),
    o('2', '2026-12-01', -9, 'VIR SEPA EMIS VERS PRENOM NOM'),
    o('3', '2026-12-02', -9, 'Zorgblat Test'),
  ]);
  const L = aIdentifier(e, [
    { ...e.operations[0], categorie: 'a-classer' },
    { ...e.operations[1], libelle: 'Virement à Prénom Nom', categorie: 'a-classer' },
    { ...e.operations[2], categorie: 'a-classer' },
    { ...o('4', '2026-12-02', -9, 'Night Shop'), etranger: true, categorie: 'a-classer' },
  ]);
  assert.equal(L.length, 1);
  assert.equal(L[0].nb, 2);
});
test('un commerce sûr donne son vrai nom et sa catégorie, une piste devient une question', () => {
  const ops = [o('1', '2026-12-01', -9, 'Zorgblat Test')];
  const cle = aIdentifier(etatAvec(ops), [{ ...ops[0], categorie: 'a-classer' }])[0].cle;
  const c = { id: cle, nom: 'Boulangerie Test', adresse: '1 rue du Test', categorie: 'courses' };
  const [x] = preparerOperations(etatAvec(ops, { commercants: [{ ...c, sur: true }] }));
  assert.equal(x.libelle, 'Boulangerie Test');
  assert.equal(x.categorie, 'courses');
  const e = etatAvec(ops, { commercants: [{ ...c, sur: false }] });
  const [q] = questions(e, preparerOperations(e), '2026-12-27');
  assert.equal(q.piste.categorie, 'courses');
  assert.match(q.texte, /Boulangerie Test/);
});

test('le fichier d’installation se pose deux fois sans rien doubler', () => {
  const lot = JSON.stringify({
    application: 'palier-lot',
    commandes: [
      {
        t: 'poser',
        liste: 'comptes',
        valeur: { id: 'neuf', nom: 'Livret A', type: 'epargne', solde: 12, dateSolde: '2026-12-27' },
      },
      { t: 'fusionner', cle: 'profil', valeur: { revenuBrut: 1000 } },
      {
        t: 'ajouterOps',
        compte: '@bnp',
        lignes: [o('h1', '2023-01-02', -4, 'Ancien achat'), o('h2', '2026-12-01', -12, 'Déjà là')],
      },
      { t: 'poser', liste: 'taches', valeur: { id: 't1', titre: 'Écrire', statut: 'ouvert' } },
    ],
  });
  const e = etatAvec([o('b', '2026-12-01', -12, 'DEJA LA', { source: 'banque' })], {
    comptes: [
      { id: 'c', nom: 'BNP Paribas', type: 'courant', banque: 'bnp', solde: 1, dateSolde: '2026-12-20' },
      { id: 'l', nom: 'livret a', type: 'epargne', solde: 5, dateSolde: '2026-01-01' },
    ],
  });
  const r = lireLot(lot, e);
  const un = appliquer(e, r.commandes);
  assert.equal(un.operations.length, 2);
  assert.equal(un.comptes.length, 2);
  assert.equal(un.comptes.find((c) => c.id === 'l').solde, 12);
  assert.equal(un.comptes.find((c) => c.id === 'c').solde, 1);
  const deux = appliquer(un, lireLot(lot, un).commandes);
  assert.equal(deux.operations.length, 2);
  assert.equal(deux.taches.length, 1);
  assert.match(r.resume.join(), /1 anciennes opérations|1 ancienne/);
  assert.throws(() => lireLot('{"application":"autre"}', e));
  assert.throws(() =>
    lireLot(JSON.stringify({ application: 'palier-lot', commandes: [{ t: 'poser', liste: 'banques', valeur: { id: 'x' } }] }), e),
  );
  assert.throws(() => lireLot(JSON.stringify({ application: 'palier-lot', commandes: [{ t: 'retirerOp', id: 'b' }] }), e));
  assert.deepEqual(lireLot(lot, coffreVide()).absents, ['@bnp']);
});

// Une page de relevé reconstituée : t texte, x bord gauche, f bord droit, y hauteur.
const m = (t, x, y, f) => ({ t, x, y, f: f ?? x + t.length * 5 });
const droite = (t, f, y) => m(t, f - t.length * 5, y, f);
const page = (du, au, debut, fin, L) => [
  m('RELEVE DE COMPTE CHEQUES', 200, 780),
  m(`du ${du} au ${au}`, 200, 765),
  m('Date', 30, 700),
  m('Nature des opérations', 70, 700),
  m('SOLDE CREDITEUR AU', 70, 685),
  droite(debut, 545, 685),
  ...L.flatMap(([j, n, d, c], i) => [
    m(j, 30, 670 - i * 15),
    m(n, 70, 670 - i * 15),
    ...(d ? [droite(d, 455, 670 - i * 15)] : []),
    ...(c ? [droite(c, 545, 670 - i * 15)] : []),
  ]),
  m('TOTAL DES OPERATIONS', 70, 400),
  m('SOLDE CREDITEUR AU', 70, 380),
  droite(fin, 545, 380),
];
test('un relevé BNP est lu et vérifié au centime, les doublons et les mois manquants sont signalés', () => {
  const a = lireReleveBNP([
    page('11 janvier 2026', '11 février 2026', '100,00', '80,50', [
      ['12.01', 'FACTURE CARTE DU 110126 BOULANGERIE TEST', '19,50'],
    ]),
  ]);
  assert.ok(a, 'relevé reconnu');
  assert.equal(a.juste, true);
  assert.equal(a.operations.length, 1);
  assert.equal(a.operations[0].montant, -19.5);
  assert.equal(a.operations[0].date, '2026-01-12');
  const b = lireReleveBNP([
    page('11 mars 2026', '11 avril 2026', '80,50', '90,50', [['12.03', 'VIR SEPA RECU DE TEST', null, '20,00']]),
  ]);
  assert.equal(b.juste, false);
  const r = assembler([a, a, b]);
  assert.equal(r.doublons, 1);
  assert.equal(r.releves.length, 2);
  assert.deepEqual(
    r.trous.map((t) => [t.du, t.au]),
    [['2026-02-11', '2026-03-11']],
  );
  assert.equal(r.faux.length, 1);
  assert.equal(operationsBNP(r.releves, 'c').length, 2);
  assert.equal(lireReleveBNP([[m('RELEVE CARTE PASS', 100, 700)]]), null);
});
test('le même achat vu dans un PDF, un CSV puis par la banque ne compte qu’une fois ; deux achats identiques restent deux', () => {
  const pdf = [
    o('p1', '2026-12-01', -2.5, 'CAFE DU COIN NANCY'),
    o('p2', '2026-12-01', -2.5, 'CAFE DU COIN NANCY 2'),
    o('p3', '2026-12-02', -2.5, 'CAFE DU COIN NANCY'),
  ];
  const csv = [
    o('c1', '2026-12-01', -2.5, 'Café coin'),
    o('c2', '2026-12-01', -2.5, 'Café coin'),
    o('c3', '2026-12-02', -2.5, 'Café coin'),
    o('c4', '2026-12-03', -2.5, 'Café coin'),
  ];
  const bq = csv.map((x, i) => ({ ...x, id: `b${i}`, libelle: 'CB CAFE', source: 'banque' }));
  let e = appliquer(etatAvec(pdf), [{ t: 'ajouterOps', lignes: csv }]);
  assert.equal(e.operations.length, 4);
  e = appliquer(e, [{ t: 'ajouterOps', lignes: bq }]);
  assert.equal(e.operations.length, 4);
  for (const L of [pdf, csv, bq]) e = appliquer(e, [{ t: 'ajouterOps', lignes: L }]);
  assert.equal(e.operations.length, 4);
});
test('l’export s’ouvre dans Excel en français, sans qu’un libellé devienne une formule', () => {
  const e = etatAvec([o('1', '2026-12-01', -1234.5, '=2+2;"x"', { choix: 'shopping' })], {
    periodes: [{ id: 'p', nom: 'Séjour', debut: '2026-11-01', fin: null }],
  });
  const [tete, l] = versCSV(e, preparerOperations(e)).split('\r\n');
  assert.match(tete, /^\ufeffDate;Compte;/);
  assert.match(l, /^01\/12\/2026;BNP Paribas;"'=2\+2;/);
  assert.match(l, /;-1234,50;Séjour;/);
});

test('le solde du jour compte les paiements en attente, comme l’app de la banque', () => {
  const c = {
    id: 'c',
    nom: 'BNP Paribas',
    type: 'courant',
    solde: 80,
    dateSolde: '2026-12-20',
    attente: [
      { date: '2026-12-21', montant: -7.5, libelle: 'CB' },
      { date: '2026-12-21', montant: 50, libelle: 'Virement' },
    ],
  };
  const e = etatAvec([o('1', '2026-12-10', -20, 'Courses')], { comptes: [c] });
  const ops = preparerOperations(e);
  assert.equal(enCours(c), 42.5);
  assert.equal(soldeDuJour(c, ops), 122.5);
  assert.equal(argentDisponible(e, ops), 122.5);
  const p = paysage(e, ops, '2026-12-21');
  assert.equal(p.actuel, 122.5);
  assert.equal(p.jours.find((j) => j.date === '2026-12-20').solde, 80, 'les jours passés gardent le solde validé');
  assert.equal(p.jours.find((j) => j.date === '2026-12-21').solde, 122.5);
  assert.equal(
    soldeDuJour({ ...c, prevu: { montant: 100, date: '2026-12-21' } }, ops),
    100,
    'le solde prévu de la banque fait foi',
  );
  assert.equal(enCours({ solde: null, attente: [] }), 0);
  assert.deepEqual(
    soldePrevu(
      [
        { balance_type: 'ITBD', balance_amount: { currency: 'EUR', amount: '80' } },
        { balance_type: 'XPCD', balance_amount: { currency: 'EUR', amount: '110.2' } },
      ],
      'j',
    ),
    { montant: 110.2, date: 'j' },
  );
  assert.equal(soldePrevu([], 'j'), null);
});
test('un paiement en attente noté à la main disparaît quand la vraie opération arrive', () => {
  const A = [
    { date: '2026-12-22', montant: -1.7, main: true },
    { date: '2026-12-22', montant: -1.7, main: true },
    { date: '2026-12-24', montant: 150, main: true },
    { date: '2026-12-01', montant: -9, main: true },
    { date: '2026-12-24', montant: -3 },
  ];
  assert.deepEqual(
    attenteSuivante(A, [], [{ montant: -1.71 }], '2026-12-28').map((x) => x.montant),
    [-1.7, 150],
  );
  assert.deepEqual(attenteSuivante(A, [{ montant: -4 }], [], '2026-12-28'), [{ montant: -4 }]);
  assert.deepEqual(attenteSuivante(undefined, [], [], '2026-12-28'), []);
});
test('plusieurs abonnements chez un même commerçant ont chacun leur nom', () => {
  const C = [
    { id: 'a', base: 'APPLE', montant: 9.99, jour: 23, nom: 'Nuage', sur: true },
    { id: 'b', base: 'APPLE', montant: 9.99, jour: 11, nom: 'Films', sur: true },
    { id: 'd', base: 'APPLE', montant: 89.99, mois: 3, nom: 'Dessins animés', sur: true },
  ];
  const ops = [
    o('1', '2026-10-13', -9.99, 'APPLE.COM/BILL'),
    o('2', '2026-10-23', -9.99, 'APPLE.COM/BILL'),
    o('3', '2026-11-12', -9.99, 'APPLE.COM/BILL'),
    o('4', '2026-11-24', -9.99, 'APPLE.COM/BILL'),
    o('5', '2026-03-20', -89.99, 'APPLE.COM/BILL'),
    o('6', '2026-05-20', -34.99, 'APPLE.COM/BILL'),
  ];
  const e = etatAvec(ops, {
    commercants: C,
    charges: [
      { id: 'c1', nom: 'Films', montant: 9.99, rythme: 'mois', categorie: 'abonnements', debut: '2026-01' },
      { id: 'c2', nom: 'Nuage', montant: 9.99, rythme: 'mois', categorie: 'abonnements', debut: '2026-01' },
    ],
  });
  const P = preparerOperations(e);
  const nom = (id) => P.find((x) => x.id === id).libelle;
  assert.deepEqual(['1', '2', '3', '4', '5', '6'].map(nom), ['Films', 'Nuage', 'Films', 'Nuage', 'Dessins animés', 'Apple']);
  assert.deepEqual(
    abonnements(P)
      .map((a) => a.nom)
      .sort(),
    ['Films', 'Nuage'],
  );
  const seul = preparerOperations({ ...e, operations: [ops[1]] });
  assert.deepEqual(
    etatDesCharges(e, seul, '2026-10').map((c) => [c.nom, c.payee]),
    [
      ['Films', false],
      ['Nuage', true],
    ],
  );
});
test('une règle posée sur le nom affiché vaut pour les opérations suivantes', () => {
  const e = etatAvec([o('1', '2026-12-01', -9, 'Zorgblat Test')], {
    commercants: [
      {
        id: aIdentifier(etatAvec([]), [{ ...o('1', '2026-12-01', -9, 'Zorgblat Test'), categorie: 'a-classer' }])[0].cle,
        nom: 'Boulangerie Truc',
        sur: true,
        categorie: 'courses',
      },
    ],
    regles: [{ id: 'r', cle: 'BOULANGERIE TRUC', sens: '-', categorie: 'restos' }],
  });
  const [x] = preparerOperations(e);
  assert.equal(x.libelle, 'Boulangerie Truc');
  assert.equal(x.categorie, 'restos');
});
test('les titres revendus montrent leur gain, ceux gardés n’y sont pas', () => {
  const t = (id, d, m, l) => o(id, d, m, l, { compte: 't' });
  const e = {
    ...etatAvec([
      t('1', '2025-01-01', -26, 'Achat Acier'),
      t('2', '2025-02-01', 24.16, 'Vente Acier'),
      t('3', '2025-01-01', -10, 'Achat Or'),
      t('4', '2025-03-01', 4, 'Vente Or'),
      t('5', '2025-01-01', -10, 'Achat Jamais vendu'),
    ]),
    comptes: [{ id: 't', nom: 'Courtier', type: 'courtier', solde: 0, dateSolde: '2026-12-20' }],
    placements: [{ id: 'o', nom: 'Or', valeur: 6 }],
  };
  assert.deepEqual(
    titresVendus(e, preparerOperations(e)).map((x) => [x.nom, x.gain]),
    [['Acier', -1.84]],
  );
});
test('le fichier d’installation ne touche un compte relié que s’il est dans l’état prévu', () => {
  const lot = JSON.stringify({
    application: 'palier-lot',
    commandes: [
      {
        t: 'poser',
        liste: 'comptes',
        si: { solde: 80 },
        valeur: { id: '@bnp', attente: [{ date: '2026-12-21', montant: -5, libelle: 'CB', main: true }] },
      },
    ],
  });
  const e = etatAvec([], {
    comptes: [{ id: 'c', nom: 'BNP Paribas', type: 'courant', banque: 'b', solde: 80, dateSolde: '2026-12-20' }],
  });
  const r = appliquer(e, lireLot(lot, e).commandes);
  assert.equal(r.comptes.length, 1);
  assert.equal(r.comptes[0].attente.length, 1);
  assert.equal(r.comptes[0].solde, 80);
  assert.equal(r.comptes[0].nom, 'BNP Paribas');
  const autre = { ...e, comptes: [{ ...e.comptes[0], solde: 81 }] };
  assert.equal(lireLot(lot, autre).commandes.length, 0);
  assert.equal(lireLot(lot, coffreVide()).commandes.length, 0);
});
