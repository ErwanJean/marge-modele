// Catégories et classement automatique des opérations.
import { aMoi, personne, SOCIETE } from './libelles.js';
import { marqueDe } from './logos.js';
import { normaliser, retenir } from './outils.js';

// groupe : revenu | essentiel | envie | avenir (argent mis de côté) | neutre (ne compte pas) | inconnu
/** quoi : ce qui va dedans, en quelques mots. Une seule question tranche : qu'est-ce qui a été acheté ? Le lieu et la compagnie n'y changent rien. */
export const CATEGORIES = [
  { id: 'salaire', nom: 'Salaire', groupe: 'revenu' },
  { id: 'aides', nom: 'Aides', groupe: 'revenu' },
  { id: 'interets', nom: 'Intérêts et dividendes', groupe: 'revenu' },
  { id: 'proches', nom: 'Reçu de proches', groupe: 'revenu' },
  { id: 'autres-revenus', nom: 'Autres rentrées', groupe: 'revenu' },
  { id: 'logement', nom: 'Logement', groupe: 'essentiel', quoi: 'Chez toi : loyer, énergie' },
  { id: 'courses', nom: 'Courses', groupe: 'essentiel', quoi: 'Pris en rayon, même un sandwich' },
  { id: 'transport', nom: 'Transports', groupe: 'essentiel', quoi: 'Train, métro, taxi' },
  { id: 'voiture', nom: 'Voiture', groupe: 'essentiel', quoi: 'Essence, péage, garage' },
  { id: 'telecom', nom: 'Téléphone', groupe: 'essentiel', quoi: 'Forfait, carte SIM' },
  { id: 'sante', nom: 'Santé et soins', groupe: 'essentiel', quoi: 'Médecin, pharmacie, coiffeur' },
  { id: 'assurance', nom: 'Assurances', groupe: 'essentiel' },
  { id: 'etudes', nom: 'Études', groupe: 'essentiel', quoi: 'École, CVEC, manuels' },
  { id: 'impots', nom: 'Impôts et amendes', groupe: 'essentiel', quoi: 'Impôts, amendes, papiers' },
  { id: 'banque', nom: 'Frais bancaires', groupe: 'essentiel' },
  { id: 'credit', nom: 'Crédit', groupe: 'essentiel' },
  { id: 'carte-pass', nom: 'Carte PASS, sans détail', groupe: 'essentiel', quoi: 'Achats dont le magasin est inconnu' },
  { id: 'restos', nom: 'Restos', groupe: 'envie', quoi: 'On te sert : resto, fast-food, café, cantine' },
  { id: 'sorties', nom: 'Loisirs', groupe: 'envie', quoi: 'Cinéma, bar, jeux, sport' },
  { id: 'shopping', nom: 'Shopping', groupe: 'envie', quoi: 'Vêtements, maison, tech' },
  { id: 'abonnements', nom: 'Abonnements', groupe: 'envie', quoi: 'Payé tous les mois ou tous les ans' },
  { id: 'voyages', nom: 'Voyages', groupe: 'envie', quoi: 'Hôtel, vol, visite, excursion' },
  { id: 'cadeaux', nom: 'Cadeaux', groupe: 'envie', quoi: 'Pour quelqu’un d’autre' },
  { id: 'envoye', nom: 'Envoyé à des proches', groupe: 'envie', quoi: 'Partage de frais, coup de main' },
  { id: 'retrait', nom: 'Retraits d’espèces', groupe: 'envie', quoi: 'Billets retirés' },
  { id: 'epargne', nom: 'Mis de côté', groupe: 'avenir' },
  { id: 'investissement', nom: 'Investi', groupe: 'avenir' },
  { id: 'virement', nom: 'Entre mes comptes', groupe: 'neutre' },
  { id: 'inconnue', nom: 'Non reconnues', groupe: 'inconnu' }, // la personne a dit ne pas savoir : on compte, on ne redemande plus
  { id: 'a-classer', nom: 'À classer', groupe: 'inconnu' },
];
const PAR_ID = Object.fromEntries(CATEGORIES.map((c) => [c.id, c]));
export const categorie = (id) => PAR_ID[id] || PAR_ID['a-classer'];
export const estDepense = (id) => ['essentiel', 'envie', 'inconnu'].includes(categorie(id).groupe);

// Les règles se lisent dans l'ordre, la première qui correspond gagne. sens : '+' rentrée, '-' sortie, absent = les deux.
// 1. Ce que la banque dit elle-même. Ces mots se cherchent dans toute sa ligne.
const BANCAIRES = [
  ['banque', /FRAIS PASS|COTISATION CARTE PASS|REVPOINTS/],
  ['carte-pass', /CARREFOUR BANQUE|CARTE PASS\b|\bC-?ZAM\b/, '-'],
  ['credit', /ECHEANCE (DE )?PRET|\bPRET (ETUDIANT|PERSONNEL)|REMB(OURSEMENT)? (DE )?PRET|ECH(EANCE)? CREDIT/, '-'],
  ['banque', /CARD DELIVERY FEE|CUSTOMISATION FEE/, '-'],
  [
    'virement',
    /\bREVOLUT\b|TRADE REPUBLIC|VIR(EMENT)? (DE )?C(OM)?PTE A C(OM)?PTE|VIREMENT INTERNE|TOP-?UP|RECHARGE (DE|PAR|VIA|APPLE)/,
  ],
  ['epargne', /VIRT CPTE A CPTE|LIVRET A\b|\bLEP\b|\bLDDS?\b|LIVRET JEUNE|EPARGNE/],
  [
    'aides',
    /AGENCE DE SERVICES ET DE PAIEMENT|\bCAF\b|\bCPAM\b|AMELI|FRANCE TRAVAIL|POLE EMPLOI|\bCROUS\b.*BOURSE|BOURSE.*CROUS|\bMUTUELLE\b/,
    '+',
  ],
  ['autres-revenus', /PROFESS\w* EXPENSE|NOTES? DE FRAIS/, '+'], // des frais avancés puis rendus : pas une paie
  [
    'salaire',
    /SALAIRE|\bPAIE\b|\bPAYE\b|GRATIFICATION|REMUNERATION|INDEMNITE.*STAGE|PAYROLL|VIREMENT DE CARREFOUR FRANCE|ADECCO|MANPOWER|RANDSTAD|GOJOB|SIDE TEMP|INTERIM|MES EXTRAS/,
    '+',
  ],
  ['proches', /MANGOPAY|LEETCHI/, '+'],
  ['autres-revenus', /REMISE CHEQUES?|PRESTATION|PROMOTION REWARD|DEPOT GARANTIE/, '+'],
  ['interets', /INTERET|INTEREST|DIVIDEND/, '+'],
  ['retrait', /RETRAIT|\bDAB\b|CASH WITHDRAWAL|\bATM\b/, '-'],
  ['retrait', /VRST ESPECES|VERSEMENT ESPECES/, '+'],
  ['banque', /^\W*COMMISSIONS?\b|^\W*FRAIS\b|\bCOTISATION|\bAGIOS\b|ESPRIT LIBRE|INTERETS DEBITEURS|MINIMUM FORFAITAIRE/, '-'],
  ['impots', /DGFIP|\bIMPOTS?\b|TRESOR PUBLIC|\bAMENDE|\bANTAI\b|TIMBRE FISCAL/],
];
// 2. Le nom du commerce, et lui seul. Les références, codes et numéros de la banque n'y sont pas : un mot trouvé là ne voudrait rien dire.
const COMMERCES = [
  ['etudes', /FLYWIRE|SCOLARITE|CVEC|UNIVERSITE|CAMPUS FRANCE|BRITISH COU/, '-'],
  ['sorties', /DISNEY(?! ?(PLUS|\+))|\bGYM\b/],
  [
    'abonnements',
    /NETFLIX|SPOTIFY|DISNEY|PRIME VIDEO|AMAZON PRIME|DEEZER|YOUTUBE|\bAPPLE\b|ITUNES|GOOGLE|CANAL ?\+|CANAL PLUS|CLAUDE|ANTHROPIC|OPENAI|CHATGPT|ADOBE|MICROSOFT|\bNOTION\b|PATREON|AUDIBLE|ICLOUD|\bCANVA\b|LINKEDIN|UBER ONE|GOPRO|AVAST|TOOMICS|CRUNCHYROLL|ALLTRAILS|VISORANDO|CAPCUT|STRAVA|\bOVH\b/,
  ],
  [
    'telecom',
    /FREE MOBILE|FREE TELECOM|\bFREE\b|\bORANGE\b|\bSOSH\b|\bSFR\b|RED BY|BOUYGUES TEL|B&YOU|PRIXTEL|LEBARA|LYCAMOBILE|AIRALO|SAILY|HOLAFLY/,
  ],
  [
    'voiture',
    /\bVOITURE\b|FLASH CONDUITE|AUTO.?ECOLE|CODE AVECLAPOST|^SIV$|CITEPARK|MARKETDAC|\bP\.STAT\b|VIPARIS PNV|\bRELAIS\b|\bVIL .*\bHOR\b|STATION-SERVICE|PARCMETRE|OPNGO|AUTO WASH|\bLAVAGE\b|ELEPH(ANT)? BLEU|\bPNEUS?\b|FEU VER|CARTER.?CASH|AUTODOC|\bSAPN\b|\bALIAE\b|CERTAS|TANCARVILLE|PARKING|CARPLUS|\bINDIGO|EFFIA|\bTOTAL(ENERGIES)?\b|\bESSO(?!N)|\bSHELL\b|\bAVIA\b|\bBP\b|\bSTATION\b|CARBURANT|\bDAC\b|PEAGE|AUTOROUTE|\bAPRR\b|\bSANEF\b|\bASF\b|\bA\.?R\.?E\.?A\.?( NFC)?$|NORAUTO|\bGARAGE\b|CONTROLE TECH|\bIPA AUTO|I\.P\.A\. AUTO/,
  ],
  [
    'transport',
    /TRAINLINE|COOLTRA|VELOBLEAU|\bUBR\*|TRANSPORTS TICKETS|\bIMAGINE R\b|NAVIGO|\bGRAB\b|YOUBIKE|METRO D|TGV TAIWAN|TRAINS DE TAIWAN/,
  ],
  [
    'courses',
    /COCCI ?MARKET|VIVECO|AUTOUR DU PAIN|MARIE BLACH|7-ELEVEN|7-11|FAMILYMART|\bLOPIA\b|INTERMA|^MARKET\b|\bDIRK\b|\bJUMBO\b|GRAND FRAIS|^BOULANGER\.(?!COM)/,
  ],
  [
    'shopping',
    /^SP (?!ORT)|^BOULANGER\b|BACK MARKET|LACOSTE|ADIDAS|\bNIKE\b|\bLEVIS\b|INTERSPORT|^GIFI\b|MICROMANIA|GLAFAYETTE|SALOMON|^JD (CARRE|SPORT)|BEXLEY|\bASOS\b|NEW BALANCE|^BHV\b|SUNGLASS|^COURIR\b|PRINTEMPS HAUSS|^HM0\d+|^HETM0\d+|^H ?&? ?M ?0\d+|PULL ?& ?BEAR|\bCELIO\b|SNIPES|SPODIS|GALERIES LAFAY|STOKOMANI|RHINOSHIEL|ALLTRICKS|LA FOIR ?FOUILLE|\bLE ?PAPE\b|MAXESPORT|^DJI\b|NATURE ?& ?DECOUV|KOOPLES|LOUIS PION|^BA SH\b|MAISONPAMPLUNE|SUIT COLLECTION|\bTAILOR\b|BERSHKA|\bMANGO\b|\bGU\b|\bTNF\b|\bHEMA\b|\bGL (HAUSS|CARRE)|KING JOUET|BRICO DEPOT|\bETAM\b|RALPH LAUREN|FOOT LOCKER|MITSUI OUTLET|MITSUKOSHI|ESLITE|DAISO|ABC-MART|BREEZE CENTER|TAIPEI 101|POP MART|\bHMV\b|URBAN OUTFITTER|RAKUTEN|\bH&M\b|KRUIDVAT|NATURE & DEC|WEEKDAY|\bB&M\b|EKOSPORT|CORDONNERIE|WHSMITH|PHOTOMATON/,
  ],
  [
    'sorties',
    /ESCAPE|AQUASHOW|SPEEDPARK|BETCLIC|HELLOASSO|SONY INTERACTIV|INSTANT ?GAM|\bPSG\b|\bRIOT\b|EPIC GAMES|UBISOFT|TICKETAC|WONDERBOX|G2A|BOWLCO|KARTLAND|WAM ?PARK|SMARTBOX|GETYOURGUIDE|MUAY THA|^P \w+ TITRE|\bMANGA\b/,
  ],
  ['voyages', /STAYCATION|KIWI\.COM|\bTAP AIR|KLOOK|KKDAY|AGODA|AIRASIA|\bCAMPING\b/],
  [
    'restos',
    /LA MIE CALINE|SELECTA|IVS FRANCE|DIPSAMATIC|EAT SQUARE|SO FOODING|CAMPUS CARREFOU|\bIZLY\b|\bRESTO\b|\bREST\.|PAK PAK|LOK SIAM|^NYA ?\*|^SUNDAY ?\*|\bFOOD\b|\bREGAL\b|\bCUISINE\b|LE COMPTOIR|\bDELICES?\b|CREPERIE|GLACIER|\bSNACK\b|\bGRILL\b|\bWOK\b|\bTOAST|UBER ?\*? ?EATS|DELIVEROO|JUST EAT|\bMC ?DO|MCDONALD|BURGER|\bKFC\b|SUBWAY|\bQUICK\b|STARBUCKS|COLUMBUS|RESTAU|BRASSERIE|PIZZ|SUSHI|TACOS|KEBAB|\bCAFE\b|\bBAR\b|BISTRO|CANTINE|SODEXO|ELIOR|CROUS\b|FIVE GUYS|\bPOKE|RAMEN|TRAITEUR|TOO GOOD|\bMOS\b|SAIZERIYA|MISTER DONUT|MANGAL|ANTALYA|HIPPOPOTAMUS|NOODLES|TEOKBOKKI|CHICKEN|CROUSTY|CROISSANT|BRIOCHE|INDIANA|COMITE D.ENTREPRISE|BARISTA|COFFEE|GANDHI/,
  ],
  [
    'logement',
    /LOYER|FONCIA|CITYA|NEXITY|STUDAPART|\bEDF\b|\bENGIE\b|VEOLIA|\bSUEZ\b|EKWATEUR|OCTOPUS|IMMOBILI|RESIDENCE|\bSYNDIC\b|\bCOLOC/,
  ],
  ['assurance', /ASSURANCE|\bAXA\b|\bMAIF\b|MACIF|MATMUT|\bGMF\b|ALLIANZ|GROUPAMA|LUKO|LOVYS|CARDIF|\bMAAF\b|\bMMA\b/],
  [
    'voyages',
    /AIRBNB|BOOKING|\bHOTEL\b|HOTEL-|HOSTEL|RYANAIR|EASYJET|AIR FRANCE|TRANSAVIA|VUELING|VOLOTEA|EVA AIR|CHINA AIRLINES|EXPEDIA|TRIP\.COM|CARREFOUR VOYAGES|KAYAK|EUROSTAR/,
  ],
  [
    'transport',
    /SNCF|\bRATP\b|OUIGO|\bUBER\b|\bBOLT\b|HEETCH|BLABLA|FLIXBUS|\bLIME\b|\bDOTT\b|\bTIER\b|VELIB|KEOLIS|TRANSDEV|\bTER\b|TISSEO|\bTCL\b|\bTAN\b/,
  ],
  [
    'courses',
    /CARREFOUR|\bLIDL\b|\bALDI\b|AUCHAN|(?<!GAL |GENERAL |GAL\.|GALLET-|AV |AVENUE |PLACE |RUE )\bLECLERC|INTERMARCHE|MONOPRIX|\bMONOP\b|FRANPRIX|\bCASINO\b|PICARD|\bSUPER U\b|\bHYPER U\b|\bU EXPRESS\b|BIOCOOP|NATURALIA|\bCORA\b|\bNETTO\b|\bSPAR\b|\bVIVAL\b|BOULANGERIE|\bBOULANG\b|\bPANETIERE\b|BOUCHERIE|PRIMEUR|EPICERIE|SUPERMARCHE|\bMARCHE\b/,
  ],
  [
    'sante',
    /CAP SANTE|SELARL|\bAPGIS\b|PHARMA|\bPHIE\b|DOCTEUR|\bDR\b|DENTAL|DENTAI|DENTIST|\bAPHP\b|LABORATOIRE|HOPITAL|CLINIQUE|DOCTOLIB|\bOPTIC|KINE|MEDEC|MUTUELLE|COIFF|BARBER|\bNAILS\b/,
  ],
  [
    'shopping',
    /AMAZON|AMZN|\bZARA\b|\bH ?& ?M\b|UNIQLO|DECATHLO|\bFNAC\b|DARTY|\bIKEA\b|\bACTION\b|VINTED|SHEIN|ALIEXPRESS|\bTEMU\b|LEBONCOIN|KIABI|PRIMARK|ZALANDO|CDISCOUNT|SEPHORA|LEROY MERLIN|CASTORAMA|\bNORMAL\b|\bPAYPAL\b|\bETSY\b|\bEBAY\b|KLARNA|^ALMA\b/,
  ],
  [
    'sorties',
    /CINEMA|\bUGC\b|\bPATHE\b|GAUMONT|THEATRE|CONCERT|TICKETMASTER|\bSTEAM\b|PLAYSTATION|NINTENDO|\bXBOX\b|BASIC.?FIT|GIGAFIT|FITNESS|ESCALADE|\bPISCINE\b|MUSEE|BILLET|SHOTGUN|\bDICE\b|BOWLING|FESTIVAL|\bFDJ\b|\bSPORT\b/,
  ],
  ['cadeaux', /LEETCHI|CAGNOTTE|COTIZUP|FLEURIST/, '-'],
  ['envoye', /LYDIA|WERO|PAYLIB|SUMERIA/, '-'],
];
/** Des mots courants : ils peuvent désigner autre chose que ce que l'on croit. Le rangement est proposé, puis à confirmer. */
const DOUTEUX =
  /^(RELAIS|STATION|MARCHE|BAR|FOOD|CUISINE|PISCINE|SPORT|MANGA|CONCERT|COLOC|RESIDENCE|TER|TAN|TIER|LIME|DICE|GU|NOTION|ESCAPE|LE COMPTOIR|TOTAL|REGAL|FREE|ORANGE|CASINO|ACTION|NORMAL|QUICK|P \w+ TITRE)$/;
/** Un grand magasin ou une galerie : on y mange autant qu'on y achète. Même bien reconnu, son nom ne suffit pas. */
const GALERIE = /MITSUI OUTLET|MITSUKOSHI|BREEZE CENTER|TAIPEI 101/;
/** Dans une station, à partir de ce montant, c'est un plein : plus besoin de demander. En dessous, ça peut être un café ou un lavage. */
const PLEIN = 30;
/** Le vrai vendeur est caché derrière. Le nom seul ne dit pas ce qui a été acheté. */
export const INTERMEDIAIRE = /\bPAYPAL\b|^KLARNA$|^ALMA\b/;
const MCC = {
  5411: 'courses',
  5499: 'courses',
  5462: 'courses',
  5812: 'restos',
  5813: 'restos',
  5814: 'restos',
  4111: 'transport',
  4112: 'transport',
  4121: 'transport',
  4131: 'transport',
  5541: 'voiture',
  5542: 'voiture',
  7523: 'voiture',
  4784: 'voiture',
  5532: 'voiture',
  7538: 'voiture',
  5912: 'sante',
  8011: 'sante',
  8021: 'sante',
  4814: 'telecom',
  5651: 'shopping',
  5691: 'shopping',
  5311: 'shopping',
  5732: 'shopping',
  5942: 'shopping',
  7230: 'shopping',
  7832: 'sorties',
  7997: 'sorties',
  7941: 'sorties',
  7011: 'voyages',
  4511: 'voyages',
  4722: 'voyages',
  6011: 'retrait',
  5815: 'abonnements',
  5816: 'sorties',
  5818: 'abonnements',
};

/** Mots de liaison bancaires sans intérêt pour reconnaître un commerçant. */
const BRUIT = new Set([
  'DU',
  'DE',
  'LA',
  'LE',
  'LES',
  'DES',
  'CB',
  'CARTE',
  'SEPA',
  'VIR',
  'VIREMENT',
  'PRLV',
  'PAIEMENT',
  'SARL',
  'SAS',
  'SA',
  'FR',
  'FRA',
  'FRANCE',
  'WWW',
  'RECU',
  'EMIS',
  'INST',
  'POUR',
]);
/** Clé d'un commerçant : « Carrefour City Lyon 3 » et « CARREFOUR CITY PARIS » -> « CARREFOUR CITY ». */
export const cleCommercant = retenir((libelle) => {
  const mots = normaliser(libelle)
    .replace(/\b(?:[A-Z]\.){2,}/g, (m) => m.replace(/\./g, ''))
    .replace(/[*'.-]/g, ' ')
    .split(' ')
    .filter((m) => m.length > 1 && !/\d/.test(m) && !BRUIT.has(m));
  return mots.slice(0, 2).join(' ');
});

/** La règle apprise qui s'applique à une opération, ou undefined. Une règle peut ne viser qu'un prix : elle passe avant celle du nom seul. */
const parCle = new WeakMap(); // les règles rangées par nom : on ne les relit pas toutes pour chaque opération
const indexer = (regles) => {
  if (!parCle.has(regles)) {
    const m = new Map();
    for (const r of regles) m.set(r.cle, [...(m.get(r.cle) || []), r]);
    parCle.set(regles, m);
  }
  return parCle.get(regles);
};
export function regleDe(op, regles) {
  if (!regles?.length) return undefined;
  const index = indexer(regles);
  const sens = op.montant >= 0 ? '+' : '-';
  const cles = [
    cleCommercant(op.libelle),
    !op.pass && op.origine ? cleCommercant(op.origine) : '',
    op.vraiNom ? cleCommercant(op.vraiNom) : '',
  ].filter(Boolean);
  const L = [...new Set(cles)]
    .flatMap((k) => index.get(k) || [])
    .filter((r) => (!r.sens || r.sens === sens) && (!r.prix || Math.abs(Math.abs(op.montant) - r.prix) < 0.005));
  return L.find((r) => r.prix) || L[0];
}
/** Un virement à une personne est un cadeau seulement si son motif le dit. Le reste est un partage de frais ou un coup de main. */
const CADEAU = /CADEAU|\bKDO|ANNIV|NOEL|MARIAGE|FIANCAILLES|FIANAILLES/;
const MOTIFS = [
  ['logement', /\bLOYER\b/],
  ['cadeaux', CADEAU],
  ['voiture', /\bVOITURE\b/],
];
/** Les codes de la banque ressemblent parfois à des mots : ils sortent avant toute recherche. */
const sansCodes = (t) =>
  t
    .replace(/\+ ?COMMISSION ?:? ?[\d,.]+/g, ' ')
    .replace(/\/?REFDO [0-9A-F]+/g, ' ')
    .replace(/\bPAYLIB BN\w{6,}/g, 'PAYLIB')
    .replace(/\b(ID EMETTEUR|MDT|REF|RUM|ICS)\/\S+/g, ' ');
const enMot = (t) => t.replace(/[*.]/g, ' ').trim().toLowerCase();

/**
 * Trouve la catégorie d'une opération et dit pourquoi : { cat, source, mot, sur }.
 * source : regle, banque, marque, mot, registre, intermediaire, personne, etranger, inconnu. sur : false quand c'est une supposition à confirmer.
 * options.regles : règles apprises ; options.echeances : montants du prêt ; options.revenu : montant attendu.
 */
export function expliquer(op, options = {}) {
  const dit = (cat, source, sur = true, mot = '') => ({ cat, source, sur, mot });
  const apprise = regleDe(op, options.regles);
  const noms = [op.libelle, op.vraiNom, op.pass ? '' : op.origine]
    .map((x) => sansCodes(normaliser(x || '')).trim())
    .filter(Boolean);
  const nom = noms.join(' ');
  const texte = sansCodes(normaliser(op.pass ? op.libelle : `${op.libelle} ${op.origine || ''} ${op.brut || ''}`));
  const sens = op.montant >= 0 ? '+' : '-';
  const chercher = (L, t) => {
    for (const [cat, motif, s] of L) {
      if (s && s !== sens) continue;
      for (const x of t) {
        const m = x.match(motif);
        if (m) return [cat, m[0].trim()];
      }
    }
    return null;
  };
  const boutique = () => chercher(COMMERCES, noms);
  if (apprise)
    return dit(apprise.categorie === 'transport' && boutique()?.[0] === 'voiture' ? 'voiture' : apprise.categorie, 'regle'); // la voiture n'avait pas sa catégorie avant
  if (sens === '+' && options.capital && Math.abs(op.montant - options.capital) < 0.01) return dit('credit', 'banque'); // l'argent prêté par la banque : ni un revenu, ni un virement
  if (op.indice) return dit(op.indice, 'banque'); // la banque a donné la nature exacte (Trade Republic)
  if (aMoi(op.libelle, options.titulaire))
    return dit(
      /LIVRET|EPARGNE|\bLDDS?\b|\bPEL\b|\bCEL\b/.test(texte) || (sens === '+' && /VERS COMPTE DE CHEQUES/.test(texte))
        ? 'epargne'
        : 'virement',
      'banque',
    );
  if (sens === '+' && !op.rembourse && personne(op.libelle) && !/SALAIRE|\bPAIE\b|GRATIFICATION|REMUNERATION|LOYER/.test(texte))
    return dit('proches', 'personne');
  if (
    sens === '-' &&
    (options.echeances || []).some((e) => Math.abs(Math.abs(op.montant) - e) < 0.02) &&
    /PRET|ECH|CREDIT|BNP|CARDIF/.test(texte)
  )
    return dit('credit', 'banque');
  const b = chercher(BANCAIRES, [texte]);
  if (b) return dit(b[0], 'banque');
  if (sens === '-' && /^virement à /i.test(op.libelle) && !SOCIETE.test(normaliser(op.libelle.split(',')[0])))
    return dit(MOTIFS.find(([, m]) => m.test(nom))?.[0] || 'envoye', 'personne');
  const c = boutique();
  const connue = !!op.clair || !!marqueDe(op.vraiNom || op.libelle);
  const intermediaire = noms.some((x) => INTERMEDIAIRE.test(x));
  const flou = c && (GALERIE.test(c[1]) || (!connue && DOUTEUX.test(c[1])));
  if (c && intermediaire && ['shopping', 'abonnements'].includes(c[0])) return dit(c[0], 'intermediaire', false, enMot(c[1]));
  if (c && !flou)
    return c[0] === 'envoye' && CADEAU.test(nom)
      ? dit('cadeaux', 'personne')
      : dit(c[0], connue ? 'marque' : 'mot', true, enMot(c[1]));
  if (op.vraieCategorie && sens === '-') return dit(op.vraieCategorie, 'registre'); // trouvée dans l'annuaire ou par Claude : plus fiable qu'un mot courant
  if (c)
    return dit(c[0], 'mot', c[0] === 'voiture' && /^(RELAIS|STATION|TOTAL)$/.test(c[1]) && op.montant <= -PLEIN, enMot(c[1]));
  if (op.mcc && MCC[op.mcc]) return dit(MCC[op.mcc], 'banque');
  if (sens === '+' && options.revenu && Math.abs(op.montant - options.revenu) <= options.revenu * 0.06)
    return dit('salaire', 'mot', false);
  if (sens === '-' && op.etranger) return dit('a-classer', 'etranger', false); // être loin ne dit pas ce qui a été acheté : aucune idée par défaut
  return dit('a-classer', 'inconnu', false);
}
export const classer = (op, options) => expliquer(op, options).cat;

/** Couleur de chaque catégorie, la même partout dans l'app. Huit teintes au plus : au-delà, on ne les distingue plus. Les autres catégories en partagent une, l'icône fait la différence. L'ordre garde les couleurs voisines distinctes, y compris pour les daltoniens. */
export const COULEURS = {
  logement: 'jaune',
  voiture: 'bleu',
  courses: 'vert',
  restos: 'orange',
  shopping: 'rose',
  abonnements: 'turquoise',
  sorties: 'violet',
  sante: 'rouge',
};
const PROCHES = {
  transport: 'turquoise',
  voyages: 'bleu',
  telecom: 'turquoise',
  cadeaux: 'rose',
  envoye: 'violet',
  salaire: 'vert',
  aides: 'vert',
  interets: 'vert',
  'autres-revenus': 'vert',
  proches: 'vert',
  assurance: 'jaune',
  retrait: 'jaune',
  etudes: 'violet',
  impots: 'rouge',
  epargne: 'vert',
  investissement: 'violet',
  credit: 'ardoise',
  banque: 'ardoise',
  courant: 'bleu',
  especes: 'jaune',
  titres: 'violet',
  crypto: 'orange',
  salariale: 'violet',
};
export const couleur = (id) => COULEURS[id] || PROCHES[id] || 'gris';
