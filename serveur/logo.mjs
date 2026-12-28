// Le logo d'une marque que l'app ne contient pas encore. Seul part le nom de domaine de la marque (starbucks.fr), jamais une opération. Le résultat est gardé : une marque n'est demandée qu'une fois.
export const DOMAINE = /^(?=.{4,60}$)([a-z0-9]([a-z0-9-]*[a-z0-9])?\.)+[a-z]{2,24}$/;
const largeur = (b) => (b.length > 24 && b[0] === 0x89 && b[1] === 0x50 ? b.readUInt32BE(16) : 0);
/** Renvoie l'image en base64, ou null si la marque n'a pas de logo assez net. */
export async function logoDistant(domaine, { stockage, fetch: f = globalThis.fetch }) {
  const cle = `logos/${domaine}`;
  const garde = await stockage.lire(cle);
  if (garde) return garde.texte === 'absent' ? null : garde.texte;
  let b;
  try {
    const r = await f(
      `https://t3.gstatic.com/faviconV2?client=SOCIAL&type=FAVICON&fallback_opts=TYPE,SIZE,URL&url=${encodeURIComponent(`https://${domaine}`)}&size=128`,
      { signal: AbortSignal.timeout(6000) },
    );
    if (r.status >= 500) return null;
    b = r.ok ? Buffer.from(await r.arrayBuffer()) : Buffer.alloc(0);
  } catch {
    return null;
  } // une panne n'est pas retenue
  const bon = largeur(b) >= 32 && b.length < 200000;
  await stockage.ecrire(cle, bon ? b.toString('base64') : 'absent');
  return bon ? b.toString('base64') : null;
}
