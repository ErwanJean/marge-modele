// Les dépenses fixes que l'utilisateur déclare lui-même : loyer, assurance, abonnements.
import { cleCommercant } from './categories.js';
import { ajouterMois, arrondi, ecartMois, moisDe, normaliser, somme } from './outils.js';

export const RYTHMES = {
  mois: { nom: 'Mois', pas: 1 },
  trimestre: { nom: 'Trimestre', pas: 3 },
  semestre: { nom: 'Semestre', pas: 6 },
  an: { nom: 'An', pas: 12 },
};
const pas = (c) => RYTHMES[c.rythme]?.pas || 1;
/** Une dépense fixe tombe-t-elle ce mois-ci ? Pour un rythme annuel, « debut » est le mois d'un prélèvement. */
export const tombe = (c, mois) =>
  (!c.debut || c.debut <= mois) && (!c.fin || c.fin >= mois) && (!c.debut || ecartMois(c.debut, mois) % pas(c) === 0);
export const chargesDuMois = (etat, mois) =>
  (etat.charges || []).filter((c) => !c.payeur && Number(c.montant) > 0 && tombe(c, mois)); // payeur : quelqu'un d'autre la paie, elle ne touche pas ton budget
/** Ce que coûte une dépense fixe par mois, en étalant celles qui tombent au trimestre ou à l'année. */
export const parMois = (c) => arrondi(Number(c.montant) / pas(c));
/** Ce qu'une dépense fixe pèse chaque mois. Payée au trimestre ou à l'année, elle est étalée sur les mois qui la précèdent : 90 € par an comptent 7,50 € par mois. */
export const partsDuMois = (etat, mois) =>
  (etat.charges || [])
    .filter(
      (c) =>
        !c.payeur &&
        Number(c.montant) > 0 &&
        (pas(c) === 1 ? tombe(c, mois) : (!c.fin || c.fin >= mois) && (!c.debut || ecartMois(mois, c.debut) <= pas(c))),
    )
    .map((c) => ({ ...c, part: parMois(c), etalee: pas(c) > 1 }));
export const mensuelles = (etat, mois) => chargesDuMois(etat, mois).filter((c) => pas(c) === 1);
export const parCategorie = (charges) =>
  charges.reduce((t, c) => {
    t[c.categorie] = arrondi((t[c.categorie] || 0) + Number(c.montant));
    return t;
  }, {});

const proche = (a, b) => Math.abs(a - b) <= Math.max(1, b * 0.15);
const memeNom = (charge, texte) => {
  const t = normaliser(texte);
  return cleCommercant(charge.nom)
    .split(' ')
    .some((m) => m.length >= 4 && t.includes(m));
};
/** Associe chaque dépense fixe à une ligne au plus : d'abord par le nom, puis par la catégorie et le montant. Renvoie Map(id de la dépense -> ligne). */
export function associer(charges, lignes) {
  const pris = new Set();
  const lien = new Map();
  const essai = (test) => {
    for (const c of charges) {
      if (lien.has(c.id)) continue;
      const l = lignes.find((x) => !pris.has(x) && test(c, x));
      if (l) {
        pris.add(l);
        lien.set(c.id, l);
      }
    }
  };
  essai((c, x) => cleCommercant(c.nom) === cleCommercant(x.nom || x.libelle || ''));
  essai(
    (c, x) => proche(Math.abs(x.montant), Number(c.montant)) && memeNom(c, `${x.nom || ''} ${x.libelle || ''} ${x.brut || ''}`),
  );
  essai((c, x) => memeNom(c, `${x.nom || ''} ${x.libelle || ''} ${x.brut || ''}`));
  essai((c, x) => x.categorie === c.categorie && proche(Math.abs(x.montant), Number(c.montant)));
  return lien;
}
const sorties = (ops, mois) => ops.filter((o) => o.montant < 0 && moisDe(o.date) === mois);
/** Les dépenses fixes du mois, avec celles déjà passées sur le compte et le montant vraiment prélevé. */
export function etatDesCharges(etat, ops, mois) {
  const L = chargesDuMois(etat, mois);
  const lien = associer(L, sorties(ops, mois));
  return L.map((c) => ({
    ...c,
    payee: lien.has(c.id),
    preleve: lien.has(c.id) ? -lien.get(c.id).montant : 0,
    rangee: lien.get(c.id)?.categorie,
  }));
}
/** Part des dépenses fixes mensuelles déjà visible dans les relevés des trois derniers mois : elle ne doit pas être comptée deux fois. */
export function dejaDansReleves(etat, ops, mois) {
  const L = mensuelles(etat, mois);
  const vues = new Set();
  for (let i = 1; i <= 3; i++) for (const id of associer(L, sorties(ops, ajouterMois(mois, -i))).keys()) vues.add(id);
  return somme(
    L.filter((c) => vues.has(c.id)),
    (c) => c.montant,
  );
}
