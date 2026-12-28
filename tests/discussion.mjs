// La page de discussion, avec un faux Claude. À lancer à la main : node tests/discussion.mjs
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)('playwright');
const VUES = process.env.VUES;
const U = new URL('../discussion/index.html', import.meta.url).href;
const FAUX = () => {
  window.appels = [];
  const mcp = {
    callTool: async (s, o, a) => {
      window.appels.push([o, a]);
      if (window.panne) throw { code: window.panne };
      return { result: { content: [{ type: 'text', text: 'Argent disponible : 100 €' }] } };
    },
  };
  const sample = async (m, o) => {
    window.recu = m;
    if (o.signal.aborted) throw { code: 'cancelled' };
    const T = Object.fromEntries(o.tools.map((t) => [t.name, t]));
    window.lu = await T.situation.execute({});
    let fin = 'Tu as 100 €.\n\nAttends ta paie avant un gros achat.';
    if (/tâche/.test(m.at(-1).content))
      fin =
        (await T.ajouter_tache.execute({ titre: 'Écrire à la banque', echeance: '2027-01-08' })) ===
        'Refusé par la personne. Ne réessaie pas.'
          ? 'Je n’ajoute rien.'
          : 'C’est noté.';
    if (/ménage/.test(m.at(-1).content))
      fin = (await T.retirer_documents.execute({
        documents: [
          { id: 'd1', nom: 'Contrat fini' },
          { id: 'd2', nom: 'Vieille paie' },
        ],
      }))
        ? 'Deux fiches retirées.'
        : '';
    if (/longtemps/.test(m.at(-1).content))
      await new Promise((_, non) => o.signal.addEventListener('abort', () => non({ code: 'cancelled' })));
    o.onText({ text: fin, delta: fin });
    return { text: fin, truncated: false };
  };
  window.claude = { use: async (n) => ({ mcp, sample })[n] || null };
};
const b = await chromium.launch();
const erreurs = [];
for (const [nom, o] of [
  ['pc', { viewport: { width: 1100, height: 800 } }],
  ['tel', { viewport: { width: 390, height: 780 }, colorScheme: 'dark', isMobile: true, hasTouch: true }],
]) {
  const p = await (await b.newContext(o)).newPage();
  p.setDefaultTimeout(4000);
  p.on('pageerror', (e) => erreurs.push(e.message));
  await p.addInitScript(FAUX);
  await p.goto(U);
  const vue = (n) => VUES && p.screenshot({ path: `${VUES}/d-${nom}-${n}.png` });
  await vue('accueil');
  await p.getByRole('button', { name: /Où part mon argent/ }).click();
  await p.getByText('Attends ta paie').waitFor();
  await p.getByText('Gardé dans Marge').waitFor();
  let A = await p.evaluate(() => window.appels);
  assert.deepEqual(
    A.map((x) => x[0]),
    ['situation_financiere', 'noter_conseil'],
  );
  assert.equal(A[1][1].question, 'Où part mon argent en ce moment ?');
  assert.match(await p.evaluate(() => window.lu), /100/);
  const poser = async (q) => {
    await p.getByLabel('Ta question').fill(q);
    await p.getByRole('button', { name: 'Envoyer' }).click();
  };
  await poser('Ajoute une tâche');
  await p.getByText('Avant le 2027-01-08').waitFor();
  await vue('accord');
  assert.ok(!(await p.evaluate(() => window.appels)).some((x) => x[0] === 'ajouter_tache'));
  await p.getByRole('button', { name: 'Non' }).click();
  await p.getByText('Je n’ajoute rien').waitFor();
  await poser('Ajoute la tâche');
  await p.getByRole('button', { name: 'Oui' }).click();
  await p.getByText('C’est noté').waitFor();
  assert.ok((await p.evaluate(() => window.appels)).some((x) => x[0] === 'ajouter_tache'));
  await poser('Fais le ménage');
  await p.getByText('Vieille paie').waitFor();
  assert.ok(!(await p.evaluate(() => window.appels)).some((x) => x[0] === 'retirer_document'));
  await p.getByRole('button', { name: 'Oui' }).click();
  await p.getByText('Deux fiches retirées').waitFor();
  assert.deepEqual(
    (await p.evaluate(() => window.appels)).filter((x) => x[0] === 'retirer_document').map((x) => x[1].id),
    ['d1', 'd2'],
  );
  assert.equal(await p.evaluate(() => window.recu.filter((m) => m.role === 'assistant').length), 3);
  await poser('Réfléchis longtemps');
  await p.getByRole('button', { name: 'Arrêter' }).click();
  await p.getByText('Arrêté.').waitFor();
  await p.evaluate(() => {
    window.panne = 'server_not_connected';
  });
  await poser('Et là ?');
  await p.getByText('Marge n’est pas reliée').waitFor();
  assert.equal(await p.getByLabel('Ta question').inputValue(), 'Et là ?');
  assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  await vue('fin');
}
assert.deepEqual(erreurs, []);
await b.close();
console.log('Discussion : réussi');
