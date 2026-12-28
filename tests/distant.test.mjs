import test from 'node:test';
import assert from 'node:assert/strict';
import { DOMAINE } from '../serveur/logo.mjs';
import { courbeDe } from '../serveur/cours.mjs';
test('seul un vrai nom de site peut donner un logo', () => {
  for (const d of ['zara.com', 'www.la-poste.fr']) assert.ok(DOMAINE.test(d), d);
  for (const d of ['localhost', '127.0.0.1', 'a.b/../c', 'http://x.fr', '', 'x.fr:80', 'x fr.com'])
    assert.ok(!DOMAINE.test(d), d);
});
test('la courbe d’un titre part de la veille pour le jour, du premier point sinon', async () => {
  const f = async () =>
    new Response(
      JSON.stringify({
        chart: {
          result: [
            {
              meta: { regularMarketPrice: 110, chartPreviousClose: 100, currency: 'EUR', shortName: 'X' },
              timestamp: [1, 2, 3],
              indicators: { quote: [{ close: [88, null, 110] }] },
            },
          ],
        },
      }),
    );
  const j = await courbeDe('X', '1d', f);
  assert.equal(j.variation, 10);
  assert.equal(j.points.length, 2);
  assert.equal((await courbeDe('X', '1y', f)).variation, 25);
  assert.equal(await courbeDe('X', '1y', async () => new Response('', { status: 500 })), null);
});
