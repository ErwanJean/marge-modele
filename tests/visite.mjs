// Visite toute l'app comme quelqu'un qui touche à tout : chaque page, chaque lien interne, chaque fenêtre. À lancer à la main : npm run apercu && node tests/visite.mjs
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)('playwright');
const U = new URL('../apercu/index.html', import.meta.url).href;
const b = await chromium.launch();
const soucis = [];
const bilan = [];
const PAGES = [
  '/',
  '/operations',
  '/operations/commerces',
  '/operations/a-classer',
  '/budget',
  '/budget/2027-01',
  '/previsions',
  '/bilan',
  '/bilan/revenus',
  '/bilan/periodes',
  '/comptes',
  '/bourse',
  '/conseiller',
  '/regler',
  '/reglages/banques',
  '/reglages/credit',
  '/reglages/documents',
  '/reglages/regles',
  '/reglages/alertes',
  '/reglages/widget',
  '/reglages/claude',
  '/reglages/apparence',
  '/reglages/securite',
  '/reglages/donnees',
  '/reglages/mode-d-emploi',
];
const SAUTER =
  /Télécharger|effacer|Me déconnecter|Déconnecter|Couper l’accès|Activer sur cet appareil|Copier|Créer une clé|Créer une nouvelle clé|Actualiser|Lire mes|Relier|Demander à Claude|Une idée|Chercher/i;
await Promise.all(
  [
    ['pc', { viewport: { width: 1360, height: 860 } }],
    ['tel', { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true }],
  ].map(async ([nom, o]) => {
    const p = await (await b.newContext({ ...o, locale: 'fr-FR', timezoneId: 'Europe/Paris' })).newPage();
    p.setDefaultTimeout(1500);
    let ici = '';
    p.on('pageerror', (e) => soucis.push(`${nom} ${ici} : ${e.message}`));
    p.on('popup', (x) => x.close());
    await p.goto(U);
    const vus = new Set();
    const file = [...PAGES];
    let touches = 0;
    const aller = async (h) => {
      ici = h;
      await p.keyboard.press('Escape').catch(() => {});
      await p.evaluate((x) => {
        location.hash = '/vide-exprès';
        location.hash = x;
      }, h);
      await p.waitForTimeout(110);
    };
    while (file.length && vus.size < 60) {
      const h = file.shift();
      if (vus.has(h)) continue;
      vus.add(h);
      await aller(h);
      const e = await p.evaluate(() => {
        const v = document.querySelector('dialog[open], .fenetre') || document.querySelector('main');
        return {
          titre: (document.querySelector('main h1') || document.querySelector('main'))?.textContent.trim().slice(0, 60),
          vide: !v || v.textContent.trim().length < 20,
          deborde: document.documentElement.scrollWidth > innerWidth + 1,
          faux: /undefined|NaN|\[object|null €|Invalid Date/.exec(document.body.innerText)?.[0],
          liens: [...document.querySelectorAll('a[href^="#/"]')].map((a) => a.getAttribute('href').slice(1)),
          sansNom: [...document.querySelectorAll('button, a, input:not([type=hidden]), select')].filter(
            (x) => x.offsetParent && !(x.textContent.trim() || x.getAttribute('aria-label') || x.labels?.length || x.title),
          ).length,
        };
      });
      if (e.vide) soucis.push(`${nom} ${h} : page vide`);
      if (e.deborde) soucis.push(`${nom} ${h} : déborde`);
      if (e.faux) soucis.push(`${nom} ${h} : affiche « ${e.faux} »`);
      if (e.sansNom) soucis.push(`${nom} ${h} : ${e.sansNom} commande sans nom`);
      for (const l of e.liens)
        if (!vus.has(l) && !file.includes(l) && !/operations\/(categorie|voir|autour|periode)/.test(l)) file.push(l);
      for (const t of ['categorie', 'voir', 'autour', 'periode']) {
        const l = e.liens.find((x) => x.includes(`operations/${t}`));
        if (l && ![...vus, ...file].some((x) => x.includes(`operations/${t}`))) file.push(l);
      }
      // chaque bouton de la page, une fois : il doit réagir sans erreur
      const n = Math.min(14, await p.locator('main button:visible').count());
      const B = [
        ...new Set(
          await p
            .locator('main button:visible')
            .evaluateAll((L) => L.map((x) => (x.getAttribute('aria-label') || x.textContent).trim())),
        ),
      ]
        .filter((t) => t && !SAUTER.test(t))
        .slice(0, n);
      for (const t of B) {
        await aller(h);
        const x = p.locator('main').getByRole('button', { name: t, exact: true }).first();
        if (!(await x.count())) continue;
        try {
          await x.click({ timeout: 700 });
          touches++;
          await p.waitForTimeout(50);
          const f = await p.evaluate(() => /undefined|NaN|\[object|Invalid Date/.exec(document.body.innerText)?.[0]);
          if (f) soucis.push(`${nom} ${h}, « ${t.slice(0, 40)} » : affiche ${f}`);
        } catch {
          /* caché par une fenêtre ou désactivé */
        }
      }
    }
    bilan.push(`${nom} : ${vus.size} écrans, ${touches} boutons`);
  }),
);
await b.close();
console.log(bilan.join('\n'));
console.log([...new Set(soucis)].join('\n') || 'Aucun souci');
assert.equal(soucis.length, 0);
