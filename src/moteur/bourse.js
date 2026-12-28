// La bourse pour apprendre : l'état du marché et des placements fictifs. Aucun argent réel, aucun ordre passé.
import { arrondi, ecartJours, somme } from './outils.js';

/** Ce qu'on regarde pour prendre la température du marché, avec une explication simple. */
export const INDICES = [
  {
    symbole: 'EUNL.DE',
    nom: 'Actions du monde',
    texte: 'Un fonds qui suit plus de 1 000 grandes entreprises des pays développés. C’est la référence à battre.',
    type: 'eur',
  },
  { symbole: '^FCHI', nom: 'CAC 40', texte: 'Les 40 plus grandes entreprises cotées à Paris.', type: 'points' },
  { symbole: '^STOXX50E', nom: 'Euro Stoxx 50', texte: 'Les 50 plus grandes entreprises de la zone euro.', type: 'points' },
  { symbole: '^GSPC', nom: 'S&P 500', texte: '500 grandes entreprises américaines.', type: 'points' },
  { symbole: '^IXIC', nom: 'Nasdaq', texte: 'Les entreprises américaines du Nasdaq, surtout la technologie.', type: 'points' },
  {
    symbole: '^VIX',
    nom: 'Indice de la peur',
    texte: 'Sous 15, le marché est calme. Au-dessus de 30, il est très inquiet.',
    type: 'points',
    inverse: true,
  },
  { symbole: 'GC=F', nom: 'Or', texte: 'Une once, en dollars. Il monte souvent quand les gens s’inquiètent.', type: 'usd' },
  {
    symbole: 'BZ=F',
    nom: 'Pétrole',
    texte: 'Le baril de Brent, en dollars. Cher, il pèse sur l’essence et sur les prix.',
    type: 'usd',
  },
  { symbole: 'EURUSD=X', nom: 'Euro en dollars', texte: 'Combien de dollars vaut un euro.', type: 'taux' },
  {
    symbole: '^TNX',
    nom: 'Taux américain à 10 ans',
    texte: 'Ce que paient les États-Unis pour emprunter. Quand il monte, les actions souffrent souvent.',
    type: 'pct',
  },
  { symbole: 'BTC-EUR', nom: 'Bitcoin', texte: 'En euros. Il bouge beaucoup plus que les actions.', type: 'eur' },
];
export const REFERENCE = 'EUNL.DE';
export const FRAIS = 2; // un euro à l'achat, un à la vente, comme chez Trade Republic

/** Un placement fictif, aujourd'hui ou à sa clôture. reference : le même argent, le même jour, dans le fonds monde. */
export function bilanFictif(x, date) {
  const prix = x.clos?.prix ?? x.cours ?? x.prix;
  const ref = x.clos?.ref ?? x.refCours ?? x.refPrix;
  const valeur = arrondi((x.montant * prix) / x.prix);
  const gain = arrondi(valeur - x.montant - FRAIS);
  const reference = x.refPrix && ref ? arrondi((x.montant * ref) / x.refPrix - x.montant - FRAIS) : null;
  const reste = ecartJours(date, x.echeance);
  const part = x.cible > x.montant ? (valeur - x.montant) / (x.cible - x.montant) : 0;
  return {
    valeur,
    gain,
    reference,
    reste,
    part,
    etat: !x.clos ? 'ouvert' : valeur >= x.cible ? 'reussi' : gain > 0 ? 'gagne' : 'perdu',
  };
}
/** Le vrai résultat de la méthode, une fois plusieurs paris terminés. */
export function score(L, date, par) {
  const F = L.filter((x) => x.clos && (!par || x.par === par)).map((x) => bilanFictif(x, date));
  if (!F.length) return null;
  return {
    nb: F.length,
    reussis: F.filter((b) => b.etat === 'reussi').length,
    gagnants: F.filter((b) => b.gain > 0).length,
    gain: somme(F, (b) => b.gain),
    reference: F.some((b) => b.reference === null) ? null : somme(F, (b) => b.reference),
  };
}
/** Sur l'historique du titre, la part des périodes de même durée qui ont atteint l'objectif. Un passé, pas une promesse. points : [[jour, cours]] triés. */
export function chances(points, jours, objectif) {
  const R = [];
  let j = 0;
  for (let i = 0; i < points.length; i++) {
    while (j < points.length && points[j][0] - points[i][0] < jours) j++;
    if (j >= points.length) break;
    R.push(points[j][1] / points[i][1] - 1);
  }
  if (R.length < 60) return null;
  const T = [...R].sort((a, b) => a - b);
  const q = (p) => T[Math.min(T.length - 1, Math.floor(p * T.length))];
  return {
    part: R.filter((r) => r >= objectif).length / R.length,
    milieu: q(0.5),
    bas: q(0.1),
    haut: q(0.9),
    annees: Math.round((points.at(-1)[0] - points[0][0]) / 365.25),
  };
}
/** En mots : « Rare : 3 % des périodes de 47 jours depuis 5 ans ». */
export const verdictChances = (p) =>
  p < 0.02
    ? 'Presque jamais vu'
    : p < 0.1
      ? 'Rare'
      : p < 0.3
        ? 'Possible'
        : p < 0.55
          ? 'Une fois sur deux ou un peu moins'
          : 'Fréquent';
