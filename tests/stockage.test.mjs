import test from 'node:test';
import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import { stockageNetlify } from '../serveur/stockage.mjs';
import { creerApp } from '../serveur/app.mjs';
/** Imite Netlify : l'accès obtenu avec getStore se périme, il faut en redemander un. */
function faux() {
  const m = new Map();
  let n = 0;
  const h = { t: 0 };
  const D = 60;
  const getStore = () => {
    const fin = h.t + D;
    const ok = () => {
      if (h.t > fin) throw new Error('Failed to decode token: Token expired');
    };
    return {
      async getWithMetadata(k) {
        ok();
        const x = m.get(k);
        return x ? { data: x.d, etag: x.e } : null;
      },
      async set(k, d, o = {}) {
        ok();
        const x = m.get(k);
        if ((o.onlyIfNew && x) || (o.onlyIfMatch && x?.e !== o.onlyIfMatch)) return { modified: false };
        m.set(k, { d, e: `"${++n}"` });
        return { modified: true };
      },
      async list({ prefix }) {
        ok();
        return { blobs: [...m.keys()].filter((k) => k.startsWith(prefix)).map((key) => ({ key })) };
      },
      async delete(k) {
        ok();
        m.delete(k);
      },
    };
  };
  return { h, getStore };
}
test('le stockage Netlify marche encore quand le premier accès est périmé', async () => {
  const f = faux();
  const s = stockageNetlify(f.getStore);
  assert.equal(await s.ecrire('a', 'x', null), true);
  f.h.t = 5000;
  const r = await s.lire('a');
  assert.equal(r.texte, 'x');
  assert.equal(await s.ecrire('a', 'y', r.etag), true);
  assert.deepEqual(await s.lister('a'), ['a']);
  await s.supprimer('a');
  assert.equal(await s.lire('a'), null);
});
test('l’app répond toujours après une longue attente sur le même serveur', async () => {
  const f = faux();
  const app = creerApp({
    stockage: stockageNetlify(f.getStore),
    env: { CLE_CHIFFREMENT: randomBytes(32).toString('base64'), CODE_INSTALLATION: 'C' },
  });
  const q = () => app.traiter(new Request('https://p.exemple/api/acces'));
  assert.equal((await q()).status, 200);
  f.h.t = 9999;
  assert.equal((await q()).status, 200);
});
