import test from 'node:test';
import assert from 'node:assert/strict';
import { lireDocument, masquer, montants, netStage, propositions, verifier } from '../src/moteur/documents.js';
import { coffreVide } from '../src/moteur/coffre.js';
import { courbe, repartition } from '../src/moteur/horizon.js';
import { preparerOperations } from '../src/moteur/calculs.js';
import { lienClaude, pistes } from '../src/moteur/conseiller.js';
const champ = (d, n) => d.champs.find(([x]) => x === n)?.[1];
test('lit les montants écrits de trois façons', () => {
  assert.deepEqual(montants('NET 1 391,24'), [1391.24]);
  assert.deepEqual(montants('BRUT 1489 70'), [1489.7]);
  assert.deepEqual(montants('Net 58.09 (heures'), [58.09]);
});
test('fiche de paie : net, brut, date, employeur tiré du nom', () => {
  const d = lireDocument(
    [
      'BULLETIN DE PAIE',
      'PERIODE 01.06.2026 30.06.2026',
      'DATE DE PAIE : 26.06.2026',
      'Total Brut 1 500,00',
      'Base plafonnée 817,48 6,90 56,41-',
      'NET A PAYER AVANT IMPOT SUR LE REVENU 1 391,24',
    ],
    'Société Exemple - Bulletin de paie - 2026-06.pdf',
  );
  assert.equal(d.type, 'paie');
  assert.equal(d.organisme, 'Société Exemple');
  assert.equal(d.date, '2026-06-26');
  assert.equal(champ(d, 'Net versé'), 1391.24);
  assert.equal(champ(d, 'Brut'), 1500);
});
test('assurance : montant annuel, échéance, et dépense fixe proposée une seule fois', () => {
  const d = {
    id: 'x',
    ...lireDocument(
      [
        'Contrat d assurance AUTO',
        'Votre contrat prend effet le : 24/03/25 à 10H35',
        'L échéance de votre contrat est le : 1ER JANVIER',
        'Sa cotisation annuelle est de : 905,80 € TTC',
      ],
      'Assureur - Auto.pdf',
    ),
  };
  assert.equal(d.type, 'assurance');
  assert.equal(champ(d, 'Par an'), 905.8);
  assert.equal(champ(d, 'Depuis le'), '2025-03-24');
  const c = coffreVide();
  const [p] = propositions(d, c, '2026-12-27');
  assert.equal(p.commandes[0].valeur.debut, '2027-01');
  assert.equal(p.commandes[0].valeur.montant, 905.8);
  assert.equal(propositions(d, { ...c, charges: [p.commandes[0].valeur] }, '2026-12-27').length, 0);
});
test('contrat de travail : salaire, heures, dates, même coupés sur deux lignes', () => {
  const d = lireDocument(
    [
      'CONTRAT DE TRAVAIL A DUREE INDETERMINEE',
      'Vous êtes engagé à compter du 20/07/2026 à 12:30.',
      'votre base horaire hebdomadaire de 18 heures de travail effectif',
      'vous percevrez une rémunération mensuelle',
      'forfaitaire brute de 1008,19 euros.',
    ],
    'x.pdf',
  );
  assert.equal(champ(d, 'Nature'), 'CDI');
  assert.equal(champ(d, 'Brut par mois'), 1008.19);
  assert.equal(champ(d, 'Heures par semaine'), '18');
  assert.equal(champ(d, 'Début'), '2026-07-20');
});
test('un PDF sans texte est signalé comme une image', () => assert.equal(lireDocument(['', ' ']), null));
test('les numéros sensibles ne sont jamais gardés', () => {
  const t = masquer(
    'IBAN FR76 3000 4000 0312 3456 7890 143 N° 1 99 01 75 123 456 78 tél 06 12 34 56 78 a@b.fr né le 01/02/1999 payé 1 391,24 le 26.06.2026',
  );
  assert.ok(!/3000|123 456|06 12|a@b|1999/.test(t), t);
  assert.match(t, /1 391,24 le 26\.06\.2026/);
});
test('retrouve une paie sur le compte', () => {
  const ops = [
    { id: 'o', date: '2026-06-26', montant: 1391.24 },
    { id: 'p', date: '2026-01-02', montant: -3 },
  ];
  const d = { type: 'paie', date: '2026-06-26', champs: [['Net versé', 1391.24]] };
  assert.equal(verifier(d, ops).op.id, 'o');
  assert.equal(verifier({ ...d, champs: [['Net versé', 1200]] }, ops).ok, false);
  assert.equal(verifier({ ...d, date: '2025-06-26' }, ops), null);
});
test('stage : du brut au net, au centime', () => {
  assert.equal(netStage(1500), 1362.41);
  assert.equal(netStage(600), 600);
});
const D = '2027-04-20';
let n = 0;
const op = (date, montant, choix) => ({ id: `e${n++}`, compte: 'c', date, montant, libelle: `Achat ${n}`, brut: '', choix });
const coffre = (operations) => ({
  ...coffreVide(),
  comptes: [{ id: 'c', type: 'courant', solde: 500, dateSolde: D }],
  operations,
});
test('courbe : cumul du mois, comparé au même jour du mois d’avant', () => {
  const o = preparerOperations(
    coffre([
      op('2027-03-02', -30, 'courses'),
      op('2027-03-25', -100, 'shopping'),
      op('2027-04-01', 900, 'salaire'),
      op('2027-04-03', -40, 'courses'),
      op('2027-04-05', -300, 'credit'),
      op('2027-04-10', -20, 'restos'),
      op('2027-04-12', 10, 'restos'),
    ]),
  );
  const c = courbe(o, D);
  assert.equal(c.jours.length, 20);
  assert.equal(c.depense, 50);
  assert.equal(c.memeJour, 30);
  assert.equal(c.ecart, 20);
  assert.equal(c.avant.length, 31);
  assert.equal(c.avant.at(-1).total, 130);
  assert.equal(courbe(o, D, '2027-03').ecart, null);
});
test('répartition : de la plus grosse à la plus petite, avec le mois d’avant', () => {
  const o = preparerOperations(
    coffre([
      op('2027-03-02', -30, 'courses'),
      op('2027-04-03', -40, 'courses'),
      op('2027-04-04', -90, 'restos'),
      op('2027-04-05', -300, 'credit'),
    ]),
  );
  const r = repartition(o, '2027-04');
  assert.deepEqual(
    r.lignes.map((x) => [x.id, x.montant, x.avant]),
    [
      ['restos', 90, 0],
      ['courses', 40, 30],
    ],
  );
  assert.equal(r.total, 130);
});
test('courtier : les mouvements sans libellé sont reconnus', () => {
  const c = {
    ...coffreVide(),
    comptes: [{ id: 't', type: 'courtier', solde: 1, dateSolde: D }],
    operations: [150, -150.12, 0.12].map((montant, i) => ({
      id: `t${i}`,
      compte: 't',
      date: '2027-04-1' + i,
      montant,
      libelle: 'Opération sans libellé',
      brut: '',
    })),
  };
  assert.deepEqual(
    preparerOperations(c)
      .map((o) => o.categorie)
      .sort(),
    ['interets', 'investissement', 'virement'],
  );
});
test('conseiller : questions adaptées et lien prêt à ouvrir', () => {
  const c = { ...coffre([op('2027-04-03', -40, 'courses')]), documents: [{ id: 'd', titre: 'Contrat' }] };
  const o = preparerOperations(c);
  assert.ok(pistes(c, o, D).some((p) => /contrats/.test(p.titre)));
  assert.match(lienClaude('Combien & quand ?'), /^https:\/\/claude\.ai\/new\?q=.*Combien%20%26%20quand/);
  assert.match(lienClaude('x', true), /^claude:\/\/claude\.ai\/new/);
});
test('relevé de livret : solde, date, et livret créé puis mis à jour seulement par un relevé plus récent', () => {
  const R = (au, v) => ({
    id: 'l',
    ...lireDocument(
      [
        'RELEVE DE LIVRET JEUNE P. 1/1',
        'du 11 avril 2026 au 11 juillet 2026',
        'SOLDE CREDITEUR AU 11.04.2026 411,14',
        '23.04 VIR CPTE A CPTE EMIS 16.04 200,00',
        `SOLDE CREDITEUR AU ${au} ${v}`,
      ],
      'x.pdf',
    ),
  });
  const d = R('11.07.2026', '361,14');
  assert.equal(d.type, 'banque');
  assert.equal(champ(d, 'Compte'), 'Livret jeune');
  assert.equal(champ(d, 'Solde'), 361.14);
  assert.equal(champ(d, 'Au'), '2026-07-11');
  const c = coffreVide();
  const v = propositions(d, c, '2026-12-27')[0].commandes[0].valeur;
  assert.equal(v.solde, 361.14);
  assert.equal(v.type, 'epargne');
  const c2 = { ...c, comptes: [v] };
  assert.equal(propositions(d, c2, '2026-12-27').length, 0);
  assert.equal(propositions(R('11.10.2026', '1 511,14'), c2, '2026-12-27')[0].commandes[0].valeur.solde, 1511.14);
});
test('deux livrets : un virement n’est suivi que si le livret est nommé', () => {
  const c = {
    ...coffre([
      { id: 'a', compte: 'c', date: '2027-04-10', montant: -100, libelle: 'Virement Vers Livret A', brut: '' },
      {
        id: 'b',
        compte: 'c',
        date: '2027-04-11',
        montant: 30,
        libelle: 'Virement de moi, Virement Vers Compte De Cheques',
        brut: '',
        choix: 'epargne',
      },
    ]),
  };
  c.comptes = [
    ...c.comptes,
    { id: 'la', nom: 'Livret A', type: 'epargne', solde: 10, dateSolde: '2027-04-01' },
    { id: 'lj', nom: 'Livret jeune', type: 'epargne', solde: 20, dateSolde: '2027-04-01' },
  ];
  const o = preparerOperations(c);
  assert.equal(o.find((x) => x.id === 'a').versLivret, 'la');
  assert.equal(o.find((x) => x.id === 'b').versLivret, undefined);
});
