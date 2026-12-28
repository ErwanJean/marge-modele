// Un regard sur chaque page, avec les données inventées de l'aperçu : captures, accessibilité, débordements.
// npm run regard            toutes les pages, captures dans regard/
// npm run regard -- /budget une seule page
// L'aperçu doit être construit : le script npm s'en charge.
import { mkdirSync } from 'node:fs';
import { createRequire } from 'node:module';
import { fileURLToPath, pathToFileURL } from 'node:url';

const exiger = createRequire(import.meta.url);
const { chromium } = exiger('playwright');
const racine = fileURLToPath(new URL('..', import.meta.url));
const AXE = exiger.resolve('axe-core/axe.min.js');
const PAGES = [
  '/',
  '/operations',
  '/operations/trier',
  '/operations/commerces',
  '/bilan',
  '/bilan/revenus',
  '/bilan/periodes',
  '/budget',
  '/previsions',
  '/comptes',
  '/bourse',
  '/conseiller',
  '/regler',
  '/reglages/documents',
  '/reglages/credit',
  '/reglages/widget',
  '/reglages/claude',
  '/reglages/regles',
  '/reglages/donnees',
];
const ECRANS = [
  ['pc-clair', 1360, 900, 'light'],
  ['pc-sombre', 1360, 900, 'dark'],
  ['tel-clair', 390, 844, 'light'],
  ['tel-sombre', 390, 844, 'dark'],
];
const demandees = process.argv.slice(2);
const pages = demandees.length ? demandees : PAGES;
const sortie = `${racine}regard/`;
mkdirSync(sortie, { recursive: true });

const b = await chromium.launch();
let vues = 0;
let soucis = 0;
const dire = (...x) => {
  soucis++;
  console.log(...x);
};
await Promise.all(
  ECRANS.map(async ([nom, width, height, colorScheme]) => {
    const p = await b.newPage({ viewport: { width, height }, locale: 'fr-FR', colorScheme });
    p.on('pageerror', (e) => dire(nom, 'erreur', e.message));
    await p.goto(`${pathToFileURL(`${racine}apercu/index.html`)}`);
    await p.addScriptTag({ path: AXE });
    for (const h of pages) {
      await p.evaluate((x) => {
        location.hash = x;
      }, h);
      await p.waitForTimeout(1300);
      await p.screenshot({ path: `${sortie}${nom}${h.replaceAll('/', '-').replace(/-$/, '-accueil')}.png` });
      if (await p.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1)) dire(nom, h, 'déborde en largeur');
      const r = await p.evaluate(() => globalThis.axe.run(document, { runOnly: ['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa'] }));
      for (const v of r.violations)
        dire(nom, h, v.id, v.nodes.length, v.nodes[0].html.slice(0, 120), v.nodes[0].any[0]?.message || '');
      vues++;
    }
  }),
);
await b.close();
console.log(`${vues} vues, ${soucis ? `${soucis} soucis` : 'aucun souci'}. Captures dans regard/`);
process.exit(soucis ? 1 : 0);
