// Regroupe les opérations par commerce ou par personne : combien de fois, combien en tout, dans quelles catégories.
import { categorie, cleCommercant } from './categories.js';
import { marqueDe, nomDeMarque } from './logos.js';
import { arrondi, moisDe, normaliser } from './outils.js';

/** Ce qui réunit deux opérations : la même marque connue, sinon les deux premiers mots utiles du nom. */
export const cleGroupe = (o) => {
  if (o.categorie === 'carte-pass') return `${o.montant < 0 ? '-' : '+'}carte pass`;
  const m = marqueDe(o.libelle);
  return `${o.montant < 0 ? '-' : '+'}${m ? `marque ${m}` : cleCommercant(o.libelle)}`;
};
/** Le nom de la marque quand plusieurs magasins sont réunis, avec la casse d'origine si elle existe. */
const nommer = (seul, courant) => {
  const m = seul ? null : nomDeMarque(courant);
  return !m || normaliser(m) === normaliser(courant) ? courant : /^ESPRIT LIBRE$/i.test(m) ? 'BNP Paribas' : m;
};
/**
 * Un groupe par commerce, du plus fréquent au plus rare. Les mouvements entre ses comptes n'en font pas partie.
 * Renvoie { cle, nom, exemple, sens, nb, total, moyenne, mois, categories: [[id, nombre]], ops }.
 */
export function commerces(ops, tri = 'nb') {
  const G = new Map();
  for (const o of ops) {
    const c = cleGroupe(o);
    if (c.length < 2 || categorie(o.categorie).groupe === 'neutre') continue;
    if (!G.has(c)) G.set(c, []);
    G.get(c).push(o);
  }
  const L = [...G].map(([cle, L]) => {
    const n = {};
    const noms = {};
    let total = 0;
    for (const o of L) {
      n[o.categorie] = (n[o.categorie] || 0) + 1;
      noms[o.libelle] = (noms[o.libelle] || 0) + 1;
      total += Math.abs(o.montant);
    }
    const plusCourant = Object.entries(noms).sort((a, b) => b[1] - a[1] || a[0].length - b[0].length)[0][0];
    const seul = Object.keys(noms).length === 1;
    return {
      cle,
      nom: nommer(seul, plusCourant),
      exemple: L.find((o) => o.libelle === plusCourant),
      sens: cle[0],
      nb: L.length,
      total: arrondi(total),
      moyenne: arrondi(total / L.length),
      mois: new Set(L.map((o) => moisDe(o.date))).size,
      categories: Object.entries(n).sort((a, b) => b[1] - a[1]),
      ops: L,
    };
  });
  return L.sort(tri === 'total' ? (a, b) => b.total - a.total : (a, b) => b.nb - a.nb || b.total - a.total);
}
/** Une ligne par catégorie : [{ id, nb, total }], de la plus lourde à la plus légère. Les sommes gardent leur signe, remboursements compris. */
export function parCategorie(ops) {
  const G = new Map();
  for (const o of ops) {
    const g = G.get(o.categorie) || { id: o.categorie, nb: 0, total: 0 };
    g.nb += 1;
    g.total += o.montant;
    G.set(o.categorie, g);
  }
  return [...G.values()].map((g) => ({ ...g, total: arrondi(g.total) })).sort((a, b) => Math.abs(b.total) - Math.abs(a.total));
}
/** Range tout un groupe d'un coup. Ce que la personne a rangé elle-même ne bouge que si elle le demande (tout). brutes : les opérations enregistrées. */
export function rangerGroupe(g, brutes, cat, tout = false) {
  const B = new Map(brutes.map((o) => [o.id, o]));
  const aMoi = (o) => {
    const b = B.get(o.id);
    return !!b?.choix && !b.choixPar;
  };
  const L = g.ops.filter((o) => o.categorie !== cat && (tout || !aMoi(o)));
  return {
    nb: L.length,
    aMoi: g.ops.filter((o) => o.categorie !== cat && aMoi(o)).length,
    commandes: L.map((o) => ({ t: 'modifierOp', id: o.id, changement: { choix: cat, choixPar: null, doute: false } })),
    inverse: L.map((o) => {
      const b = B.get(o.id);
      return { t: 'modifierOp', id: o.id, changement: { choix: b?.choix ?? null, choixPar: b?.choixPar ?? null } };
    }),
  };
}

/** Les prix successifs d'un abonnement, du plus ancien au plus récent : [{ montant, du, au, nb }]. Un prix vu une seule fois ne compte pas. */
export function prixSuccessifs(ops) {
  const L = [];
  for (const o of [...ops].reverse()) {
    const m = Math.abs(o.montant);
    const d = L.at(-1);
    if (d && Math.abs(d.montant - m) < 0.005) {
      d.au = o.date;
      d.nb++;
    } else L.push({ montant: m, du: o.date, au: o.date, nb: 1 });
  }
  return L.filter((x) => x.nb > 1).reduce((R, x) => {
    const d = R.at(-1);
    if (d && Math.abs(d.montant - x.montant) < 0.005) {
      d.au = x.au;
      d.nb += x.nb;
    } else R.push({ ...x });
    return R;
  }, []);
}
/**
 * Donner un vrai nom. memePrix : seulement les paiements de ce prix, pour séparer plusieurs abonnements passés par le même commerçant (Apple, Google).
 * Renvoie la fiche à enregistrer dans les commerces connus.
 */
export function renommer(o, nom, memePrix) {
  const m = Math.abs(o.montant);
  return memePrix
    ? { id: `${o.base}|${m.toFixed(2)}|nom`, base: o.base, montant: m, nom, sur: true, par: 'moi' }
    : { id: o.base, nom, sur: true, par: 'moi' };
}
