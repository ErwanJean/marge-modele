// Les relevés PDF de BNP Paribas : comptes chèques et livrets. On se fie au contenu, jamais au nom du fichier.
import { identifier, nettoyerLibelle, sansNumeros } from './imports.js';
import { arrondi, normaliser, plusJours, somme } from './outils.js';

const MOIS = [
  'JANVIER',
  'FEVRIER',
  'MARS',
  'AVRIL',
  'MAI',
  'JUIN',
  'JUILLET',
  'AOUT',
  'SEPTEMBRE',
  'OCTOBRE',
  'NOVEMBRE',
  'DECEMBRE',
];
const nombre = (t) => Number(t.replace(/\s/g, '').replace(',', '.'));
const deux = (n) => String(n).padStart(2, '0');
/** Rangées d'une page, de haut en bas. morceaux : [{ t, x, f (bord droit), y }] */
function rangees(morceaux) {
  const L = [];
  for (const m of morceaux.filter((k) => k.t.trim()).sort((a, b) => b.y - a.y || a.x - b.x)) {
    const l = L.at(-1);
    if (l && Math.abs(l.y - m.y) <= 2) l.m.push(m);
    else L.push({ y: m.y, m: [m] });
  }
  for (const l of L) l.m.sort((a, b) => a.x - b.x);
  return L;
}
/** Colle les morceaux d'un même nombre : « 1 022,08 » arrive parfois en deux parties. */
const montantEntre = (m, g, d) => {
  const t = m
    .filter((k) => k.f > g && k.f <= d && k.x > g - 60)
    .map((k) => k.t)
    .join(' ')
    .trim();
  return /^\d{1,3}(?: \d{3})*,\d{2}$|^\d+,\d{2}$/.test(t) ? nombre(t) : null;
};

/** « FACTURE(S) CARTE 4974X… DU 091126 PRESIDENT TWN 28,00TWD » -> « President Twn 28,00twd », comme le fait déjà la connexion à la banque. */
const libelleDe = (brut) =>
  nettoyerLibelle(
    brut
      .replace(/FACTURE\(S\)/i, 'FACTURE')
      .replace(/ CARTE \d{4}X+\d*/i, '')
      .replace(/^FACTURE /i, '')
      .replace(/^DU \d{6} /i, ''),
  ) || brut;

/** pages : tableau de pages, chacune un tableau de morceaux. Renvoie null si ce n'est pas un relevé BNP. */
export function lireReleveBNP(pages) {
  const P = pages.map(rangees);
  const texte = (l) =>
    l.m
      .map((k) => k.t)
      .join(' ')
      .replace(/\s+/g, ' ')
      .trim();
  const debut = (P[0] || [])
    .slice(0, 14)
    .map((l) => normaliser(texte(l)))
    .join(' ');
  const type = debut.match(/RELEVE DE (COMPTE CHEQUES|LIVRET A\b|LIVRET JEUNE|LDDS|COMPTE EPARGNE LOGEMENT)/)?.[1];
  const per = debut.match(
    new RegExp(`DU (\\d{1,2})(?:ER)? (${MOIS.join('|')}) (\\d{4}) AU (\\d{1,2})(?:ER)? (${MOIS.join('|')}) (\\d{4})`),
  );
  if (!type || !per) return null;
  const iso = (j, m, a) => `${a}-${deux(MOIS.indexOf(m) + 1)}-${deux(j)}`;
  const du = iso(per[1], per[2], per[3]);
  const au = iso(per[4], per[5], per[6]);
  const ops = [];
  let ouverture = null;
  let cloture = null;
  let fini = false;
  let totaux = null;
  let courant;
  const dater = (jm) => {
    const [j, m] = jm.split('.');
    for (const a of [au.slice(0, 4), du.slice(0, 4)]) {
      const d = `${a}-${m}-${j}`;
      if (d <= plusJours(au, 3) && d >= plusJours(du, -45)) return d;
    }
    return `${au.slice(0, 4)}-${m}-${j}`;
  };
  for (const page of P) {
    let dedans = false;
    courant = null;
    for (const l of page) {
      const t = texte(l);
      const n = normaliser(t);
      const debit = montantEntre(l.m, 395, 465);
      const credit = montantEntre(l.m, 480, 560);
      if (/^DATE N ?ATURE DES OPERATIONS/.test(n)) {
        dedans = true;
        continue;
      }
      if (!dedans || fini) {
        if (/^SOLDE (CREDITEUR|DEBITEUR) AU/.test(n) && fini) cloture = credit ?? (debit === null ? null : -debit);
        continue;
      }
      if (/^SOLDE (CREDITEUR|DEBITEUR) AU/.test(n)) {
        const v = credit ?? (debit === null ? null : -debit);
        if (ouverture === null) ouverture = v;
        else cloture = v;
        courant = null;
        continue;
      }
      if (/^TOTAL DES OPERATIONS/.test(n)) {
        totaux = { debit, credit };
        fini = true;
        courant = null;
        continue;
      }
      if (l.y < 62) {
        courant = null;
        continue;
      }
      const jour = l.m[0]?.x < 56 && /^\d{2}\.\d{2}$/.test(l.m[0].t) ? l.m[0].t : null;
      const nature = l.m
        .filter((k) => k.x > 58 && k.x < 305)
        .map((k) => k.t)
        .join(' ');
      if (jour && (debit !== null || credit !== null)) {
        courant = { date: dater(jour), montant: credit !== null ? credit : -debit, brut: nature };
        ops.push(courant);
      } else if (courant && nature) courant.brut += ` ${nature}`;
    }
  }
  const operations = ops.map((o) => {
    const b = o.brut.replace(/\s+/g, ' ').trim();
    return { date: o.date, montant: arrondi(o.montant), libelle: libelleDe(b), brut: sansNumeros(b).slice(0, 200) };
  });
  const calcule = ouverture === null ? null : arrondi(ouverture + somme(operations, (o) => o.montant));
  return {
    type: type === 'COMPTE CHEQUES' ? 'cheques' : 'livret',
    nom:
      type === 'COMPTE CHEQUES'
        ? 'BNP Paribas'
        : type === 'LIVRET A'
          ? 'Livret A'
          : type === 'LIVRET JEUNE'
            ? 'Livret Jeune'
            : type,
    du,
    au,
    ouverture,
    cloture,
    totaux,
    operations,
    juste: calcule !== null && cloture !== null && Math.abs(calcule - cloture) < 0.005,
  };
}
const jourSuivant = (d) => plusJours(d, 1);
/** Trie, retire les doublons et repère les mois manquants entre le premier et le dernier relevé. */
export function assembler(releves) {
  const parCle = {};
  let doublons = 0;
  for (const r of releves) {
    const k = `${r.nom}|${r.du}|${r.au}`;
    if (parCle[k]) doublons++;
    else parCle[k] = r;
  }
  const L = Object.values(parCle).sort((a, b) => (a.nom === b.nom ? (a.du < b.du ? -1 : 1) : a.nom < b.nom ? -1 : 1));
  const trous = [];
  const ruptures = [];
  const dernier = {};
  for (const r of L) {
    const p = dernier[r.nom];
    if (p && r.du > jourSuivant(p.au)) trous.push({ nom: r.nom, du: p.au, au: r.du });
    else if (p && p.cloture !== null && r.ouverture !== null && Math.abs(p.cloture - r.ouverture) > 0.005)
      ruptures.push({ nom: r.nom, le: r.du });
    if (!p || r.au > p.au) dernier[r.nom] = r;
  }
  return { releves: L, doublons, trous, ruptures, faux: L.filter((r) => !r.juste), dernier };
}
/** Opérations d'un compte, prêtes à être ajoutées. Deux lignes identiques le même jour restent deux opérations. */
export const operationsBNP = (releves, compte) =>
  identifier(
    releves
      .filter((r) => r.type === 'cheques')
      .flatMap((r) => r.operations)
      .sort((a, b) => (a.date + a.brut + a.montant < b.date + b.brut + b.montant ? -1 : 1)),
    compte,
  ).map((o) => ({ ...o, source: 'fichier' }));
