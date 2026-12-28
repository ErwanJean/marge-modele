import {
  Check,
  ChevronLeft,
  ChevronRight,
  CircleAlert,
  CircleCheck,
  GraduationCap,
  Plus,
  Scissors,
  TrendingUp,
} from 'lucide-react';
import { useState } from 'react';
import { agir, useMagasin } from '../magasin.js';
import { Ruban } from '../composants/graphiques.jsx';
import { Planche } from '../composants/planche.jsx';
import {
  Bouton,
  Champ,
  Choix,
  ChoixCategorie,
  Feuille,
  Jauge,
  Ligne,
  Montant,
  Nombre,
  Onglets,
  Pastille,
  Tete,
  Titre,
  Vide,
  valeurs,
} from '../composants/ui.jsx';
import {
  argentDisponible,
  habitudes,
  objectifMarche,
  proposerBudget,
  revenusDe,
  revenuTotal,
  periodeDeMise,
} from '../moteur/calculs.js';
import { pointDuMois, principaux } from '../moteur/budget.js';
import { aUnBudget, enveloppesDe } from '../moteur/enveloppes.js';
import { coutTrajet, joursTravailles, REPERES } from '../moteur/trajet.js';
import { categorie, estDepense } from '../moteur/categories.js';
import { etatDesCharges, parMois, partsDuMois, RYTHMES } from '../moteur/charges.js';
import { auRythme, budgetDuMois, comptesDuPlan, etatCagnotte, libre, planDuMois } from '../moteur/horizon.js';
import { abonnementsSuivis } from '../moteur/veille.js';
import {
  ajouterMois,
  dateLisible,
  eur,
  identifiant,
  joursDansMois,
  moisDe,
  nomMois,
  somme,
  titreMois,
} from '../moteur/outils.js';

const poserBudget = (etat, mois, valeur, message, remplacer) =>
  agir([{ t: 'enveloppes', valeur, mois, ...(remplacer ? { remplacer } : {}) }], message, [
    { t: 'budgets', valeur: etat.budgets },
  ]);
function Enveloppe({ id, mois, fermer }) {
  const { etat, ops, date } = useMagasin();
  const env = enveloppesDe(etat, mois);
  const [cat, setCat] = useState(id || 'courses');
  const moyenne = habitudes(etat, ops, moisDe(date)).moyennes[cat];
  const noms = principaux(ops, [mois], cat, 8)
    .filter((x) => x.connu)
    .slice(0, 3);
  const [v, setV] = useState(env[cat] ?? '');
  const n = Number(v);
  const garder = (e) => {
    e.preventDefault();
    fermer();
    poserBudget(etat, mois, { [cat]: n || 0 }, n ? `${categorie(cat).nom} : ${eur(n)} par mois` : 'Budget retiré');
  };
  return (
    <Feuille
      titre={id ? categorie(id).nom : 'Nouveau budget'}
      fermer={fermer}
      pied={
        <>
          {env[cat] > 0 && (
            <Bouton
              genre="texte danger"
              onClick={() => {
                fermer();
                poserBudget(etat, mois, { [cat]: 0 }, 'Budget retiré');
              }}
            >
              Retirer
            </Bouton>
          )}
          <Bouton type="submit" form="env">
            Enregistrer
          </Bouton>
        </>
      }
    >
      <form id="env" onSubmit={garder}>
        {!id && (
          <ChoixCategorie
            value={cat}
            onChange={(e) => {
              setCat(e.target.value);
              setV(env[e.target.value] ?? '');
            }}
          />
        )}
        <Nombre
          nom="Montant par mois"
          value={v}
          onChange={(e) => setV(e.target.value)}
          min="0"
          autoFocus
          aide={`${moyenne ? `D’habitude, tu dépenses ${eur(moyenne)} par mois. ` : ''}Vaut pour ${nomMois(mois)} et les mois suivants.`}
        />
        {id && noms.length > 0 && <p>Surtout {noms.map((x) => `${x.nom} (${eur(x.total)})`).join(', ')}.</p>}
        {moyenne > 0 && n > 0 && n < moyenne && (
          <p className="aide">
            C’est {eur(moyenne - n)} de moins que d’habitude, soit {eur((moyenne - n) * 12)} sur un an.
          </p>
        )}
        {id && (
          <a className="lien" href={`#/operations/categorie/${id}/${mois}`}>
            Voir les opérations du mois
          </a>
        )}
      </form>
    </Feuille>
  );
}
/** Voiture ou Navigo : le poste qui pèse le plus se choisit ici, avec la différence en euros. */
function Trajet({ t, setT, jours }) {
  const c = coutTrajet({ ...t, mode: t.mode === 'navigo' ? 'navigo' : 'voiture' }, jours);
  const nombre = (k) => (e) => setT({ ...t, [k]: e.target.value === '' ? null : Number(e.target.value) });
  return (
    <fieldset className="cadre-form">
      <legend>Ton trajet vers le travail</legend>
      <Choix
        nom="Trajet"
        options={[
          ['voiture', 'Voiture'],
          ['navigo', 'Navigo'],
          ['aucun', 'Aucun'],
        ]}
        valeur={t.mode || 'aucun'}
        onChange={(mode) => setT({ ...t, mode })}
      />
      {t.mode === 'voiture' && (
        <div className="grille-montants">
          <Champ nom="Aller-retour" type="number" inputMode="decimal" suffixe="km" value={t.km ?? ''} onChange={nombre('km')} />
          <Champ
            nom="Consommation"
            type="number"
            inputMode="decimal"
            step="0.1"
            suffixe="L"
            value={t.conso ?? REPERES.conso}
            onChange={nombre('conso')}
            aide="Aux 100 km."
          />
          <Nombre nom="Prix du litre" value={t.prix ?? REPERES.prix} onChange={nombre('prix')} />
          <Champ
            nom="Jours par semaine"
            type="number"
            inputMode="numeric"
            min="1"
            max="7"
            value={t.jours ?? REPERES.jours}
            onChange={nombre('jours')}
          />
        </div>
      )}
      {t.mode === 'navigo' && (
        <div className="grille-montants">
          <Nombre nom="Prix par mois" value={t.navigo ?? REPERES.navigo} onChange={nombre('navigo')} />
          <Champ
            nom="Payé par l’employeur"
            type="number"
            inputMode="numeric"
            suffixe="%"
            value={t.part ?? REPERES.part}
            onChange={nombre('part')}
          />
          <Champ
            nom="Trajets en voiture, en plus"
            type="number"
            inputMode="numeric"
            min="0"
            max="31"
            value={t.enPlus ?? ''}
            onChange={nombre('enPlus')}
            aide={
              c?.unAllerRetour
                ? `Allers-retours par mois, ${eur(c.unAllerRetour, 2)} de carburant chacun.`
                : 'Allers-retours par mois.'
            }
          />
        </div>
      )}
      {c && t.mode !== 'aucun' && c.voiture !== null && c.voiture > 0 && (
        <p className={t.mode === 'voiture' && c.ecart > 30 ? 'attention' : 'aide'}>
          {t.mode === 'voiture' ? (
            <span>
              En voiture, <b>{eur(c.voiture)}</b> de carburant ce mois-là ({c.trajets} allers-retours). Le Navigo te coûterait{' '}
              <b>{eur(c.navigo)}</b>
              {c.ecart > 0 ? `, soit ${eur(c.ecart)} de moins` : ''}.
            </span>
          ) : (
            `Total : ${eur(c.choisi)} ce mois-là. Tout en voiture, ce serait ${eur(c.voiture)} de carburant.`
          )}
        </p>
      )}
      {!jours && t.mode !== 'aucun' && <p className="aide">Aucun jour travaillé ce mois-là : le trajet ne compte pas.</p>}
    </fieldset>
  );
}
const sansVide = (t) => Object.fromEntries(Object.entries(t).filter(([, v]) => v !== null && v !== undefined));
function Proposition({ mois, fermer }) {
  const { etat, ops, date } = useMagasin();
  const o = objectifMarche(etat, ops, date);
  const regle = periodeDeMise(etat, mois); // la période qui fixe l'épargne de ce mois, s'il y en a une
  const [mise, setMise] = useState(() =>
    regle ? Number(regle.mise) : etat.profil.miseDeCote || (o?.manque > 0 ? Math.ceil(o.parMois) : 0),
  );
  const [base, setBase] = useState(etat.profil.baseBudget || '');
  const [trajet, setTrajet] = useState(etat.profil.trajet || { mode: 'aucun' });
  const [midi, setMidi] = useState(etat.profil.midi || '');
  const [touches, setTouches] = useState({});
  const profil = {
    ...etat.profil,
    baseBudget: base,
    miseDeCote: regle ? etat.profil.miseDeCote : mise,
    trajet: sansVide(trajet),
    midi: Number(midi) || null,
  };
  const periodes = regle ? etat.periodes.map((x) => (x.id === regle.id ? { ...x, mise: Number(mise) || 0 } : x)) : etat.periodes;
  const p = proposerBudget({ ...etat, profil, periodes }, ops, date, { mois });
  const v = { ...p.enveloppes, ...touches };
  const lignes = Object.keys(v)
    .filter((c) => touches[c] !== null)
    .sort((a, b) => (p.enveloppes[b] || 0) - (p.enveloppes[a] || 0));
  const total = somme(lignes, (c) => v[c]);
  const reste = p.libre - total;
  const jours = joursTravailles([{ ...etat.profil, sur: true }, ...etat.revenus], mois);
  const garder = () => {
    fermer();
    agir(
      [
        { t: 'enveloppes', valeur: Object.fromEntries(lignes.map((c) => [c, Number(v[c]) || 0])), mois, remplacer: true },
        {
          t: 'fusionner',
          cle: 'profil',
          valeur: { baseBudget: base, miseDeCote: profil.miseDeCote || 0, trajet: profil.trajet, midi: profil.midi },
        },
        ...(regle ? [{ t: 'poser', liste: 'periodes', valeur: { id: regle.id, mise: Number(mise) || 0 } }] : []),
      ],
      `Budget de ${nomMois(mois)} enregistré`,
      [
        { t: 'budgets', valeur: etat.budgets },
        ...(regle ? [{ t: 'poser', liste: 'periodes', valeur: { id: regle.id, mise: regle.mise } }] : []),
        {
          t: 'fusionner',
          cle: 'profil',
          valeur: {
            baseBudget: etat.profil.baseBudget || '',
            miseDeCote: etat.profil.miseDeCote || 0,
            trajet: etat.profil.trajet || null,
            midi: etat.profil.midi || null,
          },
        },
      ],
    );
  };
  const premiere = revenusDe(etat)
    .filter((x) => x.sur !== false && (x.debutContrat || '') > `${mois}-31`)
    .map((x) => x.debutContrat)
    .sort()[0];
  const emplois = etat.periodes.filter((x) => x.type === 'travail');
  const M = p.base;
  const dits =
    M.length > 2
      ? `${nomMois(M[0], M[0].slice(0, 4) !== M.at(-1).slice(0, 4))} à ${nomMois(M.at(-1), true)}`
      : M.map((x) => nomMois(x, true)).join(' et ');
  return (
    <Feuille
      large
      titre={`Budget de ${nomMois(mois, true)}`}
      fermer={fermer}
      pied={
        <>
          <span className={`solde-pied${reste < 0 ? ' negatif' : ''}`}>
            {reste >= 0 ? `${eur(reste)} de marge` : `${eur(-reste)} de trop`}
          </span>
          <Bouton onClick={garder}>Enregistrer</Bouton>
        </>
      }
    >
      {p.sansRevenu && (
        <div className="attention">
          <p>
            <b>Aucune paie en {nomMois(mois)}.</b>{' '}
            {premiere
              ? `Ton prochain revenu commence le ${dateLisible(premiere, premiere.slice(0, 4) !== mois.slice(0, 4))}. `
              : ''}
            {p.present > 0
              ? 'Marge part donc de l’argent déjà sur tes comptes.'
              : 'Ce que tu dépenseras ce mois-là viendra de ton épargne.'}
          </p>
        </div>
      )}
      <dl className="compte serre">
        <div>
          <dt>
            {p.sansRevenu
              ? 'Déjà sur tes comptes'
              : `Il rentre${p.jours && p.jours < 19 ? `, pour ${p.jours} jours de travail` : ''}`}
          </dt>
          <dd>{eur(p.sansRevenu ? p.present : p.revenu)}</dd>
        </div>
        {p.credit > 0 && (
          <div>
            <dt>Crédit</dt>
            <dd>{eur(-p.credit)}</dd>
          </div>
        )}
        {p.mise > 0 && (
          <div>
            <dt>Mis de côté</dt>
            <dd>{eur(-p.mise)}</dd>
          </div>
        )}
        <div className="total">
          <dt>Il reste pour vivre</dt>
          <dd>{eur(p.libre)}</dd>
        </div>
      </dl>
      {!p.sansRevenu && (
        <Nombre
          nom={regle ? `Mettre de côté, pendant « ${regle.nom} »` : 'Mettre de côté, par mois de paie complet'}
          value={mise}
          min="0"
          onChange={(e) => setMise(e.target.value === '' ? 0 : Number(e.target.value))}
          aide={
            o?.manque > 0 && !o.marchePassee
              ? `${eur(Math.ceil(o.parMois))} te donneraient ${o.moisCoussin} mensualités d’avance avant la hausse de ton crédit.`
              : 'Pour les imprévus.'
          }
        />
      )}
      {jours > 0 && (
        <details>
          <summary>Trajet et repas du midi</summary>
          <Trajet t={trajet} setT={setTrajet} jours={jours} />
          <Nombre
            nom="Prix d’un repas du midi au travail"
            value={midi}
            min="0"
            onChange={(e) => setMidi(e.target.value)}
            aide="Multiplié par tes jours de travail, ajouté à tes restos."
          />
        </details>
      )}
      <h3>Tes budgets</h3>
      {p.source === 'relevés' ? (
        <>
          <p className="aide">
            D’après tes habitudes de {dits}
            {p.source6 === 'periode' ? `, pendant « ${p.nomBase} »` : p.source6 === 'actuelle' ? ', ta vie actuelle' : ''}
            {p.lisse ? '. Pour chaque ligne, le mois le plus cher est écarté' : ''}. Dès deux mois complets avec ton nouveau
            revenu, Marge se base sur eux.
          </p>
          {emplois.length > 0 && (
            <Champ
              nom="Partir de"
              value={base}
              onChange={(e) => {
                setBase(e.target.value);
                setTouches({});
              }}
            >
              <option value="">Choix de Marge</option>
              <option value="recents">Mes six derniers mois en France</option>
              {emplois.map((x) => (
                <option key={x.id} value={x.id}>
                  {x.nom}
                </option>
              ))}
            </Champ>
          )}
        </>
      ) : (
        <p className="aide">Une répartition de départ, sans ton historique.</p>
      )}
      <div className="proposition">
        {lignes.map((c) => (
          <div key={c}>
            <Pastille id={c} />
            <span>
              <b>{categorie(c).nom}</b>
              <span className="aide">{touches[c] !== undefined ? 'Ton montant.' : p.pourquoi[c]}</span>
            </span>
            <span className="champ">
              <span className="champ-boite">
                <input
                  type="number"
                  inputMode="decimal"
                  min="0"
                  aria-label={categorie(c).nom}
                  value={v[c]}
                  onChange={(e) => setTouches({ ...touches, [c]: e.target.value === '' ? '' : Number(e.target.value) })}
                />
                <span className="suffixe" aria-hidden>
                  €
                </span>
              </span>
            </span>
          </div>
        ))}
      </div>
      {(p.aPart.length > 0 || p.petits > 0) && (
        <p className="aide">
          {p.aPart.length > 0 &&
            `Laissé de côté, car ça ne tombe pas tous les mois : ${p.aPart.map((x) => categorie(x.id).nom.toLowerCase()).join(', ')}. Crée plutôt une cagnotte. `}
          {p.petits > 0 && `Les catégories sous 15 € sont dans ta marge (${eur(p.petits)}).`}
        </p>
      )}
    </Feuille>
  );
}
const ICONES_POINT = { credit: GraduationCap, depasse: CircleAlert, reduire: Scissors, attention: TrendingUp, bien: CircleCheck };
/** Le point du mois, sur demande : calculé par Marge, sans Claude. */
function Point({ mois, fermer }) {
  const { etat, ops, date } = useMagasin();
  const L = pointDuMois(etat, ops, date, mois);
  return (
    <Feuille titre={mois > moisDe(date) ? `Avant ${nomMois(mois)}` : `Comprendre ${nomMois(mois)}`} fermer={fermer}>
      {L.length ? (
        <ul className="point-mois">
          {L.map((x) => {
            const I = ICONES_POINT[x.genre];
            return (
              <li key={x.titre} className={x.genre}>
                <I size={19} strokeWidth={1.9} aria-hidden />
                <span>
                  <b>{x.titre}</b>
                  <span>{x.texte}</span>
                </span>
              </li>
            );
          })}
        </ul>
      ) : (
        <p>Rien à signaler.</p>
      )}
    </Feuille>
  );
}
/** Une proposition envoyée par Claude, que la personne accepte ou non. */
function DeClaude({ c }) {
  const { etat } = useMagasin();
  const [ouvert, setOuvert] = useState(false);
  const { mois, montants } = c.budget;
  const finir = { t: 'poser', liste: 'conseils', valeur: { id: c.id, fait: true } };
  return (
    <>
      <button type="button" className="conseil info" onClick={() => setOuvert(true)}>
        <span>
          <b>Claude te propose un budget pour {nomMois(mois)}</b>
          <span>{eur(somme(Object.values(montants)))} en tout. Rien ne change tant que tu n’as pas accepté.</span>
        </span>
        <span className="conseil-action">
          Voir
          <ChevronRight size={18} aria-hidden />
        </span>
      </button>
      {ouvert && (
        <Feuille
          titre={c.titre}
          fermer={() => setOuvert(false)}
          pied={
            <>
              <Bouton
                genre="texte"
                onClick={() => {
                  setOuvert(false);
                  agir([finir], 'Proposition refusée');
                }}
              >
                Refuser
              </Bouton>
              <Bouton
                onClick={() => {
                  setOuvert(false);
                  agir(
                    [{ t: 'enveloppes', valeur: montants, mois, remplacer: true }, finir],
                    `Budget de ${nomMois(mois)} enregistré`,
                    [{ t: 'budgets', valeur: etat.budgets }],
                  );
                }}
              >
                Appliquer
              </Bouton>
            </>
          }
        >
          <p className="texte-long">{c.texte}</p>
          <div className="liste">
            {Object.entries(montants)
              .sort((a, b) => b[1] - a[1])
              .map(([k, m]) => (
                <Ligne key={k} id={k} titre={categorie(k).nom} droite={<Montant v={m} centimes={false} />} />
              ))}
          </div>
        </Feuille>
      )}
    </>
  );
}

const MODELES = [
  ['Loyer', 'logement'],
  ['Assurance', 'assurance'],
  ['Téléphone', 'telecom'],
  ['Abonnement', 'abonnements'],
];
/** Une dépense fixe : modele préremplit une nouvelle dépense, c désigne une dépense existante. */
function DepenseFixe({ c, modele = {}, fermer }) {
  const { date } = useMagasin();
  const x = c || modele;
  const [rythme, setRythme] = useState(x.rythme || 'mois');
  const [autre, setAutre] = useState(!!x.payeur);
  const [erreur, setErreur] = useState('');
  const garder = (e) => {
    e.preventDefault();
    const v = valeurs(e.target);
    if (!v.nom || !(v.montant > 0)) return setErreur('Indique un nom et un montant.');
    fermer();
    return agir(
      [
        {
          t: 'poser',
          liste: 'charges',
          valeur: {
            id: c?.id || identifiant(),
            nom: v.nom,
            montant: v.montant,
            categorie: v.categorie,
            rythme,
            jour: v.jour || 1,
            debut: v.debut,
            fin: v.fin || null,
            payeur: autre ? v.payeur || 'quelqu’un d’autre' : null,
          },
        },
      ],
      'Dépense fixe enregistrée',
    );
  };
  return (
    <Feuille
      titre={c ? c.nom : 'Nouvelle dépense fixe'}
      fermer={fermer}
      pied={
        <>
          {c && (
            <Bouton
              genre="texte danger"
              onClick={() => {
                fermer();
                agir([{ t: 'retirer', liste: 'charges', id: c.id }], 'Dépense fixe supprimée', [
                  { t: 'poser', liste: 'charges', valeur: c },
                ]);
              }}
            >
              Supprimer
            </Bouton>
          )}
          <Bouton type="submit" form="fixe">
            Enregistrer
          </Bouton>
        </>
      }
    >
      <form id="fixe" onSubmit={garder}>
        <Champ
          nom="Nom"
          name="nom"
          defaultValue={x.nom}
          placeholder="Spotify, loyer, assurance…"
          maxLength={60}
          autoFocus={!x.nom}
          erreur={erreur}
        />
        <Nombre nom="Montant" name="montant" min="0" defaultValue={x.montant ?? ''} autoFocus={!!x.nom && !c} />
        <Choix
          nom="Payé chaque"
          options={Object.entries(RYTHMES).map(([k, r]) => [k, `Par ${r.nom.toLowerCase()}`])}
          valeur={rythme}
          onChange={setRythme}
        />
        <ChoixCategorie name="categorie" defaultValue={x.categorie || 'abonnements'} />
        <div className="deux">
          <Champ
            nom={rythme === 'mois' ? 'À partir de' : 'Prochain paiement'}
            type="month"
            name="debut"
            required
            defaultValue={c?.debut || moisDe(date)}
          />
          <Champ
            nom="Jour du mois"
            type="number"
            inputMode="numeric"
            min="1"
            max="31"
            name="jour"
            defaultValue={x.jour ?? ''}
            placeholder="1"
          />
        </div>
        <Champ nom="Dernier mois" type="month" name="fin" defaultValue={c?.fin || ''} aide="Vide : sans fin." />
        <label className="case">
          <input type="checkbox" checked={autre} onChange={(e) => setAutre(e.target.checked)} />
          <span>Quelqu’un d’autre la paie pour moi</span>
        </label>
        {autre && (
          <Champ
            nom="Qui"
            name="payeur"
            maxLength={40}
            defaultValue={x.payeur || ''}
            placeholder="Ma mère"
            aide="Elle reste visible ici, sans toucher à ton budget."
          />
        )}
      </form>
    </Feuille>
  );
}
function DepensesFixes({ ouvrir, fermer }) {
  const { etat, ops, date } = useMagasin();
  const mois = moisDe(date);
  const etats = Object.fromEntries(etatDesCharges(etat, ops, mois).map((c) => [c.id, c.payee]));
  const actives = etat.charges.filter((c) => !c.payeur && (!c.fin || c.fin >= mois));
  const offert = somme(
    etat.charges.filter((c) => c.payeur && (!c.fin || c.fin >= mois)),
    parMois,
  );
  const finies = etat.charges.filter((c) => c.fin && c.fin < mois);
  const L = etat.charges.filter((c) => !finies.includes(c)).sort((a, b) => parMois(b) - parMois(a));
  const trouvees = abonnementsSuivis(etat, ops).filter((a) => a.statut === 'nouveau');
  const resilies = abonnementsSuivis(etat, ops).filter((a) => a.statut === 'resilier');
  const sous = (c) =>
    c.fin && c.fin < mois
      ? `Terminée, dernier paiement en ${nomMois(c.fin, true)}`
      : c.payeur
        ? `Payée par ${c.payeur}, ${eur(parMois(c))} par mois hors budget`
        : c.debut > mois
          ? `Dès ${nomMois(c.debut, true)}, puis chaque ${RYTHMES[c.rythme]?.nom.toLowerCase()}`
          : c.id in etats
            ? etats[c.id]
              ? 'Payée ce mois-ci'
              : `Le ${c.jour || 1} du mois`
            : `Par ${RYTHMES[c.rythme]?.nom.toLowerCase()}`;
  return (
    <Feuille
      titre="Dépenses fixes"
      fermer={fermer}
      pied={
        <Bouton genre="doux" onClick={() => ouvrir({})}>
          <Plus size={17} aria-hidden />
          Ajouter
        </Bouton>
      }
    >
      <p>
        Ce qui revient tout seul. Marge le retire d’office de ce qu’il te reste, et étale sur l’année ce qui se paie en une fois.
      </p>
      {L.length ? (
        <>
          <p className="aide">
            {actives.length > 0 &&
              `${eur(somme(actives, parMois))} par mois en moyenne, soit ${eur(somme(actives, parMois) * 12)} par an. `}
            {offert > 0 && `À ton nom mais payé par d’autres : ${eur(offert)} par mois, à prévoir le jour où ce sera à toi.`}
          </p>
          <div className="liste">
            {L.map((c) => (
              <Ligne
                key={c.id}
                id={c.categorie}
                titre={c.nom}
                sous={sous(c)}
                droite={<Montant v={c.montant} />}
                onClick={() => ouvrir({ c })}
              />
            ))}
          </div>
        </>
      ) : (
        <>
          <p className="rien">Aucune pour l’instant.</p>
          <div className="actions">
            {MODELES.map(([nom, categorie]) => (
              <Bouton
                key={nom}
                genre="doux"
                onClick={() => ouvrir({ modele: { nom: nom === 'Abonnement' ? '' : nom, categorie } })}
              >
                {nom}
              </Bouton>
            ))}
          </div>
        </>
      )}
      {finies.length + resilies.length > 0 && (
        <details className="plus">
          <summary>{finies.length + resilies.length > 1 ? `${finies.length + resilies.length} arrêtées` : '1 arrêtée'}</summary>
          <div className="liste">
            {finies.map((c) => (
              <Ligne
                key={c.id}
                id={c.categorie}
                titre={c.nom}
                sous={sous(c)}
                droite={<Montant v={c.montant} />}
                onClick={() => ouvrir({ c })}
              />
            ))}
            {resilies.map((r) => (
              <Ligne
                key={r.id}
                id={r.categorie}
                titre={r.nom}
                sous="Résilié. S’il est encore prélevé, Marge te prévient."
                droite={<Montant v={r.montant} />}
              />
            ))}
          </div>
        </details>
      )}
      {trouvees.length > 0 && (
        <>
          <h3>Repérées dans tes relevés</h3>
          <p className="aide">
            {eur(somme(trouvees, (r) => r.parAn))} par an en tout. Touche une ligne pour l’ajouter à tes dépenses fixes.
          </p>
          <div className="liste">
            {trouvees.map((r) => (
              <Ligne
                key={r.id}
                id={r.categorie}
                titre={r.nom}
                sous={`${eur(r.parAn)} par an, prélevé ${r.fois} fois`}
                droite={<Montant v={r.montant} />}
                onClick={() =>
                  ouvrir({ modele: { nom: r.nom, montant: r.montant, categorie: r.categorie, jour: r.jour, rythme: r.rythme } })
                }
              />
            ))}
          </div>
        </>
      )}
    </Feuille>
  );
}

/** Combien mettre de côté, et où : un livret pour ce qui doit rester disponible, des placements pour le reste. */
function MettreDeCote({ mois, fermer }) {
  const { etat, ops, date } = useMagasin();
  const o = objectifMarche(etat, ops, date);
  const regle = periodeDeMise(etat, mois);
  const total = Number(regle ? regle.mise : etat.profil.miseDeCote) || 0;
  const inv = Math.min(total, Number(etat.profil.investir) || 0);
  const [livret, setLivret] = useState(total - inv || '');
  const [investi, setInvesti] = useState(inv || '');
  const courants = etat.comptes.filter((c) => c.type === 'courant');
  const actuel = etat.profil.compteQuotidien || comptesDuPlan(etat).quotidien?.id || 'aucun';
  const [quotidien, setQuotidien] = useState(actuel);
  const garder = (e) => {
    e.preventDefault();
    fermer();
    agir(
      [
        {
          t: 'fusionner',
          cle: 'profil',
          valeur: {
            ...(regle ? {} : { miseDeCote: (Number(livret) || 0) + (Number(investi) || 0) }),
            investir: Number(investi) || 0,
            compteQuotidien: quotidien,
          },
        },
        ...(regle
          ? [{ t: 'poser', liste: 'periodes', valeur: { id: regle.id, mise: (Number(livret) || 0) + (Number(investi) || 0) } }]
          : []),
      ],
      'Plan enregistré',
      [
        {
          t: 'fusionner',
          cle: 'profil',
          valeur: {
            ...(regle ? {} : { miseDeCote: total }),
            investir: inv,
            compteQuotidien: etat.profil.compteQuotidien || null,
          },
        },
        ...(regle ? [{ t: 'poser', liste: 'periodes', valeur: { id: regle.id, mise: regle.mise } }] : []),
      ],
    );
  };
  return (
    <Feuille
      titre="Ton plan de chaque mois"
      fermer={fermer}
      pied={
        <Bouton type="submit" form="cote">
          Enregistrer
        </Bouton>
      }
    >
      {regle && (
        <p className="phrase">
          Pour ta période <b>{regle.nom}</b>. Les autres mois gardent leur montant.
        </p>
      )}
      <form id="cote" onSubmit={garder}>
        <Nombre
          nom="À mettre de côté, sur ton livret"
          value={livret}
          min="0"
          autoFocus
          onChange={(e) => setLivret(e.target.value)}
          aide={
            o?.manque > 0 && !o.marchePassee
              ? `${eur(Math.ceil(o.parMois))} par mois suffisent pour avoir ${o.moisCoussin} mensualités d’avance quand ton crédit passera à ${eur(o.mensualiteApres)}.`
              : 'Disponible à tout moment.'
          }
        />
        <Nombre
          nom="À investir"
          value={investi}
          min="0"
          onChange={(e) => setInvesti(e.target.value)}
          aide={
            o?.manque > 0 && !o.marchePassee
              ? 'Laisse 0 tant que la réserve du crédit n’est pas pleine.'
              : 'De l’argent dont tu n’as pas besoin avant des années.'
          }
        />
        {courants.length > 1 && (
          <Champ nom="Compte des dépenses de tous les jours" value={quotidien} onChange={(e) => setQuotidien(e.target.value)}>
            {courants.map((c) => (
              <option key={c.id} value={c.id}>
                {c.nom}
              </option>
            ))}
            <option value="aucun">Tout depuis le même compte</option>
          </Champ>
        )}
      </form>
      <p className="aide">
        Pour un mois de paie complet. Un mois incomplet compte au prorata. Marge ne fait aucun virement : c’est toi qui les fais,
        dans l’app de ta banque.
      </p>
    </Feuille>
  );
}
/** Le jour de la paie, dans l'ordre : ce qui rentre, puis où envoyer chaque euro. Une étape se coche seule quand le virement passe sur tes comptes. */
function Paie({ mois, regler, preparer }) {
  const { etat, ops, date } = useMagasin();
  const p = planDuMois(etat, ops, date, mois);
  const futur = mois > moisDe(date);
  const nom = (c) => (c ? (/bnp/i.test(c.nom) ? 'BNP' : c.nom.split(' ')[0]) : 'ton compte');
  const livret = etat.comptes.find((c) => c.type === 'epargne')?.nom || 'ton livret';
  if (!p.revenu) {
    const suite = Array.from({ length: 6 }, (_, i) => ajouterMois(mois, i + 1)).find((m) => revenuTotal(etat, m) > 0);
    return (
      <section>
        <Titre>Ta paie</Titre>
        <p className="rien">
          Aucune paie prévue en {nomMois(mois)}.{suite ? ` La prochaine arrive en ${nomMois(suite)}.` : ''}
        </p>
        {suite && mois >= moisDe(date) && (
          <Bouton genre="doux" onClick={() => preparer(suite)}>
            Voir le plan de {nomMois(suite)}
          </Bouton>
        )}
      </section>
    );
  }
  const E = [];
  if (p.mise > 0 || !futur) {
    if (p.livret > 0 || !p.mise)
      E.push({
        id: 'livret',
        titre: p.mise ? `Vire ${eur(p.livret)} sur ${livret}` : 'Rien de prévu à mettre de côté',
        texte: p.mise ? 'Mis de côté, en premier' : 'Touche pour choisir un montant',
        fait: p.mise > 0 && p.mis >= p.livret - 0.5,
        onClick: regler,
      });
    if (p.investir > 0)
      E.push({
        id: 'investir',
        titre: `Vire ${eur(p.investir)} pour investir`,
        texte: 'Vers ton compte-titres',
        fait: p.mis >= p.mise - 0.5,
        onClick: regler,
      });
  }
  const q = p.quotidien;
  if (p.compteQuotidien && q > 0)
    E.push({
      id: 'quotidien',
      titre: `Vire ${eur(q)} sur ${nom(p.compteQuotidien)}`,
      texte: 'Tes dépenses de tous les jours',
      fait: p.vire >= q - 0.5,
      partiel: p.vire > 0 && p.vire < q - 0.5 ? `${eur(p.vire)} déjà virés` : '',
    });
  const reste = p.credit + p.fixes;
  if (reste > 0)
    E.push({
      id: 'reste',
      titre: `Laisse ${eur(reste)} sur ${nom(p.principal)}`,
      texte: [p.credit > 0 && `crédit ${eur(p.credit)}`, p.fixes > 0 && `dépenses fixes ${eur(p.fixes)}`]
        .filter(Boolean)
        .join(', '),
      fait: null,
    });
  return (
    <section>
      <Titre>Le jour de ta paie</Titre>
      <p className="phrase">
        <b>{eur(p.recu >= p.revenu * 0.5 ? p.recu : p.revenu)}</b> {p.recu >= p.revenu * 0.5 ? 'reçus' : 'attendus'} en{' '}
        {nomMois(mois)}
        {p.paies.length > 1 ? `, de ${p.paies.length} revenus` : ''}.
      </p>
      <ol className="plan">
        {E.map((x) => {
          const c = (
            <>
              <span className="plan-rond" aria-hidden>
                {x.fait ? <Check size={16} strokeWidth={2.6} /> : null}
              </span>
              <span className="ligne-texte">
                <span className="plan-titre">{x.titre}</span>
                <span className="ligne-sous">
                  {x.partiel || x.texte}
                  {x.fait ? ', fait' : ''}
                </span>
              </span>
              {x.onClick && <span className="lien">Changer</span>}
            </>
          );
          return (
            <li key={x.id} className={x.fait ? 'fait' : ''}>
              {x.onClick ? (
                <button type="button" onClick={x.onClick}>
                  {c}
                </button>
              ) : (
                <div>{c}</div>
              )}
            </li>
          );
        })}
      </ol>
      <p className={p.marge < -0.5 ? 'erreur' : 'aide'}>
        {p.marge < -0.5
          ? `Il manque ${eur(-p.marge)} : baisse un budget ou ce que tu mets de côté.`
          : p.marge >= 1
            ? `Il reste ${eur(p.marge)} de marge, à garder pour les imprévus.`
            : 'Chaque euro a sa place.'}
      </p>
    </section>
  );
}

/** Des projets, chacun avec son montant et sa date. Seulement une étiquette sur l'argent mis de côté : rien ne bouge à la banque. */
function Cagnotte({ c, fermer }) {
  const { date } = useMagasin();
  const x = c ? etatCagnotte(c, date) : null;
  const [ajout, setAjout] = useState('');
  const [erreur, setErreur] = useState('');
  const garder = (e) => {
    e.preventDefault();
    const v = valeurs(e.target);
    if (!v.nom || !(v.cible > 0)) return setErreur('Indique un nom et un montant à atteindre.');
    fermer();
    return agir(
      [
        {
          t: 'poser',
          liste: 'cagnottes',
          valeur: {
            id: c?.id || identifiant(),
            nom: v.nom,
            cible: v.cible,
            echeance: v.echeance || null,
            montant: Math.max(0, (v.montant || 0) + (Number(ajout) || 0)),
          },
        },
      ],
      Number(ajout) ? `${eur(Number(ajout))} ajoutés à ${v.nom}` : 'Cagnotte enregistrée',
    );
  };
  return (
    <Feuille
      titre={c ? c.nom : 'Nouvelle cagnotte'}
      fermer={fermer}
      pied={
        <>
          {c && (
            <Bouton
              genre="texte danger"
              onClick={() => {
                fermer();
                agir([{ t: 'retirer', liste: 'cagnottes', id: c.id }], 'Cagnotte supprimée', [
                  { t: 'poser', liste: 'cagnottes', valeur: c },
                ]);
              }}
            >
              Supprimer
            </Bouton>
          )}
          <Bouton type="submit" form="cagnotte">
            Enregistrer
          </Bouton>
        </>
      }
    >
      {x && (
        <p className="phrase">
          <b>{eur(x.mis)}</b> sur {eur(x.cible)}
          {x.parMois ? `. Il faut ${eur(x.parMois)} par mois pour y arriver à temps` : ''}.
        </p>
      )}
      <form id="cagnotte" onSubmit={garder}>
        {c && (
          <Nombre
            nom="Ajouter ou reprendre"
            value={ajout}
            onChange={(e) => setAjout(e.target.value)}
            autoFocus
            aide="Un montant négatif pour reprendre."
          />
        )}
        <Champ
          nom="Nom"
          name="nom"
          defaultValue={c?.nom}
          maxLength={40}
          placeholder="Voyage, permis, cadeaux…"
          autoFocus={!c}
          erreur={erreur}
        />
        <div className="deux">
          <Nombre nom="À atteindre" name="cible" min="1" defaultValue={c?.cible ?? ''} />
          <Nombre nom="Déjà mis" name="montant" min="0" defaultValue={c?.montant ?? 0} />
        </div>
        <Champ
          nom="Pour quand"
          name="echeance"
          type="month"
          defaultValue={c?.echeance || ''}
          aide="Facultatif. Sert à calculer combien mettre chaque mois."
        />
      </form>
    </Feuille>
  );
}
function Cagnottes({ ouvrir, fermer }) {
  const { etat, ops, date } = useMagasin();
  const o = objectifMarche(etat, ops, date);
  const L = etat.cagnottes.map((c) => etatCagnotte(c, date));
  const dispo = argentDisponible(etat, ops) || 0;
  const pris = somme(L, (c) => c.mis);
  const reserve = o && !o.marchePassee ? Math.max(0, Math.min(o.cible, dispo - pris)) : 0;
  const UNE = ({ nom, mis, cible, texte, onClick }) => {
    const c = (
      <>
        <span className="budget-haut">
          <span>{nom}</span>
          <span className="budget-chiffres">
            <b>{eur(mis)}</b> sur {eur(cible)}
          </span>
        </span>
        <Jauge part={mis / cible} nom={`${Math.round((mis / cible) * 100)} %`} />
        {texte && <span className="budget-bas">{texte}</span>}
      </>
    );
    return onClick ? (
      <button type="button" className="budget" onClick={onClick}>
        {c}
      </button>
    ) : (
      <div className="budget">{c}</div>
    );
  };
  return (
    <Feuille
      titre="Cagnottes"
      fermer={fermer}
      pied={
        <Bouton genre="doux" onClick={() => ouvrir({})}>
          <Plus size={17} aria-hidden />
          Nouvelle cagnotte
        </Bouton>
      }
    >
      <p>
        Pour ce qui ne tombe pas tous les mois : un voyage, des cadeaux, le permis. L’argent reste sur ton livret, Marge note
        seulement à quoi il sert.
      </p>
      <div className="budgets">
        {o && !o.marchePassee && (
          <UNE
            nom="Réserve du crédit"
            mis={reserve}
            cible={o.cible}
            texte={`${o.moisCoussin} mensualités d’avance avant ${nomMois(moisDe(o.marche.date), true)}. Calculée toute seule.`}
          />
        )}
        {L.map((c) => (
          <UNE
            key={c.id}
            nom={c.nom}
            mis={c.mis}
            cible={c.cible}
            texte={
              c.atteinte
                ? 'Objectif atteint'
                : c.parMois
                  ? `${eur(c.parMois)} par mois jusqu’en ${nomMois(c.echeance, true)}`
                  : ''
            }
            onClick={() => ouvrir({ c: etat.cagnottes.find((x) => x.id === c.id) })}
          />
        ))}
      </div>
      {pris > dispo + 0.5 && (
        <p className="erreur">
          Tes cagnottes comptent {eur(pris)}, mais tu n’as que {eur(dispo)} disponibles.
        </p>
      )}
    </Feuille>
  );
}

const AIDE = [
  [
    'Un budget est une limite, pas un solde',
    'C’est ce que tu t’autorises du 1er au dernier jour du mois, tous comptes confondus. Il repart à zéro chaque mois : ce que tu n’as pas dépensé reste sur ton compte.',
  ],
  [
    'Ce qui n’y est pas',
    'Le crédit, ce que tu mets de côté et les virements entre tes comptes. Une dépense sans budget est montrée à part, dans « Hors budget ».',
  ],
  [
    'Abonnements à l’année',
    'Un abonnement de 90 € par an compte 7,50 € chaque mois, pour que le mois du paiement ne te surprenne pas.',
  ],
  ['Budget ou cagnotte ?', 'Un budget pour ce qui revient chaque mois. Une cagnotte pour un projet avec une date.'],
];
export function Budget({ suite = [] }) {
  const [fixe, setFixe] = useState(null);
  const [cagnotte, setCagnotte] = useState(null);
  const { etat, ops, date } = useMagasin();
  const courant = moisDe(date);
  const demande = /^\d{4}-\d\d$/.test(suite[0] || '') ? suite[0] : courant;
  const [mois, setMois] = useState(demande);
  const [ouvert, setOuvert] = useState(suite[0] && !etat.budgets[demande] ? 'proposition' : null);
  const b = budgetDuMois(etat, ops, mois);
  const futur = mois > courant;
  const ici = mois === courant;
  const part = ici ? Number(date.slice(8)) / joursDansMois(mois) : 1;
  const premier = ops.at(-1)?.date.slice(0, 7) || courant;
  const dernier = ajouterMois(courant, 12);
  const rythme = ici ? auRythme(etat, ops, date) : {};
  const vide = !aUnBudget(etat, mois);
  const propose = etat.conseils
    .filter((c) => c.budget && !c.fait && c.budget.mois >= courant)
    .sort((x, y) => (x.budget.mois < y.budget.mois ? -1 : 1));
  const reste = b.prevu - b.depense;
  const l = ici && ops.length ? libre(etat, ops, date) : null;
  const fixes = partsDuMois(etat, mois);
  const nbCagnottes = etat.cagnottes.length;
  const phrase = futur
    ? 'Ce que tu t’autorises, tous comptes confondus.'
    : `${eur(b.depense)} utilisés sur ${eur(b.prevu)}, du 1er au ${joursDansMois(mois)} ${nomMois(mois)}.${ici ? ' Le trait marque aujourd’hui.' : ''}`;
  return (
    <div className="page">
      <Tete titre="Budget" aide={AIDE}>
        <div className="mois-nav">
          <button
            type="button"
            className="rond"
            aria-label="Mois précédent"
            disabled={mois <= premier}
            onClick={() => setMois(ajouterMois(mois, -1))}
          >
            <ChevronLeft size={22} aria-hidden />
          </button>
          <span aria-live="polite">{titreMois(mois, mois.slice(0, 4) !== courant.slice(0, 4))}</span>
          <button
            type="button"
            className="rond"
            aria-label="Mois suivant"
            disabled={mois >= dernier}
            onClick={() => setMois(ajouterMois(mois, 1))}
          >
            <ChevronRight size={22} aria-hidden />
          </button>
        </div>
      </Tete>
      <Onglets
        ici="budget"
        liens={[
          ['budget', 'Budget'],
          ['previsions', 'Prévisions'],
        ]}
      />
      {propose.map((c) => (
        <DeClaude key={c.id} c={c} />
      ))}
      <div className="duo">
        <div className="pile">
          {!vide && (
            <Planche className="resume">
              <p className="resume-chiffre">
                {futur ? (
                  <>
                    <b>{eur(b.prevu)}</b> <span>pour {nomMois(mois)}</span>
                  </>
                ) : (
                  <>
                    <b className={reste < -0.5 ? 'erreur' : ''}>{eur(Math.abs(reste))}</b>{' '}
                    <span>{reste < -0.5 ? 'de trop' : ici ? 'de budget restant' : 'non dépensés'}</span>
                  </>
                )}
              </p>
              {!futur && (
                <Ruban
                  parts={b.lignes.map((x) => ({ id: x.id, montant: x.depense }))}
                  total={b.prevu}
                  repere={ici ? part : undefined}
                  nom={`${Math.round((b.depense / b.prevu) * 100)} % du budget utilisés`}
                />
              )}
              <p className="aide">{phrase}</p>
              {l && l.montant > Math.max(0, reste) + 5 && (
                <p className="aide">
                  L’accueil affiche {eur(l.montant)} : c’est tout l’argent disponible, avec ta marge en plus de ce budget.
                </p>
              )}
              {l && l.montant < reste - 5 && (
                <p className="attention">
                  Ton budget le permettrait, mais tes comptes ne peuvent couvrir que {eur(Math.max(0, l.montant))} d’ici le{' '}
                  {dateLisible(l.jusqua)}.
                </p>
              )}
            </Planche>
          )}
          <section>
            {vide ? (
              <Vide
                titre={`Pas de budget pour ${nomMois(mois)}`}
                action={
                  mois >= courant && (
                    <div className="actions">
                      <Bouton onClick={() => setOuvert('proposition')}>Me proposer un budget</Bouton>
                      <Bouton genre="doux" onClick={() => setOuvert('nouveau')}>
                        Choisir mes montants
                      </Bouton>
                    </div>
                  )
                }
              >
                {mois >= courant
                  ? 'Marge part de ce qui rentre, enlève le crédit et l’épargne, puis partage le reste selon tes habitudes.'
                  : 'Ce mois est passé. Son détail est dans Bilan.'}
              </Vide>
            ) : (
              <>
                <div className="budgets">
                  {b.lignes.map((x) => (
                    <button type="button" key={x.id} className="budget" onClick={() => setOuvert(x.id)}>
                      <span className="budget-haut">
                        <Pastille id={x.id} />
                        <span>{x.nom}</span>
                        <span className="budget-chiffres">
                          {futur ? (
                            <b>{eur(x.prevu)}</b>
                          ) : (
                            <>
                              <b>{eur(x.depense)}</b> sur {eur(x.prevu)}
                            </>
                          )}
                        </span>
                      </span>
                      {!futur && (
                        <Jauge
                          id={x.id}
                          part={x.depense / x.prevu}
                          trop={x.reste < -0.5}
                          nom={`${Math.round((x.depense / x.prevu) * 100)} % utilisés`}
                        />
                      )}
                      {(x.reste < -0.5 && !futur) ||
                      (rythme[x.id] > x.prevu + 10 && x.reste >= -0.5) ||
                      x.etale > 0 ||
                      x.releve ? (
                        <span className="budget-bas">
                          {[
                            !futur && x.reste < -0.5 && `${eur(-x.reste)} de trop`,
                            rythme[x.id] > x.prevu + 10 && x.reste >= -0.5 && `tu finirais à ${eur(rythme[x.id])} à ce rythme`,
                            x.releve && `porté de ${eur(x.releve)} à ${eur(x.prevu)}, le prix de tes dépenses fixes`,
                            x.etale > 0 &&
                              `dont ${eur(x.etale)} à garder pour ${x.etales.length > 2 ? `${x.etales.length} abonnements annuels` : x.etales.join(' et ')}`,
                          ]
                            .filter(Boolean)
                            .join(', ')}
                        </span>
                      ) : null}
                    </button>
                  ))}
                </div>
                {mois >= courant && (
                  <div className="actions">
                    <Bouton genre="doux" onClick={() => setOuvert('nouveau')}>
                      <Plus size={18} aria-hidden />
                      Ajouter
                    </Bouton>
                    <Bouton genre="texte" onClick={() => setOuvert('proposition')}>
                      Refaire une proposition
                    </Bouton>
                  </div>
                )}
              </>
            )}
            {b.hors.length > 0 && (
              <details className="hors">
                <summary>
                  <span>{vide ? 'Dépensé ce mois-là' : 'Hors budget'}</span>
                  <span className="montant">{eur(b.horsTotal)}</span>
                </summary>
                <p className="aide">
                  {vide
                    ? 'Tous comptes confondus.'
                    : `En plus des ${eur(b.depense)} ci-dessus, dans des catégories sans budget. Touche une ligne pour lui en donner un.`}
                </p>
                <div className="liste">
                  {b.hors.map((x) => (
                    <button type="button" key={x.id} className="ligne" onClick={() => setOuvert(x.id)}>
                      <Pastille id={x.id} />
                      <span className="ligne-texte">
                        <span className="ligne-titre">{x.nom}</span>
                      </span>
                      <span className="montant">{eur(x.depense)}</span>
                    </button>
                  ))}
                </div>
              </details>
            )}
          </section>
        </div>
        <div className="pile cote">
          {mois >= courant && <Paie mois={mois} regler={() => setOuvert('cote')} preparer={(m) => setMois(m)} />}
          <div className="renvois">
            <button type="button" className="renvoi" onClick={() => setFixe('liste')}>
              <span>
                <b>Dépenses fixes</b>
                <span>
                  {fixes.length
                    ? `${fixes.length}, soit ${eur(somme(fixes, (c) => c.part))} par mois`
                    : 'Loyer, assurance, abonnements'}
                </span>
              </span>
              <ChevronRight size={18} aria-hidden />
            </button>
            <button type="button" className="renvoi" onClick={() => setCagnotte('liste')}>
              <span>
                <b>Cagnottes</b>
                <span>
                  {nbCagnottes
                    ? `${nbCagnottes} ${nbCagnottes > 1 ? 'projets' : 'projet'}, plus la réserve du crédit`
                    : 'Crédit, voyage, cadeaux'}
                </span>
              </span>
              <ChevronRight size={18} aria-hidden />
            </button>
            {!vide && (
              <button type="button" className="renvoi" onClick={() => setOuvert('point')}>
                <span>
                  <b>{futur ? `À savoir avant ${nomMois(mois)}` : 'Comprendre ce mois'}</b>
                  <span>Ce qui dépasse, ce qui peut baisser</span>
                </span>
                <ChevronRight size={18} aria-hidden />
              </button>
            )}
          </div>
        </div>
      </div>
      {ouvert === 'proposition' ? (
        <Proposition mois={mois} fermer={() => setOuvert(null)} />
      ) : ouvert === 'cote' ? (
        <MettreDeCote mois={mois} fermer={() => setOuvert(null)} />
      ) : ouvert === 'point' ? (
        <Point mois={mois} fermer={() => setOuvert(null)} />
      ) : (
        ouvert &&
        (ouvert === 'nouveau' || estDepense(ouvert) || enveloppesDe(etat, mois)[ouvert]) && (
          <Enveloppe
            id={ouvert === 'nouveau' ? null : ouvert}
            mois={mois < courant ? courant : mois}
            fermer={() => setOuvert(null)}
          />
        )
      )}
      {fixe && <DepensesFixes ouvrir={(x) => setFixe({ x })} fermer={() => setFixe(null)} />}
      {fixe?.x && <DepenseFixe {...fixe.x} fermer={() => setFixe('liste')} />}
      {cagnotte && <Cagnottes ouvrir={(x) => setCagnotte({ x })} fermer={() => setCagnotte(null)} />}
      {cagnotte?.x && <Cagnotte {...cagnotte.x} fermer={() => setCagnotte('liste')} />}
    </div>
  );
}
