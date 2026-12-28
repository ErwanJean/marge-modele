// Où sont rangés les fichiers chiffrés. Même contrat partout : lire, écrire si personne n'a modifié entre-temps, lister, supprimer.
import { createHash } from 'node:crypto';
import { mkdir, readFile, readdir, rename, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';

export function stockageMemoire() {
  const m = new Map();
  let n = 0;
  return {
    async lire(k) {
      return m.get(k) || null;
    },
    async ecrire(k, texte, etag) {
      const a = m.get(k);
      if (etag === null ? a : etag !== undefined && a?.etag !== etag) return false;
      m.set(k, { texte, etag: `"${++n}"` });
      return true;
    },
    async lister(prefixe) {
      return [...m.keys()].filter((k) => k.startsWith(prefixe)).sort();
    },
    async supprimer(k) {
      m.delete(k);
    },
  };
}

/** Pour faire tourner Marge sur ton propre ordinateur. */
export function stockageFichiers(dossier) {
  const f = (k) => join(dossier, k.replace(/[^\w-]/g, '_'));
  const etag = (t) => createHash('sha1').update(t).digest('hex');
  let file = Promise.resolve();
  const lire = async (k) => {
    try {
      const texte = await readFile(f(k), 'utf8');
      return { texte, etag: etag(texte) };
    } catch {
      return null;
    }
  };
  return {
    lire,
    ecrire(k, texte, e) {
      const suite = file.then(async () => {
        const a = await lire(k);
        if (e === null ? a : e !== undefined && a?.etag !== e) return false;
        await mkdir(dossier, { recursive: true, mode: 0o700 });
        await writeFile(`${f(k)}.tmp`, texte, { mode: 0o600 });
        await rename(`${f(k)}.tmp`, f(k));
        return true;
      });
      file = suite.catch(() => {});
      return suite;
    },
    async lister(prefixe) {
      const p = prefixe.replace(/[^\w-]/g, '_');
      try {
        return (await readdir(dossier))
          .filter((x) => x.startsWith(p) && !x.endsWith('.tmp'))
          .map((x) => prefixe + x.slice(p.length))
          .sort();
      } catch {
        return [];
      }
    },
    async supprimer(k) {
      await rm(f(k), { force: true });
    },
  };
}

/** Netlify Blobs, dans la région européenne (Francfort). */
export function stockageNetlify(getStore) {
  // L'accès fourni par Netlify se périme en quelques minutes : on en redemande un à chaque opération, sans jamais le garder.
  const s = () => getStore({ name: 'palier', region: 'eu-central-1', consistency: 'strong' });
  return {
    async lire(k) {
      const r = await s().getWithMetadata(k, { type: 'text' });
      return r ? { texte: r.data, etag: r.etag } : null;
    },
    async ecrire(k, texte, etag) {
      const r = await s().set(k, texte, etag === null ? { onlyIfNew: true } : etag !== undefined ? { onlyIfMatch: etag } : {});
      return r?.modified !== false;
    },
    async lister(prefixe) {
      return (await s().list({ prefix: prefixe })).blobs.map((b) => b.key).sort();
    },
    async supprimer(k) {
      await s().delete(k);
    },
  };
}
