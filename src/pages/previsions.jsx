import { ChevronRight, Plus } from 'lucide-react';
import { useState } from 'react';
import { agir, useMagasin } from '../magasin.js';
import { Horizon } from '../composants/graphiques.jsx';
import { Planche } from '../composants/planche.jsx';
import { FichePlanB, PlanB } from '../composants/planb.jsx';
import { FicheRevenu, quandRevenu } from '../composants/revenu.jsx';
import {
  Bouton,
  Champ,
  Choix,
  Feuille,
  Interrupteur,
  Montant,
  Nombre,
  Onglets,
  Pastille,
  Tete,
  Titre,
  useLarge,
  valeurs,
} from '../composants/ui.jsx';
import { aUneMise, objectifMarche, projeter, revenusDe, vieBudget, vieCourante } from '../moteur/calculs.js';
import {
  ajouterMois,
  arrondi,
  dateLisible,
  ecartMois,
  eur,
  identifiant,
  moisCourt,
  moisDe,
  nomMois,
  somme,
  titreMois,
} from '../moteur/outils.js';
import { FichePeriode, PlanPeriodes } from './periodes.jsx';
import { livretsDe } from '../moteur/livrets.js';
import { comparerPlanB } from '../moteur/planb.js';
import { periodesPret, rembourserAvance } from '../moteur/pret.js';

const Curseur = ({ nom, valeur, max, pas = 10, onChange, texte }) => (
  <label className="curseur">
    <span>
      <span>{nom}</span>
      <b aria-hidden>{texte || eur(valeur)}</b>
    </span>
    <input
      type="range"
      min="0"
      max={max}
      step={pas}
      value={valeur}
      onChange={(e) => onChange(Number(e.target.value))}
      style={{ '--part': `${(valeur / max) * 100}%` }}
      aria-valuetext={texte || eur(valeur)}
    />
  </label>
);

/** Une dépense ou une rentrée à venir, avec ses dates. */
function Evenement({ e, modele = {}, fermer }) {
  const { date } = useMagasin();
  const x = e || modele;
  const [sens, setSens] = useState(e && e.montant > 0 ? '+' : '-');
  const [rythme, setRythme] = useState(x.unique ? 'une' : 'mois');
  const [sur, setSur] = useState(x.sur !== false);
  const [erreur, setErreur] = useState('');
  const garder = (ev) => {
    ev.preventDefault();
    const v = valeurs(ev.target);
    if (!v.nom || !v.montant) return setErreur('Indique un nom et un montant.');
    fermer();
    return agir(
      [
        {
          t: 'poser',
          liste: 'evenements',
          valeur: {
            id: x.id || identifiant(),
            nom: v.nom,
            montant: (sens === '-' ? -1 : 1) * Math.abs(v.montant),
            unique: rythme === 'une',
            debut: v.debut,
            fin: rythme === 'une' ? null : v.fin || null,
            sur,
            actif: x.actif !== false,
          },
        },
      ],
      'Changement enregistré',
    );
  };
  return (
    <Feuille
      titre={e ? 'Modifier' : 'Prévoir une dépense ou une rentrée'}
      fermer={fermer}
      pied={
        <>
          {e && (
            <Bouton
              genre="texte danger"
              onClick={() => {
                fermer();
                agir([{ t: 'retirer', liste: 'evenements', id: e.id }], 'Changement supprimé', [
                  { t: 'poser', liste: 'evenements', valeur: e },
                ]);
              }}
            >
              Supprimer
            </Bouton>
          )}
          <Bouton type="submit" form="evt">
            Enregistrer
          </Bouton>
        </>
      }
    >
      <form id="evt" onSubmit={garder}>
        <Champ
          nom="Nom"
          name="nom"
          defaultValue={x.nom}
          placeholder="Loyer, permis, voyage, prime…"
          maxLength={60}
          autoFocus
          erreur={erreur}
        />
        <Choix
          nom="Sens"
          options={[
            ['-', 'Dépense'],
            ['+', 'Rentrée'],
          ]}
          valeur={sens}
          onChange={setSens}
        />
        <Nombre nom="Montant" name="montant" min="0" defaultValue={x.montant ? Math.abs(x.montant) : ''} />
        <Choix
          nom="Rythme"
          options={[
            ['mois', 'Tous les mois'],
            ['une', 'Une seule fois'],
          ]}
          valeur={rythme}
          onChange={setRythme}
        />
        <div className="deux">
          <Champ
            nom={rythme === 'une' ? 'Mois' : 'À partir de'}
            type="month"
            name="debut"
            defaultValue={x.debut || ajouterMois(moisDe(date), 1)}
            required
          />
          {rythme === 'mois' && <Champ nom="Jusqu’à" type="month" name="fin" defaultValue={x.fin || ''} aide="Vide : sans fin" />}
        </div>
        <Interrupteur
          nom="C’est sûr"
          aide="Sinon, il reste une hypothèse : tu peux la compter ou non dans la prévision."
          actif={sur}
          onChange={setSur}
        />
      </form>
    </Feuille>
  );
}
function Echeancier({ o, fermer }) {
  const { etat, date } = useMagasin();
  const [avance, setAvance] = useState(500);
  const r = rembourserAvance(etat.pret, avance || 0, date, 1.7);
  const annees = Object.entries(
    o.lignes.reduce((a, l) => {
      (a[l.date.slice(0, 4)] ||= []).push(l);
      return a;
    }, {}),
  );
  return (
    <Feuille titre="Le crédit, année par année" fermer={fermer}>
      <dl className="compte">
        <div>
          <dt>Reste à rembourser</dt>
          <dd>{eur(o.restant)}</dd>
        </div>
        <div>
          <dt>Intérêts encore à payer</dt>
          <dd>{eur(o.interetsRestants)}</dd>
        </div>
        <div>
          <dt>Dernière mensualité</dt>
          <dd>{dateLisible(o.fin, true)}</dd>
        </div>
      </dl>
      <div className="tableau">
        <table>
          <thead>
            <tr>
              <th>Année</th>
              <th>Payé</th>
              <th>dont intérêts</th>
              <th>Reste dû</th>
            </tr>
          </thead>
          <tbody>
            {annees.map(([a, L]) => (
              <tr key={a}>
                <th scope="row">{a}</th>
                <td>{eur(somme(L, (l) => l.total))}</td>
                <td>{eur(somme(L, (l) => l.interets))}</td>
                <td>{eur(L.at(-1).restant)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <h3>Rembourser en avance ?</h3>
      <Nombre nom="Montant versé d’un coup" value={avance} min="0" onChange={(e) => setAvance(Number(e.target.value))} />
      <p>
        Tu économiserais environ <b>{eur(r.interetsEconomises + r.assuranceEconomisee)}</b> au total. Le même argent sur un livret
        à 1,7 % rapporterait environ <b>{eur(r.gainLivret)}</b>, et tu pourrais le reprendre en cas de besoin.
      </p>
      {etat.pret.aVerifier && (
        <p className="aide">Dates tirées de l’offre de prêt. Compare-les avec le tableau d’amortissement de ta banque.</p>
      )}
      <a className="bouton doux" href="#/reglages/credit">
        Modifier les chiffres du crédit
      </a>
    </Feuille>
  );
}
/** Ce qui change avec le temps : revenus, loyer, projets. Une hypothèse se compte ou non d'un geste. */
function Ligne({ id, nom, sous, montant, incertain, actif, basculer, ouvrir }) {
  return (
    <div className={`hypothese-ligne${incertain && !actif ? ' eteinte' : ''}`}>
      <button type="button" onClick={ouvrir}>
        <Pastille id={id} nom={nom} />
        <span className="ligne-texte">
          <span className="ligne-titre">{nom}</span>
          <span className="ligne-sous">
            {sous}
            {incertain ? ', pas sûr' : ''}
          </span>
        </span>
        <Montant v={montant} centimes={false} signe />
      </button>
      {incertain ? (
        <input
          type="checkbox"
          role="switch"
          aria-label={`Compter ${nom} dans la prévision`}
          checked={actif}
          onChange={(e) => basculer(e.target.checked)}
        />
      ) : (
        <span className="toujours" />
      )}
    </div>
  );
}

/** Le crédit en deux périodes, avec les mêmes mots partout : avant le remboursement, puis pendant. */
function PeriodesCredit({ o }) {
  const { etat, date } = useMagasin();
  const P = periodesPret(etat.pret, o.mensualiteReelle);
  const mois = (d) => `${nomMois(moisDe(d), true)}`;
  const Une = ({ titre, x, ici, note }) =>
    x && (
      <div className={ici ? 'ici' : ''}>
        <h3>
          {titre}
          {ici && <span className="puce-ici">en ce moment</span>}
        </h3>
        <p className="credit-montant">
          {eur(x.mensualite, 2)} <span>par mois</span>
        </p>
        <p className="aide">
          De {mois(x.du)} à {mois(x.au)}, {x.nb} mois.
          <br />
          {note}
        </p>
      </div>
    );
  const ecart = P.avant ? arrondi(P.avant.mensualite - P.avant.offre) : 0;
  return (
    <div className="credit-periodes">
      <Une
        titre="Avant le remboursement"
        x={P.avant}
        ici={P.avant && date < P.pendant.du}
        note={
          P.avant &&
          `Tu paies les intérêts (${eur(P.avant.horsAssurance, 2)}) et l’assurance. Tu dois toujours ${eur(etat.pret.capital)}.${ecart > 0.5 ? ` Ton offre prévoyait ${eur(P.avant.offre, 2)} : ${eur(ecart, 2)} restent à expliquer par ta banque.` : ''}`
        }
      />
      <Une
        titre="Pendant le remboursement"
        x={P.pendant}
        ici={date >= P.pendant.du}
        note={`Tu rembourses ${eur(etat.pret.capital)}, avec les intérêts et ${eur(P.pendant.assurance, 2)} d’assurance.`}
      />
    </div>
  );
}
const AIDE = [
  ['Regarder devant', 'Combien il te restera, mois après mois, sur tous tes comptes et livrets, si tu tiens ton budget.'],
  [
    'Ce qui est compté',
    'Tes revenus, ton budget, tes dépenses fixes à leur date, ton crédit avec sa hausse, et les intérêts de tes livrets, versés chaque 31 décembre. Le détail est dans « Le calcul, mois par mois ».',
  ],
  ['Ce qui n’est pas sûr', 'Un revenu pas encore signé se coche ou se décoche. Marge donne toujours le résultat sans lui.'],
  [
    'Mettre de côté, par période',
    'Choisis un montant pour ton stage, un autre pour ton alternance. Il s’applique aux prévisions, au budget et au plan du jour de paie.',
  ],
  [
    'Avec ou sans un revenu',
    'Quand une alternance n’est pas signée, Marge compare les deux cas. Sans elle, tu peux compter l’école, un loyer, un report du crédit et un second prêt.',
  ],
  ['Et si…', 'Les curseurs servent à essayer. Rien ne change tant que tu n’enregistres pas.'],
];
export function Previsions({ suite = [] }) {
  const large = useLarge('(min-width: 821px)');
  const { etat, ops, date } = useMagasin();
  const mois = moisDe(date);
  const [essai, setEssai] = useState({});
  const [duree, setDuree] = useState(large ? 'deux' : 'an');
  const [ouvert, setOuvert] = useState(
    suite[0] === 'credit' ? 'credit' : suite[0] === 'revenu' ? { revenu: revenusDe(etat)[0] || null } : null,
  );
  const suivant = ajouterMois(mois, 1);
  const plan = vieBudget(etat, suivant);
  const v = vieCourante(etat, ops, mois);
  const vie = essai.vie ?? (etat.profil.vieCourante || plan?.montant || v.montant || 0);
  const mise = essai.mise ?? (Number(etat.profil.miseDeCote) || 0);
  const prevues = etat.periodes
    .filter((x) => aUneMise(x) && (!x.fin || x.fin >= date))
    .sort((a, b) => (a.debut < b.debut ? -1 : 1)); // elles ont leur propre montant à mettre de côté
  const miseDe = (x) => essai.mises?.[x.id] ?? (Number(x.mise) || 0);
  const plusGrosse = Math.max(mise, ...prevues.map(miseDe));
  const complet = {
    ...(essai.vie !== undefined ? { vie: essai.vie } : {}),
    ...(essai.report ? { report: essai.report } : {}),
    ...(essai.mise !== undefined ? { mise: essai.mise } : {}),
    ...(essai.mises ? { mises: essai.mises } : {}),
  };
  const p = projeter(etat, ops, date, { nbMois: 24, essai: complet });
  const o = objectifMarche(etat, ops, date);
  const modifie = Object.values(essai).some((x) => x !== undefined);
  const pose = (x) => setEssai({ ...essai, ...x });
  const R = revenusDe(etat);
  const incertains =
    R.some((r) => r.sur === false && r.actif !== false) || etat.evenements.some((e) => e.sur === false && e.actif !== false);
  const prudent = incertains ? projeter(etat, ops, date, { nbMois: 24, essai: complet, prevus: false }) : null;
  const planB = p.depart !== null && vie > 0 ? comparerPlanB(etat, ops, date, { essai: complet }) : null;
  const points = p.lignes.slice(0, (duree === 'an' ? 12 : 24) + 1).map((l) => ({
    solde: l.solde,
    cote: l.cote,
    nom: titreMois(l.mois, true),
    court: moisCourt(l.mois),
    annee: l.mois.slice(0, 4),
  }));
  const connu = vie > 0 && p.depart !== null;
  const habitude =
    plan && essai.vie === undefined && !etat.profil.vieCourante && v.source === 'relevés' && v.montant > vie * 1.2
      ? { montant: v.montant, p: projeter(etat, ops, date, { nbMois: 24, essai: { ...complet, vie: v.montant } }) }
      : null;
  if (habitude) habitude.zero = habitude.p.lignes.find((l, i) => i > 0 && l.solde < 0); // le budget est un vœu, les relevés sont des faits
  const dire = (x) =>
    x.premierNegatif
      ? `tu passes sous zéro en ${nomMois(x.premierNegatif.mois, true)}`
      : `tu tiens jusqu’en ${nomMois(x.lignes.at(-1).mois, true)}, avec ${eur(x.plusBas.solde)} au plus bas`;
  const tete =
    essai.vie !== undefined
      ? 'Avec cet essai, '
      : plan && !etat.profil.vieCourante
        ? 'Si tu tiens ton budget, '
        : 'À ce rythme, ';
  const verdict = !vie
    ? 'Fixe un budget pour lancer la prévision'
    : p.depart === null
      ? 'Indique tes soldes pour savoir jusqu’où tu tiens'
      : `${tete}${dire(p)}`;
  const basculer = (liste, x) => (actif) => agir([{ t: 'poser', liste, valeur: { id: x.id, actif } }]);
  const lignes = [
    ...R.map((r) => ({
      cle: r.id,
      debut: r.debutContrat || '',
      fin: r.finContrat || '',
      id: 'salaire',
      nom: r.nom,
      sous: quandRevenu(r),
      montant: Number(r.revenu),
      incertain: r.sur === false,
      actif: r.actif !== false,
      basculer: basculer('revenus', r),
      ouvrir: () => setOuvert({ revenu: r }),
    })),
    ...etat.evenements.map((e) => ({
      cle: e.id,
      debut: e.debut,
      fin: e.fin || '',
      id: e.id === 'logement' ? 'logement' : e.montant > 0 ? 'autres-revenus' : 'shopping',
      nom: e.nom,
      sous: e.unique
        ? `En ${nomMois(e.debut, true)}`
        : `Chaque mois dès ${nomMois(e.debut, true)}${e.fin ? `, jusqu’en ${nomMois(e.fin, true)}` : ''}`,
      montant: Number(e.montant),
      unique: e.unique,
      incertain: e.sur === false,
      actif: e.actif !== false,
      basculer: basculer('evenements', e),
      ouvrir: () => setOuvert({ e }),
    })),
  ].sort((a, b) => (a.debut < b.debut ? -1 : 1));
  const loyer = etat.evenements.some((e) => e.id === 'logement') || etat.charges.some((c) => c.categorie === 'logement');
  if (o && !o.marchePassee)
    lignes.push({
      cle: 'credit',
      debut: o.marche.date,
      id: 'credit',
      nom: 'Hausse du crédit',
      sous: `Chaque mois dès ${nomMois(moisDe(o.marche.date), true)}`,
      montant: -o.mensualiteApres,
      incertain: false,
      actif: true,
      ouvrir: () => setOuvert('credit'),
    });
  lignes.sort((a, b) => (a.debut < b.debut ? -1 : 1));
  // Chaque changement devient une bande sous la courbe, du mois où il commence à celui où il finit.
  const nb = duree === 'an' ? 12 : 24;
  const place = (m) => Math.max(0, Math.min(nb, ecartMois(mois, m)));
  const bandes = lignes
    .filter((x) => x.actif && moisDe(x.debut || mois) <= ajouterMois(mois, nb) && (!x.fin || moisDe(x.fin) > mois))
    .map((x) => ({
      id: x.cle,
      cat: x.id,
      incertain: x.incertain,
      nom: x.cle === 'credit' ? 'Crédit' : x.nom,
      montant: `${x.montant > 0 ? '+' : ''}${eur(x.montant)}`,
      de: place(moisDe(x.debut || mois)),
      a: x.unique ? place(x.debut) : x.fin ? place(moisDe(x.fin)) : nb,
    }));
  const atteint = o && !o.marchePassee ? p.lignes.find((l) => l.mois === moisDe(o.marche.date)) : null;
  const livrets = livretsDe(etat);
  const rate = p.lignes.find((l) => l.manqueCote > 1);
  return (
    <div className="page">
      <Tete titre="Prévisions" aide={AIDE} />
      <Onglets
        ici="previsions"
        liens={[
          ['budget', 'Budget'],
          ['previsions', 'Prévisions'],
        ]}
      />
      <div className="duo essai">
        <div className="pile">
          <Planche>
            <h2 className={`verdict${p.premierNegatif && connu ? ' negatif' : ''}`} aria-live="polite">
              {verdict}
            </h2>
            {prudent && connu && <p className="hypothese">Sans ce qui n’est pas encore sûr, {dire(prudent)}.</p>}
          </Planche>
          <section className="avenir-courbe">
            {habitude?.zero && connu && (
              <button type="button" className="conseil alerte" onClick={() => pose({ vie: Math.round(habitude.montant) })}>
                <span>
                  <b>Ce budget est bien plus bas que tes habitudes</b>
                  <span>
                    Il prévoit {eur(vie)} par mois. Tes derniers mois en France, c’était {eur(habitude.montant)}. À ce rythme-là,
                    tu passes sous zéro en {nomMois(habitude.zero.mois, true)}.
                  </span>
                </span>
                <span className="conseil-action">
                  Voir cette courbe
                  <ChevronRight size={18} aria-hidden />
                </span>
              </button>
            )}
            {connu && (
              <>
                <Choix
                  nom="Durée"
                  options={[
                    ['an', '1 an'],
                    ['deux', '2 ans'],
                  ]}
                  valeur={duree}
                  onChange={setDuree}
                />
                <Horizon hauteur={large ? 320 : 210} points={points} bandes={bandes} titre="Ton argent, mois par mois" />
                <p className="cles">
                  <span>
                    <i className="cle" />
                    Tout ton argent, en euros
                  </span>
                  {points.some((x) => x.cote > 0) && (
                    <span>
                      <i className="cle avant" />
                      Dont mis de côté
                    </span>
                  )}
                  {bandes.some((b) => b.incertain) && (
                    <span>
                      <i className="cle hachee" />
                      Pas encore sûr
                    </span>
                  )}
                </p>
              </>
            )}
          </section>
          {planB && <PlanB c={planB} ouvrir={() => setOuvert('planb')} />}
          {o ? (
            <section id="credit">
              <Titre
                action={
                  <button type="button" className="lien" onClick={() => setOuvert('credit')}>
                    Voir année par année
                  </button>
                }
              >
                Ton crédit
              </Titre>
              <PeriodesCredit o={o} />
              {!o.marchePassee && o.dispo !== null && (
                <p className="phrase">
                  {o.manque > 0 ? (
                    <>
                      Il te faut <b>{eur(o.cible)}</b> d’avance, soit {o.moisCoussin} mensualités. Il manque{' '}
                      <b>{eur(o.manque)}</b>.
                    </>
                  ) : (
                    `Tu as déjà ${o.moisCoussin} mensualités d’avance.`
                  )}
                </p>
              )}
            </section>
          ) : null}
          <details className="mois-par-mois">
            <summary>Le calcul, mois par mois</summary>
            <div className="tableau">
              <table>
                <thead>
                  <tr>
                    <th>Mois</th>
                    <th>Rentre</th>
                    <th>Dépenses</th>
                    <th>Crédit</th>
                    <th>Il reste</th>
                    <th>dont de côté</th>
                  </tr>
                </thead>
                <tbody>
                  {p.lignes.slice(0, 25).map((l) => (
                    <tr key={l.mois}>
                      <th scope="row">{titreMois(l.mois, true)}</th>
                      <td>{eur(l.revenus)}</td>
                      <td>{eur(l.depenses)}</td>
                      <td className={o && l.mois === moisDe(o.marche.date) ? 'fort' : ''}>{eur(l.credit)}</td>
                      <td className={l.solde < 0 ? 'negatif' : ''}>{eur(l.solde)}</td>
                      <td>{eur(l.cote)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </details>
        </div>
        <div className="pile">
          <section className="et-si">
            <Titre
              action={
                modifie && (
                  <button type="button" className="lien" onClick={() => setEssai({})}>
                    Annuler l’essai
                  </button>
                )
              }
            >
              Et si…
            </Titre>
            <div className="curseurs">
              <Curseur
                nom="Je dépense chaque mois"
                valeur={Math.min(2500, Math.round(vie))}
                max={2500}
                onChange={(x) => pose({ vie: x })}
              />
              {prevues.map((x) => (
                <Curseur
                  key={x.id}
                  nom={`De côté, ${x.nom}`}
                  valeur={Math.min(1500, Math.round(miseDe(x)))}
                  max={1500}
                  pas={5}
                  onChange={(v) => pose({ mises: { ...essai.mises, [x.id]: v } })}
                />
              ))}
              <Curseur
                nom={prevues.length ? 'De côté, hors périodes' : 'Je mets de côté chaque mois'}
                valeur={Math.min(800, Math.round(mise))}
                max={800}
                pas={5}
                onChange={(x) => pose({ mise: x })}
              />
              {o && !o.marchePassee && (
                <Curseur
                  nom="Crédit repoussé de"
                  valeur={essai.report || 0}
                  max={12}
                  pas={1}
                  onChange={(x) => pose({ report: x || undefined })}
                  texte={essai.report ? `${essai.report} mois` : 'Pas de report'}
                />
              )}
            </div>
            <button type="button" className="lien" onClick={() => setOuvert('periodes')}>
              {prevues.length ? 'Gérer mes périodes' : 'Un montant par période : stage, alternance…'}
              <ChevronRight size={16} aria-hidden />
            </button>
            <p className="aide">
              {essai.report ? 'La banque doit donner son accord pour un report. ' : ''}
              {essai.vie !== undefined ? (
                ''
              ) : etat.profil.vieCourante ? (
                'Le montant dépensé est celui que tu as fixé. '
              ) : plan ? (
                <>
                  Ce que tu dépenses vient de ton <a href={`#/budget/${suivant}`}>budget de {nomMois(suivant)}</a>, soit{' '}
                  {eur(plan.total)}
                  {plan.total - plan.montant > 0.5
                    ? `, dont ${eur(plan.total - plan.montant)} d’abonnements annuels comptés à leur date`
                    : ''}
                  .{' '}
                </>
              ) : v.source === 'relevés' ? (
                <>
                  Sans budget, le calcul reprend tes derniers mois en France.{' '}
                  <a href={`#/budget/${suivant}`}>Préparer un budget</a>{' '}
                </>
              ) : (
                ''
              )}
              {p.depart === null && <a href="#/comptes">Indiquer tes soldes</a>}
            </p>
            {plusGrosse > 0 && connu && p.interets >= 1 && (
              <p className="aide">
                Avec les intérêts de {livrets.length > 1 ? 'tes livrets' : `ton ${livrets[0].nom}`} : <b>+{eur(p.interets)}</b> en
                deux ans. L’argent va d’abord là où il rapporte le plus
                {livrets[0].taux > 0 ? ` (${livrets[0].nom}, ${String(livrets[0].taux).replace('.', ',')} %` : ' ('}
                {Number.isFinite(livrets[0].plafond) ? `, jusqu’à ${eur(livrets[0].plafond)}` : ''}).{' '}
                <a href="#/comptes">Changer un taux</a>
              </p>
            )}
            {plusGrosse > 0 &&
              connu &&
              (rate ? (
                <p className="attention">
                  Tu ne pourrais pas tout mettre de côté : il manquerait {eur(rate.manqueCote)} dès {nomMois(rate.mois, true)}.
                </p>
              ) : (
                atteint && (
                  <p className="phrase">
                    Tu aurais <b>{eur(atteint.cote)}</b> de côté quand ton crédit augmente, pour {eur(o.cible)} visés.
                  </p>
                )
              ))}
            {essai.mises && (
              <Bouton
                genre="doux"
                onClick={() => {
                  const ids = Object.keys(essai.mises);
                  agir(
                    ids.map((id) => ({ t: 'poser', liste: 'periodes', valeur: { id, mise: essai.mises[id] } })),
                    'Montants enregistrés',
                    ids.map((id) => ({
                      t: 'poser',
                      liste: 'periodes',
                      valeur: { id, mise: etat.periodes.find((x) => x.id === id)?.mise ?? null },
                    })),
                  );
                  setEssai({ ...essai, mises: undefined });
                }}
              >
                Garder ces montants par période
              </Bouton>
            )}
            {essai.mise !== undefined && (
              <Bouton
                genre="doux"
                onClick={() => {
                  agir(
                    [
                      {
                        t: 'fusionner',
                        cle: 'profil',
                        valeur: { miseDeCote: essai.mise, investir: Math.min(essai.mise, Number(etat.profil.investir) || 0) },
                      },
                    ],
                    `${eur(essai.mise)} par mois, c’est noté`,
                    [
                      {
                        t: 'fusionner',
                        cle: 'profil',
                        valeur: { miseDeCote: etat.profil.miseDeCote || 0, investir: etat.profil.investir || 0 },
                      },
                    ],
                  );
                  setEssai({ ...essai, mise: undefined });
                }}
              >
                Garder {eur(essai.mise)} de côté par mois
              </Bouton>
            )}
          </section>
          <section>
            <Titre
              action={
                <button type="button" className="lien" onClick={() => setOuvert('ajouter')}>
                  <Plus size={17} aria-hidden />
                  Ajouter
                </button>
              }
            >
              Ce qui va changer
            </Titre>
            {lignes.length ? (
              <div className="hypotheses">
                {lignes.map((x) => (
                  <Ligne key={x.cle} {...x} />
                ))}
              </div>
            ) : (
              <p className="rien">Un stage, une alternance, un loyer, un permis : ajoute-les avec leurs dates.</p>
            )}
          </section>
        </div>
      </div>
      {ouvert === 'ajouter' && (
        <Feuille titre="Qu’est-ce qui va changer ?" fermer={() => setOuvert(null)}>
          <div className="choix-ajout">
            <button type="button" onClick={() => setOuvert({ revenu: null })}>
              <Pastille id="salaire" />
              <span>
                <b>Un revenu</b>
                <span>Job d’été, alternance, aide, prime chaque mois</span>
              </span>
            </button>
            {!loyer && (
              <button type="button" onClick={() => setOuvert({ modele: { id: 'logement', nom: 'Loyer', sur: false } })}>
                <Pastille id="logement" />
                <span>
                  <b>Un loyer</b>
                  <span>Avec sa date de début</span>
                </span>
              </button>
            )}
            <button type="button" onClick={() => setOuvert({ modele: { unique: true } })}>
              <Pastille id="voyages" />
              <span>
                <b>Un projet</b>
                <span>Voyage, permis, gros achat : une seule fois</span>
              </span>
            </button>
            <button type="button" onClick={() => setOuvert({ modele: {} })}>
              <Pastille id="autres-revenus" />
              <span>
                <b>Autre chose</b>
                <span>Une dépense ou une rentrée régulière</span>
              </span>
            </button>
          </div>
        </Feuille>
      )}
      {ouvert === 'periodes' && (
        <Feuille
          titre="Mettre de côté, période par période"
          fermer={() => setOuvert(null)}
          pied={
            <Bouton genre="doux" onClick={() => setOuvert({ periode: null })}>
              <Plus size={17} aria-hidden />
              Créer une période
            </Bouton>
          }
        >
          <PlanPeriodes ouvrir={(x) => setOuvert({ periode: x })} />
        </Feuille>
      )}
      {ouvert === 'planb' && planB && <FichePlanB c={planB} fermer={() => setOuvert(null)} />}
      {ouvert === 'credit' && o && <Echeancier o={o} fermer={() => setOuvert(null)} />}
      {ouvert &&
        typeof ouvert === 'object' &&
        ('periode' in ouvert ? (
          <FichePeriode p={ouvert.periode} fermer={() => setOuvert('periodes')} />
        ) : 'revenu' in ouvert ? (
          <FicheRevenu r={ouvert.revenu} fermer={() => setOuvert(null)} />
        ) : (
          <Evenement e={ouvert.e} modele={ouvert.modele} fermer={() => setOuvert(null)} />
        ))}
    </div>
  );
}
