// Le coffre : toutes les données de l'app dans un seul objet, et les commandes qui le modifient.
// Le téléphone, l'ordinateur et le serveur utilisent ce même fichier, donc ils arrivent toujours au même résultat.
import { enveloppesDe } from './enveloppes.js';
import { CATEGORIES } from './categories.js';
import { ecartJours } from './outils.js';

export const LISTES = [
  'comptes',
  'regles',
  'evenements',
  'placements',
  'banques',
  'charges',
  'reponses',
  'documents',
  'conseils',
  'taches',
  'periodes',
  'commercants',
  'revenus',
  'fictifs',
  'cagnottes',
];
export const PREFERENCES = {
  theme: 'auto',
  seuilSolde: 50,
  claudeEcrit: false,
  alertes: { budget: true, solde: true, credit: true, banque: true, questions: true, gros: true, bourse: true },
};
export const coffreVide = () => ({
  version: 2,
  profil: { moisCoussin: 3 },
  pret: null,
  comptes: [],
  operations: [],
  regles: [],
  enveloppes: {},
  budgets: {},
  revenus: [],
  fictifs: [],
  cagnottes: [],
  evenements: [],
  placements: [],
  banques: [],
  charges: [],
  reponses: [],
  documents: [],
  conseils: [],
  taches: [],
  periodes: [],
  commercants: [],
  preferences: structuredClone(PREFERENCES),
});

/** Complète un coffre ancien ou partiel avec les valeurs manquantes. */
export function completer(c) {
  const v = coffreVide();
  const p = c?.preferences || {};
  const comptes = (c?.comptes || []).filter((x) => x.type || x.nom || x.banque); // un compte sans nom ni type vient d'un fichier mal lu : il ne désigne rien
  return {
    ...v,
    ...c,
    comptes,
    version: 2,
    profil: { ...v.profil, ...c?.profil },
    preferences: { ...v.preferences, ...p, alertes: { ...v.preferences.alertes, ...p.alertes } },
  };
}

const CHAMPS_CALCULES = ['categorie', 'paire', 'suivi'];
const nettoyer = (o) => {
  const r = { ...o };
  for (const k of CHAMPS_CALCULES) delete r[k];
  return r;
};

/** Une opération sans date réelle ou sans montant fausserait tous les totaux : elle n'entre pas. */
export const valide = (o) =>
  !!o &&
  typeof o.id === 'string' &&
  o.id.length > 0 &&
  o.id.length <= 160 &&
  typeof o.compte === 'string' &&
  Number.isFinite(o.montant) &&
  Math.abs(o.montant) < 1e8 &&
  /^(19|20)\d\d-\d\d-\d\d$/.test(o.date || '') &&
  !Number.isNaN(Date.parse(o.date)) &&
  new Date(o.date).toISOString().startsWith(o.date);
const borner = (o) => ({
  ...o,
  libelle: String(o.libelle || 'Opération sans libellé').slice(0, 300),
  ...(o.brut ? { brut: String(o.brut).slice(0, 600) } : {}),
});
const garder = (avant, apres) =>
  valide(apres) && (!apres.choix || CATEGORIES.some((c) => c.id === apres.choix)) ? borner(apres) : avant;

/**
 * Compare des opérations reçues à celles déjà connues.
 * Une même dépense peut arriver par un fichier puis par la banque, avec un libellé différent :
 * même compte, même montant, trois jours d'écart au plus, source différente = même opération.
 * Entre deux fichiers (un PDF puis un CSV, par exemple), ou si elle a déjà été reconnue une fois, il faut le même jour exactement.
 */
export function rapprocher(nouvelles, connues) {
  const ids = new Set();
  for (const o of connues) {
    ids.add(o.id);
    for (const a of o.alias || []) ids.add(a);
  }
  const inconnues = nouvelles.filter((o) => !ids.has(o.id));
  const paires = [];
  for (const n of inconnues)
    for (const c of connues) {
      if (c.compte !== n.compte || c.montant !== n.montant) continue;
      const meme = (c.source || 'fichier') === (n.source || 'fichier');
      if (meme && n.source === 'banque') continue; // la banque a ses propres règles, voir remplacees
      const ecart = Math.abs(ecartJours(c.date, n.date));
      if (ecart <= (meme || c.alias?.length ? 0 : 3)) paires.push({ n, c, ecart });
    }
  const pris = new Set();
  const alias = {};
  for (const { n, c } of paires.sort((a, b) => a.ecart - b.ecart))
    if (!pris.has(n.id) && !pris.has(c.id)) {
      pris.add(n.id);
      pris.add(c.id);
      alias[c.id] = n.id;
    }
  return {
    ajoutees: inconnues.filter((n) => !pris.has(n.id)),
    alias,
    doublons: nouvelles.length - inconnues.length + Object.keys(alias).length,
  };
}

/** La même opération, vue ailleurs avec un vrai nom : on garde l'opération connue et on lui donne ce nom. */
const preciser = (o, n) =>
  /^(Opération sans libellé|TRADE REPUBLIC\b.*)$/i.test(o.libelle || '') &&
  n?.libelle &&
  !/^Opération sans libellé$/i.test(n.libelle)
    ? { libelle: n.libelle, brut: n.brut || o.brut, ...(n.indice ? { indice: n.indice } : {}) }
    : {};
/**
 * La banque renvoie parfois une opération sous un autre nom ou à quelques centimes près une fois qu'elle est validée.
 * Renvoie les commandes qui remplacent l'ancienne au lieu de la compter deux fois. Sans remplaçante évidente, rien ne bouge.
 */
export function remplacees(connues, lignes, compte, depuis) {
  if (!depuis) return [];
  const ids = new Set(lignes.map((l) => l.id));
  const deja = new Set(connues.flatMap((o) => [o.id, ...(o.alias || [])]));
  const neuves = lignes.filter((l) => !deja.has(l.id));
  const K = [];
  for (const o of connues) {
    if (o.compte !== compte || o.source !== 'banque' || o.alias?.length || ids.has(o.id) || ecartJours(depuis, o.date) < 2)
      continue;
    const loin = (n) => Math.abs(n.montant - o.montant) * 20 + Math.abs(ecartJours(n.date, o.date));
    const [n] = neuves
      .filter(
        (x) =>
          Math.sign(x.montant) === Math.sign(o.montant) &&
          Math.abs(ecartJours(x.date, o.date)) <= 10 &&
          Math.abs(x.montant - o.montant) <= Math.max(0.6, Math.abs(o.montant) * 0.04),
      )
      .sort((a, b) => loin(a) - loin(b));
    if (!n) continue;
    neuves.splice(neuves.indexOf(n), 1);
    for (const c of ['choix', 'choixPar', 'note']) if (o[c]) n[c] = o[c];
    K.push({ t: 'retirerOp', id: o.id });
  }
  return K;
}

export { creerRegle } from './regles.js';

const CHEMINS = { profil: 1, pret: 1, preferences: 1 };
/** Applique des commandes et renvoie un nouveau coffre. L'ancien n'est jamais modifié. */
export function appliquer(coffre, commandes) {
  let c = {
    ...coffre,
    charges: coffre.charges || [],
    reponses: coffre.reponses || [],
    documents: coffre.documents || [],
    conseils: coffre.conseils || [],
    taches: coffre.taches || [],
    periodes: coffre.periodes || [],
    commercants: coffre.commercants || [],
    revenus: coffre.revenus || [],
    budgets: coffre.budgets || {},
    fictifs: coffre.fictifs || [],
    cagnottes: coffre.cagnottes || [],
  };
  for (const k of commandes) {
    switch (k.t) {
      case 'fusionner': {
        if (!CHEMINS[k.cle]) throw new Error('commande');
        c[k.cle] = k.valeur === null ? (k.cle === 'pret' ? null : coffreVide()[k.cle]) : { ...c[k.cle], ...k.valeur };
        break;
      }
      case 'poser': {
        if (!LISTES.includes(k.liste) || !k.valeur?.id) throw new Error('commande');
        if (k.liste === 'regles') {
          const n = k.valeur;
          c.regles = [
            n,
            ...c.regles.filter(
              (r) =>
                r.id !== n.id &&
                !(r.cle === n.cle && (!r.sens || !n.sens || r.sens === n.sens) && (r.prix || null) === (n.prix || null)),
            ),
          ];
          break;
        } // la plus récente gagne ; une règle sur un prix et une règle sur le nom vivent ensemble
        if (k.liste === 'comptes' && k.valeur.id.startsWith('@')) break; // un raccourci comme « @bnp » n'est pas un compte
        const existe = c[k.liste].some((x) => x.id === k.valeur.id);
        c[k.liste] = existe
          ? c[k.liste].map((x) => (x.id === k.valeur.id ? { ...x, ...k.valeur } : x))
          : [...c[k.liste], k.valeur];
        break;
      }
      case 'retirer': {
        if (!LISTES.includes(k.liste)) throw new Error('commande');
        c[k.liste] = c[k.liste].filter((x) => x.id !== k.id);
        if (k.liste === 'comptes') {
          c.operations = c.operations.filter((o) => o.compte !== k.id);
          c.banques = c.banques.map((b) => ({ ...b, comptes: (b.comptes || []).filter((x) => x.compte !== k.id) }));
        }
        break;
      }
      case 'enveloppes': {
        // avec un mois, le budget vaut pour ce mois et les suivants ; les mois d'avant gardent le leur
        const e = {};
        for (const [cat, m] of Object.entries({
          ...(k.remplacer ? {} : k.mois ? enveloppesDe(c, k.mois) : c.enveloppes),
          ...k.valeur,
        }))
          if (Number(m) > 0) e[cat] = Number(m);
        if (k.mois) c.budgets = { ...c.budgets, [k.mois]: e };
        else c.enveloppes = e;
        break;
      }
      case 'budgets':
        c.budgets = { ...(k.valeur || {}) };
        break;
      case 'ajouterOps': {
        const r = rapprocher((k.lignes || []).filter(valide).map(borner), c.operations);
        c.operations = [
          ...c.operations.map((o) =>
            r.alias[o.id]
              ? {
                  ...o,
                  ...preciser(
                    o,
                    k.lignes.find((n) => n.id === r.alias[o.id]),
                  ),
                  alias: [...(o.alias || []), r.alias[o.id]],
                }
              : o,
          ),
          ...r.ajoutees.map(nettoyer),
        ];
        break;
      }
      case 'modifierOp':
        c.operations = c.operations.map((o) =>
          o.id === k.id ? garder(o, nettoyer({ ...o, ...k.changement, id: o.id, compte: o.compte })) : o,
        );
        break;
      case 'retirerOp':
        c.operations = c.operations.filter((o) => o.id !== k.id);
        break;
      case 'restaurer':
        c = completer(k.etat);
        break;
      default:
        throw new Error('commande');
    }
  }
  return c;
}

/** Relit une sauvegarde, y compris celle de la première version de Marge. */
export function lireSauvegarde(texte) {
  const d = JSON.parse(texte);
  if (d?.application !== 'palier') throw new Error('format');
  if (d.version === 2 && d.etat) return completer(d.etat);
  if (!d.docs) throw new Error('format');
  const c = coffreVide();
  const liste = (n) =>
    Object.entries(d.docs)
      .filter(([k]) => k.startsWith(`${n}/`))
      .map(([k, v]) => ({ id: k.split('/')[1], ...v }));
  c.profil = { ...c.profil, ...d.docs['reglages/profil'] };
  c.pret = d.docs['reglages/pret'] || null;
  const budget = d.docs['reglages/budget'];
  c.enveloppes = budget?.enveloppes || {};
  for (const n of ['comptes', 'placements', 'evenements']) c[n] = liste(n);
  c.comptes = c.comptes.map(({ banque, ...x }) => x); // l'ancienne étiquette ne désigne aucune banque reliée ici
  c.regles = (d.docs['reglages/regles']?.liste || []).map((r) => ({ id: r.cle + (r.sens || ''), ...r }));
  c.operations = liste('operations').flatMap((p) => (p.lignes || []).map((o) => ({ ...o, compte: p.compte })));
  return c;
}
export const ecrireSauvegarde = (etat, date) => JSON.stringify({ application: 'palier', version: 2, date, etat }, null, 1);
