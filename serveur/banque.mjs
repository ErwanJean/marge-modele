// Lecture des comptes par Enable Banking. Aucune fonction de paiement n'est écrite ici : l'app ne peut que lire.
import { nettoyerLibelle, identifier } from '../src/moteur/imports.js';
import { arrondi, ecartJours } from '../src/moteur/outils.js';
import { jwtBanque } from './securite.mjs';

export class ErreurBanque extends Error {
  constructor(code, statut) {
    super(code);
    this.code = code;
    this.statut = statut;
  }
}

export function clientBanque({
  appId,
  cle,
  base = 'https://api.enablebanking.com',
  fetch: f = fetch,
  maintenant = Date.now,
  entetes = {},
}) {
  const appeler = async (chemin, corps, methode) => {
    let r;
    try {
      r = await f(base + chemin, {
        method: methode || (corps ? 'POST' : 'GET'),
        headers: {
          authorization: `Bearer ${jwtBanque(appId, cle, maintenant())}`,
          accept: 'application/json',
          ...(corps ? { 'content-type': 'application/json' } : {}),
          ...entetes,
        },
        body: corps ? JSON.stringify(corps) : undefined,
        signal: AbortSignal.timeout(20000),
      });
    } catch (e) {
      throw new ErreurBanque(e.name === 'TimeoutError' ? 'lente' : 'injoignable', 0);
    }
    const texte = await r.text();
    let j = {};
    try {
      j = JSON.parse(texte);
    } catch {
      /* réponse vide */
    }
    if (r.ok) return j;
    const code = `${j.error || ''} ${j.code || ''}`;
    if (r.status === 429) throw new ErreurBanque('trop-de-demandes', 429);
    if (/EXPIRED_SESSION|CLOSED_SESSION|REVOKED_SESSION|INVALID_SESSION|SESSION_DOES_NOT_EXIST|WRONG_SESSION_STATUS/i.test(code))
      throw new ErreurBanque('expiree', r.status);
    if (/REDIRECT_URI_NOT_ALLOWED/.test(code)) throw new ErreurBanque('adresse-retour', r.status);
    if (/NO_ACCOUNTS_ADDED|ACCOUNT_NOT_ACCESSIBLE/.test(code)) throw new ErreurBanque('compte-non-lie', r.status);
    if (/AUTHORIZATION_CODE/.test(code)) throw new ErreurBanque('accord-perime', r.status);
    if (r.status === 401 || r.status === 403) throw new ErreurBanque('refusee', r.status);
    throw new ErreurBanque('banque', r.status);
  };
  return {
    application: () => appeler('/application'),
    banques: async (pays = 'FR') =>
      ((await appeler(`/aspsps?country=${pays}&psu_type=personal`)).aspsps || []).map((b) => ({
        nom: b.name,
        pays: b.country,
        essai: !!b.beta,
        duree: b.maximum_consent_validity || 90 * 86400,
      })),
    autoriser: ({ nom, pays, duree, retour, etat }) =>
      appeler('/auth', {
        access: { valid_until: new Date(maintenant() + (Math.min(duree || 7776000, 180 * 86400) - 60) * 1000).toISOString() },
        aspsp: { name: nom, country: pays },
        state: etat,
        redirect_url: retour,
        psu_type: 'personal',
        language: 'fr',
      }),
    session: (code) => appeler('/sessions', { code }),
    fermer: (id) => appeler(`/sessions/${encodeURIComponent(id)}`, null, 'DELETE'),
    soldes: async (uid) => (await appeler(`/accounts/${encodeURIComponent(uid)}/balances`)).balances || [],
    operations: async (uid, depuis) => {
      const L = [];
      let suite = null;
      let tours = 0;
      do {
        const q = new URLSearchParams({
          ...(depuis ? { date_from: depuis } : { strategy: 'longest' }),
          ...(suite ? { continuation_key: suite } : {}),
        });
        const r = await appeler(`/accounts/${encodeURIComponent(uid)}/transactions?${q}`);
        L.push(...(r.transactions || []));
        suite = r.continuation_key || null;
      } while (suite && ++tours < 40);
      return L;
    },
  };
}

/** Le solde comptable est le bon point de départ, car on n'additionne que les opérations passées. */
export function choisirSolde(soldes, aujourdhui) {
  for (const t of ['ITBD', 'CLBD', 'XPCD', 'ITAV', 'CLAV', 'OTHR']) {
    const s = soldes.find((x) => x.balance_type === t && x.balance_amount?.currency === 'EUR');
    if (!s) continue;
    const ref =
      t === 'CLBD' && /^\d{4}-\d\d-\d\d$/.test(s.reference_date || '') && s.reference_date < aujourdhui
        ? s.reference_date
        : aujourdhui;
    return { solde: arrondi(Number(s.balance_amount.amount)), dateSolde: ref };
  }
  return null;
}

/** Le solde que la banque affiche dans son app : il compte déjà les paiements pas encore validés. null si elle ne le transmet pas. */
export function soldePrevu(soldes, aujourdhui) {
  const s = soldes.find((x) => x.balance_type === 'XPCD' && x.balance_amount?.currency === 'EUR');
  const m = Number(s?.balance_amount.amount);
  return s && Number.isFinite(m) ? { montant: arrondi(m), date: aujourdhui } : null;
}
/** Ce que la banque a envoyé, sans détail : de quoi comprendre un écart de solde. */
export const typesDeSolde = (soldes) =>
  soldes
    .filter((x) => x.balance_amount?.currency === 'EUR')
    .map((x) => ({ type: x.balance_type, montant: arrondi(Number(x.balance_amount.amount)) }))
    .slice(0, 8);
/**
 * Les paiements en attente après une lecture. Si la banque en transmet, sa liste fait foi.
 * Sinon on garde ceux notés à la main, jusqu'à ce qu'une nouvelle opération du même montant arrive, ou 12 jours.
 */
export function attenteSuivante(anciens, recus, nouvelles, aujourdhui) {
  if (recus.length) return recus;
  const libres = [...nouvelles];
  const R = [];
  for (const a of (anciens || []).filter((x) => x.main)) {
    if (a.date && ecartJours(a.date, aujourdhui) > 12) continue;
    const i = libres.findIndex(
      (n) =>
        Math.sign(n.montant) === Math.sign(a.montant) &&
        Math.abs(n.montant - a.montant) <= Math.max(0.05, Math.abs(a.montant) * 0.03),
    );
    if (i >= 0) libres.splice(i, 1);
    else R.push(a);
  }
  return R;
}

/** Les paiements annoncés mais pas encore validés : montrés à part, jamais comptés, car leur nom et leur montant peuvent encore changer. */
export function enAttente(transactions) {
  return transactions
    .filter(
      (t) =>
        t.status &&
        t.status !== 'BOOK' &&
        t.transaction_amount?.currency === 'EUR' &&
        Number.isFinite(Number(t.transaction_amount.amount)),
    )
    .slice(0, 40)
    .map((t) => {
      const sortie = t.credit_debit_indicator === 'DBIT';
      const nom = `${(sortie ? t.creditor?.name : t.debtor?.name) || ''} ${(t.remittance_information || []).join(' ')}`
        .replace(/\b[A-Z]{2}\d{2}[A-Z0-9 ]{10,30}\b/g, ' ')
        .replace(/\d{6,}/g, ' ')
        .trim();
      const n = Math.abs(Number(t.transaction_amount.amount));
      return {
        date: t.transaction_date || t.booking_date || t.value_date || null,
        montant: arrondi(sortie ? -n : n),
        libelle: nettoyerLibelle(nom) || 'Paiement en attente',
      };
    });
}

/** Transforme les opérations de la banque au format de Marge. Aucun numéro de compte n'est gardé. */
export function convertir(transactions, compte) {
  const L = [];
  for (const t of transactions) {
    if (t.status && t.status !== 'BOOK') continue; // en attente : le montant peut encore changer
    if (t.transaction_amount?.currency !== 'EUR') continue;
    const n = Math.abs(Number(t.transaction_amount.amount));
    const date = t.transaction_date || t.booking_date || t.value_date;
    if (!Number.isFinite(n) || !/^\d{4}-\d\d-\d\d$/.test(date || '')) continue;
    const sortie = t.credit_debit_indicator === 'DBIT';
    const tiers = (sortie ? t.creditor?.name : t.debtor?.name) || '';
    const info = (t.remittance_information || []).join(' ');
    const brut =
      `${tiers} ${info}`
        .replace(/\b[A-Z]{2}\d{2}[A-Z0-9 ]{10,30}\b/g, ' ')
        .replace(/\d{6,}/g, ' ')
        .replace(/\s+/g, ' ')
        .trim() || 'Opération sans libellé';
    L.push({
      date,
      montant: arrondi(sortie ? -n : n),
      libelle: nettoyerLibelle(tiers || brut) || brut,
      brut,
      ...(t.merchant_category_code ? { mcc: t.merchant_category_code } : {}),
      source: 'banque',
    });
  }
  // L'ordre d'arrivée peut changer d'un appel à l'autre : on trie avant de numéroter les opérations identiques du même jour.
  return identifier(
    L.sort((a, b) => (a.date + a.brut + a.montant < b.date + b.brut + b.montant ? -1 : 1)),
    compte,
  );
}
