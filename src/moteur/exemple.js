// Données d'exemple, entièrement inventées. Elles restent dans la page et ne sont jamais enregistrées.
import { ajouterMois, arrondi, joursDansMois, moisDe } from './outils.js';
import { identifier } from './imports.js';

export function donneesExemple(date) {
  const courant = moisDe(date);
  let g = 7;
  const alea = () => {
    g = (g * 16807) % 2147483647;
    return g / 2147483647;
  };
  const entre = (a, b) => arrondi(a + alea() * (b - a));
  const bnp = [];
  const rev = [];
  for (let k = -14; k <= 0; k++) {
    const mois = ajouterMois(courant, k);
    const nb = joursDansMois(mois);
    const jour = (j) => `${mois}-${String(Math.min(nb, j)).padStart(2, '0')}`;
    const a = (liste, j, montant, libelle, brut = libelle) => {
      if (jour(j) <= date) liste.push({ date: jour(j), montant, libelle, brut });
    };
    a(bnp, 2, k > -6 ? 980 : 560, 'Virement de Studio Exemple, Gratification stage', 'VIR SEPA RECU GRATIFICATION');
    a(bnp, 4, -150, 'Virement vers Revolut', 'VIR SEPA EMIS REVOLUT');
    a(rev, 4, 150, 'Recharge du compte', 'VIR RECHARGE');
    a(bnp, 5, -21.4, 'Echeance Pret Etudiant');
    a(bnp, 6, -9.99, 'Free Mobile');
    a(bnp, 8, -11.99, 'Spotify');
    a(bnp, 10, -2.9, 'Cotisation Carte');
    a(bnp, 3, -43, 'Navigo RATP');
    a(rev, 12, -13.99, 'Netflix.Com');
    for (const j of [3, 9, 15, 21, 27]) a(bnp, j, -entre(18, 52), alea() > 0.5 ? 'Carrefour City' : 'Lidl');
    for (const j of [5, 11, 14, 19, 24, 28])
      a(rev, j, -entre(7, 24), ['Restaurant Le Comptoir', 'Burger King', 'Cafe Des Arts', 'Uber Eats'][Math.floor(alea() * 4)]);
    a(rev, 7, -entre(12, 60), 'Vinted');
    a(rev, 17, -entre(15, 70), 'Decathlon');
    a(rev, 20, -entre(9, 26), 'UGC Cinéma');
    a(bnp, 18, -entre(10, 40), 'Relais Du Port');
    if (k % 3 === 0) a(bnp, 19, -entre(10, 30), 'Zelkov 33');
    a(bnp, 22, -40, 'Retrait DAB');
    if (k % 2) a(bnp, 13, -entre(8, 30), 'Pharmacie Centrale');
  }
  return {
    exemple: true,
    profil: {
      revenu: 980,
      jourRevenu: 2,
      finRevenu: ajouterMois(courant, 5),
      typeRevenu: 'stage',
      moisCoussin: 3,
      miseDeCote: 120,
    },
    pret: {
      capital: 12000,
      taux: 1.9,
      moisDiffere: 24,
      moisRemboursement: 48,
      assuranceDiffere: 2.4,
      assuranceRemboursement: 4,
      debut: ajouterMois(`${courant}-05`, -17),
    },
    comptes: [
      { id: 'ex-bnp', nom: 'Compte courant (exemple)', type: 'courant', solde: 2940, dateSolde: date },
      { id: 'ex-rev', nom: 'Revolut (exemple)', type: 'courant', solde: 85, dateSolde: date },
      { id: 'ex-liv', nom: 'Livret (exemple)', type: 'epargne', solde: 350, dateSolde: date },
    ],
    operations: [...identifier(bnp, 'ex-bnp'), ...identifier(rev, 'ex-rev')],
    regles: [],
    enveloppes: { courses: 170, transport: 45, restos: 80, sorties: 30, shopping: 60, abonnements: 30, telecom: 10 },
    evenements: [
      { id: 'revenu-apres', nom: 'Salaire après le stage', montant: 1350, debut: ajouterMois(courant, 7), fin: null },
      { id: 'logement', nom: 'Loyer en colocation', montant: -420, debut: ajouterMois(courant, 8), fin: null },
    ],
    placements: [
      { id: 'p1', nom: 'Action fictive A', enveloppe: 'Compte-titres', cout: 120, valeur: 131, dateValeur: date },
      {
        id: 'p2',
        nom: 'Épargne salariale (exemple)',
        enveloppe: 'Épargne salariale',
        cout: 600,
        valeur: 612,
        dateValeur: date,
        bloqueJusqu: ajouterMois(date, 30),
      },
    ],
    conseils: [],
  };
}
