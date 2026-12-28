import test from 'node:test';
import assert from 'node:assert/strict';
import { classer, expliquer, regleDe } from '../src/moteur/categories.js';
import { creerRegle } from '../src/moteur/regles.js';
import { appliquer, coffreVide } from '../src/moteur/coffre.js';
import { preparerOperations } from '../src/moteur/calculs.js';
import { aRanger, rangement } from '../src/moteur/veille.js';
import { lire } from '../src/moteur/libelles.js';
let n = 0;
const op = (libelle, montant = -20, brut = '', plus = {}) => {
  const o = { id: `c${++n}`, date: '2027-02-01', montant, libelle, brut, compte: 'b', source: 'fichier', ...plus };
  return o;
};
const dit = (l, m, b, p) => {
  const o = op(l, m, b, p);
  return expliquer({ ...o, ...lire(o), origine: o.libelle });
};
const cat = (...a) => dit(...a).cat;
test('un mot trouvé dans les références de la banque ne range rien', () => {
  assert.equal(
    cat('Gym-Six', -29.95, 'PRLV SEPA GYM-SIX ECH/040424 ID EMETTEUR/FR79ZZZ MDT/RUM1 REF/CARREFOUR-MARCHE LIB/ABO'),
    'sorties',
  );
  assert.equal(cat('Truc Muche', -10, 'PRLV TRUC REF/NETFLIX-99'), 'a-classer');
});
test('payer à l’étranger n’est pas un frais bancaire', () => {
  assert.equal(cat('Openai *Chatgpt Usa 24,00usd+commission : 1,56'), 'abonnements');
  assert.equal(
    cat(
      'Burger King Sab Tur 655,00try+commission : 1,42',
      -19,
      'FACTURE CARTE DU 010125 BURGER KING 655,00TRY+COMMISSION : 1,42',
    ),
    'restos',
  );
  assert.equal(cat('Grand Frais', -7, 'DU 100223 GRAND FRAIS FRA 6,98EUR'), 'courses');
  assert.equal(cat('* Commissions D Intervention', -8), 'banque');
  assert.equal(lire(op('Burger King Sab Tur 655,00try+commission : 1,42')).pays, 'Turquie');
});
test('les noms qui se ressemblent ne se confondent pas', () => {
  for (const [l, c] of [
    ['Boulanger Fra 39,90eur', 'shopping'],
    ['Boulanger.com', 'shopping'],
    ['Boulangerie Louise', 'courses'],
    ['Tokyo Nantes', 'a-classer'],
    ['Uniqlo Gb London', 'shopping'],
    ['Euro Disney Ass', 'sorties'],
    ['Disney Plus', 'abonnements'],
    ['Magio Cafe Corbeil Essonnes', 'restos'],
    ['Esso Dac Lyon', 'voiture'],
    ['Turbo Pneus Nantes', 'voiture'],
    ['Carrefour Dac V Lyon', 'voiture'],
    ['Carrefour Market', 'courses'],
    ['SNCF Voyageurs', 'transport'],
    ['Navigo RATP', 'transport'],
    ['Salon Barber', 'sante'],
  ])
    assert.equal(cat(l), c, l);
});
test('Marge dit quand il devine', () => {
  const r = dit('Relais De La Plage');
  assert.equal(r.cat, 'voiture');
  assert.equal(r.sur, false);
  assert.equal(r.mot, 'relais');
  assert.equal(dit('Lidl Nantes').sur, true);
  assert.equal(dit('PayPal').source, 'intermediaire');
  assert.equal(dit('PayPal').sur, false);
  assert.equal(
    expliquer({ ...op('Relais Bleu'), vraieCategorie: 'restos' }).cat,
    'restos',
    'le registre passe avant un mot courant',
  );
});
test('le motif d’un virement à un ami ne devient pas une marque', () => {
  assert.equal(cat('Virement à Theo Martin, Paylib Bnhqwdj3dn Disney'), 'envoye');
  assert.equal(cat('Virement à Lea Durand, Wero Cadeau'), 'cadeaux');
  assert.equal(cat('Virement à Bel Immo, Loyer Janvier'), 'logement');
  assert.ok(!/bnhqw/i.test(lire(op('Virement à Theo Martin, Paylib Bnhqwdj3dn Disney')).libelle));
});
test('une règle peut ne viser qu’un prix', () => {
  const R = [creerRegle('PAYPAL', -1, 'shopping'), creerRegle('PAYPAL', -1, 'abonnements', 9.99)];
  assert.equal(regleDe(op('PayPal', -9.99), R).categorie, 'abonnements');
  assert.equal(regleDe(op('PayPal', -45), R).categorie, 'shopping');
  assert.equal(R.length, new Set(R.map((r) => r.id)).size);
});
test('l’ancien « Transport » devient « Voiture » pour l’essence, sans toucher au reste', () => {
  const c = {
    ...coffreVide(),
    comptes: [{ id: 'b', type: 'courant' }],
    operations: [
      op('Total Nantes', -60, '', { choix: 'transport' }),
      op('SNCF', -30, '', { choix: 'transport' }),
      op('Shell Lyon', -50),
    ],
    regles: [creerRegle('SHELL LYON', -1, 'transport')],
  };
  const m = Object.fromEntries(preparerOperations(c).map((o) => [o.libelle, o]));
  assert.equal(m['Total Nantes'].categorie, 'voiture');
  assert.equal(m.SNCF.categorie, 'transport');
  assert.equal(m['Shell Lyon'].categorie, 'voiture');
  assert.equal(m.SNCF.source, 'toi');
});
const coffre = (operations, plus = {}) => ({ ...coffreVide(), comptes: [{ id: 'b', type: 'courant' }], operations, ...plus });
test('une supposition ne range rien : elle reste à classer, avec une suggestion', () => {
  const c = coffre([
    op('Relais De La Plage', -20),
    op('Relais De La Plage', -15),
    op('Mitsui Outlet', -9),
    op('Bistro Zorg', -12, '', { choix: 'restos', choixPar: 'claude', doute: true }),
  ]);
  const o = preparerOperations(c);
  assert.ok(o.every((x) => x.categorie === 'a-classer' && x.sur === false));
  assert.deepEqual(Object.fromEntries(o.map((x) => [x.libelle, x.idee])), {
    'Relais De La Plage': 'voiture',
    'Mitsui Outlet': 'shopping',
    'Bistro Zorg': 'restos',
  });
  const q = aRanger(c, o, '2027-02-10').find((x) => /Relais/.test(x.titre));
  assert.equal(q.ids.length, 2);
  assert.equal(q.idee, 'voiture');
  assert.match(q.texte, /relais.*sans en être sûr.*2 fois/);
});
test('ranger se fait d’un coup, se retient et s’annule exactement', () => {
  const c = coffre([op('Zelkov 33', -80), op('Zelkov 33', -20)]);
  const o = preparerOperations(c);
  const [q] = aRanger(c, o, '2027-02-10');
  const { commandes, inverse } = rangement(q, o, 'restos', true);
  const d = appliquer(c, commandes);
  const p = preparerOperations(d);
  assert.ok(p.every((x) => x.categorie === 'restos'));
  assert.equal(aRanger(d, p, '2027-02-10').length, 0);
  assert.equal(classer(op('Zelkov 33', -5), { regles: d.regles }), 'restos');
  const e = appliquer(d, inverse);
  assert.equal(e.regles.length, 0);
  assert.ok(preparerOperations(e).every((x) => x.categorie === 'a-classer'));
});
test('chaque paiement PayPal est une question à part et ne crée pas de règle', () => {
  const c = coffre([op('PayPal', -60), op('PayPal', -12)]);
  const o = preparerOperations(c);
  const Q = aRanger(c, o, '2027-02-10');
  assert.equal(Q.length, 2);
  assert.ok(!rangement(Q[0], o, 'shopping', true).commandes.some((k) => k.liste === 'regles'));
});
test('Klarna seul est un intermédiaire, même quand la banque répète son nom autrement', () => {
  const [o] = preparerOperations(coffre([op('Klarna Fra 36,45eur', -36.45, 'DU 291223 KLARNA FRA 36,45EUR')]));
  assert.equal(o.categorie, 'a-classer');
  assert.equal(o.source, 'intermediaire');
});
test('deux règles sur le même nom à deux prix vivent ensemble', () => {
  const R = [
    ['APPLE', 9.99, 'abonnements'],
    ['APPLE', 2.99, 'telecom'],
    ['APPLE', null, 'shopping'],
  ];
  const c = appliquer(
    coffreVide(),
    R.map(([k, p, x]) => ({ t: 'poser', liste: 'regles', valeur: creerRegle(k, -1, x, p) })),
  );
  assert.equal(c.regles.length, 3);
});
test('payer un commerce n’est jamais pris pour un virement entre ses comptes', () => {
  const c = {
    ...coffreVide(),
    comptes: [
      { id: 'b', type: 'courant' },
      { id: 'r', type: 'courant' },
    ],
    operations: [op('Parking Gare', -10), { ...op('Top-Up by Ami', 10, 'TOPUP'), compte: 'r' }],
  };
  const p = preparerOperations(c).find((x) => /Parking/.test(x.libelle));
  assert.equal(p.categorie, 'voiture');
  assert.ok(!p.paire);
});
test('l’avenue du Général Leclerc n’est pas un supermarché', () => {
  assert.equal(cat('Fleurs Av Leclerc'), 'a-classer');
  assert.equal(cat('Gallet-Leclerc Boulogne'), 'a-classer');
  assert.equal(cat('E.Leclerc Nantes'), 'courses');
  assert.equal(cat('Leclerc Drive'), 'courses');
});
test('une opération mal formée n’entre pas et ne casse pas l’existant', () => {
  const bon = op('Lidl', -10);
  const c = appliquer(coffre([bon]), [
    {
      t: 'ajouterOps',
      lignes: [
        op('Sans montant', NaN),
        { ...op('Sans date'), date: '2027-02-31' },
        { ...op('Date absente'), date: undefined },
        null,
        op('Aldi', -5),
      ],
    },
    { t: 'modifierOp', id: bon.id, changement: { montant: 'dix' } },
    { t: 'modifierOp', id: bon.id, changement: { choix: 'nimporte' } },
  ]);
  assert.deepEqual(
    c.operations.map((o) => o.libelle),
    ['Lidl', 'Aldi'],
  );
  assert.equal(c.operations[0].montant, -10);
  assert.ok(!c.operations[0].choix);
});
test('une station : à partir de 30 €, c’est un plein, en dessous Marge demande', () => {
  const e = (m) => expliquer({ libelle: 'Relais De La Plage', montant: m, date: '2026-05-01' });
  assert.deepEqual([e(-30).cat, e(-30).sur], ['voiture', true]);
  assert.equal(e(-29.9).sur, false);
  assert.equal(e(-6).cat, 'voiture');
});

test('ranger garde la note écrite, et l’annuler rend l’ancienne', () => {
  const c = coffre([op('Zelkov 33', -80, '', { note: 'avant' }), op('Zelkov 33', -20)]);
  const o = preparerOperations(c);
  const [q] = aRanger(c, o, '2027-02-10');
  const { commandes, inverse } = rangement(q, o, 'voyages', false, ' Hôtel à deux ');
  const d = appliquer(c, commandes);
  assert.deepEqual(
    d.operations.map((x) => x.note),
    ['Hôtel à deux', 'Hôtel à deux'],
  );
  assert.deepEqual(
    appliquer(d, inverse).operations.map((x) => x.note || ''),
    ['avant', ''],
  );
});
test('un nom inconnu à l’étranger ne promet pas d’être retenu', () => {
  const c = coffre([op('Zorglub Twn 5400,00twd', -149)]);
  const [q] = aRanger(c, preparerOperations(c), '2027-02-10');
  assert.match(q.texte, /Taïwan/);
  assert.equal(q.idee, null); // être à l'étranger ne dit pas ce qui a été acheté
});
