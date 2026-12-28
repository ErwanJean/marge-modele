import test from 'node:test';
import assert from 'node:assert/strict';
import { commandesPass, commercant, enLignes, lirePass, relierPass } from '../src/moteur/pass.js';
import { appliquer, coffreVide } from '../src/moteur/coffre.js';
import { preparerOperations } from '../src/moteur/calculs.js';
const RELEVE = [
  'RELEV CARTE PASS Page 1/2',
  'Priode du 21/12/26 au 20/01/27',
  '24/12 23/12 ACHAT DECATHL 45 23/12 1512 45,00 45,00',
  '28/12 28/12 ACHAT CARREFOUR MARKET EXEMPLE 12,30 12,30',
  '02/01 31/12 ACHAT SERVICE 2 31/12 0915 2,10 2,10',
  '02/01 31/12 ACHAT SERVICE 2 31/12 1745 2,10 2,10',
  '05/01 04/01 BOUTIQUE EX 3500 TWD 04/01 1 96,40 96,40',
  '05/01 04/01 ACHAT FRAIS SUR OPE. ETRANGER 1,60 1,60',
  '08/01 08/01 AVOIR PORTEUR DECATHLON FRANCE - 19,99',
  '09/01 09/01 NOTRE REMBOURSEMENT PAR VIREMENT 19.99',
  'Total des achats effectus du 21/12 au 20/01 139,50',
];
const cb = (id, date, montant) => ({
  id,
  compte: 'c',
  date,
  montant,
  libelle: montant > 0 ? 'Virement de Carrefour Banque, /Ref X' : 'Carrefour Banque',
  brut: 'CARREFOUR BANQUE',
});
const BNP = [
  cb('a', '2026-12-26', -45),
  cb('b', '2026-12-30', -12.3),
  cb('c', '2027-01-05', -2.1),
  cb('d', '2027-01-05', -2.1),
  cb('e', '2027-01-07', -96.4),
  cb('f', '2027-01-07', -1.6),
  cb('g', '2027-01-11', 19.99),
  cb('h', '2027-01-18', -40),
];
test('lit chaque achat, l’année de chaque côté du 1er janvier, les avoirs et le total', () => {
  const r = lirePass(RELEVE);
  assert.equal(r.achats.length, 7);
  assert.equal(r.achats[0].date, '2026-12-23');
  assert.equal(r.achats[4].date, '2027-01-04');
  assert.equal(r.achats[4].montant, -96.4);
  assert.equal(r.achats[4].devise, 'TWD');
  assert.equal(r.achats[6].montant, 19.99);
  assert.equal(r.juste, true);
  assert.equal(lirePass(['Un autre document', '24/12 23/12 X 1,00 1,00']), null);
});
test('retrouve les noms coupés', () => {
  assert.equal(commercant('ACHAT DECATHL 70 28/03 1430'), 'Decathlon');
  assert.equal(commercant('ACHAT FRAIS SUR OPE. ETRANGER'), 'Frais PASS à l’étranger');
  assert.equal(commercant('ACHAT VILLE-EXEMPLE 202 2053'), 'Carrefour Ville-Exemple');
  assert.equal(commercant('ACHAT MARKET VILLE 713 1125'), 'Carrefour Market');
  assert.equal(commercant('ACHAT LE BISTR 12 28/03 1430'), 'Le Bistr');
});
test('relie sans compter deux fois, même deux achats identiques', () => {
  let c = { ...coffreVide(), comptes: [{ id: 'c', type: 'courant', solde: 100, dateSolde: '2027-01-20' }], operations: BNP };
  const r = relierPass(lirePass(RELEVE).achats, c.operations);
  assert.equal(r.relies.length, 7);
  assert.equal(r.seuls.length, 0);
  c = appliquer(c, commandesPass(r.relies));
  assert.equal(c.operations.length, 8);
  const o = Object.fromEntries(preparerOperations(c).map((x) => [x.id, x]));
  assert.equal(o.a.libelle, 'Decathlon');
  assert.equal(o.a.categorie, 'shopping');
  assert.equal(o.c.categorie, 'transport');
  assert.equal(o.e.categorie, 'a-classer');
  assert.equal(o.e.idee, undefined);
  assert.equal(o.f.categorie, 'banque');
  assert.equal(o.g.libelle, 'Remboursement Decathlon');
  assert.equal(o.g.categorie, 'shopping');
  assert.equal(o.h.categorie, 'carte-pass');
  const deux = relierPass(lirePass(RELEVE).achats, c.operations);
  assert.equal(deux.relies.length, 0);
  assert.equal(deux.deja, 7);
});
test('assemble les lignes du PDF, même avec un symbole illisible', () => {
  assert.deepEqual(
    enLignes([
      { t: '5,99 \uf0b2', x: 90, y: 10.4 },
      { t: '22/12', x: 1, y: 10 },
      { t: 'Titre', x: 1, y: 50 },
    ]),
    ['Titre', '22/12 5,99'],
  );
});
