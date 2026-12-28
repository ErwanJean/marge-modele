// La santé des données : ce qui manque, ce qui est en double, et si les opérations expliquent bien le solde donné par la banque.
import { cleCommercant } from './categories.js';
import { ajouterMois, arrondi, ecartJours, moisDe, somme } from './outils.js';

/** Garde les soldes donnés par la banque, un par jour, sur trois mois. Ils servent seulement à vérifier. */
export function suivreSolde(avant, { solde, dateSolde }) {
  if (!Number.isFinite(Number(solde)) || !dateSolde) return avant || [];
  return [
    ...(avant || []).filter((x) => x.date !== dateSolde && ecartJours(x.date, dateSolde) <= 92),
    { date: dateSolde, solde: Number(solde) },
  ]
    .sort((a, b) => (a.date < b.date ? -1 : 1))
    .slice(-95);
}

/**
 * Entre deux soldes de la banque, la différence doit être la somme des opérations.
 * Renvoie { depuis, jusqua, ecart } sur la plus longue période connue, ou null s'il n'y a pas encore deux soldes. Un écart nul veut dire que rien ne manque.
 */
export function rapprocherSolde(compte, ops) {
  const S = compte.soldes || [];
  if (S.length < 2) return null;
  const fin = S.at(-1);
  for (const debut of S) {
    if (ecartJours(debut.date, fin.date) < 3) break;
    const ecart = arrondi(
      fin.solde -
        debut.solde -
        somme(
          ops.filter((o) => o.compte === compte.id && o.date > debut.date && o.date <= fin.date),
          (o) => o.montant,
        ),
    );
    if (Math.abs(ecart) < 0.01) return { depuis: debut.date, jusqua: fin.date, ecart: 0 };
  }
  const debut = S[0];
  if (ecartJours(debut.date, fin.date) < 3) return null;
  return {
    depuis: debut.date,
    jusqua: fin.date,
    ecart: arrondi(
      fin.solde -
        debut.solde -
        somme(
          ops.filter((o) => o.compte === compte.id && o.date > debut.date && o.date <= fin.date),
          (o) => o.montant,
        ),
    ),
  };
}

/** Même compte, même jour, même montant, même nom, mais arrivées par deux chemins différents : probablement la même dépense comptée deux fois. */
export function doublonsPossibles(ops) {
  const G = {};
  for (const o of ops) (G[`${o.compte}|${o.date}|${o.montant.toFixed(2)}|${cleCommercant(o.libelle)}`] ||= []).push(o);
  return Object.values(G).filter((L) => L.length > 1 && new Set(L.map((o) => o.source || 'fichier')).size > 1);
}

/** Un compte courant sans aucune opération pendant un mois entier : sans doute un relevé qui manque. */
export function moisVides(compte, ops) {
  const M = new Set(ops.filter((o) => o.compte === compte.id).map((o) => moisDe(o.date)));
  if (M.size < 3) return [];
  const T = [...M].sort();
  const V = [];
  for (let m = ajouterMois(T[0], 1); m < T.at(-1); m = ajouterMois(m, 1)) if (!M.has(m)) V.push(m);
  return V;
}

/** Le bilan de santé, compte par compte. Rien n'est corrigé tout seul. */
export function santeDesDonnees(etat, ops, date) {
  const connus = new Set(etat.comptes.map((c) => c.id));
  return {
    comptes: etat.comptes
      .filter((c) => c.type !== 'carte')
      .map((c) => {
        const L = ops.filter((o) => o.compte === c.id);
        const b = (etat.banques || []).find((x) => x.id === c.banque);
        return {
          id: c.id,
          nom: c.nom,
          nb: L.length,
          du: L.at(-1)?.date || null,
          au: L[0]?.date || null,
          vides: c.type === 'courant' ? moisVides(c, ops) : [],
          controle: rapprocherSolde(c, ops),
          lue: b?.derniere?.slice(0, 10) || null,
          erreur: b?.erreur || null,
        };
      }),
    doublons: doublonsPossibles(ops),
    futures: ops.filter((o) => o.date > date),
    orphelines: ops.filter((o) => !connus.has(o.compte)).length,
    aClasser: ops.filter((o) => o.categorie === 'a-classer' && ecartJours(o.date, date) <= 365).length,
    total: ops.length,
  };
}
