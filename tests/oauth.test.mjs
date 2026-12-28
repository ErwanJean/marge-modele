import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash, randomBytes } from 'node:crypto';
import { creerApp } from '../serveur/app.mjs';
import { retourPermis } from '../serveur/oauth.mjs';
import { stockageMemoire } from '../serveur/stockage.mjs';
const B = 'https://palier.exemple';
const RETOUR = 'https://claude.ai/api/mcp/auth_callback';
const V = randomBytes(40).toString('base64url');
const DEFI = createHash('sha256').update(V).digest('base64url');
async function monter() {
  const h = { t: Date.parse('2027-02-01T10:00:00Z') };
  const stockage = stockageMemoire();
  const ecrits = { n: 0 };
  const e0 = stockage.ecrire;
  stockage.ecrire = (...a) => {
    ecrits.n++;
    return e0.apply(stockage, a);
  };
  const app = creerApp({
    stockage,
    env: { CLE_CHIFFREMENT: randomBytes(32).toString('base64'), CODE_INSTALLATION: 'CODE' },
    maintenant: () => h.t,
  });
  let cookie = '';
  const api = async (m, c, corps, avec = true) => {
    const x = await app.traiter(
      new Request(B + c, {
        method: m,
        headers: { 'x-palier': '1', origin: B, cookie: avec ? cookie : '' },
        body: corps ? JSON.stringify(corps) : undefined,
      }),
    );
    const k = x.headers.get('set-cookie');
    if (k) cookie = k.split(';')[0];
    return { s: x.status, j: await x.json() };
  };
  await api('POST', '/api/installer', { code: 'CODE', motDePasse: 'une phrase bien longue' });
  const pub = async (m, c, corps, type) => {
    const x = await app.traiter(new Request(B + c, { method: m, headers: type ? { 'content-type': type } : {}, body: corps }));
    return { s: x.status, j: await x.json(), h: x.headers };
  };
  const jetons = (o) => pub('POST', '/oauth/token', new URLSearchParams(o).toString(), 'application/x-www-form-urlencoded');
  const mcp = async (t) =>
    await app.traiter(
      new Request(`${B}/mcp`, {
        method: 'POST',
        headers: t ? { authorization: `Bearer ${t}` } : {},
        body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/list' }),
      }),
    );
  const id = (await pub('POST', '/oauth/register', JSON.stringify({ redirect_uris: [RETOUR], client_name: 'Claude' }))).j
    .client_id;
  const demande = {
    response_type: 'code',
    client_id: id,
    redirect_uri: RETOUR,
    code_challenge: DEFI,
    code_challenge_method: 'S256',
    state: 'abc',
    resource: `${B}/mcp`,
  };
  const code = async (d = demande) => {
    const r = await api('POST', '/api/claude/autoriser', { accepter: true, demande: d });
    return r.s === 200 ? new URL(r.j.url).searchParams.get('code') : r;
  };
  return {
    h,
    ecrits,
    api,
    pub,
    jetons,
    mcp,
    id,
    demande,
    code,
    echange: async (c, plus = {}) =>
      jetons({ grant_type: 'authorization_code', code: c, client_id: id, redirect_uri: RETOUR, code_verifier: V, ...plus }),
  };
}
test('découverte : Claude trouve où se connecter', async () => {
  const m = await monter();
  const r = await m.mcp();
  assert.equal(r.status, 401);
  const u = r.headers.get('www-authenticate').match(/resource_metadata="([^"]+)"/)[1];
  const f = (await m.pub('GET', u.slice(B.length))).j;
  assert.equal(f.resource, `${B}/mcp`);
  const s = (await m.pub('GET', '/.well-known/oauth-authorization-server')).j;
  assert.equal(s.issuer, f.authorization_servers[0]);
  assert.deepEqual(s.code_challenge_methods_supported, ['S256']);
  assert.ok(s.registration_endpoint);
});
test('parcours complet : accord, jeton, lecture, renouvellement', async () => {
  const m = await monter();
  const r = (await m.echange(await m.code())).j;
  assert.equal((await m.mcp(r.access_token)).status, 200);
  assert.ok((await m.api('GET', '/api/coffre')).j.serveur.claude);
  m.h.t += 3601e3;
  assert.equal((await m.mcp(r.access_token)).status, 401);
  const r2 = (await m.jetons({ grant_type: 'refresh_token', refresh_token: r.refresh_token, client_id: m.id })).j;
  assert.equal((await m.mcp(r2.access_token)).status, 200);
  m.h.t += 10 * 60e3;
  assert.equal(
    (await m.jetons({ grant_type: 'refresh_token', refresh_token: r.refresh_token, client_id: m.id })).j.error,
    'invalid_grant',
  );
  assert.equal((await m.mcp(r2.access_token)).status, 401);
});
test('un code ne sert qu’une fois, avec la bonne preuve', async () => {
  const m = await monter();
  const c = await m.code();
  assert.equal((await m.echange(c)).s, 200);
  assert.equal((await m.echange(c)).j.error, 'invalid_grant');
  assert.equal((await m.echange(await m.code(), { code_verifier: 'x'.repeat(43) })).j.error, 'invalid_grant');
  assert.equal(
    (await m.echange(await m.code(), { redirect_uri: 'https://claude.com/api/mcp/auth_callback' })).j.error,
    'invalid_grant',
  );
  const t = await m.code();
  m.h.t += 6 * 60e3;
  assert.equal((await m.echange(t)).j.error, 'invalid_grant');
});
test('refuse toute adresse étrangère à Claude et toute demande falsifiée', async () => {
  const m = await monter();
  for (const u of [
    'https://mechant.fr/cb',
    'https://claude.ai.mechant.fr/api/mcp/auth_callback',
    'https://claude.ai/api/mcp/auth_callback?x=1',
    'http://mechant.fr/callback',
    'http://localhost@mechant.fr/callback',
    'javascript:alert(1)',
  ]) {
    assert.equal(retourPermis(u), false, u);
    assert.equal((await m.pub('POST', '/oauth/register', JSON.stringify({ redirect_uris: [u] }))).s, 400);
    assert.equal((await m.code({ ...m.demande, redirect_uri: u })).s, 400);
  }
  assert.equal((await m.code({ ...m.demande, client_id: `${m.id.split('.')[0]}.faux` })).s, 400);
  assert.equal((await m.code({ ...m.demande, code_challenge_method: 'plain' })).s, 400);
  assert.equal((await m.code({ ...m.demande, resource: 'https://autre.fr/mcp' })).s, 400);
  assert.equal((await m.api('POST', '/api/claude/autoriser', { accepter: true, demande: m.demande }, false)).s, 401);
});
test('refuser et couper l’accès', async () => {
  const m = await monter();
  const r = await m.api('POST', '/api/claude/autoriser', { accepter: false, demande: m.demande });
  assert.equal(new URL(r.j.url).searchParams.get('error'), 'access_denied');
  const t = (await m.echange(await m.code())).j;
  await m.api('POST', '/api/claude/retirer', {});
  assert.equal((await m.mcp(t.access_token)).status, 401);
  assert.equal((await m.jetons({ grant_type: 'refresh_token', refresh_token: t.refresh_token, client_id: m.id })).s, 400);
});
test('un inconnu ne peut provoquer aucune écriture', async () => {
  const m = await monter();
  const n = m.ecrits.n;
  await m.echange('faux');
  await m.jetons({ grant_type: 'refresh_token', refresh_token: 'faux', client_id: m.id });
  await m.mcp('faux');
  await m.pub('POST', '/oauth/register', 'pas du json');
  assert.equal(m.ecrits.n, n);
});
