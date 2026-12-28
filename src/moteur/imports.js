// Lecture des exports bancaires : BNP, Revolut, Trade Republic, OFX et tout CSV raisonnable.
import { arrondi, empreinte, normaliser, somme } from './outils.js';

/** Octets -> texte. Les banques françaises exportent parfois en Windows-1252. */
export function decoder(octets) {
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(octets).replace(/^\uFEFF/, '');
  } catch {
    return new TextDecoder('windows-1252').decode(octets);
  }
}

/** « 1 234,56 € », « -12.34 », « (45,00) », « 1.234,56 » -> nombre, ou null. */
export function lireMontant(brut) {
  let t = String(brut ?? '')
    .replace(/[\s\u00a0\u202f€$£]|EUR/gi, '')
    .replace(/[\u2212\u2013]/g, '-');
  if (!t) return null;
  let signe = 1;
  if (/^\(.*\)$/.test(t)) {
    signe = -1;
    t = t.slice(1, -1);
  }
  if (t.endsWith('-')) {
    signe = -1;
    t = t.slice(0, -1);
  }
  if (t.includes(',') && t.includes('.'))
    t = t.lastIndexOf(',') > t.lastIndexOf('.') ? t.replace(/\./g, '').replace(',', '.') : t.replace(/,/g, '');
  else if (t.includes(',')) t = t.split(',').length > 2 ? t.replace(/,/g, '') : t.replace(',', '.');
  if (!/^[+-]?\d*\.?\d+$/.test(t)) return null;
  return signe * Number(t);
}

const MOIS_TXT = {
  JAN: 1,
  JANV: 1,
  FEV: 2,
  FEVR: 2,
  FEB: 2,
  MAR: 3,
  MARS: 3,
  AVR: 4,
  APR: 4,
  MAI: 5,
  MAY: 5,
  JUIN: 6,
  JUN: 6,
  JUIL: 7,
  JUL: 7,
  AOU: 8,
  AOUT: 8,
  AUG: 8,
  SEP: 9,
  SEPT: 9,
  OCT: 10,
  NOV: 11,
  DEC: 12,
};
/** Toute date usuelle -> AAAA-MM-JJ, ou null. */
export function lireDate(brut) {
  const t = String(brut ?? '').trim();
  let m;
  let a;
  let mo;
  let j;
  if ((m = t.match(/^(\d{4})-(\d{2})-(\d{2})/))) [, a, mo, j] = m;
  else if ((m = t.match(/^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4}|\d{2})\b/))) [, j, mo, a] = m;
  else if ((m = t.match(/^(\d{4})(\d{2})(\d{2})(\d{6}.*)?$/))) [, a, mo, j] = m;
  else if ((m = normaliser(t).match(/^(\d{1,2}) ([A-Z]{3,9})\.? (\d{4})/))) {
    [, j, mo, a] = m;
    mo = MOIS_TXT[mo] || MOIS_TXT[mo.slice(0, 4)] || MOIS_TXT[mo.slice(0, 3)];
  }
  if (!a) return null;
  if (String(a).length === 2) a = `20${a}`;
  const d = new Date(Date.UTC(+a, +mo - 1, +j));
  if (d.getUTCMonth() !== +mo - 1 || d.getUTCDate() !== +j || +a < 2000 || +a > 2100) return null;
  return d.toISOString().slice(0, 10);
}

/** Découpe un CSV (guillemets, séparateur deviné). */
export function lireCSV(texte) {
  const echantillon = texte
    .split(/\r?\n/)
    .slice(0, 12)
    .map((l) => l.replace(/"[^"]*"/g, ''))
    .join('\n');
  const sep = [';', '\t', ',', '|'].map((s) => [s, echantillon.split(s).length]).sort((a, b) => b[1] - a[1])[0][0];
  const lignes = [];
  let champ = '';
  let ligne = [];
  let q = false;
  for (let i = 0; i < texte.length; i++) {
    const c = texte[i];
    if (q) {
      if (c === '"') {
        if (texte[i + 1] === '"') {
          champ += '"';
          i++;
        } else q = false;
      } else champ += c;
    } else if (c === '"') q = true;
    else if (c === sep) {
      ligne.push(champ.trim());
      champ = '';
    } else if (c === '\n') {
      ligne.push(champ.trim());
      lignes.push(ligne);
      ligne = [];
      champ = '';
    } else if (c !== '\r') champ += c;
  }
  if (champ || ligne.length) {
    ligne.push(champ.trim());
    lignes.push(ligne);
  }
  return lignes.filter((l) => l.some((x) => x));
}

/** MAJUSCULES -> Lisible (les libellés déjà en minuscules ne bougent pas). */
const lisible = (t) =>
  t === t.toUpperCase()
    ? t
        .toLowerCase()
        .replace(/(^|[\s'(/*-])(\p{L})/gu, (_, a, b) => a + b.toUpperCase())
        .replace(/\b(Dab|Ugc|Ratp|Sncf|Edf|Cb|Bnp|Kfc|Fnac|Crous|Caf|Cpam|Lcl|Sa|Ikea)\b/g, (x) =>
          x === 'Sa' ? 'SA' : x.toUpperCase(),
        )
    : t;
/** Rend un libellé bancaire lisible, et retire numéros de carte, IBAN et références. */
export function nettoyerLibelle(brut) {
  let t = String(brut ?? '')
    .replace(/\s+/g, ' ')
    .trim();
  t = t
    .replace(/\b[A-Z]{2}\d{2}(?: ?[A-Z0-9]{4}){3,}(?: ?[A-Z0-9]{1,4})?\b/g, '')
    .replace(/\bCARTE \d{4}[X*\d]+\b/gi, '')
    .replace(/\b\d{4}[X*]{4,}\d{0,4}\b/gi, '');
  const facture = t.match(/(?:FACTURE|PAIEMENT|ACHAT)S? (?:CARTE|CB)(?: DU)? ?\d{0,8} (.+)/i);
  if (facture) t = facture[1];
  const de = t.match(/\/DE (.+?)(?= ?\/[A-Z]{2,}|$)/i);
  const motif = t.match(/\/MOTIF (.+?)(?= ?\/[A-Z]{2,}|$)/i);
  const ben = t.match(/\/BEN (.+?)(?= ?\/[A-Z]{2,}|$)/i);
  if (de || motif || ben)
    t = [
      de ? `Virement de ${lisible(de[1])}` : ben ? `Virement à ${lisible(ben[1])}` : 'Virement',
      motif && !/NOTPROVIDED/i.test(motif[1]) ? lisible(motif[1]) : '',
    ]
      .filter(Boolean)
      .join(', ');
  t = t.replace(/^PRLV SEPA (.+?) (?:ECH\/|ID EMETTEUR|MDT\/|REF\/|LIB\/).*$/i, '$1').replace(/^PRLV SEPA /i, '');
  t = t
    .replace(/\s{2,}/g, ' ')
    .trim()
    .replace(/[ ,/-]+$/, '');
  return (lisible(t) || String(brut ?? '').trim()).slice(0, 90);
}
export const sansNumeros = (t) =>
  String(t ?? '')
    .replace(/\b[A-Z]{2}\d{2}(?: ?[A-Z0-9]{4}){3,}(?: ?[A-Z0-9]{1,4})?\b/g, '')
    .replace(/\b\d{4}[X*]{4,}\d{0,4}\b/gi, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 140);

// ---------- Trade Republic ----------
const INDICE_TR = {
  INTEREST_PAYMENT: 'interets',
  DIVIDEND: 'interets',
  DISTRIBUTION: 'interets',
  BENEFITS_SAVEBACK: 'interets',
  BONUS: 'autres-revenus',
  REFERRAL: 'autres-revenus',
  STOCKPERK: 'autres-revenus',
  FEE: 'banque',
  CARD_ORDERING_FEE: 'banque',
  TAX: 'impots',
  CUSTOMER_INPAYMENT: 'virement',
  CUSTOMER_INBOUND: 'virement',
};
function lireTradeRepublic(lignes) {
  const tete = lignes[0].map((x) => x.toLowerCase());
  const col = (l, n) => l[tete.indexOf(n)] ?? '';
  const operations = [];
  const positions = {};
  let ignorees = 0;
  const ordre = (l) => col(l, 'datetime') || col(l, 'date');
  for (const l of lignes.slice(1).sort((a, b) => (ordre(a) < ordre(b) ? -1 : 1))) {
    const date = lireDate(col(l, 'date')) || lireDate(col(l, 'datetime'));
    const type = col(l, 'type');
    const nature = col(l, 'category');
    const n = (c) => lireMontant(col(l, c)) || 0;
    const isin = col(l, 'symbol');
    const parts = n('shares');
    if (isin && parts && ['DELIVERY', 'CORPORATE_ACTION'].includes(nature)) {
      // Actions gratuites, division, déménagement entre comptes, ou annulation de l'un d'eux : la quantité suit le signe, le prix payé ne bouge pas.
      const p = (positions[isin] ||= { isin, nom: col(l, 'name') || isin, quantite: 0, cout: 0, dernierPrix: 0, datePrix: null });
      p.quantite += parts;
    } else if (isin && parts && nature === 'TRADING' && !/CANCEL/.test(type)) {
      const p = (positions[isin] ||= { isin, nom: col(l, 'name') || isin, quantite: 0, cout: 0, dernierPrix: 0, datePrix: null });
      const vente = /SELL/.test(type) || parts < 0;
      const q = Math.abs(parts);
      if (vente) {
        const part = p.quantite ? Math.min(1, q / p.quantite) : 1;
        p.cout -= p.cout * part;
        p.quantite -= q;
      } else {
        p.quantite += q;
        p.cout += Math.abs(n('amount')) + Math.abs(n('fee'));
      }
      if (n('price') && (!p.datePrix || date >= p.datePrix)) {
        p.dernierPrix = n('price');
        p.datePrix = date;
      }
    }
    const montant = arrondi(n('amount') + n('fee') + n('tax'));
    if (!date || !montant || (col(l, 'currency') && col(l, 'currency') !== 'EUR')) {
      ignorees++;
      continue;
    }
    let indice = INDICE_TR[type];
    if (nature === 'TRADING' || /PRIVATE_MARKET/.test(type)) indice = 'investissement';
    const nom = col(l, 'name') || col(l, 'counterparty_name') || col(l, 'description') || type;
    operations.push({
      date,
      montant,
      libelle: nature === 'TRADING' ? `${/SELL/.test(type) ? 'Vente' : 'Achat'} ${nom}` : nettoyerLibelle(nom),
      brut: sansNumeros(type.replace(/_/g, ' ')),
      indice,
      mcc: col(l, 'mcc_code') || undefined,
      ref: col(l, 'transaction_id') || undefined,
    });
  }
  const liste = Object.values(positions)
    .filter((p) => p.quantite > 1e-6)
    .map((p) => ({
      ...p,
      quantite: Number(p.quantite.toFixed(6)),
      cout: arrondi(p.cout),
      valeur: arrondi(p.quantite * p.dernierPrix),
    }));
  return {
    format: 'Trade Republic',
    type: 'trade-republic',
    operations,
    positions: liste,
    ignorees,
    soldeCalcule: somme(operations, (o) => o.montant),
  };
}

// ---------- Revolut ----------
const REV = {
  type: /^TYPE$/,
  produit: /^(PRODUCT|PRODUIT)$/,
  debut: /^(STARTED DATE|DATE DE DEBUT)$/,
  fin: /^(COMPLETED DATE|DATE DE FIN|DATE D'ACHEVEMENT)$/,
  libelle: /^DESCRIPTION$/,
  montant: /^(AMOUNT|MONTANT)$/,
  frais: /^(FEE|FRAIS)$/,
  devise: /^(CURRENCY|DEVISE)$/,
  etat: /^(STATE|ETAT|STATUT)$/,
  solde: /^(BALANCE|SOLDE)$/,
};
function lireRevolut(lignes) {
  const tete = lignes[0].map(normaliser);
  const ix = Object.fromEntries(Object.entries(REV).map(([k, r]) => [k, tete.findIndex((t) => r.test(t))]));
  const operations = [];
  let ignorees = 0;
  let solde = null;
  let dateSolde = null;
  for (const l of lignes.slice(1)) {
    const v = (k) => (ix[k] >= 0 ? l[ix[k]] : '');
    const montant = lireMontant(v('montant'));
    const date = lireDate(v('debut')) || lireDate(v('fin'));
    const etat = normaliser(v('etat'));
    const devise = v('devise');
    if (!date || montant === null || (etat && !/^(COMPLETED|TERMINE|EFFECTUE)/.test(etat)) || (devise && devise !== 'EUR')) {
      ignorees++;
      continue;
    }
    const net = arrondi(montant - (lireMontant(v('frais')) || 0));
    const epargne = /SAVINGS|EPARGNE|DEPOSIT|DEPOT/.test(normaliser(v('produit')));
    if (epargne) {
      ignorees++;
      continue;
    } // la poche épargne refléterait deux fois le même mouvement
    const type = normaliser(v('type'));
    const lib = v('libelle');
    let indice;
    if (/TOPUP|RECHARGE|AJOUT/.test(type)) indice = 'virement';
    else if (/\bATM\b|RETRAIT|DAB/.test(type)) indice = 'retrait';
    else if (/^(TO|VERS) .*(SAVINGS|EPARGNE|POCKET|POCHE|COFFRE|VAULT)/.test(normaliser(lib))) indice = 'epargne';
    else if (/^FEE|^FRAIS/.test(type)) indice = 'banque';
    if (net) operations.push({ date, montant: net, libelle: nettoyerLibelle(lib), brut: sansNumeros(v('type')), indice });
    const s = lireMontant(v('solde'));
    const f = lireDate(v('fin')) || date;
    if (s !== null && (!dateSolde || f >= dateSolde)) {
      solde = s;
      dateSolde = f;
    }
  }
  return { format: 'Revolut', type: 'revolut', operations, positions: [], ignorees, solde, dateSolde };
}

// ---------- OFX ----------
function lireOFX(texte) {
  const val = (bloc, n) => (bloc.match(new RegExp(`<${n}>([^<\\r\\n]*)`, 'i')) || [])[1]?.trim() || '';
  const operations = (texte.match(/<STMTTRN>[\s\S]*?(?=<\/STMTTRN>|<STMTTRN>|<\/BANKTRANLIST>)/gi) || [])
    .map((b) => {
      const brut = `${val(b, 'NAME')} ${val(b, 'MEMO')}`.trim();
      return {
        date: lireDate(val(b, 'DTPOSTED').slice(0, 8)),
        montant: lireMontant(val(b, 'TRNAMT')),
        libelle: nettoyerLibelle(brut),
        brut: sansNumeros(brut),
        ref: val(b, 'FITID') || undefined,
      };
    })
    .filter((o) => o.date && o.montant);
  const bal = (texte.match(/<LEDGERBAL>[\s\S]*?(?=<\/LEDGERBAL>|<AVAILBAL>|<\/STMTRS>)/i) || [])[0];
  return {
    format: 'OFX',
    type: 'autre',
    operations,
    positions: [],
    ignorees: 0,
    solde: bal ? lireMontant(val(bal, 'BALAMT')) : null,
    dateSolde: bal ? lireDate(val(bal, 'DTASOF').slice(0, 8)) : null,
  };
}

// ---------- BNP et CSV générique : on devine les colonnes ----------
/** Devine quelle colonne porte la date, le libellé, le montant (ou débit et crédit). */
export function devinerColonnes(lignes) {
  let tete = lignes.findIndex(
    (l) =>
      l.length > 2 &&
      l.some((c) => /\bDATE\b/.test(normaliser(c))) &&
      l.some((c) => /MONTANT|AMOUNT|DEBIT|CREDIT/.test(normaliser(c))) &&
      !l.some((c) => lireDate(c)),
  );
  const corps = lignes
    .slice(tete + 1)
    .filter((l) => l.some((c) => lireDate(c)) && l.some((c) => !lireDate(c) && lireMontant(c) !== null));
  const large = Math.max(0, ...corps.map((l) => l.length));
  const cols = [...Array(large).keys()];
  const part = (i, f) => corps.filter((l) => f(l[i] ?? '')).length / (corps.length || 1);
  const nom = (i) => (tete >= 0 ? normaliser(lignes[tete][i]) : '');
  const dates = cols.filter((i) => part(i, (c) => lireDate(c)) > 0.8);
  const nombres = cols.filter(
    (i) =>
      !dates.includes(i) &&
      part(i, (c) => c === '' || lireMontant(c) !== null) > 0.95 &&
      part(i, (c) => lireMontant(c) !== null) > 0.05,
  );
  const debit = nombres.find((i) => /DEBIT/.test(nom(i))) ?? -1;
  const credit = nombres.find((i) => /CREDIT/.test(nom(i))) ?? -1;
  const montant =
    nombres.find((i) => /MONTANT|AMOUNT/.test(nom(i))) ??
    nombres
      .filter((i) => !/SOLDE|BALANCE/.test(nom(i)))
      .sort((a, b) => part(b, (c) => /[,.]\d{1,2}\b/.test(c)) - part(a, (c) => /[,.]\d{1,2}\b/.test(c)) || b - a)[0] ??
    -1;
  const long = (i) => corps.reduce((s, l) => s + (l[i] ?? '').length, 0);
  const textes = cols.filter((i) => !dates.includes(i) && !nombres.includes(i)).sort((a, b) => long(b) - long(a));
  return {
    tete,
    date: dates[0] ?? -1,
    libelle: textes[0] ?? -1,
    montant: debit >= 0 && credit >= 0 ? -1 : montant,
    debit: debit >= 0 && credit >= 0 ? debit : -1,
    credit: debit >= 0 && credit >= 0 ? credit : -1,
  };
}
export function lireGenerique(lignes, colonnes) {
  const c = colonnes || devinerColonnes(lignes);
  const operations = [];
  let ignorees = 0;
  let solde = null;
  let dateSolde = null;
  let bnp = false;
  lignes.forEach((l, i) => {
    if (i === c.tete) {
      bnp ||= l.some((x) => /LIBELLE COURT/.test(normaliser(x)));
      return;
    }
    const texte = normaliser(l.join(' '));
    const date = lireDate(l[c.date]);
    let montant = c.montant >= 0 ? lireMontant(l[c.montant]) : null;
    if (c.debit >= 0) {
      const d = lireMontant(l[c.debit]);
      const k = lireMontant(l[c.credit]);
      if (d !== null || k !== null) montant = arrondi((k || 0) - Math.abs(d || 0));
    }
    const entete =
      i < 3 &&
      operations.length === 0 &&
      /SOLDE|COMPTE DE CHEQUES|COMPTE CHEQUES|LIVRET/.test(texte) &&
      !(date && montant !== null && (l[c.libelle] || '').length > 3 && !/COMPTE|SOLDE/.test(normaliser(l[c.libelle])));
    if (entete) {
      // première ligne BNP : « Compte de chèques ; ... ; 26/12/2026 ; ; 1 234,56 »
      bnp ||= /COMPTE DE CHEQUES|LIVRET/.test(texte);
      const nums = l.map(lireMontant).filter((x) => x !== null && String(x).length < 12);
      const ds = l
        .flatMap((x) => String(x).match(/\d{2}\/\d{2}\/\d{4}/g) || [])
        .map(lireDate)
        .filter(Boolean);
      const dernier = [...l].reverse().find((x) => /[,.]\d{2}\D*$/.test(x) && lireMontant(x) !== null);
      if (dernier && nums.length) {
        solde = lireMontant(dernier);
        dateSolde = ds.at(-1) || null;
      }
      return;
    }
    if (!date || montant === null) {
      if (l.length > 1) ignorees++;
      return;
    }
    if (!montant) {
      ignorees++;
      return;
    }
    const brut = l[c.libelle] || '';
    operations.push({ date, montant: arrondi(montant), libelle: nettoyerLibelle(brut), brut: sansNumeros(brut) });
  });
  return {
    format: bnp ? 'BNP Paribas' : 'CSV',
    type: bnp ? 'bnp' : 'autre',
    operations,
    positions: [],
    ignorees,
    solde,
    dateSolde,
    colonnes: c,
    lignes,
  };
}

/** Point d'entrée : reconnaît le fichier et renvoie des opérations normalisées. */
export function lireFichier(texte, nom = '') {
  if (/^%PDF/.test(texte)) throw new Error('pdf');
  if (/^PK\u0003\u0004|^\u00d0\u00cf/.test(texte)) throw new Error('excel');
  if (/<OFX>|<STMTTRN>/i.test(texte)) return lireOFX(texte);
  const lignes = lireCSV(texte);
  if (!lignes.length) throw new Error('vide');
  const tete = lignes[0].map((x) => x.toLowerCase());
  if (['datetime', 'category', 'type', 'amount', 'currency'].every((c) => tete.includes(c))) return lireTradeRepublic(lignes);
  const t2 = lignes[0].map(normaliser);
  if (
    t2.some((t) => REV.libelle.test(t)) &&
    t2.some((t) => REV.montant.test(t)) &&
    t2.some((t) => REV.etat.test(t) || REV.produit.test(t))
  )
    return lireRevolut(lignes);
  const r = lireGenerique(lignes);
  if (!r.operations.length) throw new Error('illisible');
  return { ...r, nom };
}

/**
 * Donne à chaque opération une empreinte stable, pour qu'un même relevé importé deux fois ne compte qu'une fois.
 * Deux cafés identiques le même jour restent deux opérations : on numérote les répétitions dans le fichier.
 */
export function identifier(operations, compte) {
  const vus = {};
  return operations.map((o) => {
    const base = o.ref
      ? `${compte}|${o.ref}|${o.montant}`
      : `${compte}|${o.date}|${o.montant.toFixed(2)}|${normaliser(o.brut || o.libelle)}`;
    vus[base] = (vus[base] || 0) + 1;
    return { ...o, compte, id: empreinte(`${base}|${vus[base]}`) };
  });
}
/** Sépare les nouvelles opérations de celles déjà connues. */
export function comparer(nouvelles, connues) {
  const ids = new Set(connues.map((o) => o.id));
  return { ajoutees: nouvelles.filter((o) => !ids.has(o.id)), doublons: nouvelles.filter((o) => ids.has(o.id)).length };
}
