// Rend lisibles les libellés des banques et en tire ce qu'ils cachent : pays, remboursement, titulaire. Rien n'est modifié dans les données, tout est recalculé à la lecture.
import { normaliser } from './outils.js';

const PAYS = {
  twn: 'Taïwan',
  tha: 'Thaïlande',
  phl: 'Philippines',
  nld: 'Pays-Bas',
  irl: 'Irlande',
  usa: 'États-Unis',
  sgp: 'Singapour',
  hkg: 'Hong Kong',
  deu: 'Allemagne',
  bel: 'Belgique',
  lux: 'Luxembourg',
  gbr: 'Royaume-Uni',
  esp: 'Espagne',
  ita: 'Italie',
  prt: 'Portugal',
  che: 'Suisse',
  jpn: 'Japon',
  kor: 'Corée du Sud',
  swe: 'Suède',
  cze: 'Tchéquie',
  fra: 'France',
};
const DEVISES = {
  twd: 'Taïwan',
  thb: 'Thaïlande',
  php: 'Philippines',
  jpy: 'Japon',
  krw: 'Corée du Sud',
  gbp: 'Royaume-Uni',
  chf: 'Suisse',
  vnd: 'Vietnam',
  idr: 'Indonésie',
  hkd: 'Hong Kong',
  sgd: 'Singapour',
  myr: 'Malaisie',
  try: 'Turquie',
  cad: 'Canada',
  aud: 'Australie',
  cny: 'Chine',
  mad: 'Maroc',
  czk: 'Tchéquie',
  pln: 'Pologne',
  huf: 'Hongrie',
  sek: 'Suède',
  dkk: 'Danemark',
  nok: 'Norvège',
};
// Noms officiels peu parlants -> le nom affiché sur la boutique. President Chain Store exploite les 7-Eleven de Taïwan.
const NOMS = [
  [/^PRESIDENT\b/, '7-Eleven', 'Taïwan'],
  [/^TAIWAN FAMILYMA/, 'FamilyMart', 'Taïwan'],
  [/^TAIWAN HIGH SPE/, 'TGV Taïwan', 'Taïwan'],
  [/^TRA$/, 'Trains de Taïwan', 'Taïwan'],
  [/^KAOHSIUNG RAPID/, 'Métro de Kaohsiung', 'Taïwan'],
  [/^MT TAIPEI RAPID/, 'Métro de Taipei', 'Taïwan'],
  [/^MT TAOYUAN METR/, 'Métro de Taoyuan', 'Taïwan'],
  [/^YOUBIKE/, 'YouBike', 'Taïwan'],
  [/^OIL (TAIWAN|TUNG)|^CPC$/, 'Station-service', 'Taïwan'],
  [/^MITSUI OUTLET/, 'Mitsui Outlet', 'Taïwan'],
  [/^THE ESLITE/, 'Eslite', 'Taïwan'],
  [/^TAIPEI 101|^TAIPEI FINANCIAL/, 'Taipei 101', 'Taïwan'],
  [/^SHIN KONG MITSU/, 'Shin Kong Mitsukoshi', 'Taïwan'],
  [/^MISTER DON?UN?T/, 'Mister Donut', 'Taïwan'],
  [/^TAIWAN DAISO/, 'Daiso', 'Taïwan'],
  [/^GU TAIWAN/, 'GU', 'Taïwan'],
  [/^TAIWAN SAIZERIY/, 'Saizeriya', 'Taïwan'],
  [/^HUA SHAN/, 'Huashan', 'Taïwan'],
  [/^(WWW\.)?GRAB/, 'Grab', ''],
  [/^MCD-|^MCDONALD|^MC ?DONALD/, 'McDonald’s', ''],
  [/^KLOOK/, 'Klook', ''],
  [/^SPOTIFY/, 'Spotify', ''],
  [/^APPLE\.COM/, 'Apple', ''],
  [/^ANTHROPIC/, 'Anthropic (Claude)', ''],
  [/^UBER ?\*? ?EATS/, 'Uber Eats', ''],
  [/^UBER(?! ONE)/, 'Uber', ''],
  [/^PAYPAL EUROPE/, 'PayPal', ''],
  [/^REVPOINTS/, 'Arrondis Revolut (RevPoints)', ''],
  [/^ECHEANCE PRET/, 'Échéance du prêt', ''],
  [/^COMMISSIONS COTISATION A UNE OFFRE/, 'Cotisation BNP Esprit Libre', ''],
  [/^COTISATION DE VOTRE CB/, 'Cotisation carte PASS', ''],
  [/^BOUYGUES TELE/, 'Bouygues Telecom', ''],
  [/^NLOV\w{8,}/, 'Transports aux Pays-Bas (OVpay)', 'Pays-Bas'],
  [/^SP APM\b/, 'APM Monaco', ''],
  [/M TAG CUMUL/, 'M TAG Grenoble', ''],
  [/^INPI VADS/, 'INPI', ''],
  [/^EPC ?\*? ?EPIC/, 'Epic Games', ''],
  [/^LS NEOMA/, 'Cafétéria NEOMA', ''],
];

/** Retire la référence Wero, une suite de chiffres et de lettres de a à f, sans toucher au motif écrit par la personne. */
const sansReference = (t) => {
  const i = t.indexOf('Wero');
  if (i < 0) return t;
  const m = t
    .slice(i + 4)
    .trim()
    .split(' ');
  while (m.length && /^[0-9a-f]{1,40}$/i.test(m[0]) && (/\d/.test(m[0]) || m[0].length <= 3)) m.shift();
  return `${t.slice(0, i)}Wero ${m.join(' ')}`.trim();
};
/** « President Twn 128,00twd » -> { libelle: '7-Eleven', pays: 'Taïwan', etranger: true }. */
export function lire(op) {
  let t = String(op.libelle || '');
  let pays = '';
  let etranger = false;
  const rembourse = /^REMBOURST CB DU |^Remboursement /i.test(t);
  t = t.replace(/^REMBOURST CB DU |^Remboursement /i, '').replace(rembourse ? /^\d{6} | \d{9,10}$/g : /$^/, '');
  const dab = t.match(/^RETRAIT DAB \d{2}\/\d{2}\/\d{2}.*?([\d ]+)([a-z]{3})$/i);
  if (dab && dab[2].toLowerCase() !== 'eur')
    return {
      libelle: `Retrait ${DEVISES[dab[2].toLowerCase()] || 'à l’étranger'}`,
      pays: DEVISES[dab[2].toLowerCase()] || '',
      etranger: true,
      rembourse,
    };
  if (/^RETRAIT DAB/i.test(t)) return { libelle: 'Retrait d’espèces', pays: '', etranger: false, rembourse };
  const fin = t.match(/^(.*?) ?\b([a-z]{3}) ([\d ]+,\d{2})([a-z]{3})(?:\+commission.*)?$/i);
  if (fin) {
    const d = fin[4].toLowerCase();
    pays = PAYS[fin[2].toLowerCase()] || '';
    etranger = d !== 'eur' && d !== 'usd';
    if (DEVISES[d]) pays = DEVISES[d];
    t = fin[1].trim() || t;
  }
  if (/^VIREMENT/i.test(t))
    t = sansReference(t)
      .replace(/\/Refdo [0-9a-f]+/i, 'un proche')
      .replace(/\bPaylib Bn\w{6,}/i, 'Paylib')
      .replace(/,? ?Envoi D Argent.*$/i, '')
      .replace(/,? ?\/(Ref|Ben)\b.*$/i, '')
      .replace(/, Notprovid.*$/i, '')
      .replace(/ {2,}/g, ' ')
      .trim();
  const n = normaliser(t);
  const connu = NOMS.find(([r]) => r.test(n));
  if (connu) {
    t = connu[1];
    if (connu[2]) {
      pays = connu[2];
      etranger = true;
    }
  }
  if (op.devise && op.devise !== 'EUR') {
    etranger = true;
    pays = pays || DEVISES[op.devise.toLowerCase()] || '';
  }
  return { libelle: rembourse ? `Remboursement ${t}` : t, pays, etranger, rembourse, clair: !!connu };
}

const CIVIL = new Set(['M', 'MR', 'MME', 'MLE', 'MLLE', 'MELLE', 'MONSIEUR', 'MADAME', 'OU']);
const tiers = (texte) =>
  normaliser(texte.split(',')[0])
    .replace(/^VIREMENT (DE|A) /, '')
    .split(' ')
    .filter((m) => m && !CIVIL.has(m));
/** Trouve le nom du titulaire dans ses virements vers ses propres comptes, pour ne jamais les prendre pour une dépense. */
export function trouverTitulaire(operations) {
  const n = {};
  for (const o of operations)
    if (
      /vers/i.test(`${o.libelle} ${o.brut || ''}`) && // le tri rapide d'abord : cette lecture se refait à chaque changement
      (/VIREMENT VERS (COMPTE DE CHEQUES|LIVRET|COMPTE EPARGNE|LDD|PEL|CEL)/.test(normaliser(o.libelle)) ||
        /VIREMENT VERS (COMPTE DE CHEQUES|LIVRET)/.test(normaliser(o.brut || '')))
    ) {
      const k = tiers(o.libelle)
        .filter((m) => m.length > 1)
        .sort()
        .join(' ');
      if (k.includes(' ')) n[k] = (n[k] || 0) + 1;
    }
  const [k] = Object.entries(n).sort((a, b) => b[1] - a[1])[0] || [];
  return k ? k.split(' ') : null;
}
export const aMoi = (libelle, titulaire) => {
  if (!titulaire) return false;
  const m = new Set(tiers(libelle));
  return titulaire.every((x) => m.has(x));
};
export const SOCIETE =
  /\b(SOCIETE|SA|SAS|SARL|SASU|EURL|SCI|UAB|BV|GMBH|LTD|INC|FRANCE|GROUPE|BANQUE|LOGISTICS|SERVICES?|TEMP|IMMO|ASSOCIATION|MAIRIE|TELECOM|EXTRAS|CAF|CPAM|TRAVAIL|EPARGNE|INTEREPARGNE|FABBRIQUE|STUDIO|ENTREPRISE|EUROPE|INTERIM|MUTUELLE|ASSURANCES?|UNIVERSITE|ECOLE|CROUS)\b/;
/** Virement avec une personne, pas une entreprise. */
export function personne(libelle) {
  if (!/^virement (de|à) /i.test(libelle)) return false;
  const brut = normaliser(libelle.split(',')[0]);
  if (/^VIREMENT (DE|A) (M|MR|MME|MLE|MLLE|MELLE) /.test(brut)) return true;
  const m = tiers(libelle);
  return m.length >= 2 && m.length <= 6 && !SOCIETE.test(brut) && !/\d/.test(brut);
}
