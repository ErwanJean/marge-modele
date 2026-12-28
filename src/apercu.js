// Données de l'aperçu : entièrement inventées.
import { coffreVide } from './moteur/coffre.js';
import { donneesExemple } from './moteur/exemple.js';
import { ajouterMois, moisDe, plusJours as jours } from './moteur/outils.js';

export function apercu(date) {
  const d = donneesExemple(date);
  const noms = {
    'ex-bnp': ['BNP Paribas', 'bnp-paribas-fr', '4821'],
    'ex-rev': ['Revolut', 'revolut-fr', '0937'],
    'ex-liv': ['Livret A', null, null],
  };
  const fin = `${ajouterMois(date, 5)}T10:00:00Z`;
  const derniere = new Date(Date.now() - 42 * 60e3).toISOString();
  const etat = {
    ...coffreVide(),
    ...d,
    comptes: [
      ...d.comptes.map((c) => ({ ...c, nom: noms[c.id][0], banque: noms[c.id][1], fin4: noms[c.id][2] })),
      { id: 'ex-tr', nom: 'Trade Republic', type: 'courtier', solde: 24, dateSolde: date },
    ],
    placements: d.placements.map((p) => ({ ...p, nom: p.nom.replace(' (exemple)', '') })),
    enveloppes: {
      ...d.enveloppes,
      courses: 190,
      transport: 45,
      restos: 90,
      shopping: 60,
      sorties: 30,
      abonnements: 30,
      telecom: 10,
    },
    banques: [
      { id: 'bnp-paribas-fr', nom: 'BNP Paribas', pays: 'FR', valideJusqu: fin, derniere, comptes: [{ compte: 'ex-bnp' }] },
      { id: 'revolut-fr', nom: 'Revolut', pays: 'FR', valideJusqu: fin, derniere, comptes: [{ compte: 'ex-rev' }] },
    ],
  };
  delete etat.exemple;
  const mois = moisDe(date);
  const il = (n) => ajouterMois(date, -n);
  etat.comptes.push({ id: 'ex-pass', nom: 'Carte PASS', type: 'carte', solde: null, dateSolde: null, debite: 'ex-bnp' });
  etat.documents = [
    {
      id: 'doc1',
      type: 'paie',
      organisme: 'Studio Exemple',
      titre: 'Bulletin de paie',
      date: `${ajouterMois(mois, -1)}-02`,
      champs: [
        ['Net versé', 980],
        ['Brut', 1045.2],
      ],
      resume: '',
    },
    {
      id: 'doc2',
      type: 'pret',
      organisme: 'BNP Paribas',
      titre: 'Offre de prêt étudiant',
      date: il(17),
      champs: [
        ['Montant emprunté', 12000],
        ['Taux', '1,90 %'],
        ['Assurance au début', 2.4],
        ['Assurance ensuite', 4],
      ],
      resume: 'Report possible seulement si la banque accepte. Remboursement en avance sans frais.',
    },
    {
      id: 'doc3',
      type: 'travail',
      organisme: 'Studio Exemple',
      titre: 'Convention de stage',
      date: il(4),
      champs: [
        ['Nature', 'Stage'],
        ['Brut par mois', 1045.2],
        ['Heures par semaine', '35'],
      ],
      resume: '',
    },
    {
      id: 'doc4',
      type: 'assurance',
      organisme: 'Matmut',
      titre: 'Contrat auto (exemple)',
      date: il(9),
      champs: [
        ['Couvre', 'Auto'],
        ['Par an', 612],
        ['Échéance', '1er janvier'],
      ],
      resume: '',
    },
  ];
  etat.taches = [
    {
      id: 't1',
      genre: 'faire',
      titre: 'Demander à la banque le tableau du prêt',
      detail: 'Il dira la mensualité exacte après le différé.',
      echeance: jours(date, 9),
      statut: 'ouvert',
      cree: date,
    },
    {
      id: 't2',
      genre: 'verifier',
      titre: 'Vérifier ma première paie de stage',
      detail: 'Montant net et remboursement du transport.',
      echeance: jours(date, 26),
      statut: 'ouvert',
      cree: date,
    },
    {
      id: 't3',
      genre: 'decider',
      titre: 'Garder ou non l’assurance du prêt',
      detail: '',
      echeance: null,
      statut: 'ouvert',
      cree: date,
    },
    {
      id: 't4',
      genre: 'verifier',
      titre: 'Ancien compte : confirmation de clôture',
      detail: 'Écrit au service client.',
      echeance: null,
      statut: 'attente',
      cree: date,
    },
    { id: 't5', genre: 'faire', titre: 'Résilier l’antivirus', detail: '', echeance: null, statut: 'regle', cree: date },
  ];
  etat.periodes = [
    { id: 'p1', nom: 'Stage Studio Exemple', type: 'travail', debut: il(4), fin: null, note: '' },
    {
      id: 'p2',
      nom: 'Semaine à Lisbonne',
      type: 'voyage',
      debut: `${ajouterMois(mois, -2)}-08`,
      fin: `${ajouterMois(mois, -2)}-15`,
      note: '',
    },
    { id: 'p3', nom: 'Échange à Séoul', type: 'etudes', debut: ajouterMois(date, 3), fin: ajouterMois(date, 8), note: '' },
  ];
  etat.charges = [
    ...(etat.charges || []),
    {
      id: 'auto',
      nom: 'Assurance auto (exemple)',
      montant: 612,
      rythme: 'an',
      categorie: 'assurance',
      jour: 1,
      debut: `${ajouterMois(mois, 1)}`,
      fin: null,
      payeur: 'ta mère',
    },
  ];
  etat.comptes = etat.comptes.map((c) =>
    c.id === 'ex-bnp'
      ? {
          ...c,
          attente: [
            { date: jours(date, -1), montant: -14.2, libelle: 'Paiement en attente' },
            { date, montant: -6.5, libelle: 'Marché couvert' },
          ],
        }
      : c,
  );
  etat.conseils = [
    {
      id: 'z2',
      date,
      titre: 'Ton point de la semaine',
      texte:
        'Tes restos montent plus vite que d’habitude. À ce rythme, tu dépasserais ton budget de 12 €.\n\nUne action : garde deux repas maison d’ici dimanche.',
    },
    {
      id: 'z1',
      date: `${ajouterMois(mois, -1)}-20`,
      titre: 'Préparer la hausse du crédit',
      texte: 'Mets 120 € de côté à chaque paie. Tu auras trois mensualités d’avance avant la hausse.',
      fait: true,
    },
  ];
  etat.budgets = { [ajouterMois(mois, -1)]: etat.enveloppes };
  etat.enveloppes = {};
  etat.comptes = etat.comptes.map((c) => (c.id === 'ex-liv' ? { ...c, etablissement: 'BNP Paribas' } : c));
  etat.charges.push(
    {
      id: 'sp',
      nom: 'Spotify',
      montant: 11.99,
      rythme: 'mois',
      categorie: 'abonnements',
      jour: 8,
      debut: ajouterMois(mois, -5),
      fin: null,
      payeur: null,
    },
    {
      id: 'cr',
      nom: 'Crunchyroll',
      montant: 89.99,
      rythme: 'an',
      categorie: 'abonnements',
      jour: 20,
      debut: ajouterMois(mois, 3),
      fin: null,
      payeur: null,
    },
  );
  etat.profil = {
    ...etat.profil,
    nomRevenu: 'Stage Studio Exemple',
    trajet: { mode: 'voiture', km: 60 },
    debutContrat: il(5),
    finContrat: ajouterMois(`${mois}-28`, 5),
  };
  etat.evenements = [
    {
      id: 'logement',
      nom: 'Loyer en colocation',
      montant: -420,
      debut: ajouterMois(mois, 8),
      fin: null,
      sur: false,
      actif: true,
    },
  ];
  etat.revenus = [
    {
      id: 'job',
      nom: 'Job d’été',
      typeRevenu: 'job',
      revenu: 1450,
      debutContrat: ajouterMois(`${mois}-03`, 6),
      finContrat: ajouterMois(`${mois}-28`, 7),
      debutRevenu: ajouterMois(mois, 6),
      finRevenu: ajouterMois(mois, 7),
      sur: false,
      actif: true,
    },
    {
      id: 'alt',
      nom: 'Alternance',
      typeRevenu: 'alternance',
      revenu: 1500,
      debutContrat: ajouterMois(`${mois}-01`, 8),
      finContrat: null,
      debutRevenu: ajouterMois(mois, 8),
      finRevenu: '',
      sur: false,
      actif: true,
    },
  ];
  const pari = (x) => ({
    refPrix: 100,
    refCours: 101.2,
    dateCours: date,
    siFaux: 'Une mauvaise nouvelle sur le secteur.',
    chances: { part: 0.24, milieu: 0.01, bas: -0.12, haut: 0.15, annees: 5 },
    clos: null,
    ...x,
  });
  etat.fictifs = [
    pari({
      id: 'f1',
      symbole: 'EX1',
      nom: 'Avions fictifs',
      montant: 100,
      prix: 50,
      cours: 52.6,
      achat: il(1),
      echeance: jours(date, 31),
      cible: 112,
      par: 'claude',
      raison: 'Exemple inventé : le carnet de commandes grossit et le carburant baisse.',
    }),
    pari({
      id: 'f2',
      symbole: 'EX2',
      nom: 'Énergie fictive',
      montant: 200,
      prix: 20,
      cours: 19.1,
      achat: il(1),
      echeance: jours(date, 60),
      cible: 220,
      par: 'moi',
      raison: 'Exemple inventé.',
    }),
    pari({
      id: 'f3',
      symbole: 'EX3',
      nom: 'Puces fictives',
      montant: 100,
      prix: 10,
      cours: 10.8,
      achat: il(4),
      echeance: il(1),
      cible: 110,
      par: 'moi',
      raison: 'Exemple inventé.',
      clos: { date: il(1), prix: 10.8, ref: 103 },
    }),
  ];
  etat.cagnottes = [{ id: 'cg1', nom: 'Week-end à Lisbonne', cible: 300, montant: 110, echeance: ajouterMois(mois, 4) }];
  etat.conseils.unshift({
    id: 'z9',
    date,
    quand: Date.now(),
    question: 'Est-ce que je peux partir un week-end en avril ?',
    titre: 'Un week-end en avril',
    texte: '',
  });
  etat.conseils[1].question = 'Point de la semaine';
  return {
    etat,
    serveur: {
      banque: true,
      claude: {
        depuis: il(1),
        dernier: date,
        journal: [
          { debut: Date.now() - 5 * 3600e3, fin: Date.now() - 5 * 3600e3, outils: { situation_financiere: 1, noter_conseil: 1 } },
          { debut: Date.now() - 80 * 3600e3, fin: Date.now() - 80 * 3600e3, outils: { a_verifier: 1, classer_operations: 2 } },
        ],
      },
      widget: null,
      notifications: { cle: null, appareils: 0 },
      cles: [],
      appareils: [
        { id: 'a', nom: 'PC Windows', debut: Date.now(), ici: true },
        { id: 'b', nom: 'iPhone', debut: Date.now() - 86400e3 * 3, ici: false },
      ],
      copies: [`${mois}-01`],
      retour: 'https://ton-adresse/retour-banque',
      connecteur: 'https://ton-adresse/mcp',
    },
  };
}

const onde = (k, a, b) => Array.from({ length: 60 }, (_, i) => 100 + b * i + a * Math.sin(i / 5 + k));
const indice = (symbole, cours, jour, mois, an, k) => ({ symbole, cours, le: null, jour, mois, an, points: onde(k, 3, an / 60) });
/** Des chiffres de marché inventés, pour l'aperçu seulement. */
export const MARCHE = {
  quand: Date.now(),
  indices: [
    indice('EUNL.DE', 118.4, 0.4, 1.8, 11, 1),
    indice('^FCHI', 8000, -0.3, 0.9, 5, 2),
    indice('^GSPC', 7000, 0.6, 2.1, 12, 3),
    indice('^VIX', 16.2, -2.1, -8, -5, 4),
    indice('GC=F', 3500, 0.2, -1.4, 9, 5),
    indice('BZ=F', 75, -1.1, 3.2, -6, 6),
    indice('EURUSD=X', 1.1, 0.1, 0.4, 2, 7),
    indice('BTC-EUR', 60000, 1.9, -6.5, 14, 8),
  ],
};
/** Une courbe inventée pour n'importe quel titre. */
export const courbeExemple = (symbole, duree) => {
  const n = 90;
  const pas = { '1d': 5 * 6e4, '1mo': 864e5 / 3, '1y': 4 * 864e5, '5y': 20 * 864e5 }[duree];
  const g = [...symbole].reduce((s, c) => s + c.charCodeAt(0), duree.length);
  const brut = Array.from(
    { length: n },
    (_, i) => 100 + i * ((g % 7) - 2) * 0.06 + 3 * Math.sin(i / 7 + g) + Math.sin(i / 2.3 + g),
  );
  // Un indice affiché dans la liste garde le même cours et la même variation quand on ouvre sa courbe.
  const x = MARCHE.indices.find((y) => y.symbole === symbole);
  const cible = x && { '1d': x.jour, '1mo': x.mois, '1y': x.an }[duree];
  const pente = cible == null ? 0 : (brut[0] * (1 + cible / 100) - brut.at(-1)) / (n - 1);
  const droits = brut.map((v, i) => v + pente * i);
  const echelle = x ? x.cours / droits.at(-1) : 1;
  const points = droits.map((v, i) => [Date.now() - (n - i) * pas, v * echelle]);
  const V = points.map((p) => p[1]);
  return {
    symbole,
    nom: symbole,
    devise: 'EUR',
    cours: V.at(-1),
    depart: V[0],
    variation: Math.round((V.at(-1) / V[0] - 1) * 1e4) / 100,
    bas: Math.min(...V),
    haut: Math.max(...V),
    points,
  };
};
