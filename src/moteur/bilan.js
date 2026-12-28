// Le bilan sur la durée : année par année, mois par mois, et le solde des comptes depuis le premier relevé.
import { soldeCompte, soldeDuJour } from './calculs.js';
import { categorie, estDepense } from './categories.js';
import { ajouterMois, arrondi, jourDe, moisDe, somme, titreMois } from './outils.js';

/** Un crédit versé sur le compte n'est pas un revenu : il est montré à part. */
const pretRecu = (o) => o.categorie === 'credit' && o.montant > 0;
const vide = () => ({ entrees: 0, depenses: 0, credit: 0, cote: 0, emprunte: 0, internes: 0, nbInternes: 0, nb: 0, cat: {} });
function compter(b, o) {
  const g = categorie(o.categorie).groupe;
  b.nb++;
  if (g === 'neutre') {
    if (o.montant < 0) {
      b.internes -= o.montant;
      b.nbInternes++;
    }
    return;
  }
  if (pretRecu(o)) {
    b.emprunte += o.montant;
    return;
  }
  if (g === 'avenir') {
    b.cote -= o.montant;
    return;
  }
  if (g === 'revenu' || (g === 'inconnu' && o.montant > 0)) {
    b.entrees += o.montant;
    const r = (b.cat[`+${o.categorie}`] ||= { montant: 0, nb: 0, revenu: true }); // à part : une rentrée non classée ne se soustrait pas d'une dépense non classée
    r.montant += o.montant;
    r.nb++;
    return;
  }
  if (o.categorie === 'credit') b.credit -= o.montant;
  else b.depenses -= o.montant;
  const c = (b.cat[o.categorie] ||= { montant: 0, nb: 0 });
  c.montant -= o.montant;
  c.nb++;
}
const finir = (b) => {
  const L = Object.entries(b.cat)
    .map(([cle, x]) => ({ id: cle.replace('+', ''), ...x }))
    .map(({ id, ...x }) => ({ id, nom: categorie(id).nom, montant: arrondi(x.montant), nb: x.nb, revenu: !!x.revenu }))
    .filter((x) => Math.abs(x.montant) > 0.5)
    .sort((x, y) => y.montant - x.montant);
  const r = Object.fromEntries(['entrees', 'depenses', 'credit', 'cote', 'emprunte', 'internes'].map((k) => [k, arrondi(b[k])]));
  return {
    ...r,
    nb: b.nb,
    nbInternes: b.nbInternes,
    reste: arrondi(b.entrees - b.depenses - b.credit),
    rentrees: L.filter((x) => x.revenu),
    categories: L.filter((x) => !x.revenu && x.id !== 'credit' && estDepense(x.id)),
  };
};

/** Tout l'historique en une lecture : { annees: [...], parAnnee, parMois, total }. */
export function bilans(ops) {
  const A = {};
  const M = {};
  const T = vide();
  for (const o of ops) {
    const m = moisDe(o.date);
    const a = m.slice(0, 4);
    compter((A[a] ||= vide()), o);
    compter((M[m] ||= vide()), o);
    compter(T, o);
  }
  const f = (X) => Object.fromEntries(Object.entries(X).map(([k, b]) => [k, finir(b)]));
  return { annees: Object.keys(A).sort().reverse(), mois: Object.keys(M).sort(), parAnnee: f(A), parMois: f(M), total: finir(T) };
}

/**
 * Le solde de tes comptes à la fin de chaque mois, reconstruit en partant du solde connu aujourd'hui et en remontant les opérations.
 * Les livrets n'y sont pas : aucune banque ne transmet leur historique.
 */
export function soldesParMois(etat, ops, date) {
  const C = etat.comptes.filter((c) => ['courant', 'courtier'].includes(c.type) && soldeCompte(c, ops) !== null);
  if (!C.length || !ops.length) return [];
  const ids = new Set(C.map((c) => c.id));
  const flux = {};
  let premier = moisDe(date);
  for (const o of ops)
    if (ids.has(o.compte)) {
      const m = moisDe(o.date);
      flux[m] = (flux[m] || 0) + o.montant;
      if (m < premier) premier = m;
    }
  // Le dernier point est le solde du jour affiché partout ailleurs, opérations en attente comprises.
  const attente = somme(C, (c) => soldeDuJour(c, ops) - soldeCompte(c, ops));
  const L = [];
  let s = somme(C, (c) => soldeCompte(c, ops));
  for (let m = moisDe(date); m >= premier; m = ajouterMois(m, -1)) {
    L.push({ mois: m, date: jourDe(m, 31), solde: arrondi(s + (L.length ? 0 : attente)), prevu: false, nom: titreMois(m, true) });
    s -= flux[m] || 0;
  }
  return L.reverse();
}
