// L'état de l'app côté écran. Un changement s'affiche tout de suite, puis part au serveur ; s'il échoue, on revient en arrière.
import { useSyncExternalStore } from 'react';
import { preparerOperations } from './moteur/calculs.js';
import { appliquer, coffreVide, completer } from './moteur/coffre.js';
import { aujourdhui } from './moteur/outils.js';

export const APERCU = import.meta.env.MODE === 'apercu';
/** Vrai dans l'app Windows (dossier bureau), qui pose cette marque avant d'ouvrir le site. */
export const BUREAU = window.PALIER_BUREAU === true;
/** Vrai dans l'app iPhone (dossier iphone), qui fait de même. Dans Safari et sur l'écran d'accueil, c'est faux. */
export const IPHONE = window.PALIER_IPHONE === true;
let v = { phase: 'chargement', etat: coffreVide(), serveur: null, avis: null, enCours: 0, cles: false };
const abonnes = new Set();
/** Reprend les parties identiques de l'ancien état : l'app ne recalcule que ce qui a vraiment changé. */
const garder = (neuf) => {
  const a = v.etat;
  const r = { ...neuf };
  for (const k of Object.keys(r))
    if (
      a[k] &&
      typeof r[k] === 'object' &&
      r[k] !== a[k] &&
      r[k]?.length === a[k]?.length &&
      JSON.stringify(r[k]) === JSON.stringify(a[k])
    )
      r[k] = a[k];
  return r;
};
const poser = (p) => {
  v = { ...v, ...p };
  for (const f of abonnes) f();
};
let memo = {};
const UTILES = ['operations', 'comptes', 'regles', 'commercants', 'pret', 'profil']; // ce dont dépend le classement des opérations
const deriver = (x) => {
  const date = aujourdhui();
  if (!memo.etat || memo.date !== date || UTILES.some((k) => memo.etat[k] !== x.etat[k]))
    memo = { etat: x.etat, date, ops: preparerOperations(x.etat) };
  return memo;
};
export const useMagasin = () => {
  const x = useSyncExternalStore(
    (f) => (abonnes.add(f), () => abonnes.delete(f)),
    () => v,
  );
  const d = deriver(x);
  return { ...x, ops: d.ops, date: d.date };
};

const MESSAGES = {
  incorrect: 'Code ou mot de passe incorrect.',
  patiente: 'Trop d’essais. Attends un peu avant de recommencer.',
  'mot-de-passe-court': 'Choisis au moins 12 caractères.',
  'deja-installe': 'Marge est déjà installée. Connecte-toi avec ton mot de passe.',
  'code-absent': 'Le code d’installation manque sur le serveur.',
  configuration: 'Le serveur n’est pas encore configuré.',
  occupe: 'Un autre appareil enregistre en même temps. Réessaie.',
  deconnecte: 'Ta session est terminée. Reconnecte-toi.',
  'defi-perime': 'Cette demande a expiré. Recommence.',
  'cle-refusee': 'Cet appareil n’a pas pu être ajouté.',
  'aucune-cle': 'Aucun appareil enregistré pour Face ID ou Windows Hello.',
  format: 'Ces informations ne sont pas valables.',
  'trop-gros': 'Ce fichier est trop gros.',
  'demande-claude': 'Cette demande ne vient pas de Claude, ou elle a expiré. Recommence depuis Claude.',
  'banque-non-configuree': 'Ajoute d’abord tes identifiants Enable Banking.',
  'identifiant-app': 'L’identifiant d’application ressemble à cf589be3-3755-465b-a8df-a90a16a31403.',
  'cle-pem': 'Ce fichier n’est pas une clé privée .pem valable.',
  refusee: 'Enable Banking a refusé l’accès. Vérifie l’identifiant et la clé.',
  expiree: 'L’accord donné à la banque a expiré.',
  'trop-de-demandes': 'La banque limite le nombre de lectures. Réessaie dans quelques heures.',
  'compte-non-lie': 'Ce compte n’est pas encore lié à ton application Enable Banking.',
  'adresse-retour': 'L’adresse de retour n’est pas déclarée dans ton application Enable Banking.',
  'accord-refuse': 'L’accord n’a pas été donné à la banque.',
  'accord-perime': 'L’accord a expiré. Recommence.',
  'banque-inconnue': 'Cette banque n’est pas disponible.',
  banque: 'La banque ne répond pas correctement. Réessaie plus tard.',
  lente: 'La banque met trop de temps à répondre. Réessaie plus tard.',
  injoignable: 'Enable Banking est injoignable. Réessaie plus tard.',
  'hors-ligne': 'Pas de connexion internet.',
  'trop-lent': 'Marge met trop de temps à répondre. Vérifie ta connexion et réessaie.',
  interne: 'Le serveur a rencontré un problème. Réessaie.',
  cours: 'Cours indisponible pour ce titre. Réessaie plus tard ou choisis-en un autre.',
  'trop-de-fictifs': 'Trente placements fictifs sont déjà ouverts. Vends-en un d’abord.',
};
export const expliquer = (code) => MESSAGES[code] || 'Ça n’a pas marché. Réessaie.';
/** keepalive : un petit enregistrement part quand même si l'app se ferme juste après. */
const envoyer = (corps) => {
  const body = JSON.stringify(corps);
  return {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'x-palier': '1' },
    body,
    keepalive: body.length < 15e3,
  };
};
export async function appel(chemin, corps) {
  if (APERCU) throw new Error('apercu');
  let r;
  try {
    // Lire les banques peut prendre une minute. Le reste répond en quelques secondes : au-delà, le réseau s'est perdu en route.
    const signal = AbortSignal.timeout(chemin.startsWith('/banques') ? 90e3 : 45e3);
    r = await fetch(`/api${chemin}`, { ...(corps === undefined ? { cache: 'no-store' } : envoyer(corps)), signal });
  } catch (e) {
    throw new Error(e.name === 'TimeoutError' ? 'trop-lent' : 'hors-ligne', { cause: e });
  }
  const j = await r.json().catch(() => ({}));
  if (r.ok) return j;
  if (r.status === 401 && j.erreur === 'deconnecte') poser({ phase: 'connexion' });
  throw new Error(j.erreur || 'interne');
}

let minuteur;
export function avertir(texte, plus = {}) {
  clearTimeout(minuteur);
  poser({ avis: { texte, ...plus, n: Date.now() } });
  if (!plus.garder) minuteur = setTimeout(() => poser({ avis: null }), plus.annuler ? 7000 : plus.erreur ? 6000 : 3500);
}
export const fermerAvis = () => poser({ avis: null });
const echec = (e, suite = '') =>
  avertir(e.message === 'apercu' ? 'Dans l’aperçu, cette partie n’est pas reliée.' : `${expliquer(e.message)}${suite}`, {
    erreur: true,
  });

let file = Promise.resolve();
let rev = null; // le numéro de la dernière version reçue du serveur
let confirme = null; // le dernier état que le serveur a bien reçu : c'est là qu'on revient si un enregistrement échoue sans réseau
let complet = null; // l'état renvoyé quand un autre appareil a écrit entre-temps
/** Applique des commandes. inverse : commandes pour annuler. */
export function agir(commandes, message, inverse) {
  poser({ etat: appliquer(v.etat, commandes), enCours: v.enCours + 1 });
  const envoi = file.then(async () => {
    if (!APERCU) {
      let r;
      for (let i = 0; i < commandes.length; i += 400) {
        r = await appel('/coffre', { commandes: commandes.slice(i, i + 400), rev });
        rev = r.etat ? null : r.rev; // une fois en retard, on le reste jusqu'à recevoir l'état complet
        if (r.etat) complet = r.etat;
      }
      if (v.enCours === 1) {
        if (complet) {
          rev = complet.rev ?? null;
          poser({ etat: garder(completer(complet)) });
        }
        complet = null;
        confirme = v.etat;
      }
    }
  });
  file = envoi.catch(() => {});
  // Le message arrive avec le changement, sans attendre le serveur. En cas d'échec, l'erreur le remplace et l'écran revient en arrière.
  if (message)
    avertir(
      message,
      inverse
        ? {
            annuler: () => {
              fermerAvis();
              agir(inverse);
            },
          }
        : {},
    );
  return envoi
    .then(
      () => true,
      async (e) => {
        echec(e, ' Refais ton dernier changement s’il a disparu.');
        await recharger().catch(() => {
          rev = null; // le serveur renverra l'état complet au prochain enregistrement
          if (confirme && v.phase === 'pret') poser({ etat: confirme });
        });
        return false;
      },
    )
    .finally(() => poser({ enCours: Math.max(0, v.enCours - 1) }));
}
const recevoir = (r) => {
  const retard = r.etat && rev !== null && (r.etat.rev ?? 0) < rev; // une réponse partie avant notre dernier enregistrement
  if (r.etat && !retard) rev = r.etat.rev ?? null;
  poser({ ...(r.etat && !retard ? { etat: garder(completer(r.etat)) } : {}), ...(r.serveur ? { serveur: r.serveur } : {}) });
  if (r.etat && !retard) confirme = v.etat;
  return r;
};
export async function recharger() {
  if (APERCU) return null;
  const r = recevoir(await appel('/coffre'));
  poser({ phase: 'pret' });
  return r;
}
/** Demande au serveur (banques, sécurité…). Renvoie la réponse, ou null après avoir expliqué l'échec. */
export async function demander(chemin, corps = {}, message) {
  try {
    const r = recevoir(await appel(chemin, corps));
    if (message) avertir(message);
    return r;
  } catch (e) {
    echec(e);
    return null;
  }
}

/** Relit les banques en ouvrant l'app si la dernière lecture date. En silence : une banque en panne se voit déjà dans Réglages. */
const FRAICHEUR = 3 * 3600e3;
export async function actualiser(force = false) {
  const b = v.etat.banques;
  if (APERCU || v.synchro || !v.serveur?.banque || !b.length) return null;
  const vieux = (x) => !(x.essai || x.derniere) || Date.now() - Date.parse(x.essai || x.derniere) > FRAICHEUR;
  if (!force && !b.some(vieux)) return null;
  poser({ synchro: true });
  try {
    const r = recevoir(await appel('/banques/synchroniser', {}));
    return r.synchro;
  } catch (e) {
    if (force) echec(e);
    return null;
  } finally {
    poser({ synchro: false });
  }
}

/** Un onglet resté ouvert garde l'ancienne version de l'app : on le voit et on recharge, au retour sur l'app ou d'un clic. */
let versionVue = 0;
export async function verifierVersion(auRetour = false) {
  if (APERCU || Date.now() - versionVue < 5 * 60e3) return;
  versionVue = Date.now();
  let n;
  try {
    n = (await (await fetch('/version.json', { cache: 'no-store' })).json()).version;
  } catch {
    return;
  }
  if (!n || n === __VERSION__) return;
  if (auRetour && !v.enCours && !document.querySelector('dialog[open]')) location.reload();
  else avertir('Une nouvelle version de Marge est prête.', { recharger: true, garder: true });
}

export async function demarrer() {
  if (APERCU) {
    const { apercu } = await import('./apercu.js');
    poser({ phase: 'pret', ...apercu(aujourdhui()) });
    return;
  }
  try {
    const a = await appel('/acces');
    poser({ cles: a.cles });
    if (!a.installe) poser({ phase: 'installer' });
    else if (!a.connecte) poser({ phase: 'connexion' });
    else {
      await recharger();
      actualiser();
    }
  } catch (e) {
    poser(e.message === 'configuration' ? { phase: 'configurer' } : { phase: 'panne', panne: expliquer(e.message) });
  }
}
// En revenant sur l'app après une pause, on relit : l'autre appareil a pu changer quelque chose.
let vu = Date.now();
if (!APERCU)
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) vu = Date.now();
    else if (v.phase === 'pret' && !v.enCours && Date.now() - vu > 15e3)
      recharger().then(
        () => {
          actualiser();
          verifierVersion(true);
        },
        () => {},
      );
  });
// Le réseau revient : la page « Marge ne répond pas » se relance seule.
if (!APERCU) addEventListener('online', () => v.phase === 'panne' && demarrer());
if (!APERCU) setInterval(() => !document.hidden && verifierVersion(), 30 * 60e3);
