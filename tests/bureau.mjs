// Parcours de l'app Windows, dans sa vraie fenêtre. À lancer sur Windows : npm run build, puis node tests/bureau.mjs chemin/palier.exe
import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync } from 'node:fs';
import { createServer } from 'node:http';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const { chromium } = createRequire(import.meta.url)('playwright-core');
const APP = process.argv[2];
const D = mkdtempSync(join(tmpdir(), 'palier-bureau-'));
const VUES = process.env.VUES || D;
const PORT = 8797;
const PALIER = `http://localhost:${PORT}`;
const MDP = 'une phrase assez longue';
const pause = (ms) => new Promise((f) => setTimeout(f, ms));
const E = (t) => console.log('·', t);
mkdirSync(VUES, { recursive: true });

// Un site qui répond, mais qui n'est pas Marge.
const autre = createServer((_, r) => r.writeHead(200, { 'content-type': 'text/html' }).end('<!doctype html><h1>Autre site</h1>'));
await new Promise((f) => autre.listen(0, 'localhost', f));

function lancerServeur() {
  const p = spawn(process.execPath, [fileURLToPath(new URL('../serveur/local.mjs', import.meta.url))], {
    env: { ...process.env, PORT, PALIER_DONNEES: join(D, 'donnees') },
  });
  let sortie = '';
  p.stdout.on('data', (x) => (sortie += x));
  p.stderr.on('data', (x) => (sortie += x));
  return { p, lire: () => sortie };
}
let serveur = lancerServeur();
for (let i = 0; i < 100 && !/http/.test(serveur.lire()); i++) await pause(100);
const code = serveur.lire().match(/installation : (\w+)/)?.[1];
assert.ok(code, serveur.lire());

let app, nav;
async function ouvrirApp() {
  // Chez GitHub, une stratégie Windows ouvre déjà ce port (windows.yml), et elle n'est lue que sans cette variable.
  const port = process.env.CI ? {} : { WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS: '--remote-debugging-port=9223' };
  app = spawn(resolve(APP), [], { env: { ...process.env, ...port } });
  let raison = 'aucune page';
  for (let i = 0; i < 60; i++) {
    try {
      nav = await chromium.connectOverCDP('http://127.0.0.1:9223');
      const page = nav.contexts()[0]?.pages()[0];
      if (page) {
        page.setDefaultTimeout(20_000);
        return page;
      }
      await nav.close();
    } catch (e) {
      raison = e.message; // la fenêtre n'est pas encore prête
    }
    await pause(500);
  }
  throw new Error(`la fenêtre ne répond pas : ${raison}`);
}
/** Ce qu'il faut savoir quand la fenêtre ne répond pas : l'app tourne-t-elle, avec quel moteur, et que voit-on ? */
function constater() {
  console.log('code de sortie de l’app :', app.exitCode ?? 'elle tourne encore');
  const commandes = `
    Get-CimInstance Win32_Process -Filter "Name='msedgewebview2.exe' or Name='palier.exe'" | ForEach-Object { $_.CommandLine }
    Get-WinEvent -FilterHashtable @{LogName='Application'; Level=2} -MaxEvents 3 -ErrorAction SilentlyContinue | ForEach-Object { $_.Message }
    Add-Type -AssemblyName System.Windows.Forms, System.Drawing
    $e = [System.Windows.Forms.Screen]::PrimaryScreen.Bounds
    $i = New-Object System.Drawing.Bitmap $e.Width, $e.Height
    [System.Drawing.Graphics]::FromImage($i).CopyFromScreen($e.Location, [System.Drawing.Point]::Empty, $e.Size)
    $i.Save("${join(resolve(VUES), 'ecran.png')}")`;
  const r = spawnSync('powershell', ['-NoProfile', '-Command', commandes], { encoding: 'utf8' });
  console.log(r.stdout, r.stderr);
}
async function fermerApp() {
  await nav.close().catch(() => {});
  const fin = new Promise((f) => app.once('exit', f));
  app.kill();
  await fin;
  await pause(2500); // WebView2 libère son dossier un peu après
}
const vue = (p, nom) => p.screenshot({ path: join(VUES, `${nom}.png`) });

try {
  let p = await ouvrirApp();
  E('premier lancement : l’app demande l’adresse');
  await p.getByRole('heading', { name: 'Ton adresse Marge' }).waitFor();
  assert.equal(await p.getByRole('button', { name: 'Annuler' }).isVisible(), false);
  await vue(p, '1-adresse');

  E('une mauvaise adresse est refusée avec une explication');
  const champ = p.getByLabel('Adresse');
  const essayer = async (t) => {
    await champ.fill(t);
    await p.getByRole('button', { name: 'Ouvrir Marge' }).click();
  };
  await essayer('http://exemple.fr');
  await p.getByText('Cette adresse n’est pas protégée').waitFor();
  await essayer(`localhost:${autre.address().port}`);
  await p.getByText('ce n’est pas Marge').waitFor();
  await vue(p, '2-refus');

  E('la bonne adresse ouvre Marge');
  await essayer(`localhost:${PORT}/#/budget`);
  await p.waitForURL(`${PALIER}/**`);
  await p.getByLabel('Code d’installation').fill(code);
  await p.getByLabel('Mot de passe', { exact: true }).fill(MDP);
  await p.getByLabel('Encore une fois').fill(MDP);
  await p.getByRole('button', { name: 'Créer mon espace' }).click();
  await p.waitForFunction(() => !document.querySelector('.acces'));
  await vue(p, '3-palier');

  E('le site n’a aucun accès aux commandes de l’app');
  const refus = await p.evaluate(() =>
    window.__TAURI_INTERNALS__.invoke('ouvrir', { texte: 'localhost' }).then(
      () => 'accepté',
      (e) => String(e),
    ),
  );
  assert.match(refus, /not allowed|denied/i);

  E('les réglages montrent l’adresse et permettent d’en changer');
  await p.goto(`${PALIER}/#/reglages/windows`);
  await p.getByText(`localhost:${PORT}`, { exact: true }).waitFor();
  await vue(p, '4-reglages');
  console.log(
    '  clés d’accès (Windows Hello) proposées par la fenêtre :',
    await p.evaluate(() => 'PublicKeyCredential' in window),
  );
  await p.getByRole('link', { name: 'Changer d’adresse' }).click();
  await p.getByRole('heading', { name: 'Ton adresse Marge' }).waitFor();
  assert.equal(await champ.inputValue(), PALIER);
  await p.getByRole('button', { name: 'Annuler' }).click();
  await p.waitForURL(`${PALIER}/**`);

  E('au lancement suivant, Marge s’ouvre seul et la session tient');
  await fermerApp();
  p = await ouvrirApp();
  await p.waitForURL(`${PALIER}/**`);
  await p.waitForFunction(() => document.querySelector('nav') && !document.querySelector('.acces'));

  E('sans réponse du site, l’app le dit et permet de réessayer');
  await fermerApp();
  serveur.p.kill();
  await pause(500);
  p = await ouvrirApp();
  await p.getByRole('heading', { name: 'Marge ne répond pas' }).waitFor();
  await vue(p, '5-panne');
  serveur = lancerServeur();
  for (let i = 0; i < 100 && !/http/.test(serveur.lire()); i++) await pause(100);
  await p.getByRole('button', { name: 'Réessayer' }).click();
  await p.waitForURL(`${PALIER}/**`);
  console.log('Tout passe. Images :', VUES);
} catch (e) {
  console.log(
    'page affichée :',
    nav
      ?.contexts()[0]
      ?.pages()
      .map((x) => x.url()),
  );
  constater();
  throw e;
} finally {
  await fermerApp().catch(() => {});
  serveur.p.kill();
  autre.close();
}
process.exit(0); // une erreur plus haut arrête le parcours avant cette ligne
