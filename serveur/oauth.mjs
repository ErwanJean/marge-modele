// La connexion officielle « Se connecter » entre Claude et Marge (OAuth 2.1 avec PKCE). Claude n'obtient un accès qu'après ton accord dans Marge.
import { createHash, createHmac } from 'node:crypto';
import { empreinteJeton, jeton, memes } from './securite.mjs';

const HEURE = 3600e3;
const ACCES = HEURE;
const RAFRAICHIR = 90 * 24 * HEURE;
const GRACE = 2 * 60e3;
const MAX = 5;
export class ErreurOAuth extends Error {
  constructor(code, statut = 400) {
    super(code);
    this.code = code;
    this.statut = statut;
  }
}
/** Seules les adresses de Claude sont acceptées : ses applications, et Claude Code sur ton propre ordinateur. */
export function retourPermis(u) {
  if (['https://claude.ai/api/mcp/auth_callback', 'https://claude.com/api/mcp/auth_callback'].includes(u)) return true;
  try {
    const x = new URL(u);
    return (
      x.protocol === 'http:' &&
      ['localhost', '127.0.0.1'].includes(x.hostname) &&
      x.pathname === '/callback' &&
      !x.search &&
      !x.hash &&
      !x.username
    );
  } catch {
    return false;
  }
}
const sansPort = (u) => {
  const x = new URL(u);
  if (x.protocol === 'http:') x.port = '';
  return x.href;
};

/** outils : cle (Buffer), maintenant, modifierSerrure, poserDefi, prendreDefi, jour. */
export function creerOAuth({ cle, maintenant, modifierSerrure, poserDefi, prendreDefi, jour }) {
  // L'inscription n'enregistre rien : l'identifiant contient les adresses de retour et une signature.
  const signer = (t) => createHmac('sha256', cle).update(`palier-oauth-client:${t}`).digest('base64url');
  function inscrire(b) {
    const L = b?.redirect_uris;
    if (
      !Array.isArray(L) ||
      !L.length ||
      L.length > 5 ||
      !L.every((u) => typeof u === 'string' && u.length < 300 && retourPermis(u))
    )
      throw new ErreurOAuth('invalid_redirect_uri');
    const t = Buffer.from(JSON.stringify(L)).toString('base64url');
    return {
      client_id: `${t}.${signer(t)}`,
      client_id_issued_at: Math.floor(maintenant() / 1000),
      redirect_uris: L,
      token_endpoint_auth_method: 'none',
      grant_types: ['authorization_code', 'refresh_token'],
      response_types: ['code'],
      client_name: String(b.client_name || 'Claude').slice(0, 60),
    };
  }
  function client(id) {
    const [t, s] = String(id || '').split('.');
    if (!t || !s || !memes(s, signer(t))) throw new ErreurOAuth('invalid_client', 401);
    return JSON.parse(Buffer.from(t, 'base64url').toString('utf8'));
  }
  const cible = (r, origine) => {
    if (r && String(r).replace(/\/$/, '') !== `${origine}/mcp`) throw new ErreurOAuth('invalid_target');
  };
  /** Vérifie la demande de Claude. Ne renvoie jamais vers une adresse qui n'a pas été inscrite. */
  function verifierDemande(d, origine) {
    const L = client(d.client_id);
    if (!retourPermis(d.redirect_uri) || !L.some((u) => sansPort(u) === sansPort(d.redirect_uri)))
      throw new ErreurOAuth('invalid_redirect_uri');
    if (d.response_type !== 'code') throw new ErreurOAuth('unsupported_response_type');
    if (d.code_challenge_method !== 'S256' || !/^[A-Za-z0-9_-]{43}$/.test(d.code_challenge || ''))
      throw new ErreurOAuth('invalid_request');
    cible(d.resource, origine);
  }
  async function accorder(d, origine) {
    verifierDemande(d, origine);
    const u = new URL(d.redirect_uri);
    u.searchParams.set(
      'code',
      await poserDefi('oauth', { client: empreinteJeton(d.client_id), retour: d.redirect_uri, defi: d.code_challenge }),
    );
    if (d.state) u.searchParams.set('state', String(d.state).slice(0, 2000));
    u.searchParams.set('iss', origine);
    return u.href;
  }
  function refuser(d, origine) {
    verifierDemande(d, origine);
    const u = new URL(d.redirect_uri);
    u.searchParams.set('error', 'access_denied');
    if (d.state) u.searchParams.set('state', String(d.state).slice(0, 2000));
    u.searchParams.set('iss', origine);
    return u.href;
  }
  const paire = () => {
    const a = `pa_${jeton()}`;
    const r = `pr_${jeton()}`;
    return {
      a,
      r,
      champs: {
        acces: empreinteJeton(a),
        finAcces: maintenant() + ACCES,
        suite: empreinteJeton(r),
        finSuite: maintenant() + RAFRAICHIR,
      },
    };
  };
  const reponse = (p) => ({
    access_token: p.a,
    token_type: 'Bearer',
    expires_in: ACCES / 1000,
    refresh_token: p.r,
    scope: 'palier',
  });
  async function jetons(q, origine) {
    cible(q.get('resource'), origine);
    const type = q.get('grant_type');
    const p = paire();
    if (type === 'authorization_code') {
      client(q.get('client_id'));
      let d;
      try {
        d = await prendreDefi('oauth', String(q.get('code') || ''));
      } catch {
        throw new ErreurOAuth('invalid_grant');
      }
      const v = q.get('code_verifier') || '';
      if (
        d.client !== empreinteJeton(q.get('client_id')) ||
        d.retour !== q.get('redirect_uri') ||
        !/^[A-Za-z0-9._~-]{43,128}$/.test(v) ||
        !memes(createHash('sha256').update(v).digest('base64url'), d.defi)
      )
        throw new ErreurOAuth('invalid_grant');
      await modifierSerrure((s) => ({
        ...s,
        acces: [
          ...(s.acces || []).filter((x) => x.finSuite > maintenant()),
          { id: jeton(8), client: d.client, depuis: jour(), ...p.champs },
        ].slice(-MAX),
      }));
      return reponse(p);
    }
    if (type === 'refresh_token') {
      const e = empreinteJeton(q.get('refresh_token') || '');
      const c = empreinteJeton(q.get('client_id') || '');
      let ok = false;
      const n = maintenant();
      await modifierSerrure((s) => {
        ok = false;
        const L = s.acces || [];
        const x = L.find((y) => y.client === c && (y.suite === e || y.avant === e));
        if (!x) return s;
        const rejoue = x.suite !== e && n > x.finAvant;
        if (rejoue || x.finSuite < n) return { ...s, acces: L.filter((y) => y !== x) }; // un ancien jeton réutilisé trop tard : l'accès est coupé par prudence
        ok = true;
        return {
          ...s,
          acces: L.map((y) => (y === x ? { ...y, ...p.champs, avant: e, finAvant: x.suite === e ? n + GRACE : x.finAvant } : y)),
        };
      });
      if (!ok) throw new ErreurOAuth('invalid_grant');
      return reponse(p);
    }
    throw new ErreurOAuth('unsupported_grant_type');
  }
  const valable = (s, t) => {
    const e = empreinteJeton(t);
    return (s.acces || []).find((x) => x.acces === e && x.finAcces > maintenant()) || null;
  };
  const fiches = (origine) => ({
    ressource: {
      resource: `${origine}/mcp`,
      resource_name: 'Marge',
      authorization_servers: [origine],
      scopes_supported: ['palier'],
      bearer_methods_supported: ['header'],
    },
    serveur: {
      issuer: origine,
      authorization_endpoint: `${origine}/autoriser`,
      token_endpoint: `${origine}/oauth/token`,
      registration_endpoint: `${origine}/oauth/register`,
      response_types_supported: ['code'],
      grant_types_supported: ['authorization_code', 'refresh_token'],
      code_challenge_methods_supported: ['S256'],
      token_endpoint_auth_methods_supported: ['none'],
      scopes_supported: ['palier'],
      authorization_response_iss_parameter_supported: true,
    },
  });
  return { inscrire, accorder, refuser, jetons, valable, fiches };
}
