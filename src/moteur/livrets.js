// Ce que rapportent les livrets. Les intérêts tombent une fois par an, le 31 décembre.
import { normaliser, somme } from './outils.js';

/** Plafonds et taux légaux, vérifiés le 28/12/2026. Le taux d'un Livret Jeune est libre au-dessus de ce minimum : la personne indique le sien. */
const CONNUS = [
  [/JEUNE/, { taux: 1.7, plafond: 1600, minimum: true }],
  [/\bLDDS?\b|DURABLE/, { taux: 1.7, plafond: 12000 }],
  [/\bLEP\b|POPULAIRE/, { taux: 2.5, plafond: 10000 }],
  [/LIVRET A\b/, { taux: 1.7, plafond: 22950 }],
];
const NUL = { taux: 0, plafond: Infinity };
/** Le taux annuel et le plafond d'un livret : ce que la personne a écrit d'abord, sinon ce que dit la loi pour ce nom, sinon rien. */
export function livretDe(c) {
  const [, l] = CONNUS.find(([x]) => x.test(normaliser(c.nom))) || [null, NUL];
  const ecrit = c.taux !== null && c.taux !== undefined && c.taux !== '';
  return { ...l, taux: ecrit ? Number(c.taux) || 0 : l.taux, ecrit };
}
/** Les livrets du plus rentable au moins rentable. Sans livret, l'argent mis de côté est supposé aller sur un Livret A. */
export function livretsDe(etat) {
  const L = etat.comptes.filter((c) => c.type === 'epargne').map((c) => ({ nom: c.nom, id: c.id, ...livretDe(c) }));
  return (L.length ? L : [{ nom: 'Livret A', id: null, ...CONNUS[3][1] }]).sort((a, b) => b.taux - a.taux);
}
/** Intérêts d'un mois pour une somme mise de côté, rangée d'abord là où elle rapporte le plus. */
export function interetsDuMois(livrets, montant) {
  let reste = Math.max(0, montant);
  return somme(livrets, (l) => {
    const ici = Math.min(reste, l.plafond);
    reste -= ici;
    return (ici * l.taux) / 1200;
  });
}
