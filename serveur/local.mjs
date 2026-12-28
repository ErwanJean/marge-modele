// Marge sur ton propre ordinateur : npm run local, puis http://localhost:8787
// Même serveur que la version en ligne. Les données chiffrées et leur clé restent dans le dossier « donnees ».
import { randomBytes } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { dirname, extname, join, normalize, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { creerApp } from './app.mjs';
import { stockageFichiers } from './stockage.mjs';

const RACINE = join(dirname(fileURLToPath(import.meta.url)), '..');
const DIST = join(RACINE, 'dist');
const DOSSIER = process.env.PALIER_DONNEES || join(RACINE, 'donnees');
const PORT = Number(process.env.PORT) || 8787;
const TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.woff2': 'font/woff2',
  '.webmanifest': 'application/manifest+json',
};
// Mêmes protections que netlify.toml, lues dans ce fichier pour ne jamais diverger.
const CSP = readFileSync(join(RACINE, 'netlify.toml'), 'utf8').match(/Content-Security-Policy = "([^"]+)"/)[1];
const PROTECTIONS = {
  'content-security-policy': CSP,
  'x-content-type-options': 'nosniff',
  'x-frame-options': 'DENY',
  'referrer-policy': 'no-referrer',
  'cross-origin-opener-policy': 'same-origin',
  'cross-origin-resource-policy': 'same-origin',
};

/** Au premier lancement, crée la clé de chiffrement et le code d'installation. */
function secrets() {
  const f = join(DOSSIER, 'secrets.json');
  mkdirSync(DOSSIER, { recursive: true, mode: 0o700 });
  if (!existsSync(f))
    writeFileSync(
      f,
      JSON.stringify(
        { CLE_CHIFFREMENT: randomBytes(32).toString('base64'), CODE_INSTALLATION: randomBytes(6).toString('hex') },
        null,
        2,
      ),
      { mode: 0o600 },
    );
  return JSON.parse(readFileSync(f, 'utf8'));
}
const s = secrets();
const app = creerApp({
  stockage: stockageFichiers(join(DOSSIER, 'coffre')),
  env: { ...s, BANQUE_URL: process.env.BANQUE_URL, COURS_URL: process.env.COURS_URL },
});

function fichier(chemin) {
  const p = normalize(join(DIST, decodeURIComponent(chemin)));
  const ok = p.startsWith(DIST + sep) && extname(p) && existsSync(p);
  return ok ? p : extname(chemin) ? null : join(DIST, 'index.html');
}
createServer(async (q, r) => {
  try {
    // Refuse tout nom autre que localhost : un site malveillant ne peut pas se faire passer pour ton ordinateur.
    if (q.headers.host !== `localhost:${PORT}`) {
      r.writeHead(
        q.headers.host === `127.0.0.1:${PORT}` ? 302 : 421,
        q.headers.host === `127.0.0.1:${PORT}` ? { location: `http://localhost:${PORT}/` } : {},
      ).end();
      return;
    }
    const u = new URL(q.url, `http://localhost:${PORT}`);
    if (u.pathname.startsWith('/api/') || u.pathname === '/mcp' || /^\/(oauth|\.well-known)\//.test(u.pathname)) {
      const morceaux = [];
      let taille = 0;
      for await (const c of q) {
        taille += c.length;
        if (taille > 6e6) {
          r.writeHead(413).end();
          return;
        }
        morceaux.push(c);
      }
      const rep = await app.traiter(
        new Request(u, {
          method: q.method,
          headers: q.headers,
          ...(q.method === 'GET' || q.method === 'HEAD' ? {} : { body: Buffer.concat(morceaux) }),
        }),
        {},
      );
      r.writeHead(rep.status, Object.fromEntries(rep.headers)).end(Buffer.from(await rep.arrayBuffer()));
      return;
    }
    const f = fichier(u.pathname);
    if (!f) {
      r.writeHead(404, PROTECTIONS).end();
      return;
    }
    r.writeHead(200, {
      ...PROTECTIONS,
      'content-type': TYPES[extname(f)] || 'application/octet-stream',
      'cache-control': u.pathname.startsWith('/assets/') ? 'public, max-age=31536000, immutable' : 'no-cache',
    }).end(readFileSync(f));
  } catch (e) {
    console.error(e.message);
    if (!r.headersSent) r.writeHead(500);
    r.end();
  }
}).listen(PORT, '127.0.0.1', async () => {
  const r = await app.traiter(new Request(`http://localhost:${PORT}/api/acces`));
  const { installe } = await r.json();
  console.log(
    `Marge est ouverte sur http://localhost:${PORT}${installe ? '' : `\nCode d’installation : ${s.CODE_INSTALLATION}`}`,
  );
});
// Toutes les 12 heures tant que l'ordinateur reste allumé : lecture des banques et alertes.
setInterval(
  () => app.passagePlanifie().catch((e) => console.error('Lecture des banques impossible :', e.message)),
  12 * 3600e3,
).unref();
