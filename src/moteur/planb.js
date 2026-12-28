// Avec ou sans un revenu pas encore signé : les deux prévisions côte à côte.
// Sans une alternance, l'école est à payer, le crédit peut être repoussé et un second prêt devient utile.
import { projeter, revenusDe } from './calculs.js';
import { ajouterMois, arrondi, ecartMois, moisDe, somme } from './outils.js';
import { echeancier, situation } from './pret.js';

/** Les revenus qu'on peut retirer pour comparer : ceux qui ne sont pas encore signés. L'alternance d'abord, puis le plus gros. */
export function revenusIncertains(etat) {
  const alternance = (r) => (r.typeRevenu === 'alternance' || /alternance|apprenti/i.test(r.nom) ? 1 : 0);
  return [
    ...revenusDe(etat)
      .filter((r) => r.sur === false)
      .map((r) => ({
        id: r.id,
        liste: 'revenus',
        nom: r.nom,
        typeRevenu: r.typeRevenu,
        montant: Number(r.revenu),
        debut: r.debutContrat ? moisDe(r.debutContrat) : null,
        fin: r.finContrat ? moisDe(r.finContrat) : null,
      })),
    ...(etat.evenements || [])
      .filter((e) => e.sur === false && Number(e.montant) > 0 && !e.unique)
      .map((e) => ({
        id: e.id,
        liste: 'evenements',
        nom: e.nom,
        montant: Number(e.montant),
        debut: e.debut,
        fin: e.fin || null,
      })),
  ].sort((a, b) => alternance(b) - alternance(a) || b.montant - a.montant);
}

/** Les hypothèses du cas « sans » : celles que la personne a enregistrées, sinon des valeurs neutres. null si tout est signé. */
export function hypothesesPlanB(etat, date, saisies = etat.profil?.planB) {
  const choix = revenusIncertains(etat);
  const s = saisies || {};
  const r = choix.find((x) => x.id === s.revenu) || choix[0];
  if (!r) return null;
  const debut = r.debut && r.debut > moisDe(date) ? r.debut : ajouterMois(moisDe(date), 1);
  const loyer = (etat.evenements || []).find((e) => e.id === 'logement');
  const loyerFixe = (etat.charges || []).some((c) => c.categorie === 'logement'); // déjà dans les dépenses fixes, donc dans les deux cas
  const nb = (v, defaut = 0) => (Number.isFinite(Number(v)) && v !== null && v !== '' ? Math.max(0, Number(v)) : defaut);
  return {
    revenu: r.id,
    ecole: nb(s.ecole),
    ecoleDes: s.ecoleDes || debut,
    ecoleFois: Math.min(12, Math.max(1, Math.round(nb(s.ecoleFois, 1)))),
    loyerFixe,
    loyer: loyerFixe ? 0 : nb(s.loyer, loyer ? Math.abs(Number(loyer.montant)) : 0),
    loyerDes: s.loyerDes || loyer?.debut || debut,
    report: Math.min(24, Math.round(nb(s.report))),
    indemnite: nb(s.indemnite),
    pret: nb(s.pret),
    pretTaux: nb(s.pretTaux),
    pretDes: s.pretDes || debut,
    pretDiffere: Math.round(nb(s.pretDiffere, 12)),
    pretDuree: Math.max(1, Math.round(nb(s.pretDuree, 60))),
  };
}

/** Le crédit repoussé : les mois de report s'ajoutent au différé, tout le reste glisse. L'indemnité est un pourcentage des échéances reportées. */
export function coutDuReport(pret, mois, indemnite = 0) {
  if (!pret?.capital || !mois) return { indemniteParMois: 0, total: 0 };
  const cout = (p) => somme(echeancier(p), (l) => l.interets + l.assurance);
  const indemniteParMois = arrondi((situation(pret, pret.debut).mensualiteApres * indemnite) / 100);
  return {
    indemniteParMois,
    total: arrondi(cout({ ...pret, moisDiffere: pret.moisDiffere + mois }) - cout(pret) + indemniteParMois * mois),
  };
}

const resumer = (p, nbMois) => {
  const lignes = p.lignes.slice(0, nbMois + 1);
  const plusBas = lignes.reduce((a, l) => (l.solde < a.solde ? l : a), lignes[0]);
  return {
    lignes,
    fin: lignes.at(-1),
    plusBas,
    premierNegatif: lignes.find((l) => l.solde < 0) || null,
    manque: arrondi(Math.max(0, -plusBas.solde)),
  };
};

/**
 * Compare la prévision avec le revenu (compté comme acquis) et sans lui.
 * La comparaison s'arrête à la fin de ce contrat, trois ans au plus, deux ans s'il n'a pas de fin : après, les deux cas se ressemblent.
 */
export function comparerPlanB(etat, ops, date, { saisies, essai = {} } = {}) {
  const h = hypothesesPlanB(etat, date, saisies);
  if (!h) return null;
  const revenu = revenusIncertains(etat).find((x) => x.id === h.revenu);
  const courant = moisDe(date);
  const nbMois = revenu.fin ? Math.min(36, Math.max(6, ecartMois(courant, revenu.fin))) : 24;
  const { report: _report, ...commun } = essai;

  const compter = (l) => (l || []).map((x) => (x.id === revenu.id ? { ...x, actif: true } : x));
  const avec = projeter({ ...etat, [revenu.liste]: compter(etat[revenu.liste]) }, ops, date, { nbMois, essai: commun });

  const reportable = !!etat.pret?.capital && !situation(etat.pret, date).marchePassee;
  const report = reportable ? h.report : 0;
  const marche = report ? moisDe(situation(etat.pret, date).marche.date) : null;
  const coutReport = coutDuReport(reportable ? etat.pret : null, report, h.indemnite);
  const second = h.pret
    ? echeancier({
        capital: h.pret,
        taux: h.pretTaux,
        moisDiffere: h.pretDiffere,
        moisRemboursement: h.pretDuree,
        debut: `${h.pretDes}-01`,
      })
    : [];
  const partEcole = arrondi(h.ecole / h.ecoleFois);
  const unique = (id, nom, debut, montant) => ({ id, nom, debut, montant, unique: true });
  const sansEtat = { ...etat, [revenu.liste]: (etat[revenu.liste] || []).filter((x) => x.id !== revenu.id) };
  sansEtat.evenements = [
    ...(sansEtat.evenements || []).filter((e) => h.loyerFixe || e.id !== 'logement'),
    ...(h.loyer ? [{ id: 'logement', nom: 'Loyer', montant: -h.loyer, debut: h.loyerDes, fin: null }] : []),
    ...(h.ecole
      ? Array.from({ length: h.ecoleFois }, (_, i) =>
          unique(
            `planb-ecole-${i}`,
            'École',
            ajouterMois(h.ecoleDes, i),
            -(i === h.ecoleFois - 1 ? arrondi(h.ecole - partEcole * i) : partEcole),
          ),
        )
      : []),
    ...(h.pret ? [unique('planb-pret', 'Second prêt', h.pretDes, h.pret)] : []),
    ...second.map((l) => unique(`planb-echeance-${l.n}`, 'Échéance du second prêt', moisDe(l.date), -l.total)),
    ...(coutReport.indemniteParMois
      ? [
          {
            id: 'planb-indemnite',
            nom: 'Indemnité de report',
            montant: -coutReport.indemniteParMois,
            debut: marche,
            fin: ajouterMois(marche, report - 1),
          },
        ]
      : []),
  ];
  const sans = projeter(sansEtat, ops, date, { nbMois, essai: { ...commun, ...(report ? { report } : {}) } });

  const mensualite = etat.pret?.capital ? situation(etat.pret, date).mensualiteApres : 0;
  return {
    revenu,
    hypotheses: h,
    jusque: ajouterMois(courant, nbMois),
    reportable,
    coutReport: coutReport.total,
    avec: { ...resumer(avec, nbMois), credits: mensualite },
    sans: { ...resumer(sans, nbMois), credits: arrondi(mensualite + (second.at(-1) ? second[h.pretDiffere].total : 0)) },
  };
}
