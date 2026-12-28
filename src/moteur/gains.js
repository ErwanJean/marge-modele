// Ce que la personne a gagné : par employeur, par année, par période de travail. Tout vient des virements reçus, donc du net.
import { categorie, cleCommercant } from './categories.js';
import { marqueDe } from './logos.js';
import { arrondi, ecartJours, moisDe, normaliser, somme } from './outils.js';

const FRAIS = /PROFESS\w* EXPENSE|NOTES? DE FRAIS|REMB\w* (DE )?FRAIS/;
const GESTE = /\b(CP PRINCIPAL|TEMP|LOGISTICS|FRANCE|GROUPE|SAS|SARL|SA)\b/gi;
/** Le nom de celui qui paie, sans « Virement de » ni le motif. */
export const payeur = (o) => {
  const t = o.libelle
    .replace(/^virement (de|du|d’|d') ?/i, '')
    .split(',')[0]
    .trim();
  return t.replace(GESTE, '').replace(/\s+/g, ' ').trim() || t;
};
const cleDe = (o) => {
  const n = payeur(o);
  return marqueDe(n) || cleCommercant(n) || normaliser(n);
};
/** Un remboursement de frais rend de l'argent avancé : ce n'est pas un gain. */
export const estFrais = (o) => o.montant > 0 && FRAIS.test(normaliser(`${o.libelle} ${o.brut || ''}`));
const dates = (L) => ({ du: L.at(-1).date, au: L[0].date });

/**
 * an : une année « 2026 », ou null pour tout l'historique.
 * Renvoie { total, nb, moisPayes, employeurs, parAn, parMois, autres, frais, entrees }. total + autres + frais = entrees, au centime.
 */
export function gains(ops, an = null) {
  const R = ops.filter((o) => {
    const g = categorie(o.categorie).groupe;
    return (g === 'revenu' || (g === 'inconnu' && o.montant > 0)) && (!an || o.date.startsWith(an));
  });
  const frais = R.filter(estFrais);
  const S = R.filter((o) => o.categorie === 'salaire' && !estFrais(o));
  const G = new Map();
  const parAn = {};
  const parMois = {};
  for (const o of S) {
    const c = cleDe(o);
    if (!G.has(c)) G.set(c, []);
    G.get(c).push(o);
    const m = moisDe(o.date);
    parMois[m] = arrondi((parMois[m] || 0) + o.montant);
    parAn[m.slice(0, 4)] = arrondi((parAn[m.slice(0, 4)] || 0) + o.montant);
  }
  const A = new Map();
  for (const o of R)
    if (o.categorie !== 'salaire' && !estFrais(o)) {
      if (!A.has(o.categorie)) A.set(o.categorie, []);
      A.get(o.categorie).push(o);
    }
  return {
    total: arrondi(somme(S, (o) => o.montant)),
    nb: S.length,
    moisPayes: Object.keys(parMois).length,
    employeurs: [...G]
      .map(([cle, L]) => ({
        cle,
        nom: payeur(L[0]),
        total: arrondi(somme(L, (o) => o.montant)),
        nb: L.length,
        ...dates(L),
        ops: L,
      }))
      .sort((a, b) => b.total - a.total),
    parAn,
    parMois,
    autres: [...A]
      .map(([id, L]) => ({ id, nom: categorie(id).nom, total: arrondi(somme(L, (o) => o.montant)), nb: L.length }))
      .sort((a, b) => b.total - a.total),
    frais: { total: arrondi(somme(frais, (o) => o.montant)), nb: frais.length },
    entrees: arrondi(somme(R, (o) => o.montant)),
  };
}

const APRES = 45; // la dernière paie tombe souvent le mois suivant
const cite = (p, cle, nom) => {
  const t = normaliser(`${p.nom} ${p.note || ''}`);
  return [nom, cle].some((x) => {
    const m = normaliser(x).split(' ')[0];
    return m.length >= 3 && new RegExp(`\\b${m}\\b`).test(t);
  });
};
/**
 * Chaque paie rejoint une période de travail : celle qui cite l'employeur, pendant le contrat ou juste après.
 * À défaut, une période sans aucun employeur reconnu. Sinon elle reste à part, sans deviner.
 * Renvoie { periodes: [{ p, total, nb, mois, parMois, ops }], reste: [opérations] }.
 */
export function gainsParPeriode(periodes, ops) {
  const T = (periodes || []).filter((p) => p.type === 'travail');
  const S = ops.filter((o) => o.montant > 0 && o.categorie === 'salaire' && !estFrais(o));
  const E = [...new Map(S.map((o) => [cleDe(o), payeur(o)]))];
  const nomme = new Set(T.filter((p) => E.some(([c, n]) => cite(p, c, n))).map((p) => p.id));
  const L = new Map(T.map((p) => [p.id, []]));
  const reste = [];
  for (const o of S) {
    const possibles = T.filter((p) => o.date >= p.debut && (!p.fin || ecartJours(p.fin, o.date) <= APRES));
    const c = cleDe(o);
    const n = payeur(o);
    // Le contrat le plus ancien d'abord : la paie reçue juste après sa fin est la sienne, pas celle du suivant.
    const ordre = [...possibles].sort((a, b) => (a.debut < b.debut ? -1 : 1));
    const pendant = (p) => !p.fin || o.date <= p.fin;
    const siens = ordre.filter((p) => cite(p, c, n));
    const p =
      siens.find((x) => !pendant(x) && !siens.some((y) => pendant(y) && ecartJours(y.debut, o.date) > 25)) ||
      siens.find(pendant) ||
      siens[0] ||
      ordre.find((x) => !nomme.has(x.id));
    if (p) L.get(p.id).push(o);
    else reste.push(o);
  }
  return {
    periodes: T.map((p) => {
      const l = L.get(p.id);
      const total = arrondi(somme(l, (o) => o.montant));
      const mois = new Set(l.map((o) => moisDe(o.date))).size;
      return { p, total, nb: l.length, mois, parMois: mois ? arrondi(total / mois) : 0, ops: l };
    }).sort((a, b) => (a.p.debut < b.p.debut ? 1 : -1)),
    reste,
  };
}
