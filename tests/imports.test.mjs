import test from 'node:test';
import assert from 'node:assert/strict';
import { lireFichier, lireMontant, lireDate, identifier, comparer, decoder } from '../src/moteur/imports.js';
import { classer, cleCommercant } from '../src/moteur/categories.js';
test('montants', () => {
  for (const [t, v] of [
    ['1 234,56 €', 1234.56],
    ['-12.34', -12.34],
    ['(45,00)', -45],
    ['1.234,56', 1234.56],
    ['1,234.56', 1234.56],
    ['\u221212,00', -12],
    ['', null],
    ['abc', null],
    ['0.0004910000', 0.000491],
    ['12,00-', -12],
  ])
    assert.equal(lireMontant(t), v, t);
});
test('dates', () => {
  for (const [t, v] of [
    ['24/12/2026', '2026-12-24'],
    ['2026-12-03 10:11:12', '2026-12-03'],
    ['20261224120000', '2026-12-24'],
    ['31/02/2026', null],
    ['4 déc. 2026', '2026-12-04'],
    ['24/12/26', '2026-12-24'],
    ['texte', null],
  ])
    assert.equal(lireDate(t), v, t);
});
const BNP =
  'Compte de chèques;Compte de chèques;****1234;26/12/2026;;1 234,56\nDate operation;Libelle court;Type operation;Libelle operation;Montant operation en euro\n24/12/2026;CB;FACTURE CARTE;FACTURE CARTE DU 231226 CARREFOUR CITY LYON CARTE 4974XXXXXXXX1234;-12,34\n23/12/2026;PRLV;PRELEVEMENT;PRLV SEPA FREE MOBILE ECH/231226 ID EMETTEUR/FR12ZZZ MDT/123 REF/9 LIB/ABO;-9,99\n22/12/2026;VIR;VIREMENT RECU;VIR SEPA RECU /DE SOCIETE EXEMPLE /MOTIF GRATIFICATION DECEMBRE /REF 12;1 100,00\n';
test('BNP avec en-tête et solde', () => {
  const r = lireFichier(BNP);
  assert.equal(r.type, 'bnp');
  assert.equal(r.solde, 1234.56);
  assert.equal(r.dateSolde, '2026-12-26');
  assert.equal(r.operations.length, 3);
  assert.deepEqual(
    r.operations.map((o) => o.montant),
    [-12.34, -9.99, 1100],
  );
  assert.equal(r.operations[0].libelle, 'Carrefour City Lyon');
  assert.equal(r.operations[1].libelle, 'Free Mobile');
  assert.match(r.operations[2].libelle, /Societe Exemple/);
  assert.ok(!JSON.stringify(r.operations).includes('1234'));
  assert.deepEqual(
    r.operations.map((o) => classer(o)),
    ['courses', 'telecom', 'salaire'],
  );
});
test('BNP minimal à trois colonnes, sans en-tête', () => {
  const r = lireFichier('24/12/2026;FACTURE CARTE DU 231226 LIDL 2041;-23,10\n23/12/2026;RETRAIT DAB 22/12/26;-40,00\n');
  assert.deepEqual(
    r.operations.map((o) => o.montant),
    [-23.1, -40],
  );
  assert.equal(classer(r.operations[1]), 'retrait');
});
test('colonnes débit et crédit', () => {
  const r = lireFichier('Date;Libellé;Débit;Crédit\n24/12/2026;ACHAT PHARMACIE;12,50;\n23/12/2026;SALAIRE;;1 100,00\n');
  assert.deepEqual(
    r.operations.map((o) => o.montant),
    [-12.5, 1100],
  );
});
test('Revolut anglais et français, opérations annulées écartées', () => {
  const en =
    'Type,Product,Started Date,Completed Date,Description,Amount,Fee,Currency,State,Balance\nCARD_PAYMENT,Current,2026-12-03 10:11:12,2026-12-04 08:00:00,Uber Eats,-18.50,0.00,EUR,COMPLETED,81.50\nTOPUP,Current,2026-12-02 09:00:00,2026-12-02 09:00:01,Top-up by *1234,100.00,0.00,EUR,COMPLETED,100.00\nCARD_PAYMENT,Current,2026-12-05 10:00:00,,Hotel,-90.00,0.00,EUR,REVERTED,\nATM,Current,2026-12-06 10:00:00,2026-12-06 10:00:00,Cash at Bnp,-20.00,1.00,EUR,COMPLETED,60.50\n';
  const r = lireFichier(en);
  assert.equal(r.type, 'revolut');
  assert.equal(r.operations.length, 3);
  assert.equal(r.ignorees, 1);
  assert.equal(r.solde, 60.5);
  assert.deepEqual(
    r.operations.map((o) => classer(o)),
    ['restos', 'virement', 'retrait'],
  );
  assert.equal(r.operations[2].montant, -21);
  const fr = lireFichier(
    'Type,Produit,Date de début,Date de fin,Description,Montant,Frais,Devise,État,Solde\nPaiement par carte,Actuel,2026-12-03 10:11:12,2026-12-04 08:00:00,Lidl,-18.50,0.00,EUR,TERMINÉ,81.50\n',
  );
  assert.equal(fr.type, 'revolut');
  assert.equal(fr.operations[0].montant, -18.5);
});
test('Trade Republic : espèces, frais à part, positions', () => {
  const t =
    '"datetime","date","account_type","category","type","asset_class","name","symbol","shares","price","amount","fee","tax","currency","original_amount","original_currency","fx_rate","description","transaction_id","counterparty_name","counterparty_iban","payment_reference","mcc_code"\n' +
    '"2026-05-02T08:00:00Z","2026-05-02","DEFAULT","CASH","TRANSFER_INSTANT_INBOUND","","Moi","","","","200.000000","","","EUR","","","","Virement","a1","","FR7612345678901234567890123","",""\n"2026-05-03T08:00:00Z","2026-05-03","DEFAULT","TRADING","BUY","STOCK","Action X","FR0000000001","2.0000000000","50.0000000000","-100.00","-1.00","","EUR","","","","","a2","","","",""\n' +
    '"2026-06-03T08:00:00Z","2026-06-03","DEFAULT","TRADING","SELL","STOCK","Action X","FR0000000001","-1.0000000000","60.0000000000","60.00","-1.00","","EUR","","","","","a3","","","",""\n"2026-06-04T08:00:00Z","2026-06-04","DEFAULT","CASH","CARD_TRANSACTION","","Boutique","","","","-8.500000","","","EUR","","","","","a4","","","","5812"\n';
  const r = lireFichier(t);
  assert.equal(r.type, 'trade-republic');
  assert.deepEqual(
    r.operations.map((o) => o.montant),
    [200, -101, 59, -8.5],
  );
  assert.equal(r.soldeCalcule, 149.5);
  assert.equal(r.positions.length, 1);
  assert.equal(r.positions[0].quantite, 1);
  assert.equal(r.positions[0].cout, 50.5);
  assert.equal(r.positions[0].valeur, 60);
  assert.equal(classer(r.operations[3]), 'restos');
  assert.equal(classer(r.operations[1]), 'investissement');
  assert.ok(!JSON.stringify(r).includes('FR76'));
});
test('OFX', () => {
  const r = lireFichier(
    '<OFX><BANKTRANLIST><STMTTRN><TRNTYPE>DEBIT<DTPOSTED>20261224<TRNAMT>-12.30<FITID>X1<NAME>SNCF INTERNET</STMTTRN></BANKTRANLIST><LEDGERBAL><BALAMT>500.10<DTASOF>20261226</LEDGERBAL></OFX>',
  );
  assert.equal(r.operations[0].montant, -12.3);
  assert.equal(r.solde, 500.1);
});
test('réimport sans doublon, deux cafés identiques conservés', () => {
  const ops = [
    { date: '2026-12-01', montant: -2, libelle: 'Cafe', brut: 'CAFE' },
    { date: '2026-12-01', montant: -2, libelle: 'Cafe', brut: 'CAFE' },
  ];
  const a = identifier(ops, 'bnp');
  assert.notEqual(a[0].id, a[1].id);
  const c = comparer(identifier([...ops, { date: '2026-12-02', montant: -3, libelle: 'Pain', brut: 'PAIN' }], 'bnp'), a);
  assert.equal(c.doublons, 2);
  assert.equal(c.ajoutees.length, 1);
});
test('fichiers refusés avec une raison', () => {
  assert.throws(() => lireFichier('%PDF-1.7'), /pdf/);
  assert.throws(() => lireFichier('PK\u0003\u0004zip'), /excel/);
  assert.throws(() => lireFichier('bonjour'), /illisible/);
});
test('encodage Windows-1252', () => assert.equal(decoder(new Uint8Array([0x44, 0xe9, 0x62])), 'Déb'));
test('classement : carte PASS, crédit, règle apprise, ordre Uber', () => {
  const o = (libelle, montant) => ({ libelle, brut: libelle, montant });
  assert.equal(classer(o('CARREFOUR BANQUE', -120)), 'carte-pass');
  assert.equal(classer(o('Uber Eats Paris', -12)), 'restos');
  assert.equal(classer(o('Uber Trip', -12)), 'transport');
  assert.equal(classer(o('BNP PRLV PRET', -32.33), { echeances: [32.33] }), 'credit');
  assert.equal(cleCommercant('Carrefour City Lyon 3'), 'CARREFOUR CITY');
  assert.equal(
    classer(o('Relais Du Port', -20), { regles: [{ cle: cleCommercant('RELAIS DU PORT 12'), categorie: 'restos' }] }),
    'restos',
  );
  assert.equal(classer(o('Zzz', -1)), 'a-classer');
  assert.equal(classer(o('Dupont', 1100), { revenu: 1100 }), 'salaire');
});
test('Trade Republic : actions gratuites annulées, déménagement et vente totale ne laissent rien', () => {
  const T = 'datetime,date,category,type,name,symbol,shares,price,amount,fee,tax,currency';
  const l = (h, c, t, n, q, p = '', m = '') => `2025-07-29T${h}:00Z,2025-07-29,${c},${t},${n},${n},${q},${p},${m},,,EUR`;
  const r = lireFichier(
    [
      T,
      l('09', 'DELIVERY', 'MIGRATION', 'Zed', '-1'),
      l('10', 'DELIVERY', 'MIGRATION', 'Zed', '1'),
      l('08', 'TRADING', 'BUY', 'Zed', '1', '10', '-10'),
      l('07', 'TRADING', 'BUY', 'Alpha', '2', '10', '-20'),
      l('11', 'CORPORATE_ACTION', 'BONUS_ISSUE', 'Alpha', '3'),
      l('12', 'CORPORATE_ACTION', 'BONUS_ISSUE_CANCELLED', 'Alpha', '-3'),
      l('13', 'CORPORATE_ACTION', 'BONUS_ISSUE', 'Alpha', '3'),
      l('14', 'TRADING', 'SELL', 'Alpha', '-5', '4', '20'),
    ].join('\n'),
    'x.csv',
  );
  assert.equal(r.positions.length, 1);
  assert.equal(r.positions[0].nom, 'Zed');
  assert.equal(r.positions[0].quantite, 1);
  assert.equal(r.positions[0].cout, 10);
});
