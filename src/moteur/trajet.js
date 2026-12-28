// Ce que coûte le trajet vers le travail, en voiture ou en Navigo, selon les jours vraiment travaillés dans le mois.
import { arrondi, jourDe, joursOuvres, moisDe } from './outils.js';

/** Prix publics du moment, à corriger dans l'app s'ils changent. Gazole : moyenne nationale du 24/12/2026. Navigo toutes zones : tarif 2027. */
export const REPERES = { prix: 1.94, navigo: 93.4, part: 50, conso: 5.5, jours: 5 };
/** Jours de travail d'un mois, d'après les dates des contrats signés. */
export function joursTravailles(revenus, mois) {
  const debut = jourDe(mois, 1);
  const fin = jourDe(mois, 31);
  let max = 0;
  for (const r of revenus) {
    if (r.sur === false || ['aide', 'autre'].includes(r.typeRevenu)) continue;
    const du = r.debutContrat > debut ? r.debutContrat : debut;
    const au = r.finContrat && r.finContrat < fin ? r.finContrat : fin;
    if (du <= au && !(r.finRevenu && r.finRevenu < moisDe(debut) && !r.finContrat)) max = Math.max(max, joursOuvres(du, au));
  }
  return max;
}
export function coutTrajet(t, jours) {
  if (!t || !t.mode || t.mode === 'aucun' || !jours) return null;
  const x = { ...REPERES, ...Object.fromEntries(Object.entries(t).filter(([, v]) => v !== null && v !== '' && v !== undefined)) };
  const trajets = Math.round((jours * Math.min(7, x.jours)) / 5);
  const voiture = Number(x.km) > 0 ? arrondi((trajets * x.km * x.conso * x.prix) / 100) : null;
  const navigo = arrondi(x.navigo * (1 - x.part / 100));
  const unAllerRetour = Number(x.km) > 0 ? arrondi((x.km * x.conso * x.prix) / 100) : 0;
  const extra = t.mode === 'navigo' ? arrondi((Number(x.enPlus) || 0) * unAllerRetour) : 0;
  return {
    ...x,
    trajets,
    voiture,
    navigo,
    unAllerRetour,
    extra,
    choisi: t.mode === 'navigo' ? arrondi(navigo + extra) : (voiture ?? 0),
    ecart: voiture === null ? null : arrondi(voiture - navigo),
  };
}
