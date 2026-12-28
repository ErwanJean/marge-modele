// Le crédit : échéancier, situation à une date, effet d'un remboursement anticipé.
import { arrondi, ajouterMois, ecartMois, moisDe, somme } from './outils.js';

/** Mensualité constante d'un prêt amortissable (hors assurance). */
export function mensualite(capital, tauxAnnuel, nbMois) {
  const r = tauxAnnuel / 1200;
  return arrondi(r === 0 ? capital / nbMois : (capital * r) / (1 - (1 + r) ** -nbMois));
}

/**
 * Échéancier complet.
 * pret = { capital, taux, moisDiffere, moisRemboursement, assuranceDiffere, assuranceRemboursement, debut }
 * Pendant le différé partiel, on ne paie que les intérêts et l'assurance. Le capital ne baisse pas.
 */
export function echeancier(pret) {
  const lignes = [];
  const r = pret.taux / 1200;
  let restant = pret.capital;
  for (let n = 1; n <= pret.moisDiffere; n++) {
    const interets = arrondi(restant * r);
    const assurance = pret.assuranceDiffere || 0;
    lignes.push({
      n,
      date: ajouterMois(pret.debut, n),
      phase: 'differe',
      interets,
      capital: 0,
      assurance,
      total: arrondi(interets + assurance),
      restant,
    });
  }
  const m = mensualite(pret.capital, pret.taux, pret.moisRemboursement);
  for (let k = 1; k <= pret.moisRemboursement; k++) {
    const n = pret.moisDiffere + k;
    const interets = arrondi(restant * r);
    const assurance = pret.assuranceRemboursement || 0;
    const capital = k === pret.moisRemboursement ? restant : arrondi(Math.min(m - interets, restant));
    restant = arrondi(restant - capital);
    lignes.push({
      n,
      date: ajouterMois(pret.debut, n),
      phase: 'remboursement',
      interets,
      capital,
      assurance,
      total: arrondi(capital + interets + assurance),
      restant,
    });
  }
  return lignes;
}

/** Où en est le crédit à une date donnée. */
export function situation(pret, date) {
  const lignes = echeancier(pret);
  const passees = lignes.filter((l) => l.date <= date);
  const avenir = lignes.filter((l) => l.date > date);
  const marche = lignes.find((l) => l.phase === 'remboursement');
  const avant = lignes.find((l) => l.phase === 'differe');
  return {
    lignes,
    passees,
    avenir,
    prochaine: avenir[0] || null,
    restant: passees.length ? passees.at(-1).restant : pret.capital,
    marche,
    mensualiteAvant: avant?.total ?? 0,
    mensualiteApres: marche.total,
    hausse: arrondi(marche.total - (avant?.total ?? 0)),
    moisAvantMarche: Math.max(0, ecartMois(moisDe(date), moisDe(marche.date))),
    marchePassee: marche.date <= date,
    interetsTotal: somme(lignes, (l) => l.interets),
    assuranceTotal: somme(lignes, (l) => l.assurance),
    interetsRestants: somme(avenir, (l) => l.interets),
    fin: lignes.at(-1).date,
  };
}

/** Les deux périodes du crédit, avec leurs dates : avant le remboursement (intérêts et assurance seulement), puis pendant le remboursement. reel : ce que la banque prélève vraiment avant. */
export function periodesPret(pret, reel = null) {
  const L = echeancier(pret);
  const P = (phase) => {
    const l = L.filter((x) => x.phase === phase);
    if (!l.length) return null;
    const m = phase === 'differe' && reel ? reel : l[0].total;
    return {
      du: l[0].date,
      au: l.at(-1).date,
      nb: l.length,
      mensualite: m,
      assurance: l[0].assurance,
      horsAssurance: arrondi(l[0].total - l[0].assurance),
      offre: l[0].total,
      total: phase === 'differe' && reel ? arrondi(reel * l.length) : somme(l, (x) => x.total),
    };
  };
  return { avant: P('differe'), pendant: P('remboursement') };
}
/** Échéance du crédit un mois donné (0 si terminé ou pas commencé). */
export function echeanceDuMois(lignes, mois) {
  return lignes.find((l) => moisDe(l.date) === mois)?.total ?? 0;
}

/**
 * Remboursement anticipé d'un montant à une date : on garde la même mensualité et on finit plus tôt.
 * Compare avec le même argent laissé sur un livret jusqu'à la fin initiale du prêt.
 */
export function rembourserAvance(pret, montant, date, tauxLivret) {
  const base = echeancier(pret);
  const r = pret.taux / 1200;
  const m = mensualite(pret.capital, pret.taux, pret.moisRemboursement);
  const verse = Math.min(montant, base.filter((l) => l.date <= date).at(-1)?.restant ?? pret.capital);
  let restant = null;
  let interets = 0;
  let assurance = 0;
  let nb = 0;
  for (const l of base) {
    if (l.date <= date) continue;
    if (restant === null) restant = arrondi((base[l.n - 2]?.restant ?? pret.capital) - verse);
    if (restant <= 0) break;
    const i = arrondi(restant * r);
    interets += i;
    assurance += l.assurance;
    nb++;
    if (l.phase === 'remboursement') restant = arrondi(restant - Math.min(m - i, restant));
  }
  const reste = base.filter((l) => l.date > date);
  const moisJusquaFin = reste.length;
  return {
    verse,
    interetsEconomises: arrondi(somme(reste, (l) => l.interets) - interets),
    assuranceEconomisee: arrondi(somme(reste, (l) => l.assurance) - assurance),
    moisGagnes: moisJusquaFin - nb,
    gainLivret: arrondi(verse * ((1 + tauxLivret / 100) ** (moisJusquaFin / 12) - 1)),
  };
}
