// Proposer un budget et expliquer un mois. Chaque montant dit d'où il vient.
import { bilanMois, creditDuMois, habitudes, miseDuMois, objectifMarche, revenusDe, revenuTotal } from './calculs.js';
import { categorie, cleCommercant } from './categories.js';
import { partsDuMois } from './charges.js';
import { budgetDuMois, momentsCles, soldeCourant } from './horizon.js';
import { nomDeMarque } from './logos.js';
import { ajouterMois, dateLisible, eur, moisDe, nomMois, somme } from './outils.js';
import { coutTrajet, joursTravailles } from './trajet.js';

const REPARTITION = {
  courses: 0.3,
  transport: 0.05,
  voiture: 0.07,
  telecom: 0.03,
  sante: 0.05,
  restos: 0.14,
  sorties: 0.1,
  shopping: 0.12,
  abonnements: 0.04,
  cadeaux: 0.05,
  retrait: 0.05,
};
/** Ces dépenses n'arrivent pas tous les mois : elles se prévoient à part, avec une date. */
export const OCCASIONNELLES = new Set(['voyages', 'etudes', 'impots', 'cadeaux', 'envoye']);
const cinq = (n) => Math.max(5, Math.floor(n / 5) * 5);
const PETIT = 15;
/** « Zara 3204 Lille » se dit « Zara ». */
const nomCourt = (o) => (o.adresse || o.domaine ? o.libelle : nomDeMarque(o.libelle) || o.libelle);
/** Les noms où part l'argent d'une catégorie, du plus gros au plus petit. */
export function principaux(ops, mois, cat, n = 3) {
  const G = {};
  for (const o of ops)
    if (o.categorie === cat && o.montant < 0 && mois.includes(moisDe(o.date))) {
      const g = (G[nomDeMarque(o.libelle) || cleCommercant(o.libelle) || o.libelle] ||= {
        nom: nomCourt(o),
        connu: !!o.connu,
        total: 0,
      });
      g.total -= o.montant;
    }
  return Object.values(G)
    .sort((a, b) => b.total - a.total)
    .slice(0, n);
}
/** Seulement des noms que l'on reconnaît : « Sp Apm » n'apprend rien à personne. */
const connus = (L, n = 2) => L.filter((x) => x.connu).slice(0, n);
const liste = (L) => (L.length > 1 ? `${L.slice(0, -1).join(', ')} et ${L.at(-1)}` : L[0] || '');

/**
 * mois : le mois à préparer. Sans lui, la proposition porte sur un mois de paie complet.
 * Un mois sans paie n'a pas de revenu à partager : la proposition part alors de l'argent présent sur les comptes.
 * 1. Le revenu de ce mois. 2. Moins le crédit et ce que tu mets de côté. 3. Moins ce qui est fixe. 4. Le reste se partage selon tes habitudes, réduites s'il le faut.
 */
export function proposerBudget(etat, ops, date, { mois = null } = {}) {
  const courant = moisDe(date);
  const cible = mois || courant;
  const signes = revenusDe(etat).filter((r) => r.sur !== false);
  const plein = Math.max(0, ...signes.filter((r) => !r.finRevenu || r.finRevenu >= courant).map((r) => Number(r.revenu)));
  const duMois = mois ? revenuTotal(etat, cible) : plein;
  const sansRevenu = !!mois && !duMois && plein > 0;
  const present = cible === courant ? Math.max(0, soldeCourant(etat, ops) || 0) : 0;
  const revenu = sansRevenu ? 0 : duMois || plein || bilanMois(ops, courant).revenus;
  const credit = creditDuMois(etat, ops, cible, date);
  const mise = sansRevenu ? 0 : mois && duMois ? miseDuMois(etat, cible) : Number(etat.profil?.miseDeCote) || 0;
  const libre = Math.max(0, revenu + (sansRevenu ? present : 0) - credit - mise);
  const fixes = {};
  const noms = {};
  const annuels = {};
  for (const c of partsDuMois(etat, cible)) {
    if (c.categorie === 'credit') continue;
    fixes[c.categorie] = (fixes[c.categorie] || 0) + c.part;
    (noms[c.categorie] ||= []).push(c.nom);
    if (c.etalee) annuels[c.categorie] = (annuels[c.categorie] || 0) + c.part;
  }
  const H = habitudes(etat, ops, courant);
  const { moyennes } = H;
  delete moyennes.credit;
  const base = H.mois;
  const enveloppes = {};
  const pourquoi = {};
  const aPart = [];
  const jours = joursTravailles(signes, cible);
  const trajet = coutTrajet(etat.profil?.trajet, jours);
  const midi = Number(etat.profil?.midi) > 0 && jours ? jours * Number(etat.profil.midi) : 0;
  for (const [c, m] of Object.entries(fixes)) {
    enveloppes[c] = Math.ceil(m);
    pourquoi[c] =
      `${liste(noms[c].length > 4 ? [...noms[c].slice(0, 3), `${noms[c].length - 3} autres`] : noms[c])}.${annuels[c] ? ` Dont ${eur(annuels[c])} par mois pour ceux payés à l’année.` : ''}`;
  }
  const navigo = trajet?.mode === 'navigo';
  const auto = navigo ? trajet.extra : trajet?.choisi || 0;
  if (navigo) {
    enveloppes.transport = Math.ceil((fixes.transport || 0) + trajet.navigo);
    pourquoi.transport = `Navigo, après les ${trajet.part} % payés par ton employeur.`;
  }
  if (auto) {
    enveloppes.voiture = Math.ceil((fixes.voiture || 0) + auto);
    pourquoi.voiture = navigo
      ? `${trajet.enPlus} ${trajet.enPlus > 1 ? 'allers-retours' : 'aller-retour'} de ${trajet.km} km.`
      : `${trajet.trajets} allers-retours de ${trajet.km} km, ${String(trajet.conso).replace('.', ',')} L aux 100, ${eur(trajet.prix, 2)} le litre.`;
  }
  if (midi) {
    enveloppes.restos = Math.ceil(midi);
    pourquoi.restos = `${jours} repas du midi à ${eur(etat.profil.midi, 2)}`;
  }
  const infos = {
    revenu,
    credit,
    mise,
    libre,
    jours,
    trajet,
    base,
    source6: H.source,
    nomBase: H.nom || '',
    lisse: H.lisse,
    plein: !mois || !duMois,
    sansRevenu,
    present,
  };
  const pris = () => somme(Object.values(enveloppes));
  if (somme(Object.values(moyennes)) > 0) {
    const V = [];
    let petits = 0;
    for (const [c, v] of Object.entries(moyennes)) {
      if (['a-classer', 'inconnue', 'carte-pass'].includes(c) || v < 5) continue;
      if (OCCASIONNELLES.has(c)) {
        aPart.push({ id: c, montant: v });
        continue;
      }
      if ((enveloppes[c] && c !== 'restos') || (trajet?.choisi && ['voiture', 'transport'].includes(c))) continue; // le trajet choisi remplace les anciens déplacements
      if (v < PETIT) {
        petits += v;
        continue;
      }
      V.push([c, v]);
    }
    const essentiel = somme(
      V.filter(([c]) => categorie(c).groupe === 'essentiel'),
      ([, v]) => v,
    );
    const envies = somme(V, ([, v]) => v) - essentiel;
    const coef = envies > 0 ? Math.min(1, Math.max(0.3, (libre - pris() - essentiel - petits) / envies)) : 1;
    for (const [c, v] of V) {
      const e = categorie(c).groupe === 'essentiel';
      const m = cinq(e ? v + 4 : v * coef);
      const N = connus(principaux(ops, base, c, 12)).map((x) => x.nom);
      const d = `D’habitude ${eur(v)} par mois${N.length ? `, surtout ${liste(N)}` : ''}.${!e && coef < 0.98 ? ` Réduit de ${Math.round((1 - coef) * 100)} % pour tenir.` : ''}`;
      pourquoi[c] = enveloppes[c] ? `${pourquoi[c]}, plus tes sorties : ${d}` : d;
      enveloppes[c] = (enveloppes[c] || 0) + m;
    }
    if (midi && pourquoi.restos.endsWith('€')) pourquoi.restos += '.';
    return { enveloppes, pourquoi, aPart, petits, source: 'relevés', coef, ...infos };
  }
  const variables = Object.entries(REPARTITION).filter(([c]) => !enveloppes[c]);
  const parts = somme(variables, ([, p]) => p);
  const aRepartir = Math.max(0, libre - pris());
  for (const [c, p] of variables) {
    enveloppes[c] = cinq((aRepartir * p) / parts);
    pourquoi[c] = 'Répartition de départ, à ajuster à ta vie.';
  }
  return { enveloppes, pourquoi, aPart, petits: 0, source: 'modèle', coef: 1, ...infos };
}

/** Le point du mois, sans Claude : le crédit d'abord, puis ce qui dépasse, ce qui peut baisser et ce qui arrive. */
export function pointDuMois(etat, ops, date, mois = moisDe(date)) {
  const L = [];
  const courant = moisDe(date);
  const b = budgetDuMois(etat, ops, mois);
  const o = objectifMarche(etat, ops, date);
  const futur = mois > courant;
  if (o && !o.marchePassee && o.manque > 0) {
    const m =
      mois === courant
        ? o.ceMois
        : miseDuMois({ ...etat, periodes: [], profil: { ...etat.profil, miseDeCote: o.parMois } }, mois);
    L.push({
      genre: 'credit',
      titre: m >= 1 ? `Le crédit d’abord : ${eur(m)} à mettre de côté` : 'Le crédit d’abord',
      texte: `Il passe à ${eur(o.mensualiteApres)} par mois en ${nomMois(moisDe(o.marche.date))}. Il te manque ${eur(o.manque)} pour avoir ${o.moisCoussin} mensualités d’avance.`,
    });
  }
  if (!futur)
    for (const l of b.lignes
      .filter((x) => x.reste < -0.5)
      .sort((x, y) => x.reste - y.reste)
      .slice(0, 3)) {
      const P = connus(principaux(ops, [mois], l.id, 8));
      L.push({
        genre: 'depasse',
        id: l.id,
        titre: `${l.nom} : ${eur(-l.reste)} de trop`,
        texte: `${eur(l.depense)} pour ${eur(l.prevu)} prévus.${P.length ? ` Surtout ${liste(P.map((p) => `${p.nom} (${eur(p.total)})`))}.` : ''}`,
      });
    }
  const envies = b.lignes
    .filter((x) => categorie(x.id).groupe === 'envie' && !['abonnements', 'retrait'].includes(x.id) && (futur || x.reste >= -0.5))
    .sort((x, y) => (futur ? y.prevu - x.prevu : y.depense - x.depense));
  const [g] = envies;
  const base = g && (futur ? g.prevu : g.depense);
  if (g && base >= 40)
    L.push({
      genre: 'reduire',
      id: g.id,
      titre: `${g.nom} : ta plus grosse envie`,
      texte: `${eur(base)} ${futur ? 'prévus' : 'dépensés'}. Un quart de moins, c’est ${eur(base / 4)} de plus pour ton crédit.`,
    });
  const M = momentsCles(etat, ops, date)
    .filter((x) => x.montant < 0 && moisDe(x.date) >= mois && moisDe(x.date) <= ajouterMois(mois, 1))
    .slice(0, 2);
  for (const x of M)
    L.push({
      genre: 'attention',
      titre: `${x.nom} arrive le ${dateLisible(x.date)}`,
      texte: `${eur(-x.montant, 2)}${x.genre === 'credit' ? ' par mois à partir de là' : ' d’un coup'}. Garde-les de côté.`,
    });
  if (!L.some((x) => x.genre === 'depasse') && !futur && b.prevu && b.depense > 0)
    L.push({ genre: 'bien', titre: 'Aucun budget dépassé', texte: `${eur(b.depense)} dépensés sur ${eur(b.prevu)}.` });
  return L;
}
