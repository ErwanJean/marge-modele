// L'horizon : combien il reste à dépenser, ce qui arrive, et le solde jour après jour.
import {
  bilanMois,
  creditDuMois,
  investiDuMois,
  miseDuMois,
  moyenneParCategorie,
  rythmeDuMois,
  objectifMarche,
  recurrences,
  resteAVivre,
  revenuDuMois,
  revenusAttendus,
  revenusDe,
  jourDuCredit,
  ponctuelAttendu,
  revenuTotal,
  enCours,
  soldeCompte,
  soldeDuJour,
  vieCourante,
} from './calculs.js';
import { categorie, estDepense } from './categories.js';
import { encorePreleves, questions } from './veille.js';
import { associer, chargesDuMois, etatDesCharges, partsDuMois, RYTHMES, tombe } from './charges.js';
import { aUnBudget, enveloppesDe } from './enveloppes.js';
import {
  ajouterMois,
  arrondi,
  dateLisible,
  ecartJours,
  ecartMois,
  eur,
  jourDe,
  joursDansMois,
  moisDe,
  nomMois,
  plusJours,
  somme,
  dernier,
} from './outils.js';
import { echeancier, situation } from './pret.js';

export { plusJours };

/** Ce qui revient chaque mois dans les relevés et n'a pas encore été déclaré comme dépense fixe. */
export function aDeclarer(etat, ops, mois, tout = false) {
  const rec = recurrences(ops, mois);
  const pris = new Set(
    associer(
      etat.charges || [],
      rec.filter((r) => r.montant < 0),
    ).values(),
  );
  return rec.filter((r) => !pris.has(r) && (tout || (r.montant < 0 && r.categorie !== 'credit')));
}

/** Ce qui doit entrer et sortir dans les prochains jours : revenu, crédit, abonnements repérés, événements ponctuels. */
export function aVenir(etat, ops, date, jours = 35) {
  const mois = moisDe(date);
  const fin = plusJours(date, jours);
  const liste = [];
  const rec = aDeclarer(etat, ops, mois, true);
  const suivi = ops.some((o) => moisDe(o.date) === mois);
  const enRetard = (d) => suivi && d <= date && ecartJours(d, date) <= 5; // un prélèvement décalé de quelques jours reste attendu
  const ajouter = (x) => {
    if (x.date > date && x.date <= fin && Math.abs(x.montant) >= 0.5) liste.push(x);
  }; // les dividendes de quelques centimes n'ont pas leur place ici
  for (const m of [mois, ajouterMois(mois, 1), ajouterMois(mois, 2)]) {
    for (const c of etatDesCharges(etat, ops, m))
      if (!c.payee) {
        const d = jourDe(m, Number(c.jour) || 1);
        ajouter({
          id: `fixe-${c.id}-${m}`,
          date: enRetard(d) ? plusJours(date, 1) : d,
          nom: c.nom,
          montant: -Number(c.montant),
          categorie: c.categorie,
        });
      }
    const habituel = rec.find((r) => r.categorie === 'salaire')?.jour || 31;
    for (const { r, montant: attendu } of revenusAttendus(etat, ops, m)) {
      ajouter({
        id: `rev-${m}${r.id === 'principal' ? '' : `-${r.id}`}`,
        date: jourDe(m, Number(r.jourRevenu) || habituel),
        nom:
          r.id !== 'principal' || etat.profil.nomRevenu ? r.nom : r.typeRevenu === 'stage' ? 'Gratification de stage' : 'Revenu',
        montant: attendu,
        categorie: 'salaire',
      });
    }
    for (const r of rec) {
      if (['salaire', 'credit'].includes(r.categorie)) continue;
      const deja = ops.some((o) => moisDe(o.date) === m && o.libelle === r.nom && Math.sign(o.montant) === Math.sign(r.montant));
      if (!deja)
        ajouter({ id: `rec-${r.nom}-${m}`, date: jourDe(m, r.jour), nom: r.nom, montant: r.montant, categorie: r.categorie });
    }
    for (const e of etat.evenements || [])
      if (e.unique && e.debut === m && e.sur !== false && e.actif !== false && ponctuelAttendu(e, ops, date)) {
        const d = jourDe(m, e.jour || 15);
        ajouter({
          id: `evt-${e.id}`,
          date: !e.jour && d <= date && plusJours(date, 1) <= jourDe(m, 31) ? plusJours(date, 1) : d, // sans jour précis, il reste attendu jusqu'à la fin du mois
          nom: e.nom,
          montant: Number(e.montant),
          categorie: 'autres',
        });
      }
  }
  const payes = ops.filter((o) => o.categorie === 'credit' && o.montant < 0);
  const jourReel = jourDuCredit(ops); // la banque prélève parfois un autre jour que celui de l'offre
  if (etat.pret?.capital)
    for (const l of echeancier(etat.pret)) {
      const d = jourReel ? jourDe(moisDe(l.date), jourReel) : l.date;
      if (d > date && d <= fin && !payes.some((o) => moisDe(o.date) === moisDe(l.date)))
        ajouter({
          id: `pret-${l.date}`,
          date: d,
          nom: 'Prêt étudiant',
          montant: -creditDuMois(etat, ops, moisDe(l.date), date),
          categorie: 'credit',
        });
    }
  return liste.sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : a.montant - b.montant));
}

/** Total des comptes courants, ou null si aucun solde n'est connu. */
export function soldeCourant(etat, ops) {
  const s = etat.comptes
    .filter((c) => c.type === 'courant')
    .map((c) => soldeDuJour(c, ops))
    .filter((x) => x !== null);
  return s.length ? somme(s) : null;
}

/**
 * Ce qu'il reste vraiment à dépenser d'ici la fin du mois.
 * Trois limites : le budget (revenu moins ce qui est déjà pris), l'argent du mois, et l'argent présent jusqu'à la prochaine paie. On garde la plus basse.
 */
export function libre(etat, ops, date) {
  const mois = moisDe(date);
  const r = resteAVivre(etat, ops, date);
  const venir = aVenir(etat, ops, date, r.jours - 1).filter((x) => moisDe(x.date) === mois);
  const credit = somme(
    venir.filter((x) => x.categorie === 'credit'),
    (x) => -x.montant,
  );
  const charges = somme(
    venir.filter((x) => x.montant < 0 && x.categorie !== 'credit'),
    (x) => -x.montant,
  );
  const entrees = somme(
    venir.filter((x) => x.montant > 0),
    (x) => x.montant,
  );
  if (!r.revenu && !ops.length) return null;
  // Sans solde ni dépense connue ce mois-ci, un montant serait faux : l'app préfère ne rien annoncer.
  if (soldeCourant(etat, ops) === null && !ops.some((o) => moisDe(o.date) === mois)) return null;
  const solde = soldeCourant(etat, ops);
  const sansPaie = revenusDe(etat).length > 0 && !revenuTotal(etat, mois) && !r.bilan.parCategorie.salaire;
  if (sansPaie && solde === null) return null;
  // Tant que la prochaine paie n'est pas arrivée, l'argent déjà présent doit suffire.
  const paie = aVenir(etat, ops, date, 62).find((x) => x.categorie === 'salaire' && (sansPaie || moisDe(x.date) === mois));
  const avantPaie = paie ? aVenir(etat, ops, date, ecartJours(date, paie.date)).filter((x) => x.montant < 0) : [];
  const resteAMettre = sansPaie ? 0 : Math.max(0, arrondi(r.mise - Math.max(0, r.bilan.avenir)));
  const finMois = jourDe(mois, 31);
  const L = [];
  if (!sansPaie) L.push({ limite: 'budget', montant: arrondi(r.reste - charges) });
  if (solde !== null && !(sansPaie && paie))
    L.push({ limite: 'solde', montant: arrondi(solde + entrees - credit - charges - resteAMettre) });
  if (solde !== null && paie)
    L.push({
      limite: 'attente',
      montant: arrondi(solde + somme(avantPaie, (x) => x.montant)),
      jusqua: paie.date,
      jours: Math.max(1, ecartJours(date, paie.date)),
      creditAVenir: -somme(
        avantPaie.filter((x) => x.categorie === 'credit'),
        (x) => x.montant,
      ),
      charges: -somme(
        avantPaie.filter((x) => x.categorie !== 'credit'),
        (x) => x.montant,
      ),
    });
  const choix = L.reduce((a, x) => (x.montant < a.montant ? x : a));
  const jours = choix.jours || r.jours;
  const b = aUnBudget(etat, mois) ? budgetDuMois(etat, ops, mois) : null;
  return {
    resteBudget: b ? arrondi(b.prevu - b.depense) : null, // ce que laissent les catégories : l'écran dit quand le montant va au-delà
    jusqua: finMois,
    revenu: arrondi(r.revenu - r.reprise),
    reprise: r.reprise,
    credit: r.credit,
    mise: r.mise,
    depense: r.depense,
    charges,
    solde,
    entrees,
    creditAVenir: credit,
    resteAMettre,
    mois,
    ...choix,
    jours,
    parJour: arrondi(Math.max(0, choix.montant) / jours),
  };
}

/** Le solde jour par jour sur le mois : le passé d'après les relevés, la suite estimée. */
export function paysage(etat, ops, date) {
  const actuel = soldeCourant(etat, ops);
  if (actuel === null) return null;
  const mois = moisDe(date);
  const nb = joursDansMois(mois);
  const auj = Number(date.slice(8));
  const suivis = new Set(etat.comptes.filter((c) => c.type === 'courant' && soldeCompte(c, ops) !== null).map((c) => c.id));
  const duMois = ops.filter((o) => suivis.has(o.compte) && moisDe(o.date) === mois);
  const jours = [];
  const attente = somme(
    etat.comptes.filter((c) => suivis.has(c.id)),
    (c) => enCours(c, ops),
  ); // les paiements en attente pèsent sur aujourd'hui, pas sur les jours passés
  // Avant la première opération connue, le solde est inconnu : le dessin commence là.
  const premiere = ops.reduce((m, o) => (suivis.has(o.compte) && o.date < m ? o.date : m), date);
  const debut = premiere < jourDe(mois, 1) ? 1 : Math.max(1, Math.min(auj - 1, Number(premiere.slice(8))));
  for (let j = debut; j <= auj; j++) {
    const d = jourDe(mois, j);
    jours.push({
      date: d,
      solde: arrondi(
        actuel -
          (j < auj ? attente : 0) -
          somme(
            duMois.filter((o) => o.date > d),
            (o) => o.montant,
          ),
      ),
      prevu: false,
    });
  }
  // Rythme des dépenses du quotidien : celui du mois en cours à partir du 10, avant celui du mois type, sinon celui des jours écoulés.
  const venir = aVenir(etat, ops, date, nb - auj).filter((x) => moisDe(x.date) === mois);
  const fixes = somme(aDeclarer(etat, ops, mois), (r) => -r.montant) + somme(chargesDuMois(etat, mois), (c) => c.montant);
  const type = vieCourante(etat, ops, mois).montant;
  const b = bilanMois(ops, mois);
  const reel = rythmeDuMois(etat, ops, date);
  const rythme =
    reel !== null
      ? reel
      : type
        ? Math.max(0, type - fixes) / 30
        : auj >= 5
          ? Math.max(0, b.depenses + (b.parCategorie.credit || 0)) / auj
          : 0;
  let s = actuel;
  for (let j = auj + 1; j <= nb; j++) {
    const d = jourDe(mois, j);
    s +=
      somme(
        venir.filter((x) => x.date === d),
        (x) => x.montant,
      ) - rythme;
    jours.push({ date: d, solde: arrondi(s), prevu: true });
  }
  return {
    jours,
    aujourdhui: auj - debut,
    actuel,
    fin: jours.at(-1).solde,
    premierNegatif: jours.find((x) => x.prevu && x.solde < 0) || null,
    rythme: arrondi(rythme),
  };
}

/** Le budget d'un mois : chaque enveloppe avec ce qui est dépensé, et les dépenses sans enveloppe. */
export function budgetDuMois(etat, ops, mois) {
  const b = bilanMois(ops, mois);
  const P = aUnBudget(etat, mois) ? partsDuMois(etat, mois).filter((c) => c.categorie !== 'credit') : [];
  const etale = {};
  const fixes = {};
  const noms = {};
  const entiers = {};
  for (const c of P) {
    fixes[c.categorie] = arrondi((fixes[c.categorie] || 0) + c.part);
    if (c.etalee) {
      etale[c.categorie] = arrondi((etale[c.categorie] || 0) + c.part);
      (noms[c.categorie] ||= []).push(c.nom);
    }
  }
  // Un abonnement annuel compte sa part chaque mois. Le mois où il est prélevé, cette part remplace le montant entier.
  if (Object.keys(etale).length)
    for (const c of etatDesCharges(etat, ops, mois))
      if (c.payee && P.some((p) => p.id === c.id && p.etalee)) entiers[c.rangee] = arrondi((entiers[c.rangee] || 0) + c.preleve);
  const depense = (c) => arrondi(Math.max(0, -(b.parCategorie[c] || 0) - (entiers[c] || 0)) + (etale[c] || 0));
  const choisi = enveloppesDe(etat, mois);
  const env = { ...choisi };
  for (const [c, m] of Object.entries(fixes)) env[c] = Math.max(env[c] || 0, m); // le budget couvre au moins les dépenses fixes
  const lignes = Object.entries(env)
    .map(([c, prevu]) => ({
      id: c,
      nom: categorie(c).nom,
      prevu,
      depense: depense(c),
      reste: arrondi(prevu - depense(c)),
      etale: etale[c] || 0,
      etales: noms[c] || [],
      fixe: Math.min(fixes[c] || 0, prevu),
      releve: choisi[c] > 0 && prevu > choisi[c] ? choisi[c] : null,
    }))
    .sort((x, y) => y.prevu - x.prevu);
  const hors = Object.keys(b.parCategorie)
    .filter((c) => estDepense(c) && c !== 'credit' && !env[c] && depense(c) > 0)
    .map((c) => ({ id: c, nom: categorie(c).nom, depense: depense(c) }))
    .sort((x, y) => y.depense - x.depense);
  return {
    lignes,
    hors,
    prevu: somme(lignes, (l) => l.prevu),
    depense: somme(lignes, (l) => l.depense),
    horsTotal: somme(hors, (l) => l.depense),
    etale: somme(lignes, (l) => l.etale),
  };
}

/** Le compte d'où tu paies au quotidien et celui où tombe ta paie. Sans second compte courant, tout reste au même endroit. */
export function comptesDuPlan(etat) {
  const C = etat.comptes.filter((c) => c.type === 'courant');
  const voulu = etat.profil?.compteQuotidien;
  const q =
    voulu === 'aucun'
      ? null
      : C.find((c) => c.id === voulu) ||
        (C.length > 1 ? C.find((c) => /revolut|n26|sumeria|lydia|bunq/i.test(c.nom)) : null) ||
        null;
  return { quotidien: q, principal: C.find((c) => c !== q) || q };
}
/**
 * Le plan d'un mois : ce qui rentre, puis où va chaque euro, dans l'ordre où il faut s'en occuper le jour de la paie.
 * fait : ce qui a déjà bougé sur tes comptes ce mois-là.
 */
export function planDuMois(etat, ops, date, mois) {
  const b = budgetDuMois(etat, ops, mois);
  const c = comptesDuPlan(etat);
  const B = bilanMois(ops, mois);
  const paies = revenusDe(etat)
    .filter((r) => r.sur !== false)
    .map((r) => ({ nom: r.nom, montant: revenuDuMois(r, mois), jour: Number(r.jourRevenu) || null }))
    .filter((r) => r.montant > 0);
  const revenu = somme(paies, (p) => p.montant);
  const credit = creditDuMois(etat, ops, mois, date);
  const mise = miseDuMois(etat, mois);
  const investir = investiDuMois(etat, mois);
  const fixes = somme(b.lignes, (l) => l.fixe);
  const quotidien = arrondi(b.prevu - fixes);
  const vire = c.quotidien
    ? arrondi(
        Math.max(
          0,
          somme(
            ops.filter((o) => o.compte === c.quotidien.id && o.categorie === 'virement' && moisDe(o.date) === mois),
            (o) => o.montant,
          ),
        ),
      )
    : 0;
  return {
    mois,
    budget: b,
    principal: c.principal,
    compteQuotidien: c.quotidien,
    paies,
    revenu,
    recu: B.revenus,
    credit,
    creditPaye: arrondi(Math.max(0, -(B.parCategorie.credit || 0))),
    mise,
    investir,
    livret: arrondi(mise - investir),
    mis: arrondi(Math.max(0, B.avenir)),
    fixes,
    quotidien,
    vire,
    marge: arrondi(revenu - credit - mise - b.prevu),
  };
}
/** Une cagnotte : un projet, un montant, une date. Rien ne bouge à la banque, c'est une étiquette sur l'argent mis de côté. */
export function etatCagnotte(c, date) {
  const mis = Number(c.montant) || 0;
  const cible = Number(c.cible) || 0;
  const manque = arrondi(Math.max(0, cible - mis));
  const n = c.echeance ? Math.max(1, ecartMois(moisDe(date), c.echeance)) : null;
  return {
    ...c,
    mis,
    cible,
    manque,
    part: cible ? mis / cible : 0,
    mois: n,
    parMois: n && manque ? Math.ceil(manque / n) : 0,
    atteinte: cible > 0 && manque === 0,
  };
}

/** Où finirait chaque budget à la fin du mois si le rythme continue. Les dépenses fixes ne sont pas extrapolées. */
export function auRythme(etat, ops, date) {
  const mois = moisDe(date);
  const part = Number(date.slice(8)) / joursDansMois(mois);
  if (part < 0.25) return {};
  const fixes = etatDesCharges(etat, ops, mois);
  const r = {};
  for (const l of budgetDuMois(etat, ops, mois).lignes) {
    const F = fixes.filter((c) => c.categorie === l.id && (RYTHMES[c.rythme]?.pas || 1) === 1);
    const payees = somme(
      F.filter((c) => c.payee),
      (c) => c.montant,
    );
    if (
      ops.filter((o) => o.categorie === l.id && o.montant < 0 && moisDe(o.date) === mois).length -
        F.filter((c) => c.payee).length <
      3
    )
      continue; // trop peu d'achats pour prévoir
    r[l.id] = arrondi(somme(F, (c) => c.montant) + l.etale + Math.max(0, l.depense - l.etale - payees) / part);
  }
  return r;
}

/** Les points à regarder, du plus urgent au moins urgent. L'accueil montre le premier. */
export const conseils = dernier((etat, ops, date) => {
  const L = [];
  const mois = moisDe(date);
  const p = paysage(etat, ops, date);
  const b = budgetDuMois(etat, ops, mois);
  const o = objectifMarche(etat, ops, date);
  for (const x of etat.banques || []) {
    if (x.erreur === 'expiree' || (x.valideJusqu && x.valideJusqu.slice(0, 10) <= date))
      L.push({
        id: `banque-${x.id}`,
        sorte: 'banque',
        ton: 'alerte',
        titre: `La connexion à ${x.nom} a expiré`,
        texte: 'Redonne ton accord à la banque pour continuer à recevoir tes opérations.',
        lien: 'reglages/banques',
        action: 'Reconnecter',
      });
    else if (x.valideJusqu && ecartJours(date, x.valideJusqu.slice(0, 10)) <= 7)
      L.push({
        id: `banque-${x.id}`,
        sorte: 'banque',
        ton: 'info',
        titre: `La connexion à ${x.nom} expire bientôt`,
        texte: `Ton accord prend fin le ${dateLisible(x.valideJusqu.slice(0, 10))}.`,
        lien: 'reglages/banques',
        action: 'Renouveler',
      });
  }
  if (
    etat.profil?.revenu &&
    etat.profil.finContrat &&
    etat.profil.finContrat < date &&
    ecartJours(etat.profil.finContrat, date) > 20 &&
    !revenuTotal(etat, mois) &&
    !(etat.evenements || []).some((e) => e.id === 'revenu-apres')
  )
    L.push({
      id: `contrat-${etat.profil.finContrat}`,
      ton: 'alerte',
      titre: `Ton contrat est noté comme fini le ${dateLisible(etat.profil.finContrat, true)}`,
      texte: 'Marge compte donc zéro revenu ensuite. Vérifie l’année.',
      lien: 'previsions/revenu',
      action: 'Corriger',
    });
  const preleve = ops.filter((x) => x.categorie === 'credit' && x.montant < 0 && /ECHEANCE/i.test(x.origine || x.libelle));
  const attendu = o && !o.marchePassee ? o.mensualiteAvant : 0;
  if (
    attendu &&
    preleve.length >= 2 &&
    preleve[0].montant === preleve[1].montant &&
    Math.abs(-preleve[0].montant - attendu) > 0.5
  )
    L.push({
      id: `pret-ecart-${preleve[0].montant}`,
      interne: true,
      ton: 'info',
      titre: `Ton prêt te coûte ${eur(-preleve[0].montant, 2)} par mois, Marge attendait ${eur(attendu, 2)}`,
      texte: 'Marge compte déjà le vrai prélèvement. Demande le tableau d’amortissement à ta banque pour comprendre l’écart.',
      lien: 'reglages/credit',
      action: 'Voir',
    });
  const derniere = ops.reduce((m, x) => (x.date > m ? x.date : m), '');
  if (derniere && !etat.banques?.length && ecartJours(derniere, date) > 7)
    L.push({
      id: 'a-jour',
      ton: 'info',
      titre: `Tes opérations s’arrêtent au ${dateLisible(derniere)}`,
      texte: 'Ce que tu as dépensé depuis n’est pas compté. Importe un relevé récent.',
      lien: 'operations',
      action: 'Mettre à jour',
    });
  if (
    etat.comptes.length &&
    !etat.comptes.some((c) => c.type === 'epargne') &&
    ops.some((x) => /LIVRET/i.test(`${x.origine || x.libelle} ${x.brut || ''}`))
  )
    L.push({
      id: 'livret',
      ton: 'info',
      titre: 'Ton livret manque dans Marge',
      texte: 'Les banques ne transmettent pas les livrets. Indique son solde une fois : Marge suivra tes virements.',
      lien: 'comptes',
      action: 'Ajouter',
    });
  if (!etat.comptes.length)
    L.push({
      id: 'comptes',
      ton: 'info',
      titre: 'Ajoute ton premier compte',
      texte: 'Relie une banque ou importe un relevé pour voir où part ton argent.',
      lien: 'reglages/banques',
      action: 'Ajouter',
    });
  else if (p === null)
    L.push({
      id: 'soldes',
      ton: 'info',
      titre: 'Indique le solde de tes comptes',
      texte: 'Il suffit d’une fois : l’app suit ensuite tes opérations.',
      lien: 'comptes',
      action: 'Indiquer',
    });
  if (p?.premierNegatif)
    L.push({
      id: `solde-${mois}`,
      sorte: 'solde',
      ton: 'alerte',
      titre: `Tes comptes passeraient sous zéro le ${dateLisible(p.premierNegatif.date)}`,
      texte: 'Au rythme actuel et avec les prélèvements attendus.',
      lien: 'budget',
      action: 'Voir le budget',
    });
  else if (p && p.actuel < Number(etat.preferences?.seuilSolde || 0))
    L.push({
      id: `bas-${mois}`,
      sorte: 'solde',
      ton: 'alerte',
      titre: `Il reste ${eur(p.actuel)} sur tes comptes`,
      texte: `Tu m’as demandé de te prévenir sous ${eur(etat.preferences.seuilSolde)}.`,
      lien: 'operations',
      action: 'Voir',
    });
  // Quelques euros de trop ne méritent pas une alerte : la page Budget les montre déjà.
  for (const l of b.lignes.filter((x) => x.reste <= -10))
    L.push({
      id: `budget-${l.id}-${mois}`,
      sorte: 'budget',
      ton: 'alerte',
      titre: `${l.nom} : ${eur(-l.reste)} au-dessus du budget`,
      texte: `Tu as dépensé ${eur(l.depense)} pour ${eur(l.prevu)} prévus.`,
      lien: 'budget',
      action: 'Ajuster',
    });
  const rythme = auRythme(etat, ops, date);
  const restants = joursDansMois(mois) - Number(date.slice(8));
  for (const l of b.lignes)
    if (l.reste >= -0.5 && rythme[l.id] > l.prevu * 1.1 && rythme[l.id] > l.prevu + 10 && restants > 0)
      L.push({
        id: `rythme-${l.id}-${mois}`,
        sorte: 'budget',
        ton: 'info',
        titre: `${l.nom} : tu finirais à ${eur(rythme[l.id])} pour ${eur(l.prevu)} prévus`,
        texte: `Pour tenir, reste sous ${eur(Math.max(0, l.reste) / restants)} par jour d’ici la fin du mois.`,
        lien: 'budget',
        action: 'Voir',
      });
  for (const a of encorePreleves(etat, ops))
    L.push({
      id: `preleve-${a.id}-${a.derniere}`,
      sorte: 'questions',
      ton: 'alerte',
      titre: `${a.nom} t’a encore prélevé ${eur(a.montant, 2)}`,
      texte: `Tu voulais le résilier le ${dateLisible(a.depuis)}. Il coûte ${eur(a.parAn)} par an.`,
      lien: 'budget',
      action: 'Voir',
    });
  for (const x of momentsCles(etat, ops, date, 10).filter((y) => y.montant < 0 && y.genre !== 'credit'))
    L.push({
      id: `gros-${x.id}`,
      sorte: 'gros',
      ton: 'info',
      titre: `${x.nom} : ${eur(-x.montant, 2)} le ${dateLisible(x.date)}`,
      texte: 'Garde cette somme sur ton compte.',
      lien: 'previsions',
      action: 'Voir',
    });
  const nq = questions(etat, ops, date).length;
  if (nq)
    L.push({
      id: `questions-${mois}-${Math.ceil(Number(date.slice(8)) / 7)}`,
      sorte: 'questions',
      interne: true,
      ton: 'info',
      titre: nq > 1 ? `Marge a ${nq} questions` : 'Marge a une question',
      texte: 'Quelques secondes suffisent pour garder un budget juste.',
      lien: '',
      action: 'Répondre',
    });
  const aClasser = ops.filter((x) => x.categorie === 'a-classer' && ecartJours(x.date, date) <= 365).length;
  if (aClasser >= 3)
    L.push({
      id: 'a-classer',
      ton: 'info',
      titre: `${aClasser} opérations à classer`,
      texte: 'Range-les une fois, l’app retiendra pour les suivantes.',
      lien: 'operations/trier',
      action: 'Classer',
    });
  for (const r of rappels(etat, date))
    L.push({ id: r.id, sorte: 'questions', ton: 'info', titre: r.titre, texte: r.texte, lien: r.lien, action: 'Mettre à jour' });
  const frais = ops.filter((x) => x.categorie === 'banque' && x.montant < 0 && ecartJours(x.date, date) <= 90);
  const sf = -somme(frais, (x) => x.montant);
  const arrondis = -somme(
    frais.filter((x) => /RevPoints/i.test(x.libelle)),
    (x) => x.montant,
  );
  if (sf >= 10)
    L.push({
      id: `frais-${mois}`,
      ton: 'info',
      titre: `${eur(sf)} de frais bancaires en 3 mois`,
      texte:
        arrondis >= 3
          ? `Dont ${eur(arrondis)} d’arrondis Revolut, à couper dans Revolut : RevPoints, Spare change.`
          : 'Cotisations et frais de carte à l’étranger compris.',
      lien: 'operations/categorie/banque',
      action: 'Voir',
    });
  if (o && !o.marchePassee && o.dispo !== null && o.manque > 0)
    L.push({
      id: 'marche',
      ton: 'info',
      titre:
        o.ceMois > 0
          ? `Mets ${eur(o.ceMois)} de côté ce mois-ci`
          : `Mets ${eur(o.parMois)} de côté par mois${etat.profil.debutRevenu > mois ? ` dès ${nomMois(etat.profil.debutRevenu)}` : ''}`,
      texte: `${o.finAvant ? `Ton contrat s’arrête avant que ton crédit passe à ${eur(o.mensualiteApres)} par mois.` : `Ton crédit passe à ${eur(o.mensualiteApres)} par mois dans ${o.moisAvantMarche} mois.`} Il manque ${eur(o.manque)} pour ${o.moisCoussin} mensualités d’avance.`,
      lien: 'previsions',
      action: 'Voir',
    });
  if (etat.profil?.typeRevenu === 'stage' && !etat.profil.finRevenu)
    L.push({
      id: 'fin-stage',
      ton: 'info',
      titre: 'Quand se termine ton stage ?',
      texte: 'Sans cette date, les prévisions supposent que ton revenu continue.',
      lien: 'previsions/revenu',
      action: 'Indiquer',
    });
  const suivant = ajouterMois(mois, 1);
  const jourDuMois = Number(date.slice(8));
  if (etat.comptes.length && ops.length && jourDuMois >= 24 && !etat.budgets?.[suivant])
    L.push({
      id: `budget-${suivant}`,
      sorte: 'budget',
      ton: 'info',
      titre: `Prépare ton budget de ${nomMois(suivant)}`,
      texte: aUnBudget(etat, suivant)
        ? 'Garde le même ou laisse Marge en proposer un nouveau.'
        : 'Marge te propose des montants, tu ajustes.',
      lien: `budget/${suivant}`,
      action: 'Préparer',
    });
  else if (etat.comptes.length && !aUnBudget(etat, mois))
    L.push({
      id: 'budget-vide',
      ton: 'info',
      titre: 'Fixe ton premier budget',
      texte: 'L’app te propose des montants à partir de ce que tu dépenses.',
      lien: 'budget',
      action: 'Commencer',
    });
  return L;
});

const TRIMESTRE = 92;
/** Ce qu'aucune banque ne transmet se recopie à la main tous les trois mois : épargne salariale et livrets. Le rappel disparaît dès que la valeur est à jour. */
export function rappels(etat, date) {
  const L = [];
  for (const p of etat.placements || []) {
    if (!(p.fonds?.length || p.enveloppe === 'Épargne salariale') || !p.dateValeur) continue;
    const n = ecartJours(p.dateValeur, date);
    if (n >= TRIMESTRE)
      L.push({
        id: `rappel-${p.id}-${p.dateValeur}`,
        titre: `Mets à jour : ${p.nom}`,
        texte: `La valeur date du ${dateLisible(p.dateValeur, true)}. Ouvre ton espace en ligne, recopie la valeur de chaque part : le nombre de parts ne change pas.`,
        lien: `comptes/${p.id}`,
        prochaine: plusJours(p.dateValeur, TRIMESTRE),
      });
  }
  const V = (etat.comptes || []).filter(
    (c) => c.type === 'epargne' && !c.banque && c.dateSolde && ecartJours(c.dateSolde, date) >= TRIMESTRE,
  );
  if (V.length)
    L.push({
      id: `rappel-livrets-${V[0].dateSolde}`,
      titre: `Vérifie ${V.length > 1 ? 'tes livrets' : `ton ${V[0].nom}`}`,
      texte: `Aucune banque ne transmet les livrets. Dernière vérification le ${dateLisible(V[0].dateSolde, true)}.`,
      lien: `comptes/${V[0].id}`,
    });
  return L;
}

/** Ce qui mérite une notification sur le téléphone. */
export function alertes(etat, ops, date) {
  const actives = etat.preferences?.alertes || {};
  const L = conseils(etat, ops, date).filter((x) => x.sorte && actives[x.sorte]);
  if (actives.credit)
    for (const x of aVenir(etat, ops, date, 3).filter((y) => y.categorie === 'credit'))
      L.push({
        id: x.id,
        sorte: 'credit',
        titre: `Crédit : ${eur(-x.montant, 2)} le ${dateLisible(x.date)}`,
        texte: 'Vérifie que ton compte est assez rempli.',
        lien: 'previsions',
      });
  return L;
}
export { moyenneParCategorie };

const depenseReelle = (o) =>
  estDepense(o.categorie) && o.categorie !== 'credit' && !(o.categorie === 'a-classer' && o.montant > 0);
/** Ce que tu as dépensé, jour après jour, comparé au mois d'avant. Le crédit et les virements entre tes comptes ne comptent pas. */
export function courbe(ops, date, mois = moisDe(date)) {
  const cumul = (m, fin) => {
    const nb = joursDansMois(m);
    const T = Array(nb + 1).fill(0);
    for (const o of ops) if (moisDe(o.date) === m && o.date <= date && depenseReelle(o)) T[Number(o.date.slice(8))] -= o.montant;
    const L = [];
    let total = 0;
    for (let j = 1; j <= Math.min(nb, fin); j++) {
      total = arrondi(total + T[j]);
      L.push({ date: jourDe(m, j), total: Math.max(0, total), duJour: arrondi(T[j]) });
    }
    return L;
  };
  const courant = mois === moisDe(date);
  const nb = joursDansMois(mois);
  const jours = cumul(mois, courant ? Number(date.slice(8)) : nb);
  const avantMois = ajouterMois(mois, -1);
  const connu = ops.length > 0 && ops.at(-1).date.slice(0, 7) <= avantMois;
  const avant = connu ? cumul(avantMois, 31) : [];
  const depense = jours.at(-1).total;
  const memeJour = avant.length ? avant[Math.min(jours.length, avant.length) - 1].total : null;
  return {
    mois,
    avantMois,
    nb,
    courant,
    jours,
    avant,
    depense,
    memeJour,
    ecart: memeJour === null ? null : arrondi(depense - memeJour),
  };
}
/** Où part l'argent : les catégories du mois, de la plus grosse à la plus petite, avec le mois d'avant. */
export function repartition(ops, mois) {
  const T = {};
  const avant = ajouterMois(mois, -1);
  for (const o of ops) {
    const m = moisDe(o.date);
    if ((m !== mois && m !== avant) || !depenseReelle(o)) continue;
    const x = (T[o.categorie] ||= { id: o.categorie, nom: categorie(o.categorie).nom, montant: 0, avant: 0, nb: 0 });
    if (m === mois) {
      x.montant -= o.montant;
      x.nb++;
    } else x.avant -= o.montant;
  }
  const L = Object.values(T)
    .map((x) => ({ ...x, montant: arrondi(x.montant), avant: arrondi(x.avant) }))
    .filter((x) => x.montant > 0.5)
    .sort((a, b) => b.montant - a.montant);
  return { lignes: L, total: somme(L, (x) => x.montant) };
}

const GROS = 40;
/** Les dates qui comptent sur un an : grosses dépenses, début et fin de chaque revenu, hausse du crédit. Un revenu pas signé est marqué « peut-être ». */
export function momentsCles(etat, ops, date, jours = 366) {
  const fin = plusJours(date, jours);
  const L = [];
  const poser = (x) => {
    if (x.date > date && x.date <= fin) L.push(x);
  };
  const mois = moisDe(date);
  const N = Math.ceil(jours / 28);
  for (const c of etat.charges || []) {
    if (c.payeur || !(Number(c.montant) >= GROS) || (RYTHMES[c.rythme]?.pas || 1) === 1) continue;
    for (let i = 0; i <= N; i++) {
      const m = ajouterMois(mois, i);
      if (tombe(c, m))
        poser({
          id: `${c.id}-${m}`,
          date: jourDe(m, Number(c.jour) || 1),
          nom: c.nom,
          montant: -Number(c.montant),
          genre: 'depense',
          categorie: c.categorie,
        });
    }
  }
  for (const e of etat.evenements || [])
    if (e.actif !== false && Math.abs(Number(e.montant)) >= GROS)
      poser({
        id: `evt-${e.id}`,
        date: jourDe(e.debut, e.jour || 1),
        nom: e.nom,
        montant: Number(e.montant),
        genre: e.unique ? 'depense' : 'mensuel',
        categorie: e.id === 'logement' ? 'logement' : Number(e.montant) > 0 ? 'autres-revenus' : 'a-classer',
        incertain: e.sur === false,
      });
  for (const r of revenusDe(etat)) {
    if (r.actif === false) continue;
    const incertain = r.sur === false;
    if (r.debutContrat)
      poser({
        id: `deb-${r.id}`,
        date: r.debutContrat,
        nom: `Début : ${r.nom}`,
        montant: Number(r.revenu),
        genre: 'revenu',
        categorie: 'salaire',
        incertain,
      });
    if (r.finContrat)
      poser({
        id: `fin-${r.id}`,
        date: r.finContrat,
        nom: `Fin : ${r.nom}`,
        montant: 0,
        genre: 'fin',
        categorie: 'salaire',
        incertain,
      });
  }
  if (etat.pret?.capital) {
    const s = situation(etat.pret, date);
    if (!s.marchePassee)
      poser({
        id: 'marche',
        date: s.marche.date,
        nom: 'Hausse du crédit',
        montant: -s.mensualiteApres,
        genre: 'credit',
        categorie: 'credit',
      });
  }
  return L.sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : a.montant - b.montant));
}
