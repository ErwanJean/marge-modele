// Toutes les opérations dans un tableau qui s'ouvre tel quel dans Excel en français : point-virgule et virgule décimale.
import { categorie } from './categories.js';
import { periodesDe } from './periodes.js';

const cellule = (t) => {
  let x = String(t ?? '')
    .replace(/\s+/g, ' ')
    .trim();
  if (/^[=+@-]/.test(x)) x = `'${x}`;
  return /[;"]/.test(x) ? `"${x.replace(/"/g, '""')}"` : x;
}; // un libellé ne doit jamais devenir une formule
export function versCSV(etat, ops) {
  const noms = Object.fromEntries(etat.comptes.map((c) => [c.id, c.nom]));
  const L = [...ops]
    .sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0))
    .map((o) =>
      [
        o.date.split('-').reverse().join('/'),
        cellule(noms[o.compte]),
        cellule(o.libelle),
        cellule(categorie(o.categorie).nom),
        o.montant.toFixed(2).replace('.', ','),
        cellule(
          periodesDe(etat, o.date)
            .map((p) => p.nom)
            .join(', '),
        ),
        cellule(o.note),
        cellule(o.brut || o.origine),
      ].join(';'),
    );
  return `\ufeff${['Date', 'Compte', 'Libellé', 'Catégorie', 'Montant', 'Période', 'Note', 'Libellé de la banque'].join(';')}\r\n${L.join('\r\n')}\r\n`;
}
