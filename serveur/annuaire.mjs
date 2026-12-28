// Interroge l'annuaire public des entreprises. Limite officielle : 7 requêtes par seconde.
import { choisir, requetes, VERSION_RECHERCHE } from '../src/moteur/annuaire.js';
const BASE = 'https://recherche-entreprises.api.gouv.fr/search';
const pause = (ms) => new Promise((f) => setTimeout(f, ms));
export async function chercherCommerce(libelle, { departement, fetch: f = globalThis.fetch, attente = 160 } = {}) {
  const interroger = async (e) => {
    const u = `${BASE}?${new URLSearchParams({ ...e, per_page: '25', page: '1', minimal: 'true', include: 'matching_etablissements,siege' })}`;
    let r;
    try {
      r = await f(u, { headers: { accept: 'application/json' }, signal: AbortSignal.timeout(6000) });
    } catch {
      return { panne: true };
    }
    await pause(attente);
    if (r.status === 429 || r.status >= 500) return { panne: true };
    if (!r.ok) return { results: [] };
    return (await r.json().catch(() => null)) || { results: [] };
  };
  const R = requetes(libelle).filter((q) => q.replace(/[^A-Z0-9]/g, '').length >= 3);
  const essais = [...R.map((q) => ({ q, ...(departement ? { departement } : {}) })), { q: R.at(-1) }];
  for (const e of essais) {
    if (!e.q) continue;
    const j = await interroger(e);
    if (j.panne) return { panne: true };
    let c = choisir(j.results, libelle);
    if (!c) continue;
    // Seul dans le département ne suffit pas : un nom long doit aussi être unique dans toute la France.
    if (!c.sur && c.seul && c.long) {
      const n = e.departement ? await interroger({ q: e.q }) : j;
      if (n.panne) return { panne: true };
      const d = choisir(n.results, libelle);
      if (d?.seul && d.siren === c.siren && (n.total_results ?? 0) <= 25) c = { ...c, sur: true };
    }
    const { nom, adresse, categorie, sur } = c;
    return { nom, adresse, categorie, sur };
  }
  return null;
}
/** Cherche une série de noms, sans dépasser le temps imparti. Une panne n'est pas retenue : on réessaiera. */
export async function chercherSerie(L, options, duree = 18000) {
  const fin = Date.now() + duree;
  const V = [];
  for (const x of L) {
    if (Date.now() > fin) break;
    const c = await chercherCommerce(x.libelle, options);
    if (c?.panne) break;
    V.push({ id: x.cle, v: VERSION_RECHERCHE, libelle: x.libelle, ...(c || { inconnu: true }) });
  }
  return V;
}
