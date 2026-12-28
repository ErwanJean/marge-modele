// Les périodes de ta vie : un stage, un échange, un voyage. Elles donnent leur contexte aux dépenses.
import { categorie, estDepense } from './categories.js';
import { revenusDe } from './calculs.js';
import { arrondi, ecartJours, somme } from './outils.js';

export const TYPES_PERIODE = { voyage: 'Voyage', etudes: 'Études', travail: 'Travail', autre: 'Autre' };
const dedans = (p, d) => d >= p.debut && (!p.fin || d <= p.fin);
export const periodesDe = (etat, date) =>
  (etat.periodes || []).filter((p) => dedans(p, date)).sort((a, b) => (a.debut < b.debut ? 1 : -1));
/** Bilan d'une période : dépensé, par jour, reçu, catégories, pays. Le crédit et les virements entre tes comptes ne comptent pas. */
export function bilanPeriode(p, ops, date) {
  const L = ops.filter((o) => dedans(p, o.date));
  const D = L.filter(
    (o) => estDepense(o.categorie) && o.categorie !== 'credit' && !(o.categorie === 'a-classer' && o.montant > 0),
  );
  const R = L.filter((o) => categorie(o.categorie).groupe === 'revenu');
  const fin = p.fin && p.fin < date ? p.fin : date;
  const jours = Math.max(1, ecartJours(p.debut, fin) + 1);
  const parCat = {};
  for (const o of D) parCat[o.categorie] = (parCat[o.categorie] || 0) - o.montant;
  const depense = arrondi(-somme(D, (o) => o.montant));
  return {
    depense,
    recu: somme(R, (o) => o.montant),
    cote: arrondi(
      -somme(
        L.filter((o) => categorie(o.categorie).groupe === 'avenir'),
        (o) => o.montant,
      ),
    ),
    jours,
    parJour: arrondi(depense / jours),
    nb: L.length,
    enCours: !p.fin || p.fin >= date,
    aVenir: p.debut > date,
    categories: Object.entries(parCat)
      .map(([id, m]) => ({ id, nom: categorie(id).nom, montant: arrondi(m) }))
      .filter((x) => x.montant > 0.5)
      .sort((a, b) => b.montant - a.montant),
  };
}
/** Les contrats à venir ou en cours qui n'ont pas encore leur période : { id, nom, type, debut, fin }. */
export function contratsSansPeriode(etat, date) {
  const P = (etat.periodes || []).filter((p) => p.type === 'travail');
  return revenusDe(etat)
    .filter((r) => r.debutContrat && r.actif !== false && (!r.finContrat || r.finContrat >= date))
    .filter((r) => !P.some((p) => p.nom === r.nom || Math.abs(ecartJours(p.debut, r.debutContrat)) <= 10))
    .map((r) => ({
      id: `contrat-${r.id}`,
      nom: r.nom,
      type: 'travail',
      debut: r.debutContrat,
      fin: r.finContrat || null,
      note: '',
    }));
}
/** Séjours à l'étranger repérés dans les paiements : même pays, sans trou de plus de 12 jours. */
export function sejours(etat, ops) {
  const parPays = {};
  for (const o of ops)
    if (o.etranger && o.pays && o.montant < 0 && !['abonnements', 'telecom'].includes(o.categorie))
      (parPays[o.pays] ||= []).push(o.date);
  const S = [];
  for (const [pays, D] of Object.entries(parPays)) {
    const T = [...D].sort();
    let deb = T[0];
    let der = T[0];
    let n = 0;
    const finir = () => {
      if (n >= 4 && ecartJours(deb, der) >= 1)
        S.push({
          id: `sejour-${pays}-${deb}`
            .toLowerCase()
            .normalize('NFD')
            .replace(/[^a-z0-9]+/g, '-'),
          nom: pays,
          type: 'voyage',
          debut: deb,
          fin: der,
          nb: n,
        });
    };
    for (const d of T) {
      if (ecartJours(der, d) > 12) {
        finir();
        deb = d;
        n = 0;
      }
      der = d;
      n++;
    }
    finir();
  }
  return S.filter(
    (s) =>
      !(etat.periodes || []).some(
        (p) =>
          p.id === s.id || (Math.abs(ecartJours(p.debut, s.debut)) <= 10 && (!p.fin || Math.abs(ecartJours(p.fin, s.fin)) <= 20)),
      ) && !(etat.reponses || []).some((r) => r.id === s.id),
  ).sort((a, b) => (a.debut < b.debut ? 1 : -1));
}
