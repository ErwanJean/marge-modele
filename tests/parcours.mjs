// Parcours complet dans un vrai navigateur, contre une fausse banque. À lancer à la main : npm run build && node tests/parcours.mjs
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { generateKeyPairSync } from 'node:crypto';
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fausseBanque, op } from './fausse-banque.mjs';
const { chromium } = createRequire(import.meta.url)('playwright');
const D = mkdtempSync(join(tmpdir(), 'palier-'));
const VUES = process.env.VUES || D;
const PORT = 8799;
const U = `http://localhost:${PORT}`;
const MDP = 'une phrase assez longue';
const jour = (n) => new Date(Date.now() - n * 86400e3).toISOString().slice(0, 10);
const { publicKey, privateKey } = generateKeyPairSync('rsa', {
  modulusLength: 2048,
  publicKeyEncoding: { type: 'spki', format: 'pem' },
  privateKeyEncoding: { type: 'pkcs8', format: 'pem' },
});
const appId = 'cf589be3-3755-465b-a8df-a90a16a31403';
const pem = join(D, `${appId}.pem`);
writeFileSync(pem, privateKey);
const banque = fausseBanque({
  appId,
  publique: publicKey,
  operations: [
    op(jour(1), -23.4, 'CARREFOUR CITY'),
    op(jour(2), -12.9, 'BOULANGERIE LOUISE'),
    op(jour(3), 1100, 'GRATIFICATION STAGE'),
    op(jour(6), -34.8, 'CARREFOUR CITY'),
    op(jour(7), -33, 'ZELKOV 33'),
    op(jour(9), -16, 'QUIBBLE'),
    op(jour(9), -9.5, 'VRONSKI'),
    op(jour(8), -22, 'RELAIS DE LA PLAGE'),
  ],
  soldes: [{ balance_type: 'ITBD', balance_amount: { currency: 'EUR', amount: '812.55' }, reference_date: jour(0) }],
});
const cours = (u) => {
  const d = Math.floor(Date.now() / 86400e3);
  const x = decodeURIComponent(u.pathname.split('/').at(-1));
  const n = { '5y': 1200, '1y': 250, '1mo': 22, '1d': 30 }[u.searchParams.get('range')] || 22;
  return u.pathname.includes('/search')
    ? { quotes: [{ symbol: 'AIR.PA', quoteType: 'EQUITY', longname: 'Avions Exemple', exchDisp: 'Paris' }] }
    : {
        chart: {
          result: [
            {
              meta: { regularMarketPrice: 100, currency: 'EUR', longName: x },
              timestamp: Array.from({ length: n }, (_, i) => (d - n + i) * 86400),
              indicators: { quote: [{ close: Array.from({ length: n }, (_, i) => 100 + (i % 20)) }] },
            },
          ],
        },
      };
};
const sb = createServer(async (q, r) => {
  if (/^\/v[18]\/finance/.test(q.url)) return r.writeHead(200).end(JSON.stringify(cours(new URL(q.url, 'http://b'))));
  const m = [];
  for await (const c of q) m.push(c);
  const x = await banque.f(`http://b${q.url}`, {
    method: q.method,
    headers: q.headers,
    body: m.length ? Buffer.concat(m).toString() : undefined,
  });
  r.writeHead(x.status).end(await x.text());
});
await new Promise((f) => sb.listen(0, f));
const srv = spawn('node', [new URL('../serveur/local.mjs', import.meta.url).pathname], {
  env: {
    ...process.env,
    PORT,
    PALIER_DONNEES: join(D, 'donnees'),
    BANQUE_URL: `http://localhost:${sb.address().port}`,
    COURS_URL: `http://localhost:${sb.address().port}`,
  },
});
let sortie = '';
srv.stdout.on('data', (x) => (sortie += x));
srv.stderr.on('data', (x) => (sortie += x));
for (let i = 0; i < 50 && !/http/.test(sortie); i++) await new Promise((f) => setTimeout(f, 100));
const code = sortie.match(/installation : (\w+)/)?.[1];
const b = await chromium.launch();
const erreurs = [];
let etape = 'démarrage';
const E = (t) => {
  etape = t;
  console.log('·', t);
};
const cx = await b.newContext({
  viewport: { width: 1360, height: 860 },
  locale: 'fr-FR',
  timezoneId: 'Europe/Paris',
  acceptDownloads: true,
});
const p = await cx.newPage();
p.setDefaultTimeout(6000);
p.on('pageerror', (e) => erreurs.push(`${etape} : ${e.message}`));
p.on(
  'console',
  (m) => m.type() === 'error' && !/401|429|ERR_INTERNET_DISCONNECTED/.test(m.text()) && erreurs.push(`${etape} : ${m.text()}`),
);
const avis = (t) => p.locator('.avis', { hasText: t }).waitFor({ timeout: 8000 });
const lien = async (n) => {
  const f = p.getByRole('button', { name: 'Fermer les réglages' });
  if (await f.count()) {
    await f.click();
    await f.waitFor({ state: 'detached' });
  }
  await p.locator('.cadre > nav').getByRole('link', { name: n }).click();
};
const reglage = async (n) => {
  if (!(await p.locator('.fenetre').count())) await lien('Réglages');
  await p.locator('.fenetre-menu').getByRole('link', { name: n }).click();
};
const vue = (n) => p.screenshot({ path: join(VUES, `p-${n}.png`) });
const bouton = (n, d = p) => d.getByRole('button', { name: n, exact: true });
try {
  E('installation');
  await p.goto(U);
  await p.getByLabel('Code d’installation').fill('faux');
  await p.getByLabel('Mot de passe', { exact: true }).fill(MDP);
  await p.getByLabel('Encore une fois').fill(MDP);
  await bouton('Créer mon espace').click();
  await p.getByText('Code ou mot de passe incorrect').waitFor();
  await vue('installer');
  await p.getByLabel('Code d’installation').fill(code);
  await bouton('Créer mon espace').click();
  await p.getByText('Bienvenue').waitFor();
  await vue('vide');
  E('revenu');
  await p.getByRole('link', { name: /Ton revenu/ }).click();
  await p.getByLabel('Montant net par mois').fill('1100');
  await bouton('Enregistrer').click();
  await avis('Revenu enregistré');
  await bouton('Ajouter').click();
  await p.getByRole('button', { name: /Un revenu/ }).click();
  await p.getByLabel('Nom', { exact: true }).fill('Job d’été');
  await p.getByLabel('Montant net par mois').fill('1400');
  await p.getByLabel('Premier jour').fill('2099-07-01');
  await p.getByLabel('C’est signé').uncheck();
  await bouton('Enregistrer').click();
  await p
    .getByText(/pas sûr/)
    .first()
    .waitFor();
  await vue('revenus');
  E('coupure de réseau');
  const noter = async (titre) => {
    await p.evaluate(() => (location.hash = '/regler'));
    await bouton('Ajouter').click();
    await p.getByRole('textbox', { name: 'Quoi' }).fill(titre);
    await bouton('Enregistrer').click();
  };
  await p.waitForTimeout(1500); // les autres pages se chargent en silence : elles doivent s'ouvrir sans réseau
  await cx.setOffline(true);
  await noter('Écrit sans réseau');
  await avis('Pas de connexion internet. Refais ton dernier changement');
  await p.locator('.tache', { hasText: 'Écrit sans réseau' }).waitFor({ state: 'detached' }); // l'écran ne garde pas ce que le serveur n'a pas reçu
  await cx.setOffline(false);
  await noter('Écrit avec réseau');
  await p.locator('.tache', { hasText: 'Écrit avec réseau' }).waitFor();
  await p.waitForTimeout(500);
  await p.reload();
  await p.locator('.tache', { hasText: 'Écrit avec réseau' }).waitFor();
  assert.equal(await p.locator('.tache', { hasText: 'Écrit sans réseau' }).count(), 0);
  await p.locator('.tache-corps', { hasText: 'Écrit avec réseau' }).click();
  await bouton('Supprimer').click();
  await p.locator('.tache', { hasText: 'Écrit avec réseau' }).waitFor({ state: 'detached' });
  E('crédit');
  await reglage('Crédit');
  for (const [n, v] of [
    ['Montant emprunté', '10000'],
    ['Taux', '2'],
    ['Argent reçu le', '2026-01-10'],
    ['Durée avant le remboursement', '24'],
    ['Durée du remboursement', '48'],
    ['Assurance avant le remboursement', '2'],
    ['Assurance pendant le remboursement', '3'],
  ])
    await p.getByLabel(n, { exact: true }).fill(v);
  await bouton('Enregistrer').click();
  await avis('Crédit enregistré');
  await vue('credit');
  await lien('Prévisions');
  await p.getByRole('heading', { name: /Avant le remboursement/ }).waitFor();
  await p.getByRole('heading', { name: /Pendant le remboursement/ }).waitFor();
  E('banque, configuration');
  await reglage('Banques');
  await vue('banque-guide');
  await p.getByLabel('Clé privée').setInputFiles(pem);
  await p.waitForFunction((id) => [...document.querySelectorAll('input')].some((i) => i.value === id), appId);
  assert.equal(await p.getByLabel('Identifiant de l’application').inputValue(), appId);
  await bouton('Enregistrer').click();
  await avis('Accès enregistré');
  E('banque, liaison');
  await cx.route('https://banque.exemple/**', (r) => {
    const u = new URL(r.request().url());
    return r.fulfill({
      status: 302,
      headers: { location: `${u.searchParams.get('retour')}?state=${u.searchParams.get('state')}&code=bon-code` },
    });
  });
  await bouton('Relier une banque').click();
  await p.getByRole('button', { name: /BNP Paribas/ }).click();
  await avis('opérations reçues');
  await p.getByText('Lu le').waitFor();
  await vue('banques');
  assert.equal(new URL(p.url()).pathname, '/');
  E('accueil');
  await lien('Accueil');
  await p.locator('.heros-montant').waitFor();
  await vue('accueil');
  await p.locator('.heros').click();
  await p.getByText('Il te reste').waitFor();
  await vue('explication');
  await bouton('Fermer').click();
  await p.getByRole('heading', { name: 'À venir' }).waitFor();
  const r = p.getByRole('slider', { name: /Dépenses du mois/ });
  await r.focus();
  await p.keyboard.press('ArrowLeft');
  assert.match(await r.getAttribute('aria-valuetext'), /€/);
  E('cartes de l’accueil');
  await p
    .locator('.carte-banque', { hasText: 'BNP' })
    .getByText(/812,55/)
    .waitFor();
  await p.locator('.carte-banque').first().click();
  await p.getByText('Tu possèdes').waitFor();
  E('ranger une opération');
  await lien('Opérations');
  await p.getByRole('button', { name: /Boulangerie Louise/ }).click();
  await p.locator('.volet-detail').getByLabel('Catégorie').selectOption('restos');
  await avis('Rangé dans Restos');
  await p
    .getByRole('button', { name: /Carrefour City/ })
    .first()
    .click();
  await p.locator('.volet-detail').getByLabel('Catégorie').selectOption('sorties');
  await avis('Rangé dans Loisirs');
  const nb = () => p.locator('.jour .ligne-sous', { hasText: 'Loisirs' }).count();
  assert.equal(await nb(), 1);
  assert.equal(await p.locator('.memes input:checked').count(), 0);
  await vue('memes');
  await p.locator('.memes input').first().check();
  await bouton('Ranger cette opération dans Loisirs').click();
  await avis('opération rangée');
  assert.equal(await nb(), 2);
  await bouton('Annuler').click();
  await p.waitForFunction(
    () => [...document.querySelectorAll('.jour .ligne-sous')].filter((x) => /Loisirs/.test(x.textContent)).length === 1,
  );
  await p.locator('.volet-detail').getByLabel('Note').fill('Pour la soirée');
  await p.locator('.volet-detail').getByLabel('Catégorie').selectOption('courses');
  await avis('Rangé dans Courses');
  await p.getByLabel('Toujours ranger ce nom dans Courses').check();
  await avis('ira toujours');
  await p.getByLabel('Toujours ranger ce nom dans Courses').uncheck();
  await avis('Règle supprimée');
  assert.ok((await p.locator('.logotype img').count()) > 0);
  assert.ok(
    await p
      .locator('.logotype img')
      .first()
      .evaluate((i) => i.decode().then(() => i.naturalWidth > 20)),
  );
  E('je ne sais pas ce que c’est, et une supposition');
  await p
    .getByRole('button', { name: /À classer/ })
    .first()
    .click();
  await p.getByRole('button', { name: /Zelkov 33/ }).click();
  await p.getByText('Marge ne reconnaît pas ce nom.').waitFor();
  await p.getByText('Tu ne sais plus ce que c’est ?').click();
  await p.getByRole('link', { name: /conteste auprès de ta banque/ }).waitFor();
  await vue('inconnue');
  await p.locator('.volet-detail').getByLabel('Catégorie').selectOption('inconnue');
  await avis('Rangé dans Non reconnues');
  await p.getByRole('button', { name: /Relais De La Plage/ }).click();
  await p.getByText(/Le mot « relais » fait penser à Voiture/).waitFor();
  await vue('devinee');
  await bouton('Oui, c’est Voiture').click();
  await avis('Rangé dans Voiture');
  await p.getByText('Rangée par toi.').waitFor();
  await p.getByRole('button', { name: 'Tout', exact: true }).click();
  E('tout ranger d’un trait');
  await bouton('Fermer le détail').click();
  await p
    .locator('.volet-detail')
    .getByRole('heading', { name: /Cette sélection|20\d\d|[A-ZÉ]/ })
    .first()
    .waitFor();
  await p.evaluate(() => {
    location.hash = '/operations/trier';
  });
  await p.locator('.trier').waitFor();
  const nT = await p.locator('.trier-tete .aide').textContent();
  assert.match(nT, /Encore \d/);
  await vue('trier');
  await p.keyboard.press('ArrowRight');
  await p.locator('.trier-carte').getByLabel('Note').fill('Repas 12 à deux');
  await p.locator('.tuile', { hasText: 'Restos' }).click();
  await avis(': Restos');
  assert.equal(await p.evaluate(() => document.activeElement.tagName), 'H1', 'le bouton touché ne garde pas son cadre');
  await p.waitForFunction(() => document.querySelector('.trier-carte input').value === ''); // la note ne passe pas au suivant
  await p.waitForFunction((x) => document.querySelector('.trier-tete .aide').textContent !== x, nT);
  await bouton('Annuler').click();
  await p.waitForFunction((x) => document.querySelector('.trier-tete .aide').textContent === x, nT);
  await p.keyboard.press('1');
  await avis(': Courses');
  for (let i = 0; i < 6 && !(await p.getByText('Tout est rangé').count()); i++) {
    await p.waitForTimeout(150);
    if (await p.getByText('Tout est rangé').count()) break;
    await bouton('Je ne sais pas').click();
  }
  await p.getByText('Tout est rangé').waitFor();
  await vue('trie');
  await p.getByRole('link', { name: 'Quitter le rangement' }).click();
  E('le détail suit le défilement');
  await p.getByRole('button', { name: /Boulangerie Louise/ }).click();
  await p.addStyleTag({ content: '.volet { min-height: 3000px; }' });
  await p.evaluate(() => window.scrollTo(0, 1500));
  await p.waitForTimeout(150);
  assert.ok(
    await p.evaluate(() => {
      const r = document.querySelector('.volet-detail').getBoundingClientRect();
      return r.top >= -1 && r.top < 60;
    }),
  );
  await p.evaluate(() => window.scrollTo(0, 0));
  E('par commerce');
  await p.getByLabel('Affichage').selectOption('nom');
  await p.locator('.commerces .ligne', { hasText: 'Carrefour City' }).click();
  await p.locator('.volet-detail').getByText('2 fois depuis').waitFor();
  await p.locator('.volet-detail').getByLabel('Catégorie').selectOption('sorties');
  await bouton('Ranger cette opération dans Loisirs').click();
  await avis('rangée dans Loisirs');
  await vue('commerce');
  await p.getByLabel(/que tu as rangée/).check();
  await bouton('Ranger cette opération dans Loisirs').click();
  await p.locator('.volet-detail').getByText('Chaque passage').waitFor();
  await p.waitForFunction(() =>
    /^Loisirs$/.test(
      [...document.querySelectorAll('.commerces .ligne')]
        .find((x) => /Carrefour/.test(x.textContent))
        .querySelector('.ligne-sous').textContent,
    ),
  );
  await bouton('Annuler').click();
  await p.locator('.volet-detail').getByRole('button', { name: /34,80/ }).click();
  await p.locator('.volet-detail').getByLabel('Note').waitFor();
  assert.equal(await p.getByLabel('Affichage').inputValue(), 'date');
  assert.match(await p.locator('[data-repere]').textContent(), /34,80/);
  E('aller à une autre du même nom');
  await p.getByPlaceholder('Un commerçant, un montant…').fill('34,80');
  await p.locator('.volet-detail .memes').getByRole('button', { name: /23,40/ }).click();
  await p.waitForFunction(() => /23,40/.test(document.querySelector('[data-repere]')?.textContent || ''));
  assert.equal(await p.getByPlaceholder('Un commerçant, un montant…').inputValue(), '');
  assert.ok(
    await p.locator('[data-repere]').evaluate((e) => {
      const r = e.getBoundingClientRect();
      return r.top >= 0 && r.bottom <= innerHeight;
    }),
  );
  E('renommer');
  await bouton('Renommer').click();
  await p.getByRole('dialog').getByLabel('Nom').fill('Épicerie du coin');
  await bouton('Enregistrer', p.getByRole('dialog')).click();
  await avis('Renommé en');
  await p.locator('.jour .ligne', { hasText: 'Épicerie du coin' }).first().waitFor();
  await bouton('Annuler').click();
  await p.locator('.jour .ligne', { hasText: 'Carrefour City' }).first().waitFor();
  E('ajout à la main');
  await bouton('Ajouter une opération').click();
  const f = p.getByRole('dialog');
  await f.getByLabel('Montant').fill('7,5'.replace(',', '.'));
  await f.getByLabel('Nom').fill('Marché');
  await bouton('Ajouter', f).click();
  await avis('Opération ajoutée');
  await p.getByRole('button', { name: /Marché/ }).click();
  await p.getByText('Plus de détails').click();
  await bouton('Supprimer cette opération').click();
  await avis('Opération supprimée');
  await bouton('Annuler').click();
  await p.getByRole('button', { name: /Marché/ }).waitFor();
  E('import');
  await bouton('Importer').click();
  const csv = join(D, 'account-statement.csv');
  writeFileSync(
    csv,
    `Type,Product,Started Date,Completed Date,Description,Amount,Fee,Currency,State,Balance\nCARD_PAYMENT,Current,${jour(4)} 10:00:00,${jour(4)} 11:00:00,Netflix,-13.49,0.00,EUR,COMPLETED,86.51\nTOPUP,Current,${jour(5)} 10:00:00,${jour(5)} 11:00:00,Recharge,100.00,0.00,EUR,COMPLETED,100.00\n`,
  );
  await p.getByLabel('Fichier du relevé').setInputFiles(csv);
  await p.getByText('Revolut : 2 nouvelles').waitFor();
  await vue('import');
  await bouton('Importer', p.getByRole('dialog')).click();
  await avis('2 opérations ajoutées');
  await bouton('Importer').click();
  await p
    .getByLabel('Fichier du relevé')
    .setInputFiles({ name: 'x.pdf', mimeType: 'application/pdf', buffer: Buffer.from('%PDF-1.7 ...') });
  await p.getByText('Ce PDF n’a pas pu être lu').waitFor();
  await bouton('Fermer').click();
  E('budget');
  await lien('Budget');
  await bouton('Me proposer un budget').click();
  await p.getByText('de marge').first().waitFor();
  if (await p.getByText('Trajet et repas du midi').count()) await p.getByText('Trajet et repas du midi').click();
  await bouton('Voiture').click();
  await p.getByLabel('Aller-retour').fill('80');
  await bouton('Navigo').click();
  await p.getByLabel('Trajets en voiture, en plus').fill('2');
  await bouton('Voiture').click();
  await vue('proposition');
  await bouton('Enregistrer', p.getByRole('dialog')).click();
  await avis(/Budget de .* enregistré/);
  await p.getByText('Le jour de ta paie').waitFor();
  await p
    .getByRole('button', { name: /Changer/ })
    .first()
    .click();
  await p.getByLabel('À mettre de côté, sur ton livret').fill('90');
  await bouton('Enregistrer', p.getByRole('dialog')).click();
  await avis('Plan enregistré');
  await p.getByText(/Vire 90/).waitFor();
  await p.locator('.budget').first().click();
  await p.getByRole('dialog').getByLabel('Montant par mois').fill('150');
  await bouton('Enregistrer', p.getByRole('dialog')).click();
  await avis('par mois');
  await vue('budget');
  E('dépense fixe');
  await p.getByRole('button', { name: /Dépenses fixes/ }).click();
  await bouton('Ajouter', p.getByRole('dialog')).click();
  const x = p.getByRole('dialog', { name: 'Nouvelle dépense fixe' });
  await x.getByLabel('Nom').fill('Salle de sport');
  await x.getByLabel('Montant').fill('25');
  await x.getByLabel('Jour du mois').fill('10');
  await bouton('Enregistrer', x).click();
  await avis('Dépense fixe enregistrée');
  await p.getByRole('button', { name: /Salle de sport/ }).waitFor();
  await vue('fixes');
  await bouton('Fermer').click();
  await p.getByRole('button', { name: /Cagnottes/ }).click();
  await bouton('Nouvelle cagnotte').click();
  const y = p.getByRole('dialog', { name: 'Nouvelle cagnotte' });
  await y.getByLabel('Nom').fill('Permis');
  await y.getByLabel('À atteindre').fill('800');
  await bouton('Enregistrer', y).click();
  await avis('Cagnotte enregistrée');
  await p.getByRole('button', { name: /Permis/ }).waitFor();
  await vue('cagnottes');
  await bouton('Fermer').click();
  await p.getByRole('button', { name: /À quoi sert Budget/ }).click();
  await p.getByText('Un budget est une limite, pas un solde').waitFor();
  await bouton('Fermer').click();
  E('prévisions');
  await lien('Prévisions');
  await p.getByRole('slider', { name: /Je dépense chaque mois/ }).focus();
  await p.keyboard.press('ArrowRight');
  await p.getByText('Annuler l’essai').click();
  await bouton('Ajouter').click();
  await p.getByRole('button', { name: /Un loyer/ }).click();
  await p.getByRole('dialog').getByLabel('Montant').fill('400');
  await bouton('Enregistrer', p.getByRole('dialog')).click();
  await avis('Changement enregistré');
  await p.getByText('Loyer', { exact: true }).first().waitFor();
  await p.getByRole('switch', { name: /Compter Loyer/ }).uncheck();
  await p.locator('.eteinte').waitFor();
  await bouton('Modifier', p.locator('#planb')).click();
  await p.getByRole('dialog').getByLabel('École à payer toi-même').fill('9000');
  await vue('planb');
  await bouton('Enregistrer', p.getByRole('dialog')).click();
  await avis('Hypothèses enregistrées');
  await p.locator('#planb', { hasText: 'd’école' }).waitFor();
  await p.getByText('Le calcul, mois par mois').click();
  await p.locator('.bande', { hasText: 'Job d’été' }).count();
  await p.getByRole('slider', { name: 'Ton argent, mois par mois' }).focus();
  await p.keyboard.press('ArrowRight');
  assert.ok((await p.locator('.cle-date text').count()) >= 11, 'un montant tous les deux mois sur deux ans');
  await bouton('1 an').click();
  await p.waitForFunction(() => document.querySelectorAll('.cle-date').length === 6);
  await vue('previsions');
  await bouton('Voir année par année').click();
  await p.getByText('Reste à rembourser').waitFor();
  await vue('echeancier');
  await bouton('Fermer').click();
  E('comptes');
  await lien('Comptes');
  await p
    .locator('.etablissement', { hasText: 'Revolut' })
    .getByRole('button', { name: /Compte courant/ })
    .waitFor();
  await p.getByRole('button', { name: /Ajoute ton livret/ }).click();
  await p.getByRole('dialog').getByLabel('Solde aujourd’hui').fill('250');
  await bouton('Enregistrer', p.getByRole('dialog')).click();
  await avis('Compte enregistré');
  await bouton('Ajouter').first().click();
  await p.getByRole('button', { name: /Un compte ou un livret/ }).click();
  await p.getByRole('dialog').getByLabel('Nom').fill('Carte PASS');
  await p.getByRole('dialog').getByLabel('Type').selectOption('carte');
  await p.getByRole('dialog').getByLabel('Débitée sur').waitFor();
  assert.equal(await p.getByRole('dialog').getByLabel('Solde aujourd’hui').count(), 0);
  await bouton('Enregistrer', p.getByRole('dialog')).click();
  await avis('Compte enregistré');
  await p
    .locator('.etablissement', { hasText: 'BNP' })
    .getByRole('button', { name: /Compte courant/ })
    .click();
  await p
    .getByRole('dialog')
    .getByRole('button', { name: /Carte PASS/ })
    .waitFor();
  await bouton('Fermer').click();
  assert.equal(await p.locator('.etablissement', { hasText: 'Carte PASS' }).count(), 0);
  await bouton('Ajouter').first().click();
  await p.getByRole('button', { name: /Un placement/ }).click();
  await p.getByRole('dialog').getByLabel('Nom').fill('PERCOL');
  await p.getByLabel('Où il est logé').selectOption('Épargne salariale');
  await p.getByLabel('Vaut aujourd’hui').fill('1000');
  await bouton('Enregistrer', p.getByRole('dialog')).click();
  await avis('Placement enregistré');
  await p
    .locator('.etablissement', { hasText: 'Natixis' })
    .getByText(/1.000,00/)
    .first()
    .waitFor();
  assert.ok(
    await p.evaluate(() => {
      const n = (t) =>
        Number(
          t
            .replace(/[^\d,−-]/g, '')
            .replace('−', '-')
            .replace(',', '.'),
        );
      const s = [...document.querySelectorAll('.etablissement-total')].reduce((a, x) => a + n(x.textContent), 0);
      return Math.abs(s - n(document.querySelector('.chiffre').textContent)) < 1;
    }),
  );
  await vue('comptes');
  E('bourse');
  await lien('Bourse');
  await p.getByRole('button', { name: /CAC 40/ }).click();
  await p.getByRole('slider', { name: 'Cours du titre' }).waitFor();
  await bouton('Année').click();
  await p.getByText('en un an').waitFor();
  await vue('cours');
  await bouton('Fermer').click();
  await bouton('Choisir un titre').click();
  await p.getByLabel('Entreprise ou fonds').fill('avions');
  await p.getByRole('button', { name: /Avions Exemple/ }).click();
  await p.getByLabel('J’espère avoir').fill('110');
  await p
    .getByText(/des périodes de 60 jours/)
    .first()
    .waitFor();
  await p.getByLabel('Pourquoi ça monterait').fill('Essai');
  await vue('placer');
  await bouton('Placer', p.getByRole('dialog')).click();
  await avis('Placement fictif créé');
  await p.getByRole('button', { name: /Avions Exemple/ }).click();
  await bouton('Vendre maintenant').click();
  await avis('Vendu au cours du moment');
  await p.getByText('Tes paris terminés').waitFor();
  await vue('bourse');
  E('documents');
  await reglage('Documents');
  const pdf = (L) => {
    const o = [
      '<< /Type /Catalog /Pages 2 0 R >>',
      '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
      '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 600 800] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>',
    ];
    const t = `BT /F1 11 Tf ${L.map((x, i) => `1 0 0 1 40 ${760 - i * 20} Tm (${x}) Tj`).join(' ')} ET`;
    o.push(`<< /Length ${t.length} >>\nstream\n${t}\nendstream`, '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>');
    let d = '%PDF-1.4\n';
    const pos = o.map((x, i) => {
      const n = d.length;
      d += `${i + 1} 0 obj\n${x}\nendobj\n`;
      return n;
    });
    const debut = d.length;
    d += `xref\n0 6\n0000000000 65535 f \n${pos.map((n) => `${String(n).padStart(10, '0')} 00000 n \n`).join('')}trailer << /Size 6 /Root 1 0 R >>\nstartxref\n${debut}\n%%EOF`;
    return Buffer.from(d, 'latin1');
  };
  await p.getByLabel('Documents', { exact: true }).setInputFiles({
    name: 'Studio Test - Bulletin de paie - 2026-06.pdf',
    mimeType: 'application/pdf',
    buffer: pdf([
      'BULLETIN DE PAIE',
      'PERIODE 01.06.2026 30.06.2026',
      'Secu 1 99 01 75 123 456 78',
      'Total Brut 1 200,00',
      'NET A PAYER AVANT IMPOT 1 100,50',
    ]),
  });
  const fi = p.getByRole('dialog');
  await fi.getByText('Voici ce que j’ai lu').waitFor();
  await fi
    .getByText(/1.100,50/)
    .first()
    .waitFor();
  assert.equal(await fi.getByLabel('Organisme').inputValue(), 'Studio Test');
  await vue('document');
  await bouton('Ranger', fi).click();
  await avis('Document rangé');
  await p.getByRole('button', { name: /Studio Test/ }).click();
  await p.getByText('Texte complet').click();
  await p.locator('.texte-brut').waitFor();
  assert.ok(!/123 456/.test(await p.locator('.texte-brut').textContent()));
  await bouton('Fermer').click();
  await p
    .getByLabel('Documents', { exact: true })
    .setInputFiles({ name: 'scan.pdf', mimeType: 'application/pdf', buffer: pdf([' ']) });
  await p.getByText('est une photo').waitFor();
  await vue('documents');
  E('à régler');
  await lien('Conseiller');
  await p.getByRole('heading', { name: 'À régler' }).waitFor();
  await bouton('Ajouter').first().click();
  await p.getByRole('dialog').getByLabel('Quoi').fill('Écrire à la banque');
  await p.getByRole('dialog').getByLabel('Avant le').fill('2099-01-15');
  await bouton('Enregistrer', p.getByRole('dialog')).click();
  await avis('Enregistré');
  await bouton('Marquer comme réglé : Écrire à la banque').click();
  await avis('Réglé');
  await p.getByText('1 chose réglée').waitFor();
  await vue('regler');
  await bouton('Ajouter').first().click();
  await p.getByRole('dialog').getByLabel('Quoi').fill('Rappel');
  await p.getByRole('dialog').getByLabel('Se répète').selectOption('trimestre');
  await bouton('Enregistrer', p.getByRole('dialog')).click();
  await avis('Enregistré');
  await bouton('Marquer comme réglé : Rappel').click();
  await avis('Prochain rappel');
  await p.getByText('Rappel', { exact: true }).waitFor();
  E('périodes');
  await lien('Bilan');
  await p.locator('.barres button').last().click();
  await p.getByText('Où est parti l’argent').waitFor();
  await vue('bilan');
  await bouton('Le détail des rentrées').click();
  await p.getByRole('dialog').getByText('Salaire').waitFor();
  await bouton('Fermer').click();
  await bouton('Ce que j’ai gagné').click();
  await p.getByText('Par employeur').waitFor();
  await p.locator('.parts .part').first().click();
  await p
    .getByRole('dialog')
    .getByText(/\d paies?/)
    .waitFor();
  await vue('revenus');
  await bouton('Fermer').click();
  await bouton('Par période').click();
  await bouton('Ajouter une période').click();
  await p.getByRole('dialog').getByLabel('Nom').fill('Voyage test');
  await p.getByRole('dialog').getByLabel('Début').fill(jour(5));
  await p.getByRole('dialog').getByLabel('Fin').fill(jour(0));
  await bouton('Enregistrer', p.getByRole('dialog')).click();
  await avis('Période enregistrée');
  await p.getByText('Par jour', { exact: true }).waitFor();
  await vue('periodes');
  await p.getByRole('link', { name: /Voir les \d+ opérations/ }).click();
  await bouton(/Voyage test/).waitFor();
  await p.evaluate(() => {
    location.hash = '/previsions';
  });
  await bouton(/Un montant par période|Gérer mes périodes/).click();
  await bouton('Créer une période').click();
  const fp = p.getByRole('dialog');
  await fp.getByLabel('Nom').fill('Futur contrat');
  await fp.getByLabel('Début').fill('2030-01-01');
  await fp.getByLabel('Fin').fill('2030-06-30');
  await fp.getByLabel('À mettre de côté chaque mois').fill('200');
  await fp.getByText(/1.200.€ sur toute la période/).waitFor();
  await bouton('Enregistrer', fp).click();
  await avis('Période enregistrée');
  await p
    .getByRole('dialog')
    .getByText(/200.€ par mois/)
    .waitFor();
  await vue('plan-periodes');
  await bouton('Fermer').click();
  await p.getByRole('slider', { name: /De côté, Futur contrat/ }).fill('300');
  await bouton('Garder ces montants par période').click();
  await avis('Montants enregistrés');
  E('installation en un fichier');
  const lot = {
    name: 'lot.json',
    mimeType: 'application/json',
    buffer: Buffer.from(
      JSON.stringify({
        application: 'palier-lot',
        commandes: [
          {
            t: 'ajouterOps',
            compte: '@bnp',
            lignes: [{ id: 'anc1', date: '2023-02-03', montant: -11.5, libelle: 'Ancienne librairie' }],
          },
          { t: 'poser', liste: 'taches', valeur: { id: 'lot1', titre: 'Tâche du fichier', genre: 'faire', statut: 'ouvert' } },
        ],
      }),
    ),
  };
  await reglage('Documents');
  await p.getByLabel('Documents', { exact: true }).setInputFiles(lot);
  await p.getByText('1 ancienne opération').waitFor();
  await vue('lot');
  await bouton('Installer').click();
  await avis('Tout est installé');
  await lien('Comptes');
  await bouton('Un an').click();
  await p.getByRole('slider', { name: /fin de chaque mois/ }).waitFor();
  await bouton('Ce mois').click();
  await p.getByRole('slider', { name: /jour par jour/ }).waitFor();
  await lien('Accueil');
  await p.keyboard.press('Control+k');
  await p.getByPlaceholder('Un commerçant, un montant…').fill('librairie');
  await p.getByRole('button', { name: /Ancienne librairie/ }).waitFor();
  E('conseiller');
  await lien('Conseiller');
  await p.getByRole('button', { name: 'Où part mon argent' }).waitFor();
  await cx.route('https://claude.ai/**', (r) => r.fulfill({ status: 200, body: 'ok' }));
  const [onglet] = await Promise.all([
    cx.waitForEvent('page'),
    (async () => {
      await p.getByLabel('Ta question').fill('Je tiens ce mois-ci ?');
      await bouton('Demander à Claude').click();
    })(),
  ]);
  assert.match(decodeURIComponent(onglet.url()), /Je tiens ce mois-ci/);
  await onglet.close();
  await p.getByText('En attente de la réponse').waitFor();
  await vue('conseiller');
  E('Claude');
  await reglage('Claude');
  await p.getByText('Relier avec une clé').click();
  await bouton('Créer une clé').click();
  await p.getByText('Cette clé ne s’affichera plus').waitFor();
  await vue('claude');
  const cleC = (await p.locator('details .copier code').first().textContent()).trim();
  const m = await fetch(`${U}/mcp`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', authorization: cleC },
    body: JSON.stringify({
      jsonrpc: '2.0',
      id: 1,
      method: 'tools/call',
      params: { name: 'situation_financiere', arguments: {} },
    }),
  });
  assert.match(JSON.stringify(await m.json()), /1.?100/);
  E('page de discussion');
  await reglage('Claude');
  await p.getByLabel('Adresse de la page').fill('https://claude.ai/artifact/essai');
  await p.getByLabel('Adresse de la page').blur();
  await avis('Discussion reliée');
  await lien('Conseiller');
  assert.equal(
    await p.getByRole('link', { name: 'Discuter avec Claude' }).getAttribute('href'),
    'https://claude.ai/artifact/essai',
  );
  E('règles et mode d’emploi');
  await reglage('Règles');
  await p.getByText('Tes règles').waitFor();
  await vue('regles');
  await reglage('Mode d’emploi');
  await p.getByText('Lire tes banques').click();
  await p.getByText(/plus de 3 heures/).waitFor();
  await reglage('Claude');
  await p.reload();
  await p.getByText(/a lu ta situation/).waitFor();
  await vue('visites');
  E('menu replié');
  await lien('Accueil');
  await bouton('Replier le menu').click();
  await p.locator('.cadre.replie').waitFor();
  await vue('replie');
  await bouton('Déplier le menu').click();
  E('autour d’une dépense');
  const autour = p.getByRole('link', { name: 'Voir les dépenses autour' });
  if (await autour.count()) {
    await autour.click();
    await p.locator('.volet-detail').waitFor();
  }
  E('sombre');
  await reglage('Apparence');
  await bouton('Sombre').click();
  await p.waitForFunction(() => document.documentElement.dataset.mode === 'sombre');
  await bouton('Clair').click();
  E('Windows Hello');
  await reglage('Sécurité');
  const cdp = await cx.newCDPSession(p);
  await cdp.send('WebAuthn.enable');
  await cdp.send('WebAuthn.addVirtualAuthenticator', {
    options: {
      protocol: 'ctap2',
      transport: 'internal',
      hasResidentKey: true,
      hasUserVerification: true,
      isUserVerified: true,
      automaticPresenceSimulation: true,
    },
  });
  await bouton('Activer sur cet appareil').click();
  await avis('Cet appareil peut ouvrir');
  await vue('securite');
  await bouton('Me déconnecter').click();
  await bouton('Face ID ou Windows Hello').click();
  await p.locator('.heros-montant').first().waitFor();
  E('sauvegarde');
  await reglage('Mes données');
  await p.getByText('Tes données sont-elles complètes ?').waitFor();
  await p
    .locator('.sante')
    .first()
    .getByText(/opérations, du/)
    .waitFor();
  await vue('sante');
  const [t] = await Promise.all([p.waitForEvent('download'), bouton('Télécharger une sauvegarde').click()]);
  const sv = join(D, 'sv.json');
  await t.saveAs(sv);
  const o = JSON.parse(readFileSync(sv, 'utf8'));
  assert.ok(JSON.stringify(o).includes('Boulangerie Louise'));
  assert.ok(!JSON.stringify(o).includes('PRIVATE KEY'));
  await bouton('Effacer toutes mes données').click();
  await bouton('Tout effacer').click();
  await avis('Tout est effacé');
  await p.getByLabel('Sauvegarde', { exact: true }).setInputFiles(sv);
  await bouton('Remplacer').click();
  await avis('Sauvegarde restaurée');
  await lien('Opérations');
  await p.getByRole('button', { name: /Boulangerie Louise/ }).waitFor();
  E('second appareil');
  const c2 = await b.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, locale: 'fr-FR' });
  const p2 = await c2.newPage();
  p2.setDefaultTimeout(6000);
  p2.on('pageerror', (e) => erreurs.push(`téléphone : ${e.message}`));
  await p2.goto(U);
  await p2.getByLabel('Mot de passe').fill('mauvais mot de passe');
  await p2.getByRole('button', { name: 'Entrer' }).click();
  await p2.getByText('incorrect').waitFor();
  await p2.screenshot({ path: join(VUES, 'p-tel-entree.png') });
  await p2.getByLabel('Mot de passe').fill(MDP);
  await p2.getByRole('button', { name: 'Entrer' }).click();
  await p2.locator('.heros-montant').waitFor();
  await p2.goto(`${U}/#/operations`);
  await p2.getByRole('button', { name: /Boulangerie Louise/ }).click();
  await p2.getByRole('dialog').getByLabel('Catégorie').waitFor();
  await p2.waitForTimeout(500);
  await p2.screenshot({ path: join(VUES, 'p-tel-detail.png') });
  await p2.getByRole('button', { name: 'Fermer' }).click();
  E('sur le disque, tout est chiffré');
  for (const n of ['coffre', 'serrure']) {
    const x = readFileSync(join(D, 'donnees', 'coffre', n), 'utf8');
    assert.match(x, /^p1(\.[A-Za-z0-9+/=]+){3}$/);
    assert.ok(!/Boulangerie|Gratification|PRIVATE KEY/i.test(x));
  }
  assert.deepEqual(erreurs, []);
  console.log('Parcours complet : réussi');
} catch (e) {
  console.error(`Échec à l’étape « ${etape} » :`, e.message.slice(0, 900), erreurs);
  await p.screenshot({ path: join(VUES, 'echec.png') });
  process.exitCode = 1;
} finally {
  await b.close();
  srv.kill();
  sb.close();
}
