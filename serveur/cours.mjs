// Les cours de bourse : valeur des placements, état du marché, placements fictifs. Source gratuite et publique (Yahoo Finance), sans garantie : en cas de doute, l'ancienne valeur reste.
// Seul part le code ou le nom du titre : ni quantité, ni montant, ni rien sur toi.
import { chances, INDICES, REFERENCE } from '../src/moteur/bourse.js';
import { arrondi, ecartJours, plusJours } from '../src/moteur/outils.js';
const BASE = 'https://query1.finance.yahoo.com';
const PLACES = ['PAR', 'GER', 'AMS', 'MIL', 'NMS', 'NYQ', 'EBS', 'LSE']; // les grandes places, l'euro d'abord ; jamais les marchés de gré à gré
const CRYPTO = new Set(['BTC', 'ETH', 'SOL', 'XRP', 'ADA', 'DOGE', 'DOT', 'LTC', 'LINK', 'AVAX']);
export const suivi = (p) => Number(p.quantite) > 0 && !!(p.symbole || p.isin);

export function clientCours(f = globalThis.fetch) {
  const lire = async (chemin) => {
    try {
      const r = await f(`${BASE}${chemin}`, {
        headers: { accept: 'application/json', 'user-agent': 'Mozilla/5.0' },
        signal: AbortSignal.timeout(6000),
      });
      return r.ok ? await r.json() : null;
    } catch {
      return null;
    }
  };
  const historique = async (s, duree = '1d') => {
    const r = (await lire(`/v8/finance/chart/${encodeURIComponent(s)}?range=${duree}&interval=1d`))?.chart?.result?.[0];
    const m = r?.meta;
    if (!m || !(Number(m.regularMarketPrice) > 0)) return null;
    const C = r.indicators?.quote?.[0]?.close || [];
    return {
      montant: Number(m.regularMarketPrice),
      devise: m.currency,
      nom: m.longName || m.shortName || s,
      le: m.regularMarketTime || null,
      points: (r.timestamp || []).map((t, i) => [Math.floor(t / 86400), C[i]]).filter(([, c]) => c > 0),
    };
  };
  const taux = {};
  const enEuros = async ({ montant, devise }) => {
    if (devise === 'EUR') return montant;
    const pence = devise === 'GBp';
    const d = pence ? 'GBP' : devise;
    if (!/^[A-Z]{3}$/.test(d || '')) return null;
    const t = await (taux[d] ||= historique(`EUR${d}=X`));
    return t ? montant / t.montant / (pence ? 100 : 1) : null;
  };
  const chercher = async (q, n = 8) =>
    ((await lire(`/v1/finance/search?q=${encodeURIComponent(q)}&quotesCount=${n}&newsCount=0`))?.quotes || []).filter(
      (x) => x.symbol,
    );
  const prixEuros = async (s) => {
    const h = await historique(s);
    return h && (await enEuros(h));
  };
  return { historique, enEuros, chercher, prixEuros };
}

/** La valeur du jour des placements réels dont on connaît la quantité. */
export async function coursDe(placements, { fetch: f, date } = {}) {
  const c = clientCours(f);
  const symbole = async (p) => {
    if (p.symbole) return p.symbole;
    if (CRYPTO.has(p.isin)) return `${p.isin}-EUR`;
    if (!/^[A-Z]{2}[A-Z0-9]{9}\d$/.test(p.isin)) return null;
    const Q = await c.chercher(p.isin);
    return PLACES.map((x) => Q.find((q) => q.exchange === x)).find(Boolean)?.symbol || null;
  };
  const R = await Promise.all(
    placements.filter(suivi).map(async (p) => {
      const s = await symbole(p);
      const e = s && (await c.prixEuros(s));
      if (!e) return null;
      const valeur = arrondi(e * p.quantite);
      const avant = Number(p.valeur) || 0;
      if (avant >= 1 && (valeur > avant * 3 || valeur < avant / 3)) return null; // un écart pareil vient plutôt d'un mauvais titre que du marché
      return { id: p.id, symbole: s, valeur, dateValeur: date };
    }),
  );
  return R.filter(Boolean);
}

/** Les durées proposées, avec le pas de Yahoo Finance qui leur va. */
export const DUREES = { '1d': '5m', '5d': '30m', '1mo': '1d', '6mo': '1d', '1y': '1d', '5y': '1wk' };
/** La courbe d'un titre : points [ms, cours], cours de départ et variation. Sur une journée, le départ est la clôture de la veille. */
export async function courbeDe(symbole, duree, f = globalThis.fetch) {
  let j;
  try {
    const r = await f(`${BASE}/v8/finance/chart/${encodeURIComponent(symbole)}?range=${duree}&interval=${DUREES[duree]}`, {
      headers: { accept: 'application/json', 'user-agent': 'Mozilla/5.0' },
      signal: AbortSignal.timeout(6000),
    });
    j = r.ok ? await r.json() : null;
  } catch {
    return null;
  }
  const r = j?.chart?.result?.[0];
  const m = r?.meta;
  if (!m || !(Number(m.regularMarketPrice) > 0)) return null;
  const C = r.indicators?.quote?.[0]?.close || [];
  const points = (r.timestamp || []).map((t, i) => [t * 1000, C[i]]).filter(([, c]) => c > 0);
  if (points.length < 2) return null;
  const pas = Math.max(1, Math.ceil(points.length / 260));
  const L = points.filter((_, i) => i % pas === 0 || i === points.length - 1);
  const depart = duree === '1d' && Number(m.chartPreviousClose) > 0 ? Number(m.chartPreviousClose) : points[0][1];
  const cours = Number(m.regularMarketPrice);
  return {
    symbole,
    nom: m.longName || m.shortName || symbole,
    devise: m.currency || '',
    cours,
    depart,
    variation: arrondi((cours / depart - 1) * 100),
    bas: Math.min(...points.map((p) => p[1])),
    haut: Math.max(...points.map((p) => p[1])),
    points: L.map(([t, c]) => [t, Number(c.toPrecision(7))]),
  };
}

/** L'état du marché : dernier cours, variation du jour, du mois et de l'année, courbe allégée sur un an. */
export async function etatMarche(f) {
  const c = clientCours(f);
  const L = await Promise.all(
    INDICES.map(async (i) => {
      const h = await c.historique(i.symbole, '1y');
      if (!h || h.points.length < 30) return null;
      const P = h.points;
      const v = (x) => (x ? arrondi((h.montant / x[1] - 1) * 100) : null);
      const fin = P.at(-1)[0];
      const avant = (n) => [...P].reverse().find((p) => p[0] <= fin - n);
      const pas = Math.max(1, Math.floor(P.length / 60));
      return {
        symbole: i.symbole,
        cours: h.montant,
        le: h.le,
        jour: v(P.at(-2)),
        mois: v(avant(30)),
        an: v(P[0]),
        points: P.filter((_, k) => k % pas === 0 || k === P.length - 1).map(([, x]) => Number(x.toPrecision(6))),
      };
    }),
  );
  return L.filter(Boolean);
}
/** Titres dont le nom ressemble à la recherche. */
export async function chercherTitre(q, f) {
  const vus = new Set();
  return (await clientCours(f).chercher(q, 10))
    .filter(
      (x) =>
        ['EQUITY', 'ETF', 'CRYPTOCURRENCY', 'INDEX', 'FUTURE'].includes(x.quoteType) && !vus.has(x.symbol) && vus.add(x.symbol),
    )
    .map((x) => ({ symbole: x.symbol, nom: x.longname || x.shortname || x.symbol, place: x.exchDisp || '', type: x.quoteType }))
    .slice(0, 8);
}
/** Le prix du jour d'un titre et ce que son passé dit d'un objectif. */
export async function etudier(symbole, { jours, objectif }, f) {
  const c = clientCours(f);
  const [h, ref] = await Promise.all([c.historique(symbole, '5y'), c.prixEuros(REFERENCE)]);
  if (!h) return null;
  const prix = await c.enEuros(h);
  if (!prix) return null;
  return { nom: h.nom, prix, ref, chances: jours > 0 ? chances(h.points, jours, objectif) : null };
}
/** Met à jour les placements fictifs ouverts, et ferme ceux dont la date est arrivée. */
export async function suivreFictifs(L, { fetch: f, date }) {
  const ouverts = L.filter((x) => !x.clos);
  if (!ouverts.length) return [];
  const c = clientCours(f);
  const ref = await c.prixEuros(REFERENCE);
  const prix = {};
  for (const s of new Set(ouverts.map((x) => x.symbole))) prix[s] = c.prixEuros(s);
  const R = await Promise.all(
    ouverts.map(async (x) => {
      const p = await prix[x.symbole];
      if (!p || p > x.prix * 20 || p < x.prix / 20) return null;
      const r = ref || x.refCours || null;
      return {
        id: x.id,
        cours: p,
        refCours: r,
        dateCours: date,
        ...(ecartJours(date, x.echeance) <= 0 ? { clos: { date, prix: p, ref: r } } : {}),
      };
    }),
  );
  return R.filter(Boolean);
}
/** Prépare un placement fictif, ou renvoie { erreur }. */
export async function placerFictif(b, { fetch: f, date, id }) {
  const montant = arrondi(Number(b.montant));
  const cible = arrondi(Number(b.cible));
  const jours = /^\d{4}-\d\d-\d\d$/.test(b.echeance || '') ? ecartJours(date, b.echeance) : Math.round(Number(b.jours));
  const symbole = String(b.symbole || '')
    .trim()
    .slice(0, 20);
  const court = (t, n) =>
    String(t || '')
      .trim()
      .slice(0, n);
  if (
    !/^[\w.^=-]{1,20}$/.test(symbole) ||
    !(montant >= 1 && montant <= 100000) ||
    !(cible > montant) ||
    !(jours >= 1 && jours <= 1830)
  )
    return { erreur: 'format' };
  const e = await etudier(symbole, { jours, objectif: cible / montant - 1 }, f);
  if (!e) return { erreur: 'cours' };
  return {
    valeur: {
      id,
      symbole,
      nom: court(b.nom, 60) || e.nom,
      montant,
      prix: e.prix,
      cours: e.prix,
      dateCours: date,
      refPrix: e.ref,
      refCours: e.ref,
      achat: date,
      echeance: plusJours(date, jours),
      cible,
      raison: court(b.raison, 1500),
      siFaux: court(b.siFaux, 600),
      par: b.par === 'claude' ? 'claude' : 'moi',
      chances: e.chances,
      clos: null,
    },
  };
}
