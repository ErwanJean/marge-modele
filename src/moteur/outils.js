// Petits outils partagés : dates, montants, texte. Aucune dépendance.

/** Arrondit au centime (évite les 0,30000000004). */
export const arrondi = (n) => Math.round((Number(n) + Number.EPSILON) * 100) / 100;

const FMT = {
  0: new Intl.NumberFormat('fr-FR', { style: 'currency', currency: 'EUR', maximumFractionDigits: 0 }),
  2: new Intl.NumberFormat('fr-FR', { style: 'currency', currency: 'EUR', minimumFractionDigits: 2 }),
};
/** 1234.5 -> « 1 235 € » ; decimales = 2 -> « 1 234,50 € ». */
export const eur = (n, decimales = 0) => {
  const v = Number(n) || 0;
  const propre = Math.abs(v) < (decimales ? 0.005 : 0.5) ? 0 : v;
  return FMT[decimales ? 2 : 0]
    .format(propre)
    .replace(/^-/, '\u2212')
    .replace(/\u202f/g, '\u00a0'); // l'espace fine se voit mal en grand
};
export const pct = (n, d = 2) => `${Number(n).toLocaleString('fr-FR', { maximumFractionDigits: d })}\u00a0%`;

// --- Dates : tout est en texte ISO local (AAAA-MM-JJ) ou en mois (AAAA-MM) ---
const deux = (n) => String(n).padStart(2, '0');
export const versISO = (d) => `${d.getFullYear()}-${deux(d.getMonth() + 1)}-${deux(d.getDate())}`;
export const aujourdhui = () => versISO(new Date());
export const moisDe = (iso) => String(iso).slice(0, 7);
/** Le jour j d'un mois, ramené au dernier jour si le mois est plus court. */
export const jourDe = (mois, j) => `${mois}-${String(Math.min(Math.max(1, j), joursDansMois(mois))).padStart(2, '0')}`;
export const plusJours = (iso, n) => {
  const [a, m, j] = iso.split('-').map(Number);
  return new Date(Date.UTC(a, m - 1, j + n)).toISOString().slice(0, 10);
};
/** Nombre de jours du lundi au vendredi entre deux dates incluses. Les jours fériés comptent, ils sont payés dans la plupart des cas. */
export function joursOuvres(du, au) {
  let n = 0;
  for (let d = du; d <= au; d = plusJours(d, 1)) if (![0, 6].includes(new Date(`${d}T00:00:00Z`).getUTCDay())) n++;
  return n;
}
export const joursDansMois = (mois) => {
  const [a, m] = mois.split('-').map(Number);
  return new Date(a, m, 0).getDate();
};
/** ajouterMois('2026-12', 1) -> '2027-01' ; garde le jour (borné) si on passe une date complète. */
export function ajouterMois(valeur, n) {
  const [a, m, j] = valeur.split('-').map(Number);
  const total = a * 12 + (m - 1) + n;
  const mois = `${Math.floor(total / 12)}-${deux((total % 12) + 1)}`;
  return j ? `${mois}-${deux(Math.min(j, joursDansMois(mois)))}` : mois;
}
/** Nombre de mois de a vers b (mois ou dates). */
export function ecartMois(a, b) {
  const [aa, am] = a.split('-').map(Number);
  const [ba, bm] = b.split('-').map(Number);
  return ba * 12 + bm - (aa * 12 + am);
}
export const ecartJours = (a, b) => Math.round((Date.UTC(...ymd(b)) - Date.UTC(...ymd(a))) / 864e5);
const ymd = (iso) => {
  const [a, m, j] = iso.split('-').map(Number);
  return [a, m - 1, j];
};

const MOIS = [
  'janvier',
  'février',
  'mars',
  'avril',
  'mai',
  'juin',
  'juillet',
  'août',
  'septembre',
  'octobre',
  'novembre',
  'décembre',
];
const COURT = ['janv.', 'févr.', 'mars', 'avr.', 'mai', 'juin', 'juil.', 'août', 'sept.', 'oct.', 'nov.', 'déc.'];
export const nomMois = (mois, annee = false) => {
  const [a, m] = mois.split('-').map(Number);
  return MOIS[m - 1] + (annee ? ` ${a}` : '');
};
/** « Janvier 2027 », pour un titre ou un début de ligne. */
export const majuscule = (t) => (t ? t[0].toUpperCase() + t.slice(1) : t);
export const titreMois = (mois, annee = false) => majuscule(nomMois(mois, annee));
export const moisCourt = (mois) => COURT[Number(mois.split('-')[1]) - 1];
export const dateLisible = (iso, annee = false) => {
  const [a, m, j] = iso.split('-').map(Number);
  return `${j === 1 ? '1er' : j}\u00a0${MOIS[m - 1]}${annee ? ` ${a}` : ''}`;
};

// --- Texte ---
/** Garde en mémoire le résultat d'un calcul qui ne dépend que d'un texte. Des milliers d'opérations partagent les mêmes noms. */
export function retenir(f, max = 20000) {
  const M = new Map();
  return (t) => {
    const k = t ?? '';
    if (M.has(k)) return M.get(k);
    if (M.size >= max) M.clear();
    const r = f(k);
    M.set(k, r);
    return r;
  };
}
/** Garde le dernier résultat tant que les arguments sont les mêmes objets. Les données ne sont jamais modifiées sur place, donc un même objet veut dire un même contenu. */
export function dernier(f) {
  let A = null;
  let r;
  return (...a) => {
    if (A && A.length === a.length && A.every((x, i) => x === a[i])) return r;
    r = f(...a);
    A = a;
    return r;
  };
}
/** Majuscules sans accents ni ponctuation superflue, pour comparer des libellés. */
export const normaliser = retenir((t) =>
  String(t)
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toUpperCase()
    .replace(/[^A-Z0-9*&.' -]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim(),
);
/** Empreinte courte et stable (FNV-1a), sert à reconnaître une opération déjà importée. */
export function empreinte(t) {
  let h = 0x811c9dc5;
  for (let i = 0; i < t.length; i++) {
    h ^= t.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  let g = 5381;
  for (let i = 0; i < t.length; i++) g = (Math.imul(g, 33) ^ t.charCodeAt(i)) >>> 0;
  return h.toString(36) + g.toString(36);
}
export const somme = (liste, f = (x) => x) => arrondi(liste.reduce((s, x) => s + (Number(f(x)) || 0), 0));
export const identifiant = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);

export function mediane(valeurs) {
  if (!valeurs.length) return 0;
  const t = [...valeurs].sort((a, b) => a - b);
  const m = t.length >> 1;
  return t.length % 2 ? t[m] : (t[m - 1] + t[m]) / 2;
}
