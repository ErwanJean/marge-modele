// Les choses à régler : leur ordre et leur délai, en mots.
import { dateLisible, ecartJours } from './outils.js';

export const GENRES = { faire: 'À faire', verifier: 'À vérifier', decider: 'À décider' };
const urgence = (t) => t.echeance || '9999';
export const ouvertes = (etat) =>
  (etat.taches || [])
    .filter((t) => t.statut !== 'regle')
    .sort((a, b) => (a.statut === 'attente') - (b.statut === 'attente') || (urgence(a) < urgence(b) ? -1 : 1));
export const delai = (t, date) => {
  if (!t.echeance) return GENRES[t.genre] || GENRES.faire;
  const n = ecartJours(date, t.echeance);
  return n < 0
    ? `En retard, prévu le ${dateLisible(t.echeance)}`
    : n === 0
      ? 'Aujourd’hui'
      : n <= 14
        ? `Dans ${n} jour${n > 1 ? 's' : ''}`
        : `Avant le ${dateLisible(t.echeance, t.echeance.slice(0, 4) !== date.slice(0, 4))}`;
};
