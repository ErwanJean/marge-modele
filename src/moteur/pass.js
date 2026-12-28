// Les relevés PDF de la carte PASS. BNP n'affiche que « Carrefour Banque » : ces relevés donnent le magasin de chaque achat.
import { arrondi, ecartJours, normaliser } from './outils.js';

const JOUR = /^(\d{2})\/(\d{2})$/;
const nombre = (t) => {
  const s = t.replace(/[€\s\u00a0]/g, '');
  const x = s
    .replace(/[.,](\d{2})$/, '#$1')
    .replace(/[.,]/g, '')
    .replace('#', '.');
  return Number(x);
};

/** Regroupe les morceaux de texte d'une page en lignes, de haut en bas et de gauche à droite. morceaux : [{ t, x, y }] */
export function enLignes(morceaux) {
  const L = [];
  for (const m of morceaux.filter((k) => k.t.trim()).sort((a, b) => b.y - a.y || a.x - b.x)) {
    const l = L.at(-1);
    if (l && Math.abs(l.y - m.y) <= 2.5) l.m.push(m);
    else L.push({ y: m.y, m: [m] });
  }
  return L.map((l) =>
    l.m
      .sort((a, b) => a.x - b.x)
      .map((m) => m.t.trim())
      .join(' ')
      .replace(/[^\x20-\x7E\u00C0-\u017F€]/g, ' ')
      .replace(/\s+/g, ' ')
      .trim(),
  );
}

// Le relevé coupe les noms à 7 lettres : on rétablit ceux qu'on reconnaît avec certitude.
const NOMS = [
  [/^CARREFOUR MARKET|^MARKET /, 'Carrefour Market'],
  [/^SERVICE$/, 'Transports, tickets'],
  [/^COTISATION DE VOTRE CB/, 'Cotisation carte PASS'],
  [/^MC DONA/, 'McDonald’s'],
  [/^INTERMA/, 'Intermarché'],
  [/^STAYCAT/, 'Staycation'],
  [/^KLARNA/, 'Klarna'],
  [/^EXPRESS PARIS/, 'Carrefour Express'],
  [/^DECATHL/, 'Decathlon'],
  [/^BOUYGUE/, 'Bouygues Telecom'],
  [/^ALIEXPR/, 'AliExpress'],
  [/^APPLE\.C/, 'Apple'],
  [/^DELIVER/, 'Deliveroo'],
  [/^CASTORA/, 'Castorama'],
  [/^LEROY M/, 'Leroy Merlin'],
  [/^FOOT LO/, 'Foot Locker'],
  [/^H M HE|^H&M/, 'H&M'],
  [/^AUTO WA/, 'Auto Wash'],
  [/^BOULANG/, 'Boulangerie'],
  [/^CARTER-/, 'Carter-Cash'],
  [/^NATURE&/, 'Nature & Découvertes'],
  [/^BP DAC/, 'BP'],
  [/^ESSO/, 'Esso'],
  [/^AMSTERD/, 'Amsterdam'],
  [/^A\.SAILY/, 'Saily'],
  [/^CCV\*KFC/, 'KFC'],
  [/^PATHE/, 'Pathé'],
  [/^FNAC/, 'Fnac'],
  [/^PRESIDE/, '7-Eleven Taïwan'],
  [/^L HIPPO/, 'Hippopotamus'],
  [/^MT TAIP/, 'Métro de Taipei'],
  [/^SODEXO/, 'Sodexo'],
  [/^PT TANC/, 'Pont de Tancarville'],
  [/^KRUIDVA/, 'Kruidvat'],
  [/^AUTOROU/, 'Autoroute'],
  [/^PSGBILL/, 'PSG Billetterie'],
  [/^INDIANA/, 'Indiana Café'],
  [/^COMITE/, 'Comité d’entreprise'],
];
const beau = (t) => t.toLowerCase().replace(/(^|[\s'(/*.-])(\p{L})/gu, (_, a, b) => a + b.toUpperCase());
/** « ACHAT DECATHL 89 28/03 1907 » -> « Decathlon ». */
export function commercant(brut) {
  let t = brut.replace(/^(ACHAT|AVOIR PORTEUR|ANNULATION ACHAT|RETRAIT)\s+/i, '').trim();
  if (/^FRAIS SUR OPE/i.test(t)) return 'Frais PASS à l’étranger';
  const magasin = t.match(/^(.+?)\s+\d{2,3} \d{3,4}$/);
  if (magasin && !/\d{2}\/\d{2}/.test(t))
    return /^(CARREFOUR )?MARKET\b/i.test(t)
      ? 'Carrefour Market'
      : /^EXPRESS\b/i.test(t)
        ? 'Carrefour Express'
        : `Carrefour ${beau(magasin[1])}`; // un numéro de magasin sans date : une caisse Carrefour
  t = t
    .replace(/\s+\d{2}\/\d{2}(\s+\d+)?$/, '')
    .replace(/\s+\d+\s+[A-Z]{3}$/, '')
    .trim();
  const court = t.replace(/\s+\d{1,5}(\s+\d{4})?$/, '').trim();
  const connu = NOMS.find(([r]) => r.test(normaliser(t)) || r.test(normaliser(court)));
  if (connu) return connu[1];
  return beau(court) || 'Achat PASS';
}

/** Lit les lignes d'un relevé. Renvoie null si ce n'est pas un relevé de carte PASS. */
export function lirePass(lignes) {
  const texte = lignes.join('\n');
  const p = texte.match(/du (\d{2})\/(\d{2})\/(\d{2}) au (\d{2})\/(\d{2})\/(\d{2})/i);
  if (!p || !/CARTE PASS/i.test(texte)) return null;
  const debut = `20${p[3]}-${p[2]}-${p[1]}`;
  const fin = `20${p[6]}-${p[5]}-${p[4]}`;
  const dater = (jj, mm) => {
    const a = `${fin.slice(0, 4)}-${mm}-${jj}`;
    return ecartJours(fin, a) > 40 ? `${Number(fin.slice(0, 4)) - 1}-${mm}-${jj}` : a;
  };
  const achats = [];
  let total = null;
  for (const l of lignes) {
    const T = l.match(/Total des achats.* au \d{2}\/\d{2} (\d[\d ]*[.,]\d{2})/i);
    if (T) {
      total = nombre(T[1]);
      continue;
    }
    const mots = l.split(' ');
    if (!JOUR.test(mots[0]) || !JOUR.test(mots[1] || '')) continue;
    // Deux colonnes identiques pour un achat, une seule avec un signe moins pour un avoir. Comparer les colonnes évite d'avaler l'heure collée au montant.
    const reste = l.slice(12).trim();
    const m = reste.match(/^(.*?) (\d[\d ]*[.,]\d{2}) ?€? \2 ?€?$/) || reste.match(/^(.*?) (-? ?\d{1,4}[.,]\d{2}) ?€?$/);
    if (!m) continue;
    let nom = m[1];
    let montant = nombre(m[2]);
    const [, jj, mm] = mots[1].match(JOUR);
    const [, vj, vm] = mots[0].match(JOUR);
    if (/REMBOURSEMENT PAR VIREMENT/i.test(nom)) continue; // le même argent que l'avoir, déjà vu dans BNP
    const avoir = /^(AVOIR|ANNULATION)/i.test(nom) || montant < 0;
    if (/-$/.test(nom)) nom = nom.slice(0, -1).trim();
    montant = Math.abs(montant);
    achats.push({
      date: dater(jj, mm),
      valeur: dater(vj, vm),
      nom: commercant(nom) === 'Uber' && montant === 5.99 ? 'Uber One' : commercant(nom),
      brut: nom,
      devise: nom.match(/\b\d+ ([A-Z]{3}) \d{2}\/\d{2}/)?.[1] || null,
      montant: arrondi(avoir ? montant : -montant),
    });
  }
  return {
    debut,
    fin,
    total,
    achats,
    juste:
      total === null ||
      [achats, achats.filter((a) => a.montant < 0)].some((L) => Math.abs(total + L.reduce((x, a) => x + a.montant, 0)) < 0.015),
  };
}

/** Relie chaque achat du relevé au prélèvement de la banque : même montant, quelques jours plus tard. Chaque prélèvement ne sert qu'une fois. */
export function relierPass(achats, operations) {
  const L = operations.filter((o) => !o.pass && /CARREFOUR BANQUE/.test(normaliser(`${o.libelle} ${o.brut || ''}`)));
  const deja = new Set(operations.filter((o) => o.pass).map((o) => o.pass));
  const vus = {};
  const A = [];
  for (const a of achats) {
    const b = `${a.date}|${a.brut}|${a.montant}`;
    vus[b] = (vus[b] || 0) + 1;
    A.push({ ...a, cle: `${b}|${vus[b]}` });
  }
  const nouveaux = A.filter((a) => !deja.has(a.cle));
  const paires = [];
  nouveaux.forEach((a, i) => {
    for (const o of L)
      if (o.montant === a.montant) {
        const e = ecartJours(a.valeur, o.date);
        if (e >= -1 && e <= (a.montant > 0 ? 35 : 8)) paires.push({ i, o, e: Math.abs(e - (a.montant > 0 ? 3 : 2)) });
      }
  });
  const pris = new Set();
  const liens = new Map();
  for (const { i, o } of paires.sort((x, y) => x.e - y.e || x.i - y.i))
    if (!liens.has(i) && !pris.has(o.id)) {
      liens.set(i, o);
      pris.add(o.id);
    }
  return {
    relies: [...liens].map(([i, o]) => ({ achat: nouveaux[i], op: o })),
    seuls: nouveaux.filter((_, i) => !liens.has(i)),
    deja: A.length - nouveaux.length,
  };
}
export const commandesPass = (relies) =>
  relies.map(({ achat, op }) => ({
    t: 'modifierOp',
    id: op.id,
    changement: {
      libelle: achat.montant > 0 && !/^Frais/.test(achat.nom) ? `Remboursement ${achat.nom}` : achat.nom,
      pass: achat.cle,
      achat: achat.date,
      ...(achat.devise ? { devise: achat.devise } : {}),
    },
  }));
