import test from 'node:test';
import assert from 'node:assert/strict';
import { bilans } from '../src/moteur/bilan.js';
import { preparerOperations } from '../src/moteur/calculs.js';
import { completer } from '../src/moteur/coffre.js';
import { gains, gainsParPeriode, payeur } from '../src/moteur/gains.js';

let n = 0;
const vir = (date, montant, libelle, choix) => ({
  id: `v${++n}`,
  date,
  montant,
  libelle,
  compte: 'c',
  ...(choix ? { choix } : {}),
});
const lire = (operations) =>
  preparerOperations(
    completer({ comptes: [{ id: 'c', nom: 'Courant', type: 'courant', solde: 0, dateSolde: '2027-01-01' }], operations }),
  );
const travail = (id, nom, debut, fin, note = '') => ({ id, nom, type: 'travail', debut, fin, note });

test('le nom de l’employeur se lit sans le motif ni la forme juridique', () => {
  assert.equal(payeur({ libelle: 'Virement de Zorglub France, Salaire 03 2026' }), 'Zorglub');
  assert.equal(payeur({ libelle: 'Virement de France' }), 'France');
});
test('paies, autres rentrées et frais font le total du bilan, au centime', () => {
  const ops = lire([
    vir('2025-12-30', 900.1, 'Virement de Zorglub SA, Salaire 12', 'salaire'),
    vir('2026-01-30', 1000.2, 'Virement de Zorglub SA, Salaire 01', 'salaire'),
    vir('2026-02-27', 500, 'Virement de Wibble, Salaire', 'salaire'),
    vir('2026-02-28', 42.4, 'Virement de Zorglub SA, Kds Professionel Expense'),
    vir('2026-03-02', 80, 'Virement de CAF'),
    vir('2026-03-05', -30, 'Lidl'),
  ]);
  const g = gains(ops, '2026');
  assert.deepEqual(
    g.employeurs.map((e) => [e.nom, e.total, e.nb]),
    [
      ['Zorglub', 1000.2, 1],
      ['Wibble', 500, 1],
    ],
  );
  assert.equal(g.total, 1500.2);
  assert.equal(g.moisPayes, 2);
  assert.deepEqual(g.frais, { total: 42.4, nb: 1 });
  assert.equal(g.entrees, bilans(ops).parAnnee['2026'].entrees);
  assert.equal(gains(ops).total, 2400.3);
  assert.deepEqual(gains(ops).parAn, { 2025: 900.1, 2026: 1500.2 });
});
test('chaque paie rejoint le bon contrat, y compris la dernière, reçue après la fin', () => {
  const ops = lire([
    vir('2026-01-30', 1000, 'Virement de Zorglub, Salaire', 'salaire'),
    vir('2026-07-17', 200, 'Virement de Zorglub, Salaire', 'salaire'), // après la fin du stage
    vir('2026-08-12', 60, 'Virement de Plouf Temp, Salaire', 'salaire'),
    vir('2026-08-31', 1800, 'Virement de Wibble, Salaire', 'salaire'),
    vir('2026-12-01', 5, 'Virement de Inconnu, Salaire', 'salaire'),
  ]);
  const r = gainsParPeriode(
    [
      travail('stage', 'Stage Zorglub', '2026-01-05', '2026-07-03'),
      travail('interim', 'Intérim', '2026-07-08', '2026-07-11', 'Plouf et d’autres'),
      travail('cdi', 'CDI Wibble', '2026-07-20', '2026-08-30'),
      { id: 'v', nom: 'Vacances', type: 'voyage', debut: '2026-08-01', fin: '2026-08-31' },
    ],
    ops,
  );
  assert.deepEqual(Object.fromEntries(r.periodes.map((x) => [x.p.id, x.total])), { stage: 1200, interim: 60, cdi: 1800 });
  assert.deepEqual(
    r.reste.map((o) => o.montant),
    [5],
  );
});
test('deux contrats de suite chez le même employeur ne se mélangent pas', () => {
  const ops = lire([
    vir('2025-09-15', 560, 'Virement de Zorglub, Salaire', 'salaire'), // solde du premier
    vir('2025-10-31', 1100, 'Virement de Zorglub, Salaire', 'salaire'),
  ]);
  const r = gainsParPeriode(
    [travail('a', 'Zorglub, premier', '2024-09-01', '2025-09-05'), travail('b', 'Zorglub, second', '2025-09-08', null)],
    ops,
  );
  assert.deepEqual(Object.fromEntries(r.periodes.map((x) => [x.p.id, x.total])), { a: 560, b: 1100 });
});
