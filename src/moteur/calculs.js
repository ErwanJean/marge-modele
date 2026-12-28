// Analyses : mois en cours, budget, récurrences, prévisions, priorités.
import { categorie, expliquer, cleCommercant, estDepense, regleDe } from './categories.js';
import { chargesDuMois, dejaDansReleves, etatDesCharges, mensuelles, partsDuMois } from './charges.js';
import {
  ajouterMois,
  arrondi,
  ecartJours,
  ecartMois,
  jourDe,
  joursDansMois,
  joursOuvres,
  mediane,
  moisDe,
  plusJours,
  somme,
  normaliser,
} from './outils.js';
import { lire, trouverTitulaire } from './libelles.js';
import { echeanceDuMois, echeancier, situation } from './pret.js';
import { enveloppesDe } from './enveloppes.js';
import { interetsDuMois, livretsDe } from './livrets.js';
import { logoDe } from './logos.js';
export { proposerBudget } from './budget.js';

export const TYPES_COMPTE = {
  courant: { nom: 'Compte courant', dispo: true },
  epargne: { nom: 'Livret ou épargne disponible', dispo: true },
  courtier: { nom: 'Espèces chez un courtier', dispo: true },
  carte: { nom: 'Carte à crédit (PASS)', dispo: false },
};
/** Échéances possibles du crédit, avec et sans assurance, pour les reconnaître dans les relevés. */
export function montantsEcheance(pret) {
  if (!pret?.capital) return [];
  const s = situation(pret, pret.debut);
  return [
    s.mensualiteAvant,
    s.mensualiteApres,
    arrondi(s.mensualiteAvant - pret.assuranceDiffere),
    arrondi(s.mensualiteApres - pret.assuranceRemboursement),
  ];
}

/** Classe tout, puis repère les virements entre comptes et évite le double comptage de la carte PASS. */
/** Quel livret ce virement alimente ou vide. Avec plusieurs livrets, seul un nom écrit en clair permet de le dire. */
const livretVise = (livrets, texte) => {
  if (livrets.length === 1) return /LIVRET|VERS COMPTE DE CHEQUES/i.test(texte) ? livrets[0].id : undefined;
  const t = normaliser(texte);
  return livrets.find((c) => {
    const n = normaliser(c.nom).match(/LIVRET (A|JEUNE)\b|\bLDDS?\b|\bLEP\b/)?.[0];
    return n && new RegExp(`\\b${n}\\b`).test(t);
  })?.id;
};
const MUET = /^(Opération sans libellé|TRADE REPUBLIC\b.*)$/i;
/** Un courtier envoie souvent ses mouvements sans aucun texte : le sens et la taille du montant suffisent à les reconnaître. */
const muette = (m) =>
  m > 0 && m < 5
    ? { libelle: 'Intérêts ou dividendes', indice: 'interets' }
    : m > 0
      ? { libelle: 'Argent versé', indice: 'virement' }
      : { libelle: 'Achat de titres', indice: 'investissement' };
/** Le nom exact d'abord. Sinon le même nom suivi d'une ville : « CAFE BLEU NANCY » pour « CAFE BLEU ». */
const connu = (C, cle) => {
  if (C[cle]) return C[cle];
  const m = cle.split(' ');
  for (let n = m.length - 1; n >= 1 && m.length - n <= 2; n--) {
    const k = m.slice(0, n).join(' ');
    if (k.replace(/ /g, '').length >= 7 && C[k] && (!C[k].libelle || normaliser(C[k].libelle).startsWith(k.split(' ')[0])))
      return C[k];
  }
  return undefined;
};
/** La carte PASS coupe la ville : « CAFE » doit retrouver « CAFE NANCY », seulement s'il n'y a qu'un commerce possible. */
const coupe = (C, cle) => {
  if (cle.replace(/ /g, '').length < 4) return undefined;
  const L = Object.keys(C).filter((k) => k.startsWith(`${cle} `) && k.split(' ').length <= cle.split(' ').length + 2);
  return L.length === 1 ? C[L[0]] : undefined;
};
let lectures = null; // la dernière lecture de chaque opération, gardée tant que les comptes et les commerces connus ne changent pas
/** connu : un nom que l'on peut montrer, parce qu'il vient de l'annuaire, de Claude ou d'une marque répandue. regle : la règle apprise qui a rangé l'opération. */
export function preparerOperations(etat) {
  const options = {
    regles: etat.regles || [],
    echeances: montantsEcheance(etat.pret),
    capital: Number(etat.pret?.capital) || null,
    revenu: etat.profil?.revenu,
    titulaire: trouverTitulaire(etat.operations),
    commercants: Object.fromEntries((etat.commercants || []).filter((c) => c.nom && c.sur && !c.base).map((c) => [c.id, c])),
  };
  const precis = {};
  for (const c of etat.commercants || []) if (c.base && c.nom) (precis[c.base] ||= []).push(c); // plusieurs abonnements chez un même commerçant : on les distingue par le prix et le jour
  const livrets = etat.comptes.filter((c) => c.type === 'epargne' && !c.banque); // les banques ne transmettent pas les livrets : on suit le seul livret déclaré grâce aux virements
  const courants = new Set(etat.comptes.filter((c) => c.type === 'courant').map((c) => c.id));
  const courtiers = new Set(etat.comptes.filter((c) => c.type === 'courtier').map((c) => c.id));
  const reglage = [etat.commercants, etat.pret, options.revenu, (options.titulaire || []).join(' '), etat.comptes]; // comparés un à un : que des objets conservés ou du texte
  if (!lectures || lectures.reglage.some((x, i) => x !== reglage[i])) lectures = { reglage, vues: new WeakMap() };
  /** Lit une opération : son nom, son commerce, sa catégorie probable. Les règles n'interviennent pas ici, ce travail peut donc être gardé. */
  const lecture = (o) => {
    const deja = lectures.vues.get(o);
    if (deja) return deja;
    const l = lire(o);
    const x = { ...o, ...l, origine: o.libelle, base: cleCommercant(l.libelle), suivi: courants.has(o.compte) };
    if (courtiers.has(o.compte) && MUET.test(l.libelle)) Object.assign(x, muette(o.montant));
    const vrai =
      precis[x.base]?.find(
        (c) =>
          Math.abs(Math.abs(o.montant) - c.montant) < 0.005 &&
          (!c.jour || Math.min(...[0, 30, -30].map((d) => Math.abs(Number(o.date.slice(8)) - c.jour + d))) <= 6) &&
          (!c.du || o.date >= c.du) &&
          (!c.mois || Number(o.date.slice(5, 7)) === c.mois),
      ) ||
      connu(options.commercants, x.base) ||
      (o.pass && x.base ? coupe(options.commercants, x.base) : undefined);
    const y = vrai ? { ...x, vraiNom: vrai.nom, vraieCategorie: vrai.categorie } : x;
    const r = { l, x, y, vrai, e: expliquer(y, { ...options, regles: null }) };
    lectures.vues.set(o, r);
    return r;
  };
  const ops = etat.operations
    .map((o) => {
      const { l, y, vrai, e: seul, x: lu } = lecture(o);
      const x = { ...lu };
      const regle = o.choix ? null : regleDe(y, options.regles);
      const versVoiture = (cat) => (cat === 'transport' && seul.cat === 'voiture' ? 'voiture' : cat); // la voiture n'avait pas sa catégorie avant
      const e = regle ? { cat: versVoiture(regle.categorie), source: 'regle', sur: true, mot: '' } : seul;
      const cat = o.choix ? versVoiture(o.choix) : e.cat;
      const idee = o.choix ? (o.doute ? cat : null) : e.sur || cat === 'a-classer' ? null : cat; // une supposition ne range rien : elle devient une suggestion
      Object.assign(x, {
        categorie: idee ? 'a-classer' : cat,
        sur: !idee && cat !== 'a-classer',
        mot: o.choix ? '' : e.mot,
        source: o.choix ? o.choixPar || 'toi' : vrai?.par === 'claude' && e.source === 'registre' ? 'claude' : e.source,
      });
      if (idee) x.idee = idee;
      if (regle) x.regle = regle.id;
      if (vrai && !/^virement/i.test(l.libelle)) {
        x.libelle = `${l.rembourse ? 'Remboursement ' : ''}${vrai.nom}`;
        x.adresse = vrai.adresse;
        if (vrai.domaine) x.domaine = vrai.domaine;
      }
      x.connu = !!vrai || !!l.clair || !!logoDe(x.libelle);
      if (x.categorie === 'epargne' && courants.has(o.compte)) x.versLivret = livretVise(livrets, `${o.libelle} ${o.brut || ''}`);
      return x;
    })
    .sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : a.id < b.id ? 1 : -1));
  const parMontant = {};
  for (const o of ops) (parMontant[Math.abs(o.montant).toFixed(2)] ||= []).push(o);
  const indice = (o) =>
    o.categorie === 'proches'
      ? false
      : o.categorie === 'virement' ||
        o.categorie === 'epargne' ||
        /VIR|TRANSF|TOPUP|TOP-UP|RECHARGE|INBOUND|OUTBOUND|INPAYMENT/i.test(`${o.brut} ${o.libelle}`);
  for (const liste of Object.values(parMontant))
    for (const sortie of liste.filter(
      (o) =>
        o.montant < 0 &&
        !o.paire &&
        !o.choix &&
        o.categorie !== 'carte-pass' &&
        !['marque', 'mot', 'registre', 'claude', 'intermediaire', 'regle'].includes(o.source),
    )) {
      const entree = liste
        .filter(
          (o) =>
            o.montant > 0 &&
            !o.paire &&
            !o.choix &&
            o.compte !== sortie.compte &&
            Math.abs(ecartJours(o.date, sortie.date)) <= 4 &&
            o.categorie !== 'proches' &&
            !['cadeaux', 'envoye'].includes(sortie.categorie) &&
            (indice(o) || indice(sortie)),
        )
        .sort((a, b) => Math.abs(ecartJours(a.date, sortie.date)) - Math.abs(ecartJours(b.date, sortie.date)))[0];
      if (entree) {
        sortie.paire = entree.id;
        entree.paire = sortie.id;
        sortie.categorie = 'virement';
        entree.categorie = 'virement';
      }
    }
  // Si la carte PASS est suivie dans le détail, le prélèvement global sur BNP ferait compter les achats deux fois.
  const cartes = new Set(etat.comptes.filter((c) => c.type === 'carte').map((c) => c.id));
  const moisDetailles = new Set(ops.filter((o) => cartes.has(o.compte)).map((o) => moisDe(o.date)));
  for (const o of ops)
    if (
      o.categorie === 'carte-pass' &&
      !cartes.has(o.compte) &&
      (moisDetailles.has(moisDe(o.date)) || moisDetailles.has(ajouterMois(moisDe(o.date), -1)))
    )
      o.categorie = 'virement';
  return ops;
}

/** Solde d'un compte aujourd'hui : solde connu + opérations postérieures. */
export function soldeCompte(compte, operations) {
  if (compte.solde === null || compte.solde === undefined || compte.solde === '') return null;
  return arrondi(
    Number(compte.solde) +
      somme(
        operations.filter((o) => o.compte === compte.id && o.date > (compte.dateSolde || '0')),
        (o) => o.montant,
      ) -
      somme(
        operations.filter((o) => o.versLivret === compte.id && o.date > (compte.dateSolde || '0')),
        (o) => o.montant,
      ),
  );
}
/** Paiements déjà faits que la banque n'a pas encore validés. Son propre solde prévu fait foi, sinon la somme de ceux qu'on connaît. */
export function enCours(compte, operations = []) {
  // Le solde prévu contient déjà les opérations validées depuis le solde connu (celui de la veille, chez certaines banques) : on compare au même jour.
  if (compte.prevu && compte.solde !== null && compte.solde !== undefined)
    return arrondi(
      compte.prevu.montant -
        soldeCompte(
          compte,
          operations.filter((o) => o.date <= (compte.prevu.date || '9999')),
        ),
    );
  return arrondi(somme(compte.attente || [], (x) => x.montant));
}
/** Le solde tel que l'app de la banque l'affiche : opérations validées et paiements en attente. */
export function soldeDuJour(compte, operations) {
  const s = soldeCompte(compte, operations);
  return s === null ? null : arrondi(s + enCours(compte, operations));
}
/** Titres entièrement revendus : ce qu'ils ont coûté, rapporté, frais compris. */
export function titresVendus(etat, ops) {
  const courtiers = new Set(etat.comptes.filter((c) => c.type === 'courtier').map((c) => c.id));
  const garde = new Set(etat.placements.map((p) => normaliser(p.nom)));
  const G = {};
  for (const o of ops) {
    if (!courtiers.has(o.compte)) continue;
    const m = (o.origine || o.libelle).match(/^(Achat|Vente) (.+)$/);
    if (!m || garde.has(normaliser(m[2]))) continue;
    const g = (G[m[2]] ||= { nom: m[2], achats: 0, ventes: 0, debut: o.date, fin: o.date });
    if (m[1] === 'Achat') g.achats -= o.montant;
    else g.ventes += o.montant;
    if (o.date < g.debut) g.debut = o.date;
    if (o.date > g.fin) g.fin = o.date;
  }
  return Object.values(G)
    .filter((g) => g.ventes > 0)
    .map((g) => ({ ...g, achats: arrondi(g.achats), ventes: arrondi(g.ventes), gain: arrondi(g.ventes - g.achats) }))
    .sort((a, b) => (a.fin < b.fin ? 1 : -1));
}
export function argentDisponible(etat, ops) {
  const connus = etat.comptes
    .filter((c) => TYPES_COMPTE[c.type]?.dispo)
    .map((c) => soldeDuJour(c, ops))
    .filter((s) => s !== null);
  return connus.length ? somme(connus) : null;
}

export function bilanMois(ops, mois) {
  const du = ops.filter((o) => moisDe(o.date) === mois);
  const parCategorie = {};
  let revenus = 0;
  let depenses = 0;
  let avenir = 0;
  for (const o of du) {
    const g = categorie(o.categorie).groupe;
    if (g === 'neutre' || (o.categorie === 'credit' && o.montant > 0)) continue; // un prêt reçu n'est pas un revenu
    if (!(g === 'inconnu' && o.montant > 0)) parCategorie[o.categorie] = arrondi((parCategorie[o.categorie] || 0) + o.montant); // une rentrée non classée n'efface pas une dépense non classée
    if (g === 'revenu' || (g === 'inconnu' && o.montant > 0)) revenus += o.montant;
    else if (g === 'avenir') avenir -= o.montant;
    else depenses -= o.montant;
  }
  return { mois, nb: du.length, revenus: arrondi(revenus), depenses: arrondi(depenses), avenir: arrondi(avenir), parCategorie };
}
/** Mois complets disponibles avant le mois courant (au moins 5 opérations). */
export function moisComplets(ops, moisCourant, max = 12) {
  // Un compte important doit couvrir tout le mois, sinon la moyenne serait trop basse (export BNP limité à 31 jours, par exemple).
  const n = {};
  const c = {};
  for (const o of ops) {
    const m = moisDe(o.date);
    n[m] = (n[m] || 0) + 1;
    if (o.suivi === false) continue;
    const x = (c[o.compte] ||= { debut: o.date, fin: o.date, mois: new Set(), total: 0 });
    if (o.date < x.debut) x.debut = o.date;
    if (o.date > x.fin) x.fin = o.date;
    x.mois.add(m);
    if (o.montant < 0 && estDepense(o.categorie)) x.total -= o.montant;
  }
  const parMois = Object.values(c).map((x) => ({ ...x, moyenne: x.total / x.mois.size }));
  const seuil = somme(parMois, (x) => x.moyenne) * 0.2;
  const importants = parMois.filter((x) => x.moyenne > 0 && x.moyenne >= seuil);
  return Object.keys(n)
    .filter(
      (m) =>
        m < moisCourant && n[m] >= 5 && importants.every((x) => x.debut <= `${m}-07` && x.fin >= `${m}-${joursDansMois(m) - 6}`),
    )
    .sort()
    .slice(-max);
}
/** Un mois passé surtout à l'étranger ne dit rien de la vie habituelle : on l'écarte dès qu'il reste d'autres mois. */
export const aLEtranger = (ops, m) => {
  const L = ops.filter((o) => moisDe(o.date) === m && o.montant < 0 && estDepense(o.categorie));
  return L.length > 0 && L.filter((o) => o.etranger).length / L.length > 0.4;
};
export function moisHabituels(ops, moisCourant, max = 3) {
  const M = moisComplets(ops, moisCourant, 24);
  const ici = M.filter((m) => !aLEtranger(ops, m));
  return { mois: (ici.length ? ici : M).slice(-max), ecartes: ici.length ? M.length - ici.length : 0 };
}
/** Ce que ton budget prévoit de dépenser un mois donné, dépenses fixes mensuelles comprises. */
export function vieBudget(etat, mois) {
  const env = enveloppesDe(etat, mois);
  if (!Object.keys(env).length) return null;
  const P = partsDuMois(etat, mois).filter((c) => c.categorie !== 'credit');
  const f = {};
  for (const c of P) f[c.categorie] = (f[c.categorie] || 0) + c.part;
  const etale = somme(
    P.filter((c) => c.etalee),
    (c) => c.part,
  );
  const total = somme(
    [...new Set([...Object.keys(env), ...Object.keys(f)])].filter((c) => c !== 'credit'),
    (c) => Math.max(env[c] || 0, f[c] || 0),
  );
  return {
    total,
    montant: arrondi(total - etale),
    source: 'budget',
    inclus: somme(
      P.filter((c) => !c.etalee),
      (c) => c.montant,
    ),
  }; // montant : sans la part étalée, car la prévision compte ces paiements entiers à leur date
}
/** Dépenses courantes d'un mois type, hors crédit (médiane des 3 derniers mois complets). */
export function vieCourante(etat, ops, moisCourant) {
  // inclus : la part des dépenses fixes déjà comptée dans ce montant.
  const fixes = mensuelles(etat, moisCourant);
  const total = somme(fixes, (c) => c.montant);
  if (Number(etat.profil?.vieCourante) > 0) return { montant: Number(etat.profil.vieCourante), source: 'saisi', inclus: total };
  const { mois, ecartes } = moisHabituels(ops, moisCourant);
  if (!mois.length) {
    // sans relevé, le budget sert d'estimation
    return vieBudget(etat, moisCourant) || { montant: null, source: 'inconnu', inclus: 0 };
  }
  return {
    montant: arrondi(
      mediane(
        mois.map((m) => {
          const b = bilanMois(ops, m);
          return b.depenses + (b.parCategorie.credit || 0);
        }),
      ),
    ),
    source: 'relevés',
    nbMois: mois.length,
    ecartes,
    inclus: dejaDansReleves(etat, ops, moisCourant),
  };
}
export function moyenneParCategorie(ops, moisCourant, max = 3) {
  const { mois } = moisHabituels(ops, moisCourant, max);
  const total = {};
  if (!mois.length) return total;
  for (const m of mois)
    for (const [c, v] of Object.entries(bilanMois(ops, m).parCategorie)) if (estDepense(c)) total[c] = (total[c] || 0) - v;
  for (const c in total) total[c] = arrondi(total[c] / mois.length);
  return total;
}
/**
 * Les mois qui décrivent ta vie, pour proposer un budget. Dans l'ordre :
 * 1. ta vie actuelle, dès que tu as deux mois complets depuis le début de ton contrat ; 2. ta dernière période de travail d'au moins quatre mois ; 3. tes six derniers mois en France.
 * profil.baseBudget permet de choisir soi-même : 'recents' ou l'identifiant d'une période.
 */
export function moisDeBase(etat, ops, moisCourant) {
  const H = moisHabituels(ops, moisCourant, 24).mois;
  const choix = etat.profil?.baseBudget || '';
  const recents = { mois: H.slice(-6), source: 'recents' };
  if (choix === 'recents' || !H.length) return recents;
  const dans = (p) => H.filter((m) => p.debut <= `${m}-07` && (!p.fin || p.fin >= `${m}-24`));
  const P = [...(etat.periodes || [])]
    .filter((p) => p.type === 'travail' && dans(p).length >= 4)
    .sort((a, b) => (a.debut < b.debut ? 1 : -1));
  const voulue = (etat.periodes || []).find((p) => p.id === choix);
  if (voulue && dans(voulue).length) return { mois: dans(voulue).slice(0, 6), source: 'periode', nom: voulue.nom, id: voulue.id };
  const debut = revenusDe(etat)
    .filter(
      (r) =>
        r.sur !== false &&
        r.debutContrat &&
        r.debutContrat <= `${moisCourant}-31` &&
        (!r.finContrat || r.finContrat >= moisCourant),
    )
    .map((r) => r.debutContrat)
    .sort()
    .at(-1);
  const neufs = debut ? H.filter((m) => debut <= `${m}-07`) : [];
  if (neufs.length >= 2) return { mois: neufs.slice(-6), source: 'actuelle' };
  return P[0] ? { mois: dans(P[0]).slice(0, 6), source: 'periode', nom: P[0].nom, id: P[0].id } : recents;
}
/** Moyenne lissée : avec cinq mois ou plus, le mois le plus cher de chaque catégorie est écarté, pour qu'un achat exceptionnel ne devienne pas une habitude. */
export function habitudes(etat, ops, moisCourant) {
  const base = moisDeBase(etat, ops, moisCourant);
  const B = base.mois.map((m) => bilanMois(ops, m).parCategorie);
  const moyennes = {};
  const cats = new Set(B.flatMap((b) => Object.keys(b)).filter(estDepense));
  for (const c of cats) {
    const V = B.map((b) => Math.max(0, -(b[c] || 0))).sort((a, b) => a - b);
    const L = V.length >= 5 ? V.slice(0, -1) : V;
    const m = arrondi(somme(L) / L.length);
    if (m > 0) moyennes[c] = m;
  }
  return { ...base, moyennes, lisse: base.mois.length >= 5 };
}
/** Jours couverts par la paie d'un mois. Avec une paie arrêtée le 15, celle de février va du 16 janvier au 15 février. */
const periodePaie = (profil, mois) => {
  const c = Number(profil.jourCloture) || 0;
  return c ? [plusJours(jourDe(ajouterMois(mois, -1), c), 1), jourDe(mois, c)] : [jourDe(mois, 1), jourDe(mois, 31)];
};
/** Premier et dernier mois où une paie arrive, d'après les dates exactes du contrat. */
export function moisPayes({ debutContrat, finContrat, jourCloture }) {
  const de = (iso) => {
    if (!iso) return '';
    const m = moisDe(iso);
    return iso > periodePaie({ jourCloture }, m)[1] ? ajouterMois(m, 1) : m;
  };
  return { debutRevenu: de(debutContrat), finRevenu: de(finContrat) };
}
/** Revenu attendu un mois donné. Un mois commencé ou fini en cours de route est compté au prorata des jours ouvrés. */
export function revenuDuMois(profil, mois) {
  if (!profil?.revenu || (profil.debutRevenu && profil.debutRevenu > mois) || (profil.finRevenu && profil.finRevenu < mois))
    return 0;
  if (!profil.debutContrat && !profil.finContrat) return Number(profil.revenu);
  const [du, au] = periodePaie(profil, mois);
  const debut = profil.debutContrat > du ? profil.debutContrat : du;
  const fin = profil.finContrat && profil.finContrat < au ? profil.finContrat : au;
  return arrondi((Number(profil.revenu) * joursOuvres(debut, fin)) / joursOuvres(du, au));
}

export const TYPES_REVENU = {
  stage: 'Stage',
  alternance: 'Alternance',
  job: 'Job étudiant',
  cdd: 'CDD',
  cdi: 'CDI',
  aide: 'Aide ou bourse',
  autre: 'Autre',
};
/** Tous les revenus sur le même modèle. Le principal est dans le profil, les autres dans une liste. sur = false : pas encore signé. actif = false : mis de côté dans les prévisions. */
export const revenusDe = (etat) => [
  ...(Number(etat.profil?.revenu) > 0
    ? [
        {
          ...etat.profil,
          id: 'principal',
          nom: etat.profil.nomRevenu || TYPES_REVENU[etat.profil.typeRevenu] || 'Revenu',
          sur: true,
          actif: true,
        },
      ]
    : []),
  ...(etat.revenus || []).filter((r) => Number(r.revenu) > 0),
];
/** Ce qui rentre un mois donné. Un revenu pas encore signé ne compte que dans les prévisions (prevus), jamais dans ce que tu peux dépenser. */
export const revenuTotal = (etat, mois, prevus = false) =>
  somme(
    revenusDe(etat).filter((r) => r.sur !== false || (prevus && r.actif !== false)),
    (r) => revenuDuMois(r, mois),
  );
const reference = (etat) =>
  Math.max(
    0,
    ...revenusDe(etat)
      .filter((r) => r.sur !== false)
      .map((r) => Number(r.revenu)),
  );
/** Les périodes qui fixent leur propre épargne et touchent ce mois, la plus récente d'abord. */
const periodesPrevues = (etat, mois) =>
  (etat.periodes || [])
    .filter((p) => aUneMise(p) && moisDe(p.debut) <= mois && (!p.fin || moisDe(p.fin) >= mois))
    .sort((a, b) => (a.debut < b.debut ? 1 : -1));
/**
 * Les revenus d'un mois qui ne sont pas encore arrivés : [{ r, montant }].
 * Chaque paie reçue va d'abord au revenu dont le montant lui ressemble. Le reste est réparti dans l'ordre ; un revenu reçu à moitié compte comme arrivé.
 */
export function revenusAttendus(etat, ops, mois, prevus = false) {
  const attente = revenusDe(etat)
    .filter((r) => r.sur !== false || (prevus && r.actif !== false))
    .map((r) => ({ r, montant: revenuDuMois(r, mois) }))
    .filter((x) => x.montant > 0);
  let reste = 0;
  for (const o of ops) {
    if (o.categorie !== 'salaire' || moisDe(o.date) !== mois) continue;
    const [x] = attente
      .filter((y) => y.r.sur !== false && Math.abs(y.montant - o.montant) <= y.montant * 0.15)
      .sort((a, b) => Math.abs(a.montant - o.montant) - Math.abs(b.montant - o.montant));
    if (x) attente.splice(attente.indexOf(x), 1);
    else reste += o.montant;
  }
  return attente.filter((x) => {
    if (reste < x.montant * 0.5) return true;
    reste -= x.montant;
    return false;
  });
}
/** Un mot du nom, pour reconnaître dans les relevés une dépense prévue à la main. */
const motsDe = (t) =>
  normaliser(t)
    .split(' ')
    .filter((m) => m.length >= 4);
/**
 * Un changement ponctuel du mois en cours reste-t-il à venir ? Non si sa date est passée, ou si une opération du mois lui ressemble :
 * même sens et même montant à 1 € près, ou un mot en commun et un montant proche.
 */
export function ponctuelAttendu(e, ops, date) {
  const mois = moisDe(date);
  if (e.debut !== mois) return e.debut > mois;
  if (Number(e.jour) && jourDe(mois, Number(e.jour)) < date) return false;
  const m = Number(e.montant);
  const mots = motsDe(e.nom);
  return !ops.some((o) => {
    if (moisDe(o.date) !== mois || o.date > date || Math.sign(o.montant) !== Math.sign(m)) return false;
    if (categorie(o.categorie).groupe === 'neutre') return false;
    const ecart = Math.abs(o.montant - m);
    const t = normaliser(`${o.libelle} ${o.brut || ''} ${o.note || ''}`);
    return (ecart <= 1 && Math.abs(m) >= 40) || (ecart <= Math.max(1, Math.abs(m) * 0.15) && mots.some((x) => t.includes(x)));
  });
}
/** Le jour où la banque prélève vraiment le crédit : elle ne suit pas toujours la date de l'offre. 0 si aucun prélèvement n'est connu. */
export const jourDuCredit = (ops) => {
  const p = ops.find((o) => o.categorie === 'credit' && o.montant < 0);
  return p ? Number(p.date.slice(8)) : 0;
};
/** Vrai si la personne a choisi un montant pour cette période, même zéro. */
export const aUneMise = (p) => p.mise !== null && p.mise !== undefined && p.mise !== '' && Number.isFinite(Number(p.mise));
/** La période qui décide de l'épargne de ce mois, ou null : c'est alors le montant habituel. */
export const periodeDeMise = (etat, mois) => periodesPrevues(etat, mois)[0] || null;
/** Ce qu'une période mettra de côté du début à la fin, ou null si elle n'a pas de fin. */
export function miseDePeriode(p) {
  if (!p.fin || !aUneMise(p)) return null;
  let t = 0;
  for (let m = moisDe(p.debut), i = 0; m <= moisDe(p.fin) && i < 240; m = ajouterMois(m, 1), i++)
    t += miseDuMois({ periodes: [p] }, m);
  return arrondi(t);
}
/**
 * L'épargne prévue pour un mois. Une période avec son propre montant décide, au prorata de ses jours.
 * Sinon c'est le montant habituel, qui suit la paie : un mois payé à moitié, on met de côté la moitié.
 */
export function miseDuMois(etat, mois) {
  const P = periodesPrevues(etat, mois);
  if (P.length) {
    const nb = joursDansMois(mois);
    let t = 0;
    for (let j = 1; j <= nb; j++) {
      const d = `${mois}-${String(j).padStart(2, '0')}`;
      const p = P.find((x) => x.debut <= d && (!x.fin || x.fin >= d));
      if (p) t += Number(p.mise) / nb;
    }
    return arrondi(t);
  }
  const m = Number(etat.profil?.miseDeCote) || 0;
  const ref = reference(etat);
  return ref ? arrondi(m * Math.min(1, revenuTotal(etat, mois) / ref)) : m;
}
/** La part de l'épargne du mois qui part en placements. Le reste va sur un livret. */
export const investiDuMois = (etat, mois) =>
  arrondi(
    Math.min(
      miseDuMois(etat, mois),
      miseDuMois({ ...etat, periodes: [], profil: { ...etat.profil, miseDeCote: etat.profil?.investir || 0 } }, mois),
    ),
  );
/** Écart entre la mensualité prélevée et celle de l'offre, s'il se répète. Il ne vaut que jusqu'à la hausse. */
export function ecartPret(etat, ops, date) {
  if (!etat.pret?.capital) return 0;
  const s = situation(etat.pret, date);
  if (s.marchePassee) return 0;
  const P = ops.filter((o) => o.categorie === 'credit' && o.montant < 0 && /ECHEANCE/i.test(o.origine || o.libelle));
  return P.length >= 2 && P[0].montant === P[1].montant && ecartJours(P[0].date, date) <= 45
    ? arrondi(-P[0].montant - s.mensualiteAvant)
    : 0;
}
/** La mensualité d'un mois : ce que la banque prélève vraiment quand on le sait, sinon l'offre. */
export function creditDuMois(etat, ops, mois, date) {
  if (!etat.pret?.capital) return 0;
  const prevu = echeanceDuMois(echeancier(etat.pret), mois);
  return prevu ? arrondi(prevu + (mois < moisDe(situation(etat.pret, date).marche.date) ? ecartPret(etat, ops, date) : 0)) : 0;
}

/** Ce que tu dépenses par jour ce mois-ci, hors crédit et dépenses fixes. Connu à partir du 10 : avant, on se fie au mois type. */
export function rythmeDuMois(etat, ops, date) {
  const mois = moisDe(date);
  const jour = Number(date.slice(8));
  const b = bilanMois(ops, mois);
  if (jour < 10 || b.nb < 5) return null;
  const payees = somme(
    etatDesCharges(etat, ops, mois).filter((c) => c.payee),
    (c) => c.montant,
  );
  return arrondi(Math.max(0, b.depenses + (b.parCategorie.credit || 0) - payees) / jour);
}

/** Ce qu'il reste à dépenser ce mois-ci, avec le détail du calcul. */
export function resteAVivre(etat, ops, date) {
  const mois = moisDe(date);
  const b = bilanMois(ops, mois);
  const credit = creditDuMois(etat, ops, mois, date);
  const reprise = arrondi(Math.max(0, -b.avenir));
  const revenu = arrondi(Math.max(b.revenus, revenuTotal(etat, mois)) + reprise);
  const mise = miseDuMois(etat, mois);
  const depense = arrondi(b.depenses + (b.parCategorie.credit || 0));
  const reste = arrondi(revenu - credit - mise - depense);
  const jours = joursDansMois(mois) - Number(date.slice(8)) + 1;
  return { mois, revenu, reprise, credit, mise, depense, reste, jours, parJour: arrondi(Math.max(0, reste) / jours), bilan: b };
}

/** Dépenses et rentrées qui reviennent chaque mois : même commerçant, montant proche, au moins 3 mois (ou 2 pour un abonnement). */
export function recurrences(ops, moisCourant) {
  const groupes = {};
  for (const o of ops) {
    if (['neutre', 'avenir'].includes(categorie(o.categorie).groupe) || o.categorie === 'retrait') continue;
    const cle = cleCommercant(o.libelle);
    if (cle) (groupes[`${cle}|${o.montant > 0 ? '+' : '-'}`] ||= []).push(o);
  }
  const recents = new Set([moisCourant, ajouterMois(moisCourant, -1)]);
  const sortie = [];
  for (const liste of Object.values(groupes)) {
    const mois = new Set(liste.map((o) => moisDe(o.date)));
    const med = mediane(liste.map((o) => Math.abs(o.montant)));
    const stable = liste.filter((o) => Math.abs(Math.abs(o.montant) - med) <= Math.max(1, med * 0.15));
    const abo = ['abonnements', 'telecom', 'assurance', 'credit', 'logement', 'salaire'].includes(liste[0].categorie);
    if (
      mois.size < (abo ? 2 : 3) ||
      liste.length > mois.size * 1.4 ||
      stable.length < liste.length * 0.7 ||
      ![...mois].some((m) => recents.has(m))
    )
      continue;
    sortie.push({
      nom: liste[0].libelle,
      categorie: liste[0].categorie,
      montant: arrondi(liste[0].montant > 0 ? med : -med),
      nbMois: mois.size,
      jour: Number(liste[0].date.slice(8)),
      derniere: liste[0].date,
    });
  }
  return sortie.sort((a, b) => a.montant - b.montant);
}

/**
 * Prévision mois par mois de l'argent disponible (comptes et livrets).
 * Les mois à venir suivent ton budget s'il existe, sinon tes habitudes. prevus = false laisse de côté les revenus pas encore signés.
 * essai = { vie, revenuApres, logement, moisLogement, report } permet de tester une hypothèse sans l'enregistrer.
 */
export function projeter(etat, ops, date, { nbMois = 24, essai = {}, prevus = true } = {}) {
  const suivi = essai.vie === undefined && !(Number(etat.profil?.vieCourante) > 0);
  const ecart = ecartPret(etat, ops, date);
  // Un report allonge le différé : on continue à payer ce qu'on paie déjà, et tout le remboursement glisse d'autant.
  const pret =
    essai.report && etat.pret?.capital && !situation(etat.pret, date).marchePassee
      ? { ...etat.pret, moisDiffere: (Number(etat.pret.moisDiffere) || 0) + essai.report }
      : etat.pret;
  const hausse = pret?.capital ? moisDe(situation(pret, date).marche.date) : null;
  const courant = moisDe(date);
  const jour = Number(date.slice(8));
  const nbJours = joursDansMois(courant);
  const profil = {
    ...etat,
    ...(essai.mise === undefined ? {} : { profil: { ...etat.profil, miseDeCote: essai.mise } }),
    ...(essai.mises
      ? { periodes: (etat.periodes || []).map((p) => (p.id in essai.mises ? { ...p, mise: essai.mises[p.id] } : p)) }
      : {}),
  };
  let epargne = somme(
    etat.comptes.filter((c) => c.type === 'epargne'),
    (c) => soldeDuJour(c, ops) || 0,
  );
  const lignesPret = pret?.capital ? echeancier(pret) : [];
  const v = vieCourante(etat, ops, courant);
  const vie = essai.vie ?? v.montant ?? 0;
  const inclus =
    essai.vie !== undefined && essai.vie !== v.montant ? somme(mensuelles(etat, courant), (c) => c.montant) : v.inclus;
  const depart = argentDisponible(etat, ops);
  let solde = depart ?? 0;
  const b = bilanMois(ops, courant);
  const livrets = livretsDe(etat);
  const jourCredit = jourDuCredit(ops);
  let acquis = 0; // intérêts gagnés depuis janvier, versés d'un coup en décembre
  const lignes = [];
  for (let i = 0; i <= nbMois; i++) {
    const mois = ajouterMois(courant, i);
    let revenus = revenuTotal(etat, mois, prevus);
    const fixes = somme(chargesDuMois(etat, mois), (c) => c.montant);
    const plan = suivi && i > 0 ? vieBudget(etat, mois) : null;
    let depenses = Math.max(fixes, arrondi((plan ? plan.montant : vie) + fixes - (plan ? plan.inclus : inclus)));
    let credit =
      lignesPret.find((l) => moisDe(l.date) === mois && (i > 0 || (jourCredit ? jourDe(mois, jourCredit) : l.date) > date))
        ?.total ?? 0;
    if (credit && mois < hausse) credit = arrondi(credit + ecart);
    if (i === 0 && b.parCategorie.credit) credit = 0;
    const details = []; // déjà prélevé ce mois-ci
    if (i === 0) {
      revenus = somme(
        revenusAttendus(etat, ops, mois, prevus).filter((x) => (Number(x.r.jourRevenu) || 31) >= jour || !b.nb),
        (x) => x.montant,
      );
      const rythme = suivi ? rythmeDuMois(etat, ops, date) : null;
      depenses =
        rythme === null
          ? arrondi((depenses * (nbJours - jour)) / nbJours)
          : arrondi(
              rythme * (nbJours - jour) +
                somme(
                  etatDesCharges(etat, ops, mois).filter((c) => !c.payee),
                  (c) => c.montant,
                ),
            );
    }
    if (essai.revenuApres && etat.profil?.finRevenu && mois > etat.profil.finRevenu && mois >= (essai.moisRevenuApres || ''))
      revenus += Number(essai.revenuApres); // remplace l'événement « revenu-apres »
    if (essai.logement && mois >= (essai.moisLogement || courant)) depenses += Number(essai.logement);
    for (const e of etat.evenements || []) {
      if (e.actif === false || (!prevus && e.sur === false)) continue;
      if ((e.id === 'revenu-apres' && essai.revenuApres !== undefined) || (e.id === 'logement' && essai.logement !== undefined))
        continue;
      const actif = e.unique ? e.debut === mois : e.debut <= mois && (!e.fin || e.fin >= mois);
      if (!actif || (i === 0 && (!e.unique || !ponctuelAttendu(e, ops, date)))) continue;
      const m = Number(e.montant);
      if (m > 0) revenus += m;
      else depenses -= m;
      details.push(e.nom);
    }
    let interets = 0;
    if (i > 0) acquis += interetsDuMois(livrets, epargne); // l'argent déjà là en début de mois
    if (i > 0 && mois.endsWith('-12')) {
      interets = arrondi(acquis);
      acquis = 0;
      epargne = arrondi(epargne + interets);
    }
    const flux = arrondi(revenus + interets - depenses - credit);
    solde = arrondi(solde + flux);
    epargne = arrondi(
      epargne + (i === 0 ? Math.max(0, miseDuMois(profil, mois) - Math.max(0, b.avenir)) : miseDuMois(profil, mois)),
    );
    const cote = arrondi(Math.max(0, Math.min(epargne, solde))); // ce qui serait sur tes livrets : jamais plus que l'argent présent
    lignes.push({
      mois,
      revenus: arrondi(revenus),
      depenses: arrondi(depenses),
      credit,
      interets,
      flux,
      solde,
      cote,
      manqueCote: arrondi(Math.max(0, epargne - Math.max(0, solde))),
      details,
    });
    epargne = cote;
  }
  return {
    depart,
    vie,
    lignes,
    interets: arrondi(somme(lignes, (l) => l.interets) + acquis),
    premierNegatif: lignes.find((l) => l.solde < 0) || null,
    plusBas: lignes.reduce((a, l) => (l.solde < a.solde ? l : a), lignes[0]),
  };
}

/** La marche : combien il faut avoir devant soi quand les grosses mensualités commencent. */
export function objectifMarche(etat, ops, date) {
  if (!etat.pret?.capital) return null;
  const s = situation(etat.pret, date);
  const mois = Number(etat.profil?.moisCoussin) || 3;
  const cible = arrondi(s.mensualiteApres * mois);
  const dispo = argentDisponible(etat, ops);
  const manque = Math.max(0, arrondi(cible - (dispo ?? 0)));
  // L'effort se répartit sur les mois où une paie arrive avant la marche : inutile de demander de l'argent un mois sans revenu.
  const courant = moisDe(date);
  const ref = reference(etat);
  const part = (m) => revenuTotal(etat, m) / ref;
  let parts = 0;
  if (ref) for (let i = 0; i < s.moisAvantMarche; i++) parts += part(ajouterMois(courant, i));
  const parMois =
    parts > 0 ? arrondi(manque / Math.max(1, parts)) : s.moisAvantMarche ? arrondi(manque / s.moisAvantMarche) : manque;
  const ceMois = parts > 0 ? arrondi(parMois * part(courant)) : parMois;
  const finAvant =
    !s.marchePassee &&
    ref > 0 &&
    !revenuTotal(etat, moisDe(s.marche.date)) &&
    !(etat.evenements || []).some((e) => e.id === 'revenu-apres');
  return {
    ...s,
    mensualiteReelle: arrondi(s.mensualiteAvant + ecartPret(etat, ops, date)),
    moisCoussin: mois,
    cible,
    dispo,
    manque,
    parMois,
    ceMois,
    finAvant,
    couvertes: dispo === null ? null : Math.max(0, dispo) / s.mensualiteApres,
  };
}

/** Les paliers à monter, dans l'ordre. Un palier n'est atteint que si les précédents le sont. */
export function paliers(etat, ops, date) {
  const mois = moisDe(date);
  const complets = moisComplets(ops, mois).length;
  const o = objectifMarche(etat, ops, date);
  const vie = vieCourante(etat, ops, mois).montant;
  const dispo = Math.max(0, argentDisponible(etat, ops) ?? 0);
  const precaution = vie ? arrondi(vie * 3) : null;
  const cibleMarche = o?.cible ?? 0;
  return [
    {
      id: 'voir',
      titre: 'Savoir où part l’argent',
      texte: 'Trois mois complets de relevés suffisent pour connaître ton vrai mois type.',
      valeur: Math.min(3, complets),
      cible: 3,
      unite: 'mois',
    },
    {
      id: 'marche',
      titre: 'Préparer la marche du crédit',
      texte: o
        ? `De quoi payer ${o.moisCoussin} mensualités même sans revenu ce mois-là.`
        : 'Renseigne ton crédit pour calculer ce palier.',
      valeur: Math.min(dispo, cibleMarche),
      cible: cibleMarche,
      unite: 'eur',
    },
    {
      id: 'precaution',
      titre: 'Ajouter une réserve pour les imprévus',
      texte: vie
        ? 'Trois mois de dépenses courantes, en plus du palier précédent, sur un livret.'
        : 'Trois mois de dépenses courantes. Le montant se calculera avec tes relevés.',
      valeur: precaution ? Math.min(Math.max(0, dispo - cibleMarche), precaution) : 0,
      cible: precaution,
      unite: 'eur',
    },
    {
      id: 'investir',
      titre: 'Investir un peu, tous les mois',
      texte: 'Seulement avec de l’argent dont tu n’auras pas besoin avant plusieurs années.',
      valeur: 0,
      cible: null,
      unite: null,
    },
  ]
    .map((p, i) => ({ ...p, atteint: p.cible ? p.valeur >= p.cible : false, numero: i + 1 }))
    .map((p, i, t) => ({ ...p, encours: !p.atteint && t.slice(0, i).every((x) => x.atteint) }));
}
export { ecartMois };
