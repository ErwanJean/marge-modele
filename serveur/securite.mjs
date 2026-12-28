// Chiffrement et mots de passe. Uniquement les outils intégrés à Node, aucune bibliothèque.
import { createCipheriv, createDecipheriv, createHash, createSign, randomBytes, scrypt, timingSafeEqual } from 'node:crypto';
import { gunzipSync, gzipSync } from 'node:zlib';

/** Chiffre un objet (AES-256-GCM). Sans la clé du serveur, le fichier stocké est illisible et toute modification est détectée. */
export function chiffrer(objet, cle) {
  const iv = randomBytes(12);
  const c = createCipheriv('aes-256-gcm', cle, iv);
  const corps = Buffer.concat([c.update(gzipSync(JSON.stringify(objet))), c.final()]);
  return ['p1', iv.toString('base64'), c.getAuthTag().toString('base64'), corps.toString('base64')].join('.');
}
export function dechiffrer(texte, cle) {
  const [v, iv, tag, corps] = texte.split('.');
  if (v !== 'p1') throw new Error('format');
  const d = createDecipheriv('aes-256-gcm', cle, Buffer.from(iv, 'base64'));
  d.setAuthTag(Buffer.from(tag, 'base64'));
  return JSON.parse(gunzipSync(Buffer.concat([d.update(Buffer.from(corps, 'base64')), d.final()])).toString('utf8'));
}
export function lireCle(base64) {
  const cle = Buffer.from(base64 || '', 'base64');
  if (cle.length !== 32) throw new Error('CLE_CHIFFREMENT doit contenir 32 octets en base64');
  return cle;
}

const deriver = (mdp, sel) =>
  new Promise((ok, ko) =>
    scrypt(mdp.normalize('NFKC'), sel, 32, { N: 32768, r: 8, p: 1, maxmem: 64 * 1024 * 1024 }, (e, k) => (e ? ko(e) : ok(k))),
  );
export async function hacher(mdp) {
  const sel = randomBytes(16);
  return `${sel.toString('base64')}.${(await deriver(mdp, sel)).toString('base64')}`;
}
export async function verifier(mdp, garde) {
  const [sel, attendu] = String(garde || '')
    .split('.')
    .map((x) => Buffer.from(x || '', 'base64'));
  const k = await deriver(mdp, sel?.length ? sel : Buffer.alloc(16));
  return attendu?.length === 32 && timingSafeEqual(k, attendu);
}
export const jeton = (n = 32) => randomBytes(n).toString('base64url');
export const empreinteJeton = (t) => createHash('sha256').update(String(t)).digest('base64url');
export const memes = (a, b) => {
  const x = createHash('sha256').update(String(a)).digest();
  const y = createHash('sha256').update(String(b)).digest();
  return timingSafeEqual(x, y);
};

/** Jeton signé demandé par Enable Banking à chaque appel. */
export function jwtBanque(appId, clePrivee, maintenant) {
  const b = (o) => Buffer.from(JSON.stringify(o)).toString('base64url');
  const iat = Math.floor(maintenant / 1000);
  const corps = `${b({ typ: 'JWT', alg: 'RS256', kid: appId })}.${b({ iss: 'enablebanking.com', aud: 'api.enablebanking.com', iat, exp: iat + 600 })}`;
  return `${corps}.${createSign('RSA-SHA256').update(corps).sign(clePrivee).toString('base64url')}`;
}
