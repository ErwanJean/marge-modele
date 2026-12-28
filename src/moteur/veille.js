// La veille : repère les abonnements dans les relevés et prépare les questions à poser quand un classement est incertain.
import { categorie, cleCommercant, estDepense } from './categories.js';
import { associer } from './charges.js';
import { creerRegle } from './regles.js';
import {
  ajouterMois,
  arrondi,
  dateLisible,
  ecartJours,
  eur,
  mediane,
  moisDe,
  normaliser,
  plusJours,
  somme,
  dernier,
} from './outils.js';

const EXCLUES = new Set(['credit', 'carte-pass', 'retrait', 'impots', 'banque']);
const FIXES = new Set(['abonnements', 'telecom', 'assurance', 'logement', 'sorties']); // deux prélèvements suffisent
const QUOTIDIEN = new Set([
  'courses',
  'restos',
  'transport',
  'voiture',
  'inconnue',
  'shopping',
  'cadeaux',
  'envoye',
  'voyages',
  'sante',
]); // il faut trois fois presque le même montant
const RYTHME = {
  mois: { duree: 30, marge: 45, parAn: 12 },
  trimestre: { duree: 91, marge: 110, parAn: 4 },
  semestre: { duree: 182, marge: 205, parAn: 2 },
  an: { duree: 365, marge: 395, parAn: 1 },
};
const entre = (n, a, b) => n >= a && n <= b;
function rythmeDe(ecarts) {
  if (!ecarts.length) return null;
  if (ecarts.every((e) => entre(e, 24, 38) || entre(e, 52, 70)) && ecarts.some((e) => entre(e, 24, 38))) return 'mois'; // un mois manquant est toléré
  if (ecarts.every((e) => entre(e, 85, 97))) return 'trimestre';
  if (ecarts.every((e) => entre(e, 172, 192))) return 'semestre';
  if (ecarts.every((e) => entre(e, 350, 380))) return 'an';
  return null;
}

/** La plus longue suite régulière qui finit au dernier prélèvement : un trou dans l'historique, ou une ancienne formule, ne cache pas l'abonnement actuel. */
function suiteReguliere(L) {
  for (let i = 0; i < L.length - 1; i++) {
    const s = L.slice(i);
    const r = rythmeDe(s.slice(1).map((o, k) => ecartJours(s[k].date, o.date)));
    if (r) return Object.assign(s, { rythme: r });
  }
  return null;
}

/** Tous les prélèvements qui reviennent : même nom, prix proche, intervalle régulier. Un même commerçant peut en avoir plusieurs. */
export const abonnements = dernier((ops) => {
  const groupes = {};
  const fin = ops.reduce((m, o) => (o.date > m ? o.date : m), '');
  const sortie = [];
  for (const o of ops) {
    if (o.montant >= 0 || !estDepense(o.categorie) || EXCLUES.has(o.categorie)) continue;
    const cle = cleCommercant(o.libelle);
    if (cle) (groupes[cle] ||= []).push(o);
  }
  for (const [cle, liste] of Object.entries(groupes)) {
    const series = [];
    const L = [...liste].sort((a, b) => (a.date < b.date ? -1 : 1));
    for (const o of L) {
      const m = -o.montant;
      const tol = QUOTIDIEN.has(o.categorie) ? Math.max(0.05, m * 0.02) : Math.max(1, m * 0.15);
      const age = (x) => ecartJours(x.at(-1).date, o.date);
      const ecart = (x) => Math.abs(-x.at(-1).montant - m);
      const libres = series.filter((x) => age(x) >= 24);
      const s =
        libres.filter((x) => ecart(x) < 0.005).sort((a, b) => Math.abs(age(a) - 30) - Math.abs(age(b) - 30))[0] ||
        libres.filter((x) => ecart(x) <= tol && rythmeDe([age(x)])).sort((a, b) => ecart(a) - ecart(b))[0];
      if (s) s.push(o);
      else series.push([o]); // même prix d'abord, sinon prix proche à un intervalle plausible
    }
    const pris = new Set();
    for (const serie of series) {
      const s = suiteReguliere(serie);
      if (!s) continue;
      const dernier = s.at(-1);
      const cat = dernier.categorie;
      const rythme = s.rythme;
      if (s.length < (FIXES.has(cat) || rythme === 'an' ? 2 : 3) || (!FIXES.has(cat) && L.length > s.length * 1.5)) continue;
      const montant = arrondi(-dernier.montant);
      const avant = arrondi(-s.at(-2).montant);
      const r = RYTHME[rythme];
      let id = `abo|${cle}|${Math.round(-s[0].montant)}`;
      if (pris.has(id)) id += `|j${Number(s[0].date.slice(8))}`;
      pris.add(id); // le même commerçant peut prélever deux abonnements au même prix
      sortie.push({
        id,
        cle,
        nom: dernier.libelle,
        categorie: cat,
        montant,
        rythme,
        parAn: arrondi(montant * r.parAn),
        fois: s.length,
        premiere: s[0].date,
        derniere: dernier.date,
        jour: Number(dernier.date.slice(8)),
        total: arrondi(-somme(s, (o) => o.montant)),
        actif: ecartJours(dernier.date, fin) <= r.marge,
        prochaine: plusJours(dernier.date, r.duree),
        hausse: montant > avant * 1.02 ? { avant, apres: montant } : null,
      });
    }
  }
  return sortie.sort((a, b) => b.parAn - a.parAn);
});

const ANNUEL = new Set(['abonnements', 'assurance', 'telecom']);
/** Payés une seule fois, dans une famille où l'on paie souvent à l'année : ils pourraient revenir à la date anniversaire. */
export function renouvellements(etat, ops, date) {
  const connus = abonnements(ops);
  const L = [];
  for (const o of ops) {
    if (o.montant > -15 || !ANNUEL.has(o.categorie)) continue;
    const age = ecartJours(o.date, date);
    if (age < 0 || age > 365) continue;
    const cle = cleCommercant(o.libelle);
    const m = -o.montant;
    const memes = ops.filter((x) => x !== o && cleCommercant(x.libelle) === cle);
    const debut = (x) =>
      normaliser(x.libelle)
        .replace(/^REMBOURSEMENT /, '')
        .slice(0, 4);
    if (
      ops.some(
        (x) =>
          x.montant > 0 && Math.abs(x.montant - m) < 0.01 && Math.abs(ecartJours(x.date, o.date)) <= 40 && debut(x) === debut(o),
      ) ||
      memes.some((x) => x.montant < 0 && Math.abs(-x.montant - m) <= Math.max(1, m * 0.15)) ||
      connus.some((a) => a.cle === cle && Math.abs(a.montant - m) <= Math.max(1, m * 0.15))
    )
      continue;
    const id = `annuel|${o.id}`;
    if (reponse(etat, id) || associer(etat.charges || [], [o]).size) continue;
    const prochaine = ajouterMois(o.date, 12);
    L.push({
      id,
      cle,
      nom: o.libelle,
      montant: m,
      categorie: o.categorie,
      date: o.date,
      prochaine,
      dans: ecartJours(date, prochaine),
      rythme: 'an',
      parAn: m,
      jour: Number(o.date.slice(8)),
    });
  }
  return L.sort((a, b) => a.dans - b.dans);
}
/** garde : dépense fixe annuelle. resilier : tâche à faire avant la date. ignore : achat unique. */
export function repondreAnnuel(a, choix, date) {
  const k = [{ t: 'poser', liste: 'reponses', valeur: { id: a.id, reponse: choix, date } }];
  if (choix === 'garde')
    k.push({
      t: 'poser',
      liste: 'charges',
      valeur: {
        id: a.id,
        nom: a.nom,
        montant: a.montant,
        categorie: a.categorie,
        rythme: 'an',
        jour: a.jour,
        debut: moisDe(a.prochaine),
        fin: null,
      },
    });
  if (choix === 'resilier')
    k.push({
      t: 'poser',
      liste: 'taches',
      valeur: {
        id: a.id,
        genre: 'faire',
        titre: `Résilier ${a.nom}`,
        detail: `${eur(a.montant, 2)} par an, prélevé la dernière fois le ${dateLisible(a.date, true)}.`,
        statut: 'ouvert',
        echeance: plusJours(a.prochaine, -5),
        cree: date,
      },
    });
  return k;
}

const reponse = (etat, id) => (etat.reponses || []).find((r) => r.id === id);
const dejaFixe = (etat, L) =>
  new Map(
    [
      ...associer(
        etat.charges || [],
        L.map((a) => ({ ...a, montant: -a.montant })),
      ),
    ].map(([charge, a]) => [a.id, charge]),
  );
/** Une dépense fixe du même nom et du même prix que la personne a marquée comme finie : l'abonnement est réglé, on n'en reparle pas. Un nouveau prélèvement après la fin le fait revenir. */
const arretee = (etat, a, jour = '') =>
  (etat.charges || []).some(
    (c) =>
      c.fin &&
      c.fin <= moisDe(jour) &&
      cleCommercant(c.nom) === a.cle &&
      Math.abs(c.montant - a.montant) <= Math.max(1, a.montant * 0.25) &&
      moisDe(a.derniere) <= c.fin,
  );
/** Abonnements encore actifs, avec ce que la personne en a dit : 'nouveau', 'garde', 'resilier' ou 'ignore'. */
export const abonnementsSuivis = dernier((etat, ops) => {
  const L = abonnements(ops).filter((a) => a.actif);
  const fixes = dejaFixe(etat, L);
  return L.filter((a) => !arretee(etat, a, ops[0]?.date)).map((a) => {
    const r = reponse(etat, a.id);
    return {
      ...a,
      charge: fixes.get(a.id) || null,
      statut: r?.reponse || (fixes.has(a.id) ? 'garde' : 'nouveau'),
      depuis: r?.date || null,
    };
  });
});
/** L'abonnement ou la dépense fixe derrière une opération : { nom, rythme, montant, parAn, prochaine, fixe } ou null. */
export function abonnementDe(etat, ops, o) {
  if (o.montant >= 0 || o.categorie === 'credit') return null;
  const cle = cleCommercant(o.libelle);
  const c = (etat.charges || []).find(
    (x) => cleCommercant(x.nom) === cle && Math.abs(Number(x.montant) + o.montant) <= Math.max(1, x.montant * 0.25),
  );
  const r = c && (RYTHME[c.rythme] || RYTHME.mois);
  const suivante = (depuis, duree) => {
    let d = depuis;
    const fin = ops[0]?.date || depuis;
    for (let i = 0; i < 60 && d <= fin; i++) d = plusJours(d, duree);
    return d;
  };
  if (c)
    return {
      nom: c.nom,
      rythme: c.rythme || 'mois',
      montant: Number(c.montant),
      parAn: arrondi(c.montant * r.parAn),
      prochaine: c.fin && c.fin < moisDe(o.date) ? null : suivante(o.date, r.duree),
      fixe: true,
    };
  const a = abonnements(ops).find((x) => x.cle === cle && Math.abs(x.montant + o.montant) <= Math.max(1, x.montant * 0.15));
  return a
    ? {
        nom: a.nom,
        rythme: a.rythme,
        montant: a.montant,
        parAn: a.parAn,
        prochaine: a.actif ? suivante(a.derniere, RYTHME[a.rythme].duree) : null,
        fixe: false,
      }
    : null;
}
export const NOM_RYTHME = { mois: 'mensuel', trimestre: 'trimestriel', semestre: 'semestriel', an: 'annuel' };
/** Commandes à appliquer quand la personne répond sur un abonnement. */
export function repondreAbonnement(a, choix, date) {
  const k = [{ t: 'poser', liste: 'reponses', valeur: { id: a.id, reponse: choix, date } }];
  const inconnu = a.categorie === 'a-classer' && choix !== 'ignore';
  const cat = inconnu ? 'abonnements' : a.categorie;
  if (a.hausse && a.statut === 'nouveau')
    k.push({ t: 'poser', liste: 'reponses', valeur: { id: `hausse|${a.id}|${a.montant}`, reponse: 'vu', date } }); // le nouveau prix était déjà dans la question
  if (inconnu) k.push({ t: 'poser', liste: 'regles', valeur: creerRegle(a.cle, -1, cat) });
  if (choix === 'garde' && !a.charge)
    k.push({
      t: 'poser',
      liste: 'charges',
      valeur: {
        id: a.id,
        nom: a.nom,
        montant: a.montant,
        categorie: cat,
        rythme: a.rythme,
        jour: a.jour,
        debut: moisDe(a.derniere),
        fin: null,
      },
    });
  if (choix !== 'garde' && a.charge) k.push({ t: 'retirer', liste: 'charges', id: a.charge });
  return k;
}

// Ces enseignes vendent de tout : leur nom ne suffit pas à savoir ce qui a été acheté.
const AMBIGUES =
  /AMAZON|AMZN|PAYPAL|KLARNA|\bCARREFOUR\b(?! (CITY|MARKET|EXPRESS|CONTACT))|LECLERC|AUCHAN|\bTOTAL|GOOGLE|APPLE|LYDIA|WERO|\bACTION\b|LEBONCOIN|VINTED/;
const MAX = 10; // au-delà, plus personne ne répond
const RECENT = 45;
/** Un vrai nom se lit : au moins trois lettres de suite, et pas un code qui mélange chiffres et lettres. */
const seLit = (t) => /\p{L}{3}/u.test(t) && !/^\S*\p{L}\d\p{L}\S*\d?\S*$/u.test(t.trim());
/** Les espaces qui ne se coupent pas en fin de ligne : autour des guillemets et avant la ponctuation haute. */
const insecables = (t) => (t || '').replace(/ ([?:»])/g, '\u00a0$1').replace(/« /g, '«\u00a0');
const fixer = (q) => ({ ...q, titre: insecables(q.titre), texte: insecables(q.texte), pourquoi: insecables(q.pourquoi) });
/** D'où vient la suggestion, en une phrase. Sans suggestion : rien. */
function indiceDe(o, nb, total) {
  const nom = o.idee && categorie(o.idee).nom;
  const lot = nb > 1 ? ` ${nb} fois, ${eur(total)} en tout.` : '';
  if (o.source === 'intermediaire')
    return `${o.libelle} cache le vrai vendeur. Il est dans ton historique chez eux, ou dans tes mails.`;
  if (o.source === 'claude') return `Claude pense à « ${nom} », sans en être sûr.${lot}`;
  if (o.source === 'mot') return `Je pense à « ${nom} » à cause du mot « ${o.mot} », sans en être sûr.${lot}`;
  if (o.source === 'etranger') return `Je ne connais pas ce nom${o.pays ? ` (${o.pays})` : ''}.${lot}`;
  return (
    lot.trim() ||
    (seLit(o.libelle) ? 'Je retiendrai ta réponse pour la prochaine fois.' : `La banque a seulement écrit « ${o.libelle} ».`)
  );
}
/**
 * Ce qui reste à ranger, un paquet par nom, du plus récent au plus ancien : on se souvient mieux en remontant le temps.
 * Un intermédiaire (PayPal, Klarna) cache un vendeur différent à chaque fois : ses paiements restent séparés et ne créent pas de règle.
 */
export function aRanger(etat, ops, date, jours = 365) {
  const pistes = Object.fromEntries((etat.commercants || []).filter((c) => c.nom && !c.sur).map((c) => [c.id, c]));
  const G = new Map();
  for (const o of ops) {
    if (o.categorie !== 'a-classer' || ecartJours(o.date, date) > jours) continue;
    const cle = o.source === 'intermediaire' ? '' : cleCommercant(o.libelle);
    const k = `${o.montant < 0 ? '-' : '+'}${cle || o.id}`;
    if (!G.has(k)) G.set(k, { cle, L: [] });
    G.get(k).L.push(o);
  }
  return [...G.values()]
    .map(({ cle, L }) => {
      const [o] = L;
      const poids = arrondi(Math.abs(somme(L, (x) => x.montant)));
      const piste = pistes[cle] || null;
      const idee = o.idee || piste?.categorie || null;
      return {
        id: `classer|${cle || o.id}`,
        type: 'classer',
        op: o,
        ids: L.map((x) => x.id),
        cle,
        poids,
        piste,
        idee: idee === 'a-classer' ? null : idee,
        categorie: 'a-classer',
        titre: seLit(o.libelle)
          ? `${o.libelle}, ${eur(Math.abs(o.montant), 2)} : c’était quoi ?`
          : `${eur(Math.abs(o.montant), 2)} dans un commerce sans vrai nom : c’était quoi ?`,
        texte: piste
          ? `Peut-être ${piste.nom}${piste.adresse ? `, ${piste.adresse}` : ''}.${L.length > 1 ? ` ${L.length} fois, ${eur(poids)} en tout.` : ''}`
          : indiceDe(o, L.length, poids),
        pourquoi: piste ? `Peut-être ${piste.nom}${piste.adresse ? `, ${piste.adresse}` : ''}.` : indiceDe(o, 1), // sans le total, quand il est déjà écrit en grand
      };
    })
    .sort((a, b) => (a.op.date < b.op.date ? 1 : a.op.date > b.op.date ? -1 : b.poids - a.poids))
    .map(fixer);
}
/** Les questions du moment, de la plus utile à la moins utile. */
export const questions = dernier((etat, ops, date) => {
  const Q = [];
  const suivis = abonnementsSuivis(etat, ops);
  const dansAbo = new Set(suivis.filter((a) => a.statut !== 'ignore').map((a) => a.cle));
  const regles = new Set((etat.regles || []).map((r) => r.cle));
  const unite = { mois: 'chaque mois', trimestre: 'tous les trois mois', semestre: 'tous les six mois', an: 'chaque année' };
  for (const a of suivis) {
    if (a.statut === 'nouveau')
      Q.push({
        id: a.id,
        type: 'abonnement',
        abo: a,
        categorie: a.categorie,
        titre: `${a.nom}, ${eur(a.montant, 2)} ${unite[a.rythme]} : tu t’en sers encore ?`,
        texte: `Prélevé ${a.fois} fois, ${eur(a.total)} en tout. Sur un an, ça fait ${eur(a.parAn)}.${a.hausse ? ` Le prix est passé de ${eur(a.hausse.avant, 2)} à ${eur(a.hausse.apres, 2)}.` : ''}`,
      });
    const h = `hausse|${a.id}|${a.montant}`;
    if (a.statut === 'garde' && a.hausse && ecartJours(a.derniere, date) <= 60 && !reponse(etat, h))
      Q.unshift({
        id: h,
        type: 'hausse',
        abo: a,
        categorie: a.categorie,
        titre: `${a.nom} a augmenté : ${eur(a.hausse.apres, 2)} au lieu de ${eur(a.hausse.avant, 2)}`,
        texte: `Sur un an, c’est ${eur((a.hausse.apres - a.hausse.avant) * RYTHME[a.rythme].parAn)} de plus.`,
      });
  }
  for (const a of renouvellements(etat, ops, date).filter((x) => x.dans <= 45))
    Q.unshift({
      id: a.id,
      type: 'annuel',
      abo: a,
      categorie: a.categorie,
      titre: `${a.nom}, ${eur(a.montant, 2)} le ${dateLisible(a.date, true)} : un abonnement annuel ?`,
      texte: `Si oui, il pourrait revenir vers le ${dateLisible(a.prochaine, true)}. Résilie avant si tu n’en veux plus.`,
    });
  const enAttente = new Set(suivis.filter((a) => a.statut === 'nouveau').map((a) => a.cle)); // la réponse sur l'abonnement suffira à le ranger
  const parCle = {};
  for (const o of ops) if (o.montant < 0) (parCle[cleCommercant(o.libelle)] ||= []).push(o);
  const inconnues = aRanger(etat, ops, date).filter(
    (q) => q.op.montant < 0 && !enAttente.has(q.cle) && (q.ids.length >= 3 || q.poids >= 5),
  );
  Q.push(...inconnues);
  const doutes = [];
  for (const [cle, L] of Object.entries(parCle)) {
    if (!cle || regles.has(cle) || dansAbo.has(cle)) continue;
    const choisies = L.filter((o) => o.choix);
    const flou = AMBIGUES.test(normaliser(L[0].libelle));
    if (flou && choisies.length >= 4 && new Set(choisies.slice(0, 4).map((o) => o.choix)).size === 1) continue; // toujours la même réponse : inutile de redemander
    const med = mediane(L.map((o) => -o.montant));
    const o = L.find(
      (x) =>
        !x.choix &&
        ecartJours(x.date, date) <= RECENT &&
        x.categorie !== 'a-classer' &&
        estDepense(x.categorie) &&
        !EXCLUES.has(x.categorie) &&
        ((flou && -x.montant >= 10) ||
          (L.length >= 4 && -x.montant >= 40 && -x.montant >= med * 2.5) ||
          (L.length === 1 && -x.montant >= 50 && x.source !== 'marque')),
    );
    if (!o) continue;
    const gros = L.length >= 4 && -o.montant >= med * 2.5;
    const nom = categorie(o.categorie).nom;
    doutes.push({
      id: `verifier|${o.id}`,
      type: 'verifier',
      op: o,
      cle,
      categorie: o.categorie,
      poids: -o.montant,
      titre: `${o.libelle}, ${eur(-o.montant, 2)} : c’est bien « ${nom} » ?`,
      texte: gros
        ? `D’habitude tu y dépenses plutôt ${eur(med)}.`
        : flou
          ? 'On y achète de tout, je préfère vérifier.'
          : 'C’est la première fois que je vois ce nom.',
    });
  }
  return [...Q, ...doutes.sort((a, b) => b.poids - a.poids)].slice(0, MAX).map(fixer);
});
/** Commandes pour ranger une dépense. note : ce qu'elle était, si la personne l'écrit. toujours : retenir aussi pour ce commerçant. Renvoie { commandes, inverse }. */
export function rangement(q, ops, cat, toujours, note) {
  const B = new Map(ops.map((o) => [o.id, o]));
  const L = (q.type === 'classer' ? q.ids : [q.op.id]).filter((id) => B.has(id));
  const r = toujours && q.cle ? creerRegle(q.cle, q.op.montant, cat) : null;
  const ecrite = (o) => note !== undefined && note.trim() !== (o.note || ''); // une note inchangée n'est pas réécrite
  return {
    commandes: [
      ...L.map((id) => ({
        t: 'modifierOp',
        id,
        changement: { choix: cat, choixPar: null, doute: false, ...(ecrite(B.get(id)) ? { note: note.trim() } : {}) },
      })),
      ...(r ? [{ t: 'poser', liste: 'regles', valeur: r }] : []),
    ],
    inverse: [
      ...(r ? [{ t: 'retirer', liste: 'regles', id: r.id }] : []),
      ...L.map((id) => {
        const o = B.get(id);
        return {
          t: 'modifierOp',
          id,
          changement: {
            choix: o.choix ?? null,
            choixPar: o.choixPar ?? null,
            doute: !!o.doute,
            ...(ecrite(o) ? { note: o.note || '' } : {}),
          },
        };
      }),
    ],
  };
}
export const repondreClassement = (q, ops, cat, toujours) => rangement(q, ops, cat, toujours).commandes;
/** Un abonnement marqué « à résilier » mais prélevé de nouveau depuis. */
export const encorePreleves = (etat, ops) =>
  abonnementsSuivis(etat, ops).filter((a) => a.statut === 'resilier' && a.derniere > a.depuis);
