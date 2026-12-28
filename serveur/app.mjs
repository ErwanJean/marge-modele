// Le serveur de Marge. Une seule fonction, traiter(requête) -> réponse, utilisée telle quelle par Netlify et par la version locale.
import {
  generateAuthenticationOptions,
  generateRegistrationOptions,
  verifyAuthenticationResponse,
  verifyRegistrationResponse,
} from '@simplewebauthn/server';
import * as webpush from 'web-push';
import { gzipSync } from 'node:zlib';
import { preparerOperations } from '../src/moteur/calculs.js';
import { appliquer, completer, coffreVide, remplacees } from '../src/moteur/coffre.js';
import { alertes, plusJours } from '../src/moteur/horizon.js';
import {
  attenteSuivante,
  choisirSolde,
  clientBanque,
  convertir,
  enAttente,
  ErreurBanque,
  soldePrevu,
  typesDeSolde,
} from './banque.mjs';
import { suivreSolde } from '../src/moteur/sante.js';
import { pourWidget } from '../src/moteur/annonce.js';
import { aIdentifier, zones } from '../src/moteur/annuaire.js';
import { chercherSerie } from './annuaire.mjs';
import { chercherTitre, coursDe, courbeDe, DUREES, etatMarche, etudier, placerFictif, suivi, suivreFictifs } from './cours.mjs';
import { traiterMcp } from './claude.mjs';
import { DOMAINE, logoDistant } from './logo.mjs';
import { creerOAuth, ErreurOAuth } from './oauth.mjs';
import { chiffrer, dechiffrer, empreinteJeton, hacher, jeton, lireCle, memes, verifier } from './securite.mjs';

const JOUR = 86400e3;
const DUREE_SESSION = 30 * JOUR;
const COOKIE = '__Host-palier';
const TAILLE_MAX = 5e6;
const COPIES = 14;
const ENTETES = {
  'content-type': 'application/json; charset=utf-8',
  'cache-control': 'no-store',
  'x-content-type-options': 'nosniff',
  'referrer-policy': 'no-referrer',
  'cross-origin-resource-policy': 'same-origin',
};
class Refus extends Error {
  constructor(statut, code, plus) {
    super(code);
    this.statut = statut;
    this.code = code;
    this.plus = plus;
  }
}
const rep = (corps, statut = 200, plus = {}) =>
  new Response(corps === null ? null : JSON.stringify(corps), { status: statut, headers: { ...ENTETES, ...plus } });
export const dateParis = (ms) =>
  new Intl.DateTimeFormat('fr-CA', { timeZone: 'Europe/Paris', year: 'numeric', month: '2-digit', day: '2-digit' }).format(ms);

/** options : stockage, env = { CLE_CHIFFREMENT, CODE_INSTALLATION, BANQUE_URL }, maintenant, fetch, pousser (envoi des notifications). */
export function creerApp({
  stockage,
  env,
  maintenant = Date.now,
  fetch: f = globalThis.fetch,
  pousser = (abo, texte, opt) => webpush.sendNotification(abo, texte, opt),
}) {
  const fc = env.COURS_URL ? (u, o) => f(u.replace('https://query1.finance.yahoo.com', env.COURS_URL), o) : f; // une fausse bourse pour les essais
  const cle = lireCle(env.CLE_CHIFFREMENT);
  const aujourdhui = () => dateParis(maintenant());

  // --- Lecture et écriture sans jamais perdre une modification faite au même moment sur un autre appareil ---
  const lire = async (nom, defaut) => {
    const r = await stockage.lire(nom);
    return { valeur: r ? dechiffrer(r.texte, cle) : defaut(), etag: r?.etag ?? null, brut: r?.texte };
  };
  async function modifier(nom, defaut, fn) {
    for (let i = 0; i < 6; i++) {
      const a = await lire(nom, defaut);
      const apres = await fn(a.valeur);
      if (!apres || apres === a.valeur) return a.valeur;
      if (nom === 'coffre' && a.brut) {
        const k = `copies/${aujourdhui()}`;
        if (await stockage.ecrire(k, a.brut, null))
          for (const v of (await stockage.lister('copies/')).slice(0, -COPIES)) await stockage.supprimer(v);
      }
      if (await stockage.ecrire(nom, chiffrer(apres, cle), a.etag)) return apres;
    }
    throw new Refus(409, 'occupe');
  }
  const lireCoffre = async () => completer((await lire('coffre', coffreVide)).valeur);
  const modifierCoffre = (k) =>
    modifier('coffre', coffreVide, (c) => ({
      ...appliquer(completer(c), typeof k === 'function' ? k(completer(c)) : k),
      rev: (c.rev || 0) + 1, // chaque écriture avance d'un cran : on sait si un autre appareil est passé
    }));
  const vide = () => ({
    sessions: {},
    cles: [],
    defis: {},
    abonnements: [],
    essais: {},
    echecs: 0,
    bloqueJusqu: 0,
    banque: null,
    liaisons: {},
    claude: null,
    widget: null,
    acces: [],
    envoyees: {},
    journal: [],
  });
  const lireSerrure = async () => ({ ...vide(), ...(await lire('serrure', vide)).valeur });
  const modifierSerrure = (fn) =>
    modifier('serrure', vide, async (s) => {
      const m = { ...vide(), ...s };
      const r = await fn(m);
      return r === m ? null : r;
    }); // rien de changé : rien d'écrit

  // --- Connexion ---
  const cookie = (v, age) => `${COOKIE}=${v}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=${age}`;
  const nomAppareil = (ua = '') =>
    /iPhone/.test(ua)
      ? 'iPhone'
      : /iPad/.test(ua)
        ? 'iPad'
        : /Android/.test(ua)
          ? 'Android'
          : /Windows/.test(ua)
            ? 'PC Windows'
            : /Mac OS/.test(ua)
              ? 'Mac'
              : 'Appareil';
  async function ouvrirSession(req, plus) {
    const t = jeton();
    const n = maintenant();
    await modifierSerrure((s) => ({
      ...s,
      ...plus?.(s),
      sessions: {
        ...Object.fromEntries(Object.entries(s.sessions).filter(([, x]) => x.fin > n)),
        [empreinteJeton(t)]: { nom: nomAppareil(req.headers.get('user-agent')), debut: n, fin: n + DUREE_SESSION },
      },
    }));
    return rep({ ok: true }, 200, { 'set-cookie': cookie(t, DUREE_SESSION / 1000) });
  }
  async function session(req) {
    const t = (req.headers.get('cookie') || '')
      .split(/;\s*/)
      .find((x) => x.startsWith(`${COOKIE}=`))
      ?.slice(COOKIE.length + 1);
    if (!t) return null;
    const s = await lireSerrure();
    const id = empreinteJeton(t);
    return s.sessions[id]?.fin > maintenant() ? { id, serrure: s } : null;
  }
  const robuste = (m) => {
    if (typeof m !== 'string' || m.length < 12 || m.length > 200) throw new Refus(400, 'mot-de-passe-court');
    return m;
  };
  /**
   * Un essai de mot de passe. Il est compté avant d'être vérifié : mille essais lancés en même temps ne passent pas avant le blocage.
   * Le blocage vise l'adresse qui se trompe, pas tout le monde : un inconnu ne peut pas te fermer ta propre porte. Au-delà de 60 échecs venus de partout, tout s'arrête un moment.
   */
  async function tenter(secret, garde, ip) {
    const qui = empreinteJeton(`essai:${ip || 'local'}`).slice(0, 16);
    let attente = 0;
    let s;
    await modifierSerrure((x) => {
      const n = maintenant();
      const essais = Object.fromEntries(
        Object.entries(x.essais || {})
          .filter(([, e]) => n - e.vu < JOUR)
          .slice(-200),
      );
      const e = essais[qui] || { n: 0, jusqu: 0 };
      const jusqu = Math.max(e.jusqu, x.bloqueJusqu || 0);
      s = x;
      attente = jusqu > n ? jusqu - n : 0;
      if (attente) return x;
      const k = e.n + 1;
      const echecs = (x.echecs || 0) + 1;
      essais[qui] = { n: k, vu: n, jusqu: k >= 5 ? n + Math.min(60, 2 ** (k - 5)) * 60e3 : 0 };
      return { ...x, essais, echecs, bloqueJusqu: echecs >= 60 ? n + 15 * 60e3 : 0 };
    });
    if (attente) throw new Refus(429, 'patiente', { secondes: Math.ceil(attente / 1000) });
    if (!(await garde(secret, s))) throw new Refus(401, 'incorrect');
    await modifierSerrure((x) => {
      const { [qui]: _, ...essais } = x.essais || {};
      return { ...x, essais, echecs: 0, bloqueJusqu: 0 };
    });
    return s;
  }
  // Vingt défis par type : quelqu'un qui en demande sans fin depuis la page d'entrée ne chasse pas celui d'une banque ou de Claude.
  async function poserDefi(type, defi) {
    const id = jeton(16);
    await modifierSerrure((s) => ({
      ...s,
      defis: {
        ...Object.fromEntries(
          Object.entries(s.defis)
            .filter(([, d]) => d.fin > maintenant())
            .reverse()
            .filter(([, d], i, L) => d.type !== type || L.slice(0, i).filter(([, x]) => x.type === type).length < 19)
            .reverse(),
        ),
        [id]: { type, defi, fin: maintenant() + 5 * 60e3 },
      },
    }));
    return id;
  }
  async function prendreDefi(type, id) {
    let d;
    await modifierSerrure((s) => {
      d = s.defis[id];
      if (!d) return s;
      const { [id]: _, ...reste } = s.defis;
      return { ...s, defis: reste };
    });
    if (!d || d.type !== type || d.fin < maintenant()) throw new Refus(400, 'defi-perime');
    return d.defi;
  }

  // --- Accès de Claude ---
  const oauth = creerOAuth({ cle, maintenant, modifierSerrure, poserDefi, prendreDefi, jour: aujourdhui });
  async function routesOAuth(req, url) {
    const F = oauth.fiches(url.origin);
    const c = url.pathname.replace(/\/$/, '');
    if (
      req.method === 'GET' &&
      ['/.well-known/oauth-protected-resource', '/.well-known/oauth-protected-resource/mcp'].includes(c)
    )
      return rep(F.ressource);
    if (req.method === 'GET' && c === '/.well-known/oauth-authorization-server') return rep(F.serveur);
    if (req.method !== 'POST' || !['/oauth/register', '/oauth/token'].includes(c)) return rep({ error: 'not_found' }, 404);
    const t = await req.text();
    if (t.length > 20000) return rep({ error: 'invalid_request' }, 413);
    try {
      if (c === '/oauth/token') return rep(await oauth.jetons(new URLSearchParams(t), url.origin));
      let b;
      try {
        b = JSON.parse(t);
      } catch {
        throw new ErreurOAuth('invalid_client_metadata');
      }
      return rep(oauth.inscrire(b), 201);
    } catch (e) {
      if (e instanceof ErreurOAuth) return rep({ error: e.code }, e.statut);
      throw e;
    }
  }
  const etatClaude = (s) => {
    const L = (s.acces || []).filter((x) => x.finSuite > maintenant());
    if (!s.claude && !L.length) return null;
    const dates = [...L.map((x) => x.dernier), s.claude?.dernier].filter(Boolean).sort();
    return {
      depuis: [...L.map((x) => x.depuis), s.claude?.depuis].filter(Boolean).sort()[0],
      dernier: dates.at(-1) || null,
      journal: (s.journal || []).slice(0, 15),
    };
  };
  /** Garde la trace de ce que Claude fait, par visite : dix minutes sans appel en ouvrent une nouvelle. Une trace manquée ne bloque jamais la réponse. */
  const noter = (outil) =>
    modifierSerrure((s) => {
      const n = maintenant();
      const [v, ...R] = s.journal || [];
      const suite = v && n - v.fin < 10 * 60e3;
      return {
        ...s,
        journal: [
          suite
            ? { ...v, fin: n, outils: { ...v.outils, [outil]: (v.outils[outil] || 0) + 1 } }
            : { debut: n, fin: n, outils: { [outil]: 1 } },
          ...(suite ? R : s.journal || []),
        ].slice(0, 40),
      };
    }).catch(() => {});

  // --- Banques ---
  const banque = (s, entetes) => {
    if (!s.banque) throw new Refus(400, 'banque-non-configuree');
    return clientBanque({ ...s.banque, base: env.BANQUE_URL || undefined, fetch: f, maintenant, entetes });
  };
  // Ces deux en-têtes disent à la banque que tu es devant l'écran : la limite de 4 lectures par jour ne s'applique alors pas.
  const presence = (req, ip) => ({
    ...(ip ? { 'psu-ip-address': ip } : {}),
    'psu-user-agent': req.headers.get('user-agent') || 'Palier',
  });
  async function synchroniser({ entetes = {}, seulement } = {}) {
    const s = await lireSerrure();
    if (!s.banque) return { nouvelles: 0, resultats: [] };
    const client = banque(s, entetes);
    const jour = aujourdhui();
    const avant = await lireCoffre();
    let nouvelles = 0;
    const resultats = [];
    for (const b of avant.banques) {
      if (seulement && b.id !== seulement) continue;
      const l = s.liaisons[b.id];
      if (!l) continue;
      let erreur = null;
      let recues = 0;
      if (l.fin && l.fin <= new Date(maintenant()).toISOString()) erreur = 'expiree';
      else
        for (const c of l.comptes) {
          try {
            const [so, op] = await Promise.all([
              client.soldes(c.uid),
              client.operations(c.uid, b.derniere ? plusJours(b.derniere.slice(0, 10), -10) : null),
            ]);
            const depuis = b.derniere ? plusJours(b.derniere.slice(0, 10), -10) : null;
            const lignes = convertir(op, c.compte);
            const attente = enAttente(op);
            const solde = choisirSolde(so, jour);
            const n = await modifierCoffre((k) => {
              if (!k.comptes.some((x) => x.id === c.compte)) return [];
              const connus = new Set(k.operations.flatMap((o) => [o.id, ...(o.alias || [])]));
              const compte = k.comptes.find((x) => x.id === c.compte);
              const reste = attenteSuivante(
                compte.attente,
                attente,
                lignes.filter((l) => !connus.has(l.id)),
                jour,
              );
              const cmd = [
                ...remplacees(k.operations, lignes, c.compte, depuis),
                { t: 'ajouterOps', lignes },
                {
                  t: 'poser',
                  liste: 'comptes',
                  valeur: {
                    id: c.compte,
                    attente: reste,
                    prevu: soldePrevu(so, jour),
                    recu: { soldes: typesDeSolde(so), attente: attente.length },
                  },
                },
                ...(solde
                  ? [
                      {
                        t: 'poser',
                        liste: 'comptes',
                        valeur: { id: c.compte, ...solde, soldes: suivreSolde(compte.soldes, solde) },
                      },
                    ]
                  : []),
              ];
              const avantIds = new Set(k.operations.map((o) => o.id));
              recues = appliquer(k, cmd).operations.filter((o) => !avantIds.has(o.id)).length;
              return cmd;
            });
            if (n) nouvelles += recues;
          } catch (e) {
            if (!(e instanceof ErreurBanque)) throw e;
            erreur = e.code;
            if (e.code === 'expiree') break;
          }
        }
      const valeur = {
        id: b.id,
        erreur,
        essai: new Date(maintenant()).toISOString(),
        ...(erreur ? {} : { derniere: new Date(maintenant()).toISOString() }),
      };
      await modifierCoffre([{ t: 'poser', liste: 'banques', valeur }]);
      resultats.push({ nom: b.nom, erreur });
    }
    return { nouvelles, resultats };
  }

  // --- Commerçants inconnus : cherchés dans l'annuaire public, quelques-uns à la fois ---
  async function identifier(max = 12, duree = 15000) {
    const k = await lireCoffre();
    if (k.preferences.annuaire === false) return { trouves: 0, restants: 0 };
    const L = aIdentifier(k, preparerOperations(k), 400);
    if (!L.length) return { trouves: 0, restants: 0 };
    const V = await chercherSerie(
      L.slice(0, max),
      { departement: zones(k.profil).join(',') || undefined, fetch: f, attente: env.BANQUE_URL ? 0 : 160 },
      duree,
    );
    if (V.length)
      await modifierCoffre(V.map((valeur) => ({ t: 'poser', liste: 'commercants', valeur: { ...valeur, date: aujourdhui() } })));
    return { trouves: V.filter((x) => x.nom).length, restants: L.length - V.length, cherches: V.length };
  }

  // --- Cours des titres : une fois par jour, seulement pour ceux dont on connaît la quantité ---
  async function actualiserCours(forcer = false) {
    const k = await lireCoffre();
    const jour = aujourdhui();
    if (k.preferences.cours === false) return 0;
    const L = k.placements.filter((p) => suivi(p) && (forcer || !p.symbole || (p.dateValeur || '') < jour));
    if (!L.length) return 0;
    const V = await coursDe(L, { fetch: fc, date: jour });
    if (V.length) await modifierCoffre(V.map((valeur) => ({ t: 'poser', liste: 'placements', valeur })));
    return V.length;
  }

  // --- Bourse : l'état du marché est gardé vingt minutes, les placements fictifs suivent les cours ---
  async function marche(forcer = false) {
    const a = (await lire('marche', () => null)).valeur;
    if (!forcer && a && maintenant() - a.quand < 20 * 60e3) return a;
    const L = await etatMarche(fc);
    if (!L.length) return a;
    const v = { quand: maintenant(), indices: L };
    await modifier(
      'marche',
      () => null,
      () => v,
    ).catch(() => {});
    return v;
  }
  async function actualiserFictifs() {
    const V = await suivreFictifs((await lireCoffre()).fictifs, { fetch: fc, date: aujourdhui() });
    if (V.length) await modifierCoffre(V.map((valeur) => ({ t: 'poser', liste: 'fictifs', valeur })));
    return V;
  }
  async function placer(b) {
    const k = await lireCoffre();
    if (k.fictifs.filter((x) => !x.clos).length >= 30) return { erreur: 'trop' };
    const r = await placerFictif(b, { fetch: fc, date: aujourdhui(), id: `f${maintenant().toString(36)}${jeton(3)}` });
    if (r.valeur) await modifierCoffre([{ t: 'poser', liste: 'fictifs', valeur: r.valeur }]);
    return r;
  }

  // --- Documents : le coffre garde la fiche, le texte complet est rangé à part pour ne pas ralentir l'app ---
  const lireTexte = async (id) => {
    if (!/^[\w-]{4,40}$/.test(id || '')) return null;
    const r = await stockage.lire(`documents/${id}`);
    return r ? dechiffrer(r.texte, cle).texte : null;
  };
  const ecrireTexte = (id, texte) => stockage.ecrire(`documents/${id}`, chiffrer({ texte }, cle));

  // --- Notifications ---
  async function prevenir(messages, forcer = false) {
    const s = await lireSerrure();
    if (!s.vapid || !s.abonnements.length) return 0;
    const nouveaux = forcer ? messages : messages.filter((m) => !s.envoyees[m.id]);
    if (!nouveaux.length) return 0;
    const morts = new Set();
    let envois = 0;
    const partis = [];
    for (const m of nouveaux) {
      let recu = false;
      for (const a of s.abonnements) {
        try {
          await pousser(a, JSON.stringify({ titre: m.titre, texte: m.texte, lien: m.lien || '' }), {
            vapidDetails: { subject: s.vapid.contact, publicKey: s.vapid.publique, privateKey: s.vapid.privee },
            TTL: 86400,
          });
          envois++;
          recu = true;
        } catch (e) {
          if ([404, 410].includes(e.statusCode)) morts.add(a.endpoint);
        }
      }
      if (recu) partis.push(m); // une alerte qu'aucun appareil n'a reçue repart au passage suivant
    }
    await modifierSerrure((x) => ({
      ...x,
      abonnements: x.abonnements.filter((a) => !morts.has(a.endpoint)),
      envoyees: {
        ...Object.fromEntries(Object.entries(x.envoyees).filter(([, t]) => t > maintenant() - 45 * JOUR)),
        ...(forcer ? {} : Object.fromEntries(partis.map((m) => [m.id, maintenant()]))),
      },
    }));
    return envois;
  }
  /** Deux fois par jour : lit les banques puis envoie les alertes utiles. */
  async function passagePlanifie() {
    const r = await synchroniser();
    await identifier(8, 8000).catch(() => {});
    await actualiserCours().catch(() => {});
    const F = await actualiserFictifs().catch(() => []);
    const c = await lireCoffre();
    const finis = c.preferences.alertes.bourse
      ? F.filter((x) => x.clos).map((x) => {
          const p = c.fictifs.find((y) => y.id === x.id);
          return {
            id: `fictif-${x.id}`,
            titre: `Placement fictif terminé : ${p.nom}`,
            texte: 'Viens voir si l’objectif est atteint.',
            lien: 'bourse',
          };
        })
      : [];
    const envois = await prevenir([...alertes(c, preparerOperations(c), aujourdhui()), ...finis]);
    return { ...r, envois };
  }

  async function routes(req, url, ip) {
    const chemin = url.pathname.replace(/^\/api/, '');
    const corps = async () => {
      const t = await req.text();
      if (t.length > TAILLE_MAX) throw new Refus(413, 'trop-gros');
      try {
        return JSON.parse(t || '{}');
      } catch {
        throw new Refus(400, 'format');
      }
    };
    if (req.method !== 'GET') {
      const o = req.headers.get('origin');
      if (req.headers.get('x-palier') !== '1' || (o && o !== url.origin)) throw new Refus(403, 'origine');
    }
    const R = `${req.method} ${chemin}`;
    const rp = { id: url.hostname, origine: url.origin };

    // Accessible sans être connecté
    if (R === 'GET /acces') {
      const s = await lireSerrure();
      return rep({ installe: !!s.motDePasse, connecte: !!(await session(req)), cles: s.cles.length > 0 });
    }
    if (R === 'POST /installer') {
      const b = await corps();
      if (!env.CODE_INSTALLATION) throw new Refus(503, 'code-absent');
      if ((await lireSerrure()).motDePasse) throw new Refus(409, 'deja-installe');
      await tenter(b.code, (c) => memes(String(c).trim(), env.CODE_INSTALLATION), ip);
      const h = await hacher(robuste(b.motDePasse));
      return ouvrirSession(req, (s) => {
        if (s.motDePasse) throw new Refus(409, 'deja-installe');
        return { motDePasse: h };
      });
    }
    if (R === 'POST /connexion') {
      const b = await corps();
      await tenter(
        b.motDePasse,
        async (m, s) => typeof m === 'string' && m.length <= 200 && !!s.motDePasse && verifier(m, s.motDePasse),
        ip,
      );
      return ouvrirSession(req);
    }
    if (R === 'POST /cle/options') {
      const s = await lireSerrure();
      if (!s.cles.length) throw new Refus(400, 'aucune-cle');
      const o = await generateAuthenticationOptions({
        rpID: rp.id,
        userVerification: 'required',
        allowCredentials: s.cles.map((c) => ({ id: c.id, transports: c.transports })),
      });
      return rep({ options: o, defi: await poserDefi('entree', o.challenge) });
    }
    if (R === 'POST /cle/connexion') {
      const b = await corps();
      const expectedChallenge = await prendreDefi('entree', b.defi);
      const s = await lireSerrure();
      const c = s.cles.find((x) => x.id === b.reponse?.id);
      if (!c) throw new Refus(401, 'incorrect');
      let v;
      try {
        v = await verifyAuthenticationResponse({
          response: b.reponse,
          expectedChallenge,
          expectedOrigin: rp.origine,
          expectedRPID: rp.id,
          requireUserVerification: true,
          credential: { id: c.id, publicKey: Buffer.from(c.publique, 'base64'), counter: c.compteur, transports: c.transports },
        });
      } catch {
        throw new Refus(401, 'incorrect');
      }
      if (!v.verified) throw new Refus(401, 'incorrect');
      return ouvrirSession(req, (x) => ({
        cles: x.cles.map((k) => (k.id === c.id ? { ...k, compteur: v.authenticationInfo.newCounter } : k)),
      }));
    }

    // Le widget iPhone : une clé à part, qui ne donne que le montant « À dépenser ».
    if (R === 'GET /widget') {
      const s = await lireSerrure();
      const t = (req.headers.get('authorization') || '').replace(/^Bearer\s+/i, '').trim();
      if (!t || !s.widget || !memes(empreinteJeton(t), s.widget.empreinte)) throw new Refus(401, 'acces');
      const jour = aujourdhui();
      if (s.widget.dernier !== jour)
        await modifierSerrure((x) =>
          x.widget?.empreinte === s.widget.empreinte ? { ...x, widget: { ...x.widget, dernier: jour } } : x,
        ).catch(() => {}); // une date manquée ne prive pas le widget de son montant
      return rep(pourWidget(await lireCoffre(), jour));
    }

    const moi = await session(req);
    if (!moi) throw new Refus(401, 'deconnecte');
    const etatComplet = async () => {
      const s = await lireSerrure();
      return {
        etat: await lireCoffre(),
        serveur: {
          banque: !!s.banque,
          claude: etatClaude(s),
          widget: s.widget ? { depuis: s.widget.depuis, dernier: s.widget.dernier || null } : null,
          notifications: { cle: s.vapid?.publique || null, appareils: s.abonnements.length },
          cles: s.cles.map((c) => ({ id: c.id, nom: c.nom, depuis: c.depuis })),
          appareils: Object.entries(s.sessions)
            .filter(([, x]) => x.fin > maintenant())
            .map(([id, x]) => ({ id: id.slice(0, 8), nom: x.nom, debut: x.debut, ici: id === moi.id })),
          copies: (await stockage.lister('copies/')).map((k) => k.slice(7)).reverse(),
          retour: `${url.origin}/retour-banque`,
          connecteur: `${url.origin}/mcp`,
        },
      };
    };
    if (req.method === 'GET' && chemin.startsWith('/logo/')) {
      const d = decodeURIComponent(chemin.slice(6)).toLowerCase();
      if (!DOMAINE.test(d)) throw new Refus(400, 'format');
      const i = await logoDistant(d, { stockage, fetch: f });
      return i
        ? new Response(Buffer.from(i, 'base64'), {
            headers: {
              'content-type': 'image/png',
              'cache-control': 'private, max-age=2592000',
              'x-content-type-options': 'nosniff',
            },
          })
        : new Response(null, { status: 404, headers: { 'cache-control': 'private, max-age=86400' } });
    }
    switch (R) {
      case 'GET /coffre':
        return rep(await etatComplet());
      case 'POST /coffre': {
        const b = await corps();
        if (!Array.isArray(b.commandes) || b.commandes.length > 500) throw new Refus(400, 'format');
        let etat;
        try {
          etat = await modifierCoffre(b.commandes);
        } catch (e) {
          if (e.message === 'commande') throw new Refus(400, 'format');
          throw e;
        }
        // Si personne d'autre n'a écrit entre-temps, l'appareil a déjà le même résultat : inutile de lui renvoyer tout l'historique.
        return rep(Number.isInteger(b.rev) && etat.rev === b.rev + 1 ? { rev: etat.rev } : { etat });
      }
      case 'POST /copies/restaurer': {
        const { date } = await corps();
        if (!/^\d{4}-\d\d-\d\d$/.test(date || '')) throw new Refus(400, 'format');
        const r = await stockage.lire(`copies/${date}`);
        if (!r) throw new Refus(404, 'introuvable');
        await modifierCoffre([{ t: 'restaurer', etat: dechiffrer(r.texte, cle) }]);
        return rep(await etatComplet());
      }
      case 'POST /deconnexion':
        await modifierSerrure((s) => {
          const { [moi.id]: _, ...x } = s.sessions;
          return { ...s, sessions: x };
        });
        return rep({ ok: true }, 200, { 'set-cookie': cookie('', 0) });
      case 'POST /appareils/deconnecter':
        await modifierSerrure((s) => ({ ...s, sessions: { [moi.id]: s.sessions[moi.id] } }));
        return rep(await etatComplet());
      case 'POST /mot-de-passe': {
        const b = await corps();
        await tenter(b.ancien, (m, s) => verifier(String(m || '').slice(0, 200), s.motDePasse), ip);
        const h = await hacher(robuste(b.nouveau));
        await modifierSerrure((s) => ({
          ...s,
          motDePasse: h,
          sessions: { [moi.id]: s.sessions[moi.id] },
          widget: null,
          claude: null, // on change de mot de passe quand on a un doute : tout ce qui pouvait lire les données est coupé
          acces: [],
        }));
        return rep(await etatComplet());
      }
      case 'POST /cle/options-ajout': {
        const s = moi.serrure;
        const o = await generateRegistrationOptions({
          rpName: 'Marge',
          rpID: rp.id,
          userName: 'Marge',
          userDisplayName: 'Marge',
          attestationType: 'none',
          excludeCredentials: s.cles.map((c) => ({ id: c.id, transports: c.transports })),
          authenticatorSelection: { residentKey: 'preferred', userVerification: 'required' },
        });
        return rep({ options: o, defi: await poserDefi('ajout', o.challenge) });
      }
      case 'POST /cle/ajouter': {
        const b = await corps();
        const expectedChallenge = await prendreDefi('ajout', b.defi);
        let v;
        try {
          v = await verifyRegistrationResponse({
            response: b.reponse,
            expectedChallenge,
            expectedOrigin: rp.origine,
            expectedRPID: rp.id,
            requireUserVerification: true,
          });
        } catch {
          throw new Refus(400, 'cle-refusee');
        }
        if (!v.verified) throw new Refus(400, 'cle-refusee');
        const c = v.registrationInfo.credential;
        await modifierSerrure((s) => ({
          ...s,
          cles: [
            ...s.cles,
            {
              id: c.id,
              publique: Buffer.from(c.publicKey).toString('base64'),
              compteur: c.counter,
              transports: c.transports,
              nom: nomAppareil(req.headers.get('user-agent')),
              depuis: aujourdhui(),
            },
          ],
        }));
        return rep(await etatComplet());
      }
      case 'POST /cle/retirer': {
        const b = await corps();
        await modifierSerrure((s) => ({ ...s, cles: s.cles.filter((c) => c.id !== b.id) }));
        return rep(await etatComplet());
      }

      case 'POST /banques/configurer': {
        const b = await corps();
        const appId = String(b.appId || '').trim();
        const pem = String(b.cle || '').trim();
        if (!/^[0-9a-f-]{36}$/i.test(appId)) throw new Refus(400, 'identifiant-app');
        if (!/^-----BEGIN (RSA )?PRIVATE KEY-----[\s\S]+-----END (RSA )?PRIVATE KEY-----$/.test(pem))
          throw new Refus(400, 'cle-pem');
        try {
          await clientBanque({ appId, cle: pem, base: env.BANQUE_URL || undefined, fetch: f, maintenant }).application();
        } catch (e) {
          throw e instanceof ErreurBanque ? e : new Refus(400, 'cle-pem');
        }
        await modifierSerrure((s) => ({ ...s, banque: { appId, cle: pem } }));
        return rep(await etatComplet());
      }
      case 'POST /banques/oublier':
        await modifierSerrure((s) => ({ ...s, banque: null, liaisons: {} }));
        await modifierCoffre((c) => c.banques.map((b) => ({ t: 'retirer', liste: 'banques', id: b.id })));
        return rep(await etatComplet());
      case 'GET /banques/liste':
        return rep({ banques: await banque(moi.serrure).banques('FR') });
      case 'POST /banques/relier': {
        const b = await corps();
        if (!b.nom) throw new Refus(400, 'format');
        const pays = b.pays || 'FR';
        const client = banque(moi.serrure, presence(req, ip));
        const fiche = (await client.banques(pays)).find((x) => x.nom === b.nom);
        if (!fiche) throw new Refus(404, 'banque-inconnue');
        const etat = await poserDefi('banque', { nom: b.nom, pays });
        const r = await client.autoriser({ nom: b.nom, pays, duree: fiche.duree, retour: `${url.origin}/retour-banque`, etat });
        if (!/^https?:\/\//.test(r.url || '')) throw new Refus(502, 'banque');
        return rep({ url: r.url });
      }
      case 'POST /banques/finaliser': {
        const b = await corps();
        const demande = await prendreDefi('banque', b.state);
        if (b.error || !b.code) throw new Refus(400, 'accord-refuse');
        const client = banque(moi.serrure, presence(req, ip));
        const r = await client.session(b.code);
        const recus = (r.accounts || []).filter((c) => c.uid && (!c.currency || ['EUR', 'XXX'].includes(c.currency)));
        if (!recus.length) throw new Refus(400, 'compte-non-lie');
        const nom = demande.nom;
        const id = `${nom}-${demande.pays}`
          .toLowerCase()
          .normalize('NFD')
          .replace(/[^a-z0-9]+/g, '-')
          .replace(/^-|-$/g, '');
        const avant = moi.serrure.liaisons[id];
        const fin = r.access?.valid_until || null;
        let liens;
        await modifierCoffre((k) => {
          const cmd = [];
          const pris = new Set();
          liens = recus.map((c, i) => {
            const connu = avant?.comptes.find((x) => x.hash === c.identification_hash)?.compte;
            const type =
              c.cash_account_type === 'SVGS'
                ? 'epargne'
                : c.cash_account_type === 'CARD'
                  ? 'carte'
                  : /trade republic/i.test(nom)
                    ? 'courtier'
                    : 'courant';
            const cleNom = nom.split(/\s+/)[0].toLowerCase();
            const jumeau = k.comptes.find(
              (x) => !x.banque && !pris.has(x.id) && x.type === type && (x.nom || '').toLowerCase().includes(cleNom),
            ); // compte déjà créé à la main : on le complète au lieu d'en créer un second
            const compte = k.comptes.some((x) => x.id === connu) ? connu : jumeau?.id || `${id}-${jeton(4)}`;
            pris.add(compte);
            const iban = c.account_id?.iban?.slice(-4);
            cmd.push({
              t: 'poser',
              liste: 'comptes',
              valeur: {
                id: compte,
                banque: id,
                fin4: iban || null,
                ...(k.comptes.some((x) => x.id === compte)
                  ? {}
                  : { nom: recus.length > 1 ? `${nom} ${i + 1}` : nom, type, solde: null }),
              },
            });
            return { uid: c.uid, hash: c.identification_hash, compte };
          });
          const ancienne = k.banques.find((x) => x.id === id);
          cmd.push({
            t: 'poser',
            liste: 'banques',
            valeur: {
              id,
              nom,
              pays: demande.pays,
              valideJusqu: fin,
              erreur: null,
              derniere: ancienne?.derniere || null,
              comptes: liens.map((l) => ({ compte: l.compte })),
            },
          });
          return cmd;
        });
        await modifierSerrure((s) => ({
          ...s,
          liaisons: { ...s.liaisons, [id]: { session: r.session_id, fin, comptes: liens } },
        }));
        const sy = await synchroniser({ entetes: presence(req, ip), seulement: id });
        return rep({ ...(await etatComplet()), synchro: sy });
      }
      case 'POST /banques/synchroniser': {
        const [sy] = await Promise.all([synchroniser({ entetes: presence(req, ip) }), actualiserCours().catch(() => {})]);
        return rep({ ...(await etatComplet()), synchro: sy });
      }
      case 'POST /banques/retirer': {
        const b = await corps();
        const l = moi.serrure.liaisons[b.id];
        if (l && moi.serrure.banque)
          await banque(moi.serrure)
            .fermer(l.session)
            .catch(() => {});
        await modifierSerrure((s) => {
          const { [b.id]: _, ...x } = s.liaisons;
          return { ...s, liaisons: x };
        });
        await modifierCoffre((c) => [
          { t: 'retirer', liste: 'banques', id: b.id },
          ...c.comptes
            .filter((x) => x.banque === b.id)
            .map((x) => ({ t: 'poser', liste: 'comptes', valeur: { id: x.id, banque: null } })),
        ]);
        return rep(await etatComplet());
      }

      case 'POST /marche': {
        const b = await corps();
        const [m] = await Promise.all([marche(b.forcer === true), actualiserFictifs()]);
        return rep({ ...(await etatComplet()), marche: m });
      }
      case 'POST /marche/chercher': {
        const q = String((await corps()).q || '')
          .trim()
          .slice(0, 40);
        return rep({ titres: q.length > 1 ? await chercherTitre(q, fc) : [] });
      }
      case 'POST /marche/etudier': {
        const b = await corps();
        if (!/^[\w.^=-]{1,20}$/.test(b.symbole || '')) throw new Refus(400, 'format');
        return rep({
          etude: await etudier(
            b.symbole,
            { jours: Math.min(1830, Math.max(1, Number(b.jours) || 30)), objectif: Number(b.objectif) || 0 },
            fc,
          ),
        });
      }
      case 'POST /marche/courbe': {
        const b = await corps();
        if (!/^[\w.^=-]{1,20}$/.test(b.symbole || '') || !DUREES[b.duree]) throw new Refus(400, 'format');
        const c = await courbeDe(b.symbole, b.duree, fc);
        if (!c) throw new Refus(502, 'cours');
        return rep({ courbe: c });
      }
      case 'POST /fictifs/placer': {
        const r = await placer(await corps());
        if (r.erreur) throw new Refus(400, r.erreur === 'cours' ? 'cours' : r.erreur === 'trop' ? 'trop-de-fictifs' : 'format');
        return rep(await etatComplet());
      }
      case 'POST /fictifs/vendre': {
        const { id } = await corps();
        await actualiserFictifs();
        const jour = aujourdhui();
        await modifierCoffre((k) => {
          const x = k.fictifs.find((y) => y.id === id && !y.clos);
          return x
            ? [{ t: 'poser', liste: 'fictifs', valeur: { id, clos: { date: jour, prix: x.cours, ref: x.refCours } } }]
            : [];
        });
        return rep(await etatComplet());
      }
      case 'POST /placements/actualiser': {
        const n = await actualiserCours(true);
        return rep({ ...(await etatComplet()), cours: n });
      }
      case 'POST /commercants/identifier': {
        const r = await identifier(25, 17000);
        return rep({ ...(await etatComplet()), annuaire: r });
      }
      case 'POST /documents/texte': {
        const b = await corps();
        if (!/^[\w-]{4,40}$/.test(b.id || '') || typeof b.texte !== 'string' || b.texte.length > 60000)
          throw new Refus(400, 'format');
        await ecrireTexte(b.id, b.texte);
        return rep({ ok: true });
      }
      case 'POST /documents/lire': {
        const b = await corps();
        return rep({ texte: await lireTexte(b.id) });
      }
      case 'POST /documents/retirer': {
        const b = await corps();
        if (/^[\w-]{4,40}$/.test(b.id || '')) await stockage.supprimer(`documents/${b.id}`);
        await modifierCoffre([{ t: 'retirer', liste: 'documents', id: b.id }]);
        return rep(await etatComplet());
      }

      case 'POST /claude/cle': {
        const t = `palier_${jeton(32)}`;
        await modifierSerrure((s) => ({ ...s, claude: { empreinte: empreinteJeton(t), depuis: aujourdhui() } }));
        return rep({ ...(await etatComplet()), cleClaude: t });
      }
      case 'POST /claude/autoriser': {
        const b = await corps();
        try {
          if (!b.accepter) return rep({ url: oauth.refuser(b.demande || {}, url.origin) });
          const u = await oauth.accorder(b.demande || {}, url.origin);
          await modifierCoffre([{ t: 'fusionner', cle: 'preferences', valeur: { claudeEcrit: !!b.ecrire } }]);
          return rep({ url: u });
        } catch (e) {
          if (e instanceof ErreurOAuth) throw new Refus(400, 'demande-claude');
          throw e;
        }
      }
      case 'POST /claude/retirer':
        await modifierSerrure((s) => ({ ...s, claude: null, acces: [] }));
        return rep(await etatComplet());

      case 'POST /widget/cle': {
        const t = `palier_widget_${jeton(32)}`;
        await modifierSerrure((s) => ({ ...s, widget: { empreinte: empreinteJeton(t), depuis: aujourdhui() } }));
        return rep({ ...(await etatComplet()), cleWidget: t });
      }
      case 'POST /widget/retirer':
        await modifierSerrure((s) => ({ ...s, widget: null }));
        return rep(await etatComplet());

      case 'POST /alertes/preparer': {
        const s = await modifierSerrure((x) => {
          if (x.vapid) return x;
          const v = webpush.generateVAPIDKeys();
          return { ...x, vapid: { publique: v.publicKey, privee: v.privateKey, contact: url.origin } };
        });
        return rep({ cle: s.vapid.publique });
      }
      case 'POST /alertes/abonner': {
        const { abonnement: a } = await corps();
        let hote;
        try {
          hote = new URL(a.endpoint);
        } catch {
          throw new Refus(400, 'format');
        }
        if (
          hote.protocol !== 'https:' ||
          !/(^|\.)(push\.apple\.com|googleapis\.com|push\.services\.mozilla\.com|notify\.windows\.com)$/.test(hote.hostname) ||
          !a.keys?.p256dh ||
          !a.keys?.auth
        )
          throw new Refus(400, 'format');
        await modifierSerrure((s) => ({
          ...s,
          abonnements: [
            ...s.abonnements.filter((x) => x.endpoint !== a.endpoint),
            { endpoint: a.endpoint, keys: { p256dh: a.keys.p256dh, auth: a.keys.auth } },
          ].slice(-10),
        }));
        return rep(await etatComplet());
      }
      case 'POST /alertes/desabonner': {
        const b = await corps();
        await modifierSerrure((s) => ({ ...s, abonnements: s.abonnements.filter((x) => x.endpoint !== b.endpoint) }));
        return rep(await etatComplet());
      }
      case 'POST /alertes/tester':
        return rep({
          envois: await prevenir([{ id: 'test', titre: 'Marge', texte: 'Les alertes arrivent bien sur cet appareil.' }], true),
        });
      default:
        throw new Refus(404, 'introuvable');
    }
  }

  async function mcp(req, url) {
    if (req.method !== 'POST') return rep({ erreur: 'methode' }, 405, { allow: 'POST' });
    const s = await lireSerrure();
    const t = (req.headers.get('authorization') || '').replace(/^Bearer\s+/i, '').trim();
    const parCle = !!(t && s.claude && memes(empreinteJeton(t), s.claude.empreinte));
    const acces = t ? oauth.valable(s, t) : null;
    if (!parCle && !acces)
      return rep({ erreur: 'acces' }, 401, {
        'www-authenticate': `Bearer resource_metadata="${url.origin}/.well-known/oauth-protected-resource/mcp", scope="palier"${t ? ', error="invalid_token"' : ''}`,
      });
    let m;
    try {
      const x = await req.text();
      if (x.length > 200000) return rep({ erreur: 'trop-gros' }, 413);
      m = JSON.parse(x);
    } catch {
      return rep({ jsonrpc: '2.0', id: null, error: { code: -32700, message: 'JSON illisible' } }, 400);
    }
    if (m?.method === 'tools/call' && (acces || s.claude).dernier !== aujourdhui())
      await modifierSerrure((x) =>
        acces
          ? { ...x, acces: x.acces.map((y) => (y.id === acces.id ? { ...y, dernier: aujourdhui() } : y)) }
          : x.claude
            ? { ...x, claude: { ...x.claude, dernier: aujourdhui() } }
            : x,
      );
    if (m?.method === 'tools/call') {
      await noter(String(m.params?.name || '').slice(0, 40));
      if (m.params?.name === 'situation_financiere') await actualiserCours().catch(() => {});
    }
    const r = await traiterMcp(m, {
      lire: lireCoffre,
      modifier: modifierCoffre,
      lireTexte,
      ecrireTexte,
      retirerTexte: (id) => (/^[\w-]{4,40}$/.test(id) ? stockage.supprimer(`documents/${id}`) : null),
      marche,
      actualiserFictifs,
      placer,
      date: aujourdhui(),
    });
    return r ? rep(r) : new Response(null, { status: 202 });
  }

  async function traiter(req, { ip } = {}) {
    const url = new URL(req.url);
    try {
      if (url.pathname === '/mcp') return await mcp(req, url);
      if (/^\/(oauth|\.well-known)\//.test(url.pathname)) return await routesOAuth(req, url);
      return await routes(req, url, ip);
    } catch (e) {
      if (e instanceof Refus) return rep({ erreur: e.code, ...e.plus }, e.statut);
      if (e instanceof ErreurBanque) return rep({ erreur: e.code }, e.code === 'trop-de-demandes' ? 429 : 502);
      console.error('Erreur interne', e?.name, e?.message?.slice(0, 200));
      return rep({ erreur: 'interne' }, 500);
    }
  }
  /** Quatre ans d'opérations tiennent dans un mégaoctet : on compresse les longues réponses pour le téléphone. */
  async function compresser(req, r) {
    const h = r.headers.get('content-type') || '';
    if (!/json/.test(h) || r.headers.has('content-encoding') || !/\bgzip\b/.test(req.headers.get('accept-encoding') || ''))
      return r;
    const c = Buffer.from(await r.arrayBuffer());
    const entetes = new Headers(r.headers);
    if (c.length < 4000) return new Response(c.length ? c : null, { status: r.status, headers: entetes });
    entetes.set('content-encoding', 'gzip');
    entetes.append('vary', 'accept-encoding');
    return new Response(gzipSync(c), { status: r.status, headers: entetes });
  }
  return { traiter: async (req, x) => compresser(req, await traiter(req, x)), passagePlanifie, synchroniser };
}
