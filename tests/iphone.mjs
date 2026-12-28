// Parcours de l'app iPhone, dans un simulateur. À lancer sur un Mac, le simulateur démarré :
// npm run build, puis node tests/iphone.mjs <commande xcodebuild test et ses options>
// Ce fichier tient le site pendant que iphone/Tests/Parcours.swift touche l'écran.
import assert from 'node:assert/strict';
import { execFileSync, spawn } from 'node:child_process';
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { request } from 'node:http';
import { createServer } from 'node:https';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const D = mkdtempSync(join(tmpdir(), 'marge-iphone-'));
const [PORT, SITE, AUTRE] = [8797, 8443, 8444];
const MDP = 'une phrase assez longue';
const pause = (ms) => new Promise((f) => setTimeout(f, ms));
const simulateur = (...a) => execFileSync('xcrun', ['simctl', ...a], { stdio: 'inherit' });

// L'app n'accepte que le HTTPS : un certificat d'essai, connu de ce seul simulateur.
const ssl = (...a) => execFileSync('openssl', a, { cwd: D, stdio: 'pipe' });
writeFileSync(
  join(D, 'racine.cnf'),
  '[req]\ndistinguished_name=n\nx509_extensions=e\nprompt=no\n[n]\nCN=Essai Marge\n[e]\nbasicConstraints=critical,CA:TRUE\nkeyUsage=critical,keyCertSign\nsubjectKeyIdentifier=hash\n',
);
writeFileSync(join(D, 'site.ext'), 'subjectAltName=DNS:localhost\nextendedKeyUsage=serverAuth\nbasicConstraints=CA:FALSE\n');
ssl(
  'req',
  '-x509',
  '-newkey',
  'rsa:2048',
  '-nodes',
  '-days',
  '30',
  '-config',
  'racine.cnf',
  '-keyout',
  'racine.key',
  '-out',
  'racine.crt',
);
ssl('req', '-new', '-newkey', 'rsa:2048', '-nodes', '-subj', '/CN=localhost', '-keyout', 'site.key', '-out', 'site.csr');
ssl(
  'x509',
  '-req',
  '-in',
  'site.csr',
  '-CA',
  'racine.crt',
  '-CAkey',
  'racine.key',
  '-set_serial',
  '1',
  '-days',
  '30',
  '-sha256',
  '-extfile',
  'site.ext',
  '-out',
  'site.crt',
);
const tls = { key: readFileSync(join(D, 'site.key')), cert: readFileSync(join(D, 'site.crt')) };

const serveur = spawn(process.execPath, [fileURLToPath(new URL('../serveur/local.mjs', import.meta.url))], {
  env: { ...process.env, PORT, PALIER_DONNEES: join(D, 'donnees') },
});
let sortie = '';
serveur.stdout.on('data', (x) => (sortie += x));
serveur.stderr.on('data', (x) => (sortie += x));
for (let i = 0; i < 100 && !/http/.test(sortie); i++) await pause(100);
const code = sortie.match(/installation : (\w+)/)?.[1];
assert.ok(code, sortie);
const pret = await fetch(`http://localhost:${PORT}/api/installer`, {
  method: 'POST',
  headers: { 'content-type': 'application/json', 'x-palier': '1' },
  body: JSON.stringify({ code, motDePasse: MDP }),
});
assert.equal(pret.status, 200, await pret.text());

// Le site en HTTPS, avec ce que le test commande : une panne, un visage reconnu ou non, un détour par un autre site.
let panne = false;
const COMMANDES = {
  '/essai/panne': () => (panne = true),
  '/essai/marche': () => (panne = false),
  '/essai/visage': () => simulateur('spawn', 'booted', 'notifyutil', '-p', 'com.apple.BiometricKit_Sim.pearl.match'),
  '/essai/inconnu': () => simulateur('spawn', 'booted', 'notifyutil', '-p', 'com.apple.BiometricKit_Sim.pearl.nomatch'),
};
const site = createServer(tls, (q, r) => {
  if (q.url === '/essai/ailleurs') return r.writeHead(302, { location: `https://localhost:${AUTRE}/` }).end();
  if (COMMANDES[q.url]) {
    COMMANDES[q.url]();
    return r.writeHead(204).end();
  }
  if (panne) return r.writeHead(503).end();
  const headers = { ...q.headers, host: `localhost:${PORT}` };
  if (headers.origin) headers.origin = `http://localhost:${PORT}`;
  const suite = request({ port: PORT, host: '127.0.0.1', method: q.method, path: q.url, headers }, (x) => {
    r.writeHead(x.statusCode, x.headers);
    x.pipe(r);
  });
  suite.on('error', () => r.writeHead(502).end());
  return q.pipe(suite);
}).listen(SITE, 'localhost');
const autre = createServer(tls, (_, r) =>
  r
    .writeHead(200, { 'content-type': 'text/html' })
    .end('<!doctype html><meta name="viewport" content="width=device-width"><h1>Autre site</h1>'),
).listen(AUTRE, 'localhost');

let fin;
try {
  simulateur('keychain', 'booted', 'add-root-cert', join(D, 'racine.crt'));
  // Face ID est réglé sur ce simulateur.
  simulateur('spawn', 'booted', 'notifyutil', '-s', 'com.apple.BiometricKit.enrollmentChanged', '1');
  simulateur('spawn', 'booted', 'notifyutil', '-p', 'com.apple.BiometricKit.enrollmentChanged');
  const [commande, ...options] = process.argv.slice(2);
  const essai = spawn(commande, options, { stdio: 'inherit', env: { ...process.env, TEST_RUNNER_MDP: MDP } });
  fin = await new Promise((f) => essai.once('exit', f));
} finally {
  serveur.kill();
  site.close();
  autre.close();
}
process.exit(fin ?? 1);
