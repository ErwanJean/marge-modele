import { Check, ChevronRight, FileUp, Plus, Repeat2, Search, Trash2, X } from 'lucide-react';
import { useDeferredValue, useEffect, useMemo, useState } from 'react';
import { agir, useMagasin } from '../magasin.js';
import {
  Bouton,
  Champ,
  Choix,
  ChoixCategorie,
  Feuille,
  Interrupteur,
  Ligne,
  Montant,
  Origine,
  Nombre,
  Onglets,
  Pastille,
  Tete,
  Titre,
  Vide,
  useLarge,
  valeurs,
} from '../composants/ui.jsx';
import { Planche } from '../composants/planche.jsx';
import { Ruban } from '../composants/graphiques.jsx';
import { enCours } from '../moteur/calculs.js';
import { CATEGORIES, categorie, cleCommercant, estDepense, INTERMEDIAIRE } from '../moteur/categories.js';
import { creerRegle } from '../moteur/coffre.js';
import { retirerRegle } from '../moteur/regles.js';
import { abonnementDe, NOM_RYTHME } from '../moteur/veille.js';
import {
  ajouterMois,
  arrondi,
  dateLisible,
  ecartJours,
  eur,
  identifiant,
  majuscule,
  moisDe,
  normaliser,
  nomMois,
  somme,
  titreMois,
} from '../moteur/outils.js';
import { origines } from '../moteur/comptes.js';
import { quand } from './accueil.jsx';
import { DetailCommerce, ListeCommerces } from './commerces.jsx';
import { commerces, parCategorie, renommer } from '../moteur/commerces.js';
import { Importer } from './importer.jsx';
import { Trier } from './trier.jsx';

const rythmeDe = (etat, o) => {
  const c =
    o.montant < 0 &&
    etat.charges.find(
      (x) =>
        cleCommercant(x.nom) === cleCommercant(o.libelle) &&
        Math.abs(Number(x.montant) + o.montant) <= Math.max(1, x.montant * 0.25),
    );
  return c ? NOM_RYTHME[c.rythme || 'mois'] : '';
};
/** Les autres opérations du même nom : on coche celles à ranger pareil. Rien n'est coché d'avance. */
function Memes({ o, memes, ouvrir }) {
  const { etat, ops, date } = useMagasin();
  const [coches, setCoches] = useState([]);
  const [n, setN] = useState(6);
  const cle = cleCommercant(o.libelle);
  const cat = categorie(o.categorie);
  const cache = INTERMEDIAIRE.test(normaliser(o.libelle)) || /^(apple|google)$/i.test(o.libelle);
  const prix = cache ? Math.abs(o.montant) : null;
  const regle = etat.regles.find(
    (r) => r.cle === cle && (!r.sens || r.sens === (o.montant > 0 ? '+' : '-')) && (r.prix || null) === prix,
  );
  const actif = regle?.categorie === o.categorie;
  const libres = memes.filter((x) => !x.choix && x.categorie !== o.categorie).length;
  const choix = (id) => etat.operations.find((x) => x.id === id)?.choix ?? null;
  const ranger = () => {
    const L = coches;
    setCoches([]);
    agir(
      L.map((id) => ({ t: 'modifierOp', id, changement: { choix: o.categorie } })),
      `${L.length} ${L.length > 1 ? 'opérations rangées' : 'opération rangée'} dans ${cat.nom}`,
      L.map((id) => ({ t: 'modifierOp', id, changement: { choix: choix(id) } })),
    );
  };
  const basculer = (v) => {
    const r = creerRegle(cle, o.montant, o.categorie, prix);
    agir(
      v ? [{ t: 'poser', liste: 'regles', valeur: r }] : retirerRegle(ops, regle),
      v ? `${o.libelle} ira toujours dans ${cat.nom}` : 'Règle supprimée, rien ne bouge dans l’historique',
      v
        ? [{ t: 'retirer', liste: 'regles', id: r.id }, ...(regle ? [{ t: 'poser', liste: 'regles', valeur: regle }] : [])]
        : [{ t: 'poser', liste: 'regles', valeur: regle }],
    );
  };
  const bougent = memes.filter((x) => x.categorie !== o.categorie);
  return (
    <>
      {o.categorie !== 'a-classer' && (
        <Interrupteur
          nom={prix ? `Toujours ranger ${o.libelle} à ${eur(prix, 2)} dans ${cat.nom}` : `Toujours ranger ce nom dans ${cat.nom}`}
          aide={
            prix && !actif
              ? 'Seulement à ce prix : ce nom cache plusieurs vendeurs.'
              : actif
                ? 'La règle est active. Si tu l’arrêtes, ce qui est déjà rangé le reste.'
                : `Pour les prochaines${libres ? `, et pour ${libres > 1 ? `les ${libres} d’en dessous` : 'celle d’en dessous'} que tu n’as pas ${libres > 1 ? 'rangées' : 'rangée'} toi-même` : ''}.`
          }
          actif={actif}
          onChange={basculer}
        />
      )}
      {memes.length > 0 && (
        <section className="memes">
          <Titre
            action={
              bougent.length > 1 && (
                <button
                  type="button"
                  className="lien"
                  onClick={() => setCoches(coches.length === bougent.length ? [] : bougent.map((x) => x.id))}
                >
                  {coches.length === bougent.length ? 'Tout décocher' : 'Tout cocher'}
                </button>
              )
            }
          >
            {memes.length > 1 ? `Les ${memes.length} autres` : 'L’autre'}
          </Titre>
          <p className="aide">
            {bougent.length
              ? `Même nom, même sens. Coche celles à ranger aussi dans ${cat.nom}.`
              : `Toutes sont déjà dans ${cat.nom}.`}
          </p>
          <ul>
            {memes.slice(0, n).map((x) => (
              <li key={x.id}>
                {x.categorie === o.categorie ? (
                  <span className="coche-vide" />
                ) : (
                  <input
                    type="checkbox"
                    aria-label={`Ranger aussi celle du ${dateLisible(x.date, true)}, ${eur(x.montant, 2)}`}
                    checked={coches.includes(x.id)}
                    onChange={(e) => setCoches(e.target.checked ? [...coches, x.id] : coches.filter((y) => y !== x.id))}
                  />
                )}
                <button type="button" onClick={() => ouvrir(x.id)}>
                  <span>
                    <span>{majuscule(quand(x.date, date))}</span>
                    <span className="ligne-sous">
                      {categorie(x.categorie).nom}
                      {x.note ? `, ${x.note}` : ''}
                    </span>
                  </span>
                  <Montant v={x.montant} signe />
                </button>
              </li>
            ))}
          </ul>
          {memes.length > n && (
            <button type="button" className="lien" onClick={() => setN(n + 30)}>
              Voir {Math.min(30, memes.length - n)} de plus
            </button>
          )}
          {coches.length > 0 && (
            <Bouton onClick={ranger}>
              Ranger {coches.length > 1 ? `ces ${coches.length} opérations` : 'cette opération'} dans {cat.nom}
            </Bouton>
          )}
        </section>
      )}
    </>
  );
}
/** Donner un vrai nom à un paiement mal nommé, et à ceux qui lui ressemblent. */
function Renommer({ o, fermer }) {
  const { etat, ops } = useMagasin();
  const [prix, setPrix] = useState(true);
  const pareils = ops.filter((x) => x.base === o.base && Math.sign(x.montant) === Math.sign(o.montant));
  const memePrix = pareils.filter((x) => Math.abs(x.montant - o.montant) < 0.005);
  const choix = memePrix.length < pareils.length;
  const garder = (e) => {
    e.preventDefault();
    const nom = valeurs(e.target).nom?.trim();
    if (!nom) return;
    const f = renommer(o, nom.slice(0, 50), choix && prix);
    const avant = etat.commercants.find((c) => c.id === f.id);
    fermer();
    agir(
      [{ t: 'poser', liste: 'commercants', valeur: f }],
      `Renommé en ${nom}`,
      avant ? [{ t: 'poser', liste: 'commercants', valeur: avant }] : [{ t: 'retirer', liste: 'commercants', id: f.id }],
    );
  };
  return (
    <Feuille
      titre="Renommer"
      fermer={fermer}
      pied={
        <Bouton type="submit" form="renommer">
          Enregistrer
        </Bouton>
      }
    >
      <form id="renommer" onSubmit={garder}>
        <Champ nom="Nom" name="nom" defaultValue={o.libelle} maxLength={50} autoFocus autoComplete="off" />
        {choix && (
          <Choix
            nom="Lesquels"
            options={[
              ['prix', `Ceux à ${eur(Math.abs(o.montant), 2)} (${memePrix.length})`],
              ['tous', `Tous (${pareils.length})`],
            ]}
            valeur={prix ? 'prix' : 'tous'}
            onChange={(v) => setPrix(v === 'prix')}
          />
        )}
        <p className="aide">
          {choix
            ? 'Utile pour Apple ou Google : plusieurs abonnements arrivent sous le même nom, le prix les distingue.'
            : 'Les prochains du même commerçant prendront aussi ce nom.'}
        </p>
      </form>
    </Feuille>
  );
}
const POURQUOI = {
  toi: () => 'Rangée par toi.',
  claude: (o) =>
    o.sur
      ? 'Rangée par Claude. Change-la si besoin : il n’y touchera plus.'
      : 'Claude a une idée, sans certitude. À toi de confirmer.',
  regle: () => 'Rangée par ta règle sur ce nom.',
  banque: () => 'La banque dit elle-même ce que c’est.',
  marque: () => 'Marque reconnue.',
  mot: (o) =>
    o.sur
      ? `Reconnue avec « ${o.mot} ».`
      : `Le mot « ${o.mot} » fait penser à ${categorie(o.idee).nom}, mais il peut vouloir dire autre chose.`,
  registre: () => 'Trouvée dans le registre des entreprises.',
  intermediaire: (o) => `${majuscule(o.mot || 'Ce service')} cache le vrai vendeur. Tu le trouves dans ton historique chez eux.`,
  personne: () => 'Virement avec une personne.',
  etranger: () => 'Commerce inconnu, payé à l’étranger. Précise si tu t’en souviens.',
  inconnu: () => 'Marge ne reconnaît pas ce nom.',
};
/** Contester un paiement que l'on n'a pas fait : 13 mois dans l'Espace économique européen, 70 jours ailleurs. */
const contestable = (o, date) => o.montant < 0 && ecartJours(o.date, date) <= (o.etranger ? 70 : 395);
function Inconnue({ o, ouvrir }) {
  const { date } = useMagasin();
  return (
    <details className="plus">
      <summary>Tu ne sais plus ce que c’est ?</summary>
      <ol className="etapes">
        <li>
          <p>
            <button type="button" className="lien" onClick={() => ouvrir(o.id)}>
              Regarde les dépenses autour
            </button>{' '}
            : le lieu et la date aident souvent.
          </p>
        </li>
        <li>
          <p>Cherche {eur(Math.abs(o.montant), 2)} dans tes mails.</p>
        </li>
        <li>
          <p>Toujours rien ? Range-la dans « Non reconnues ». Elle compte dans tes dépenses, et Marge ne redemande plus.</p>
        </li>
        {contestable(o, date) && (
          <li>
            <p>
              Tu es sûr de ne pas l’avoir faite ? Bloque ta carte et{' '}
              <a href="https://www.service-public.gouv.fr/particuliers/vosdroits/F31324" target="_blank" rel="noreferrer">
                conteste auprès de ta banque
              </a>
              . Tu as {o.etranger ? '70 jours' : '13 mois'} après le débit.
            </p>
          </li>
        )}
      </ol>
    </details>
  );
}
function Detail({ o, fermer, ouvrir }) {
  const [renom, setRenom] = useState(false);
  const { etat, ops, date } = useMagasin();
  const cle = cleCommercant(o.libelle);
  const memes = cle
    ? ops.filter((x) => x.id !== o.id && cleCommercant(x.libelle) === cle && Math.sign(x.montant) === Math.sign(o.montant))
    : [];
  const duMois = [o, ...memes].filter((x) => moisDe(x.date) === moisDe(o.date));
  const compte = etat.comptes.find((c) => c.id === o.compte);
  const brut = etat.operations.find((x) => x.id === o.id);
  const abo = abonnementDe(etat, ops, o);
  const changer = (cat) =>
    agir(
      [{ t: 'modifierOp', id: o.id, changement: { choix: cat, choixPar: null, doute: false } }],
      `Rangé dans ${categorie(cat).nom}`,
      [
        {
          t: 'modifierOp',
          id: o.id,
          changement: { choix: brut?.choix ?? null, choixPar: brut?.choixPar ?? null, doute: !!brut?.doute },
        },
      ],
    );
  const retirer = () => {
    fermer();
    agir([{ t: 'retirerOp', id: o.id }], 'Opération supprimée', [{ t: 'ajouterOps', lignes: [brut] }]);
  };
  return (
    <div className="detail">
      <div className="detail-tete">
        <Pastille id={o.categorie} nom={o.libelle} domaine={o.domaine} taille={24} />
        <div>
          <p className="detail-nom">
            {o.libelle}{' '}
            {o.base && !/^(virement|retrait)/i.test(o.libelle) && (
              <button type="button" className="lien" onClick={() => setRenom(true)}>
                Renommer
              </button>
            )}
          </p>
          <p className="aide">
            {majuscule(quand(o.date, date))}
            {compte ? `, ${compte.nom}` : ''}
          </p>
        </div>
      </div>
      <p className="detail-montant">
        <Montant v={o.montant} signe />
      </p>
      {abo && (
        <p className="abo">
          <Repeat2 size={18} aria-hidden />
          <span>
            <b>
              {o.categorie === 'abonnements' ? 'Abonnement' : 'Paiement'} {NOM_RYTHME[abo.rythme]}
            </b>
            , {eur(abo.parAn)} par an.
            {abo.prochaine
              ? ` Prochain vers le ${dateLisible(abo.prochaine, abo.prochaine.slice(0, 4) !== date.slice(0, 4))}.`
              : ''}
          </span>
        </p>
      )}
      <Champ
        nom="Note"
        multiligne={3}
        defaultValue={o.note || ''}
        maxLength={300}
        placeholder="À quoi ça a servi ? Claude lit aussi tes notes."
        onBlur={(e) => {
          const n = e.target.value.trim();
          if (n !== (o.note || '')) agir([{ t: 'modifierOp', id: o.id, changement: { note: n } }], 'Note enregistrée');
        }}
      />
      <ChoixCategorie value={o.categorie} onChange={(e) => changer(e.target.value)} aide={POURQUOI[o.source]?.(o)} />
      {o.idee && (
        <Bouton genre="doux" onClick={() => changer(o.idee)}>
          <Check size={17} aria-hidden />
          Oui, c’est {categorie(o.idee).nom}
        </Bouton>
      )}
      {['a-classer', 'inconnue'].includes(o.categorie) && <Inconnue o={o} ouvrir={ouvrir} />}
      <Memes o={o} memes={memes} ouvrir={ouvrir} />
      <details className="plus">
        <summary>Plus de détails</summary>
        <dl className="compte">
          {duMois.length > 1 && (
            <div>
              <dt>En {nomMois(moisDe(o.date))}</dt>
              <dd>
                {eur(Math.abs(somme(duMois, (x) => x.montant)), 2)} en {duMois.length} fois
              </dd>
            </div>
          )}
          {o.adresse && (
            <div className="long">
              <dt>Adresse</dt>
              <dd>{o.adresse}</dd>
            </div>
          )}
          {o.brut && o.brut !== o.libelle && (
            <div className="long">
              <dt>Libellé de la banque</dt>
              <dd>{o.brut}</dd>
            </div>
          )}
        </dl>
        <Bouton genre="texte danger" onClick={retirer}>
          <Trash2 size={18} aria-hidden />
          Supprimer cette opération
        </Bouton>
      </details>
      {renom && <Renommer o={o} fermer={() => setRenom(false)} />}
    </div>
  );
}
/** Ce que montre la liste, en chiffres : il suit les filtres. Il laisse la place au détail dès qu'on touche une ligne. */
function Resume({ L, filtre, aClasser, voir }) {
  const { date } = useMagasin();
  const base = filtre ? L : L.filter((o) => moisDe(o.date) === moisDe(date));
  const S = base.filter((o) => estDepense(o.categorie) && !(o.categorie === 'a-classer' && o.montant > 0));
  const R = base.filter((o) => categorie(o.categorie).groupe === 'revenu');
  const G = {};
  for (const o of S) G[o.categorie] = (G[o.categorie] || 0) - o.montant;
  const C = Object.entries(G)
    .filter(([, m]) => m > 0.5)
    .sort((a, b) => b[1] - a[1]);
  const total = somme(C, ([, m]) => m);
  const gros = S.reduce((m, o) => (!m || o.montant < m.montant ? o : m), null);
  return (
    <div className="detail">
      <Planche>
        <h2>{filtre ? 'Cette sélection' : titreMois(moisDe(date))}</h2>
        <dl className="trois-chiffres">
          <div>
            <dt>Sorti</dt>
            <dd>{eur(total)}</dd>
          </div>
          <div>
            <dt>Rentré</dt>
            <dd>{eur(somme(R, (o) => o.montant))}</dd>
          </div>
        </dl>
      </Planche>
      {C.length > 0 && (
        <>
          <Ruban parts={C.map(([id, montant]) => ({ id, montant }))} total={total} nom="Répartition par catégorie" />
          <div className="liste">
            {C.slice(0, 6).map(([id, m]) => (
              <Ligne
                key={id}
                id={id}
                titre={categorie(id).nom}
                droite={<span className="montant">{eur(m)}</span>}
                sousDroite={`${Math.round((m / total) * 100)} %`}
                onClick={() => voir(id)}
              />
            ))}
          </div>
        </>
      )}
      {!filtre && G.credit > 0.5 && (
        <p className="aide">Dont {eur(G.credit)} de crédit, que l’accueil ne compte pas dans tes dépenses.</p>
      )}
      {gros && gros.montant <= -20 && (
        <p className="aide">
          La plus grosse : {gros.libelle}, {eur(-gros.montant, 2)}.
        </p>
      )}
      {aClasser > 1 && !filtre && (
        <a className="bouton doux" href="#/operations/trier">
          Ranger les {aClasser} à classer
        </a>
      )}
    </div>
  );
}
/** Une ligne par catégorie, la plus lourde en premier. En toucher une montre toutes ses opérations, pour les vérifier. */
function ParCategorie({ L, choisir }) {
  const G = useMemo(() => parCategorie(L), [L]);
  if (!G.length) return <p className="rien">Aucune opération ne correspond.</p>;
  return (
    <div className="liste commerces">
      {G.map((g) => (
        <Ligne
          key={g.id}
          id={g.id}
          titre={categorie(g.id).nom}
          sous={`${g.nb} ${g.nb > 1 ? 'opérations' : 'opération'}${categorie(g.id).quoi ? `. ${categorie(g.id).quoi}` : ''}`}
          droite={<Montant v={g.total} signe />}
          onClick={() => choisir(g.id)}
        />
      ))}
    </div>
  );
}
function Ajouter({ fermer }) {
  const { etat, date } = useMagasin();
  const [sens, setSens] = useState('-');
  const [erreur, setErreur] = useState('');
  const garder = (e) => {
    e.preventDefault();
    const v = valeurs(e.target);
    if (!v.montant || !v.libelle) return setErreur('Indique un nom et un montant.');
    fermer();
    return agir(
      [
        {
          t: 'ajouterOps',
          lignes: [
            {
              id: identifiant(),
              date: v.date,
              montant: arrondi((sens === '-' ? -1 : 1) * Math.abs(v.montant)),
              libelle: v.libelle,
              brut: '',
              compte: v.compte,
              source: 'main',
              choix: v.categorie,
            },
          ],
        },
      ],
      'Opération ajoutée',
    );
  };
  return (
    <Feuille
      titre="Ajouter une opération"
      fermer={fermer}
      pied={
        <Bouton type="submit" form="ajout" large>
          Ajouter
        </Bouton>
      }
    >
      <form id="ajout" onSubmit={garder}>
        <Choix
          nom="Sens"
          options={[
            ['-', 'Dépense'],
            ['+', 'Rentrée'],
          ]}
          valeur={sens}
          onChange={setSens}
        />
        <Nombre nom="Montant" name="montant" autoFocus erreur={erreur} min="0" />
        <Champ nom="Nom" name="libelle" maxLength={80} autoComplete="off" />
        <ChoixCategorie name="categorie" defaultValue="courses" />
        <div className="deux">
          <Champ nom="Date" type="date" name="date" defaultValue={date} max={date} required />
          <Champ nom="Compte" name="compte">
            {etat.comptes.map((c) => (
              <option key={c.id} value={c.id}>
                {c.nom}
              </option>
            ))}
          </Champ>
        </div>
      </form>
    </Feuille>
  );
}

const AIDE = [
  [
    'Tout ce qui entre et sort',
    'De toutes tes banques, au même endroit. La banque envoie, Marge ajoute : rien n’est jamais effacé.',
  ],
  ['La couleur ou le logo', 'Le logo du commerce quand il est connu, sinon l’icône de sa catégorie.'],
  [
    'Pourquoi cette catégorie ?',
    'Sous chaque catégorie, Marge dit comment il l’a trouvée. Quand il n’est pas sûr, il ne range pas : la dépense reste « À classer », avec une suggestion.',
  ],
  [
    'Courses, Restos ou Voyages ?',
    'Une question suffit : qu’as-tu acheté ? Si on te sert (resto, fast-food, café, cantine), c’est Restos. Si tu le prends en rayon (supermarché, 7-Eleven, boulangerie), c’est Courses. En voyage, rien ne change : Voyages garde l’hôtel, le vol et les visites. Le coût total d’un séjour est dans Bilan, « Par période ».',
  ],
  [
    'Vérifier une catégorie',
    'Choisis « Par catégorie », puis touche-en une : tu vois toutes ses dépenses, et tu corriges celles qui n’ont rien à y faire.',
  ],
  [
    'Par commerce',
    'Choisis « Par commerce » pour voir où tu vas le plus, ce que ça t’a coûté en tout, et ranger toutes ces dépenses d’un coup.',
  ],
  ['Une erreur de rangement ?', 'Touche l’opération et change sa catégorie. Tu peux demander à Marge de s’en souvenir.'],
];
/** Ce qui attend un avis : tout ce que Marge ne sait pas ranger avec certitude. */
const aVerifier = (o) => o.categorie === 'a-classer';
export function Operations({ suite }) {
  return suite[0] === 'trier' ? <Trier /> : <Liste suite={suite} />;
}
function Liste({ suite }) {
  const { etat, ops, date } = useMagasin();
  const large = useLarge();
  const [vue, setVue] = useState(['a-classer', 'claude'].includes(suite[0]) ? suite[0] : 'tout');
  const [q, setQ] = useState('');
  const recherche = useDeferredValue(q);
  const [compte, setCompte] = useState('');
  const [cat, setCat] = useState(suite[0] === 'categorie' ? suite[1] : suite[0] === 'periode' ? suite[2] || '' : '');
  const [periode, setPeriode] = useState(suite[0] === 'periode' ? suite[1] : '');
  const [mois, setMois] = useState(suite[0] === 'categorie' ? suite[2] || '' : '');
  const [choisi, setChoisi] = useState(['voir', 'autour'].includes(suite[0]) ? suite[1] : null);
  const [autour, setAutour] = useState(suite[0] === 'autour' ? suite[1] : null);
  const [par, setPar] = useState(suite[0] === 'commerces' ? 'nom' : suite[0] === 'categories' ? 'cat' : 'date');
  const [groupe, setGroupe] = useState(null);
  const [n, setN] = useState(60);
  const [feuille, setFeuille] = useState(suite[0] === 'importer' ? 'importer' : null);
  const [anciennes, setAnciennes] = useState(false);
  const unAn = ajouterMois(date, -12);
  const banques = useMemo(() => origines(etat), [etat]);
  const listeMois = useMemo(() => [...new Set(ops.map((o) => moisDe(o.date)))], [ops]);
  const presentes = useMemo(() => new Set(ops.map((o) => o.categorie)), [ops]);
  const nonClassees = ops.filter(aVerifier);
  const aClasser = nonClassees.filter((o) => o.date >= unAn).length;
  const vieilles = nonClassees.length - aClasser;
  const mot = recherche.trim().toLowerCase();
  const moment = etat.periodes.find((p) => p.id === periode) || null;
  const attente = etat.comptes
    .flatMap((c) => (c.attente || []).map((x, i) => ({ ...x, cle: `${c.id}-${i}`, compte: c.nom })))
    .sort((a, b) => ((a.date || '') < (b.date || '') ? 1 : -1));
  const muets = etat.comptes.filter((c) => !c.attente?.length && enCours(c, ops) !== 0);
  const totalAttente = somme(etat.comptes, (c) => enCours(c, ops));
  const L = useMemo(
    () =>
      ops.filter(
        (o) =>
          (vue === 'tout' ||
            (vue === 'sorties'
              ? o.montant < 0
              : vue === 'rentrees'
                ? o.montant > 0
                : vue === 'claude'
                  ? o.choixPar === 'claude'
                  : aVerifier(o) && (anciennes || o.date >= unAn))) &&
          (!compte || o.compte === compte) &&
          (!cat || o.categorie === cat) &&
          (!mois || moisDe(o.date) === mois) &&
          (!moment || (o.date >= moment.debut && (!moment.fin || o.date <= moment.fin))) &&
          (!mot ||
            `${o.libelle} ${o.brut || ''} ${o.note || ''} ${categorie(o.categorie).nom} ${Math.abs(o.montant).toFixed(2).replace('.', ',')}`
              .toLowerCase()
              .includes(mot)),
      ),
    [ops, vue, compte, cat, mois, mot, moment, anciennes, unAn],
  );
  const o = ops.find((x) => x.id === choisi) || null;
  const g = useMemo(() => (groupe ? commerces(L).find((x) => x.cle === groupe) : null) || null, [L, groupe]);
  const place = autour ? L.findIndex((x) => x.id === autour) : -1;
  const debut = place > 25 ? place - 25 : 0;
  const fin = place >= 0 ? Math.max(n, place + 40) : n;
  const visible = place >= 0;
  useEffect(() => {
    if (autour && visible && par === 'date')
      document.querySelector('[data-repere]')?.scrollIntoView({
        block: 'center',
        behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth',
      });
  }, [autour, visible, par]);
  useEffect(() => {
    document.querySelector('.volet-detail')?.scrollTo(0, 0);
  }, [choisi, groupe]);
  // Depuis le détail, une autre opération s'ouvre et la liste se place sur sa ligne. Les filtres qui la cacheraient tombent.
  const allerA = (id) => {
    if (!L.some((x) => x.id === id)) {
      setVue('tout');
      setQ('');
      setCompte('');
      setCat('');
      setMois('');
      setPeriode('');
    }
    setPar('date');
    setGroupe(null);
    setAutour(id);
    setChoisi(id);
  };
  const jours = [];
  for (const x of L.slice(debut, fin)) {
    if (jours.at(-1)?.date !== x.date) jours.push({ date: x.date, ops: [] });
    jours.at(-1).ops.push(x);
  }
  const filtre = vue !== 'tout' || compte || cat || mois || mot || moment;
  const neutre = (x) => categorie(x.categorie).groupe === 'neutre';
  const total = somme(
    L.filter((x) => !neutre(x)),
    (x) => x.montant,
  );
  return (
    <div className="deux-volets">
      <div className="volet">
        <Tete titre="Opérations" aide={AIDE}>
          <div className="actions">
            <Bouton genre="doux" onClick={() => setFeuille('importer')}>
              <FileUp size={18} aria-hidden />
              <span className="mot">Importer</span>
            </Bouton>
            {etat.comptes.length > 0 && (
              <button
                type="button"
                className="rond plein"
                aria-label="Ajouter une opération"
                onClick={() => setFeuille('ajouter')}
              >
                <Plus size={22} aria-hidden />
              </button>
            )}
          </div>
        </Tete>
        <Onglets
          ici="operations"
          liens={[
            ['operations', 'Opérations'],
            ['bilan', 'Bilan'],
          ]}
        />
        {!ops.length ? (
          <Vide
            titre="Aucune opération pour l’instant"
            action={
              <div className="actions">
                <Bouton onClick={() => setFeuille('importer')}>Importer un relevé</Bouton>
                <a className="bouton doux" href="#/reglages/banques">
                  Relier une banque
                </a>
              </div>
            }
          >
            Importe un relevé de ta banque en CSV, ou relie-la pour que tout arrive seul.
          </Vide>
        ) : (
          <>
            <div className="recherche">
              <Search size={20} aria-hidden />
              <input
                type="search"
                value={q}
                onChange={(e) => setQ(e.target.value)}
                placeholder="Un commerçant, un montant…"
                aria-label="Rechercher"
              />
            </div>
            <Choix
              nom="Filtrer"
              options={[
                ['tout', 'Tout'],
                ['sorties', 'Dépenses'],
                ['rentrees', 'Rentrées'],
                ...(aClasser || vue === 'a-classer' ? [['a-classer', `À classer (${aClasser})`]] : []),
                ...(vue === 'claude' ? [['claude', 'Rangées par Claude']] : []),
              ]}
              valeur={vue}
              onChange={(v) => {
                setVue(v);
                setN(60);
              }}
            />
            <div className="filtres">
              <select
                aria-label="Affichage"
                value={par}
                onChange={(e) => {
                  setPar(e.target.value);
                  setChoisi(null);
                  setGroupe(null);
                }}
              >
                <option value="date">Par date</option>
                <option value="cat">Par catégorie</option>
                <option value="nom">Par commerce</option>
              </select>
              <select
                aria-label="Catégorie"
                value={cat}
                onChange={(e) => {
                  setCat(e.target.value);
                  setN(60);
                  if (par === 'cat') setPar('date');
                }}
              >
                <option value="">Toutes catégories</option>
                {CATEGORIES.filter((c) => c.id === cat || presentes.has(c.id)).map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.nom}
                  </option>
                ))}
              </select>
              <select aria-label="Mois" value={mois} onChange={(e) => setMois(e.target.value)}>
                <option value="">Tous les mois</option>
                {listeMois.map((m) => (
                  <option key={m} value={m}>
                    {titreMois(m, true)}
                  </option>
                ))}
              </select>
              {etat.comptes.length > 1 && (
                <select aria-label="Compte" value={compte} onChange={(e) => setCompte(e.target.value)}>
                  <option value="">Tous les comptes</option>
                  {etat.comptes.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.nom}
                    </option>
                  ))}
                </select>
              )}
              {moment && (
                <button type="button" className="puce" onClick={() => setPeriode('')}>
                  {moment.nom} <span aria-hidden>×</span>
                  <span className="cache">retirer ce filtre</span>
                </button>
              )}
            </div>
            {par === 'date' && !filtre && !debut && (attente.length > 0 || muets.length > 0) && (
              <details className="en-attente">
                <summary>
                  {attente.length > 1
                    ? `${attente.length} opérations en attente`
                    : attente.length
                      ? '1 opération en attente'
                      : 'Opérations en attente'}
                  , {eur(totalAttente, 2)}
                </summary>
                <p className="aide">
                  {attente.length > 0 && somme(attente, (x) => Math.max(0, x.montant)) > 0
                    ? `${eur(
                        somme(attente, (x) => Math.max(0, x.montant)),
                        2,
                      )} qui rentrent, ${eur(-somme(attente, (x) => Math.min(0, x.montant)), 2)} qui sortent. `
                    : ''}
                  Ta banque les connaît mais ne les a pas encore validées : leur nom et leur montant peuvent changer. Elles
                  comptent déjà dans ton solde du jour. Une fois validées, elles passent dans la liste avec leur vrai nom et
                  quittent celle-ci : rien n’est compté deux fois.
                  {muets.length > 0 && ` ${muets.map((c) => c.nom).join(', ')} n’envoie que le total.`}
                </p>
                <div className="liste">
                  {attente.map((x) => (
                    <Ligne
                      key={x.cle}
                      titre={x.libelle}
                      sous={[x.date && quand(x.date, date), x.compte].filter(Boolean).join(', ')}
                      droite={<Montant v={x.montant} signe />}
                    />
                  ))}
                </div>
              </details>
            )}
            {vue === 'a-classer' && aClasser > 1 && (
              <a className="conseil info" href="#/operations/trier">
                <span>
                  <b>Tout ranger d’un trait</b>
                  <span>Un commerce à la fois, un geste par réponse. Marge retient pour la suite.</span>
                </span>
                <span className="conseil-action">
                  Commencer
                  <ChevronRight size={18} aria-hidden />
                </span>
              </a>
            )}
            {filtre && L.length > 0 && (
              <p className="aide total-filtre">
                {L.length} {L.length > 1 ? 'opérations' : 'opération'}, total {eur(total, 2)}
              </p>
            )}
            {debut > 0 && (
              <Bouton
                genre="doux"
                large
                onClick={() => {
                  setAutour(null);
                  setN(60);
                  window.scrollTo(0, 0);
                }}
              >
                Revenir aux plus récentes
              </Bouton>
            )}
            {par === 'cat' && (
              <ParCategorie
                L={L}
                choisir={(c) => {
                  setCat(c);
                  setPar('date');
                  setN(60);
                  window.scrollTo(0, 0);
                }}
              />
            )}
            {par === 'nom' && (
              <ListeCommerces
                L={L}
                choisi={large ? groupe : undefined}
                choisir={(c) => {
                  setChoisi(null);
                  setGroupe(c);
                }}
              />
            )}
            {par === 'date' && jours.length > 0 && (
              <div className="jours">
                {jours.map((j) => (
                  <section key={j.date} className="jour">
                    <h2>{quand(j.date, date)}</h2>
                    <div className="liste">
                      {j.ops.map((x) => (
                        <Ligne
                          key={x.id}
                          id={x.categorie}
                          titre={x.libelle}
                          domaine={x.domaine}
                          repere={x.id === autour}
                          sous={[
                            rythmeDe(etat, x) && x.categorie === 'abonnements'
                              ? `Abonnement ${rythmeDe(etat, x)}`
                              : categorie(x.categorie).nom,
                            x.note,
                          ]
                            .filter(Boolean)
                            .join(', ')}
                          droite={<Montant v={x.montant} signe />}
                          sousDroite={!compte && banques.has(x.compte) && <Origine nom={banques.get(x.compte)} />}
                          actif={large ? o?.id === x.id : undefined}
                          onClick={() => setChoisi(x.id)}
                        />
                      ))}
                    </div>
                  </section>
                ))}
              </div>
            )}
            {par === 'date' && L.length > fin && (
              <Bouton genre="doux" large onClick={() => setN(fin + 100)}>
                Afficher plus
              </Bouton>
            )}
            {par === 'date' && !L.length && (
              <p className="rien">
                {vue === 'a-classer' ? 'Tout est rangé sur les 12 derniers mois.' : 'Aucune opération ne correspond.'}
              </p>
            )}
            {vue === 'a-classer' && vieilles > 0 && !anciennes && (
              <p className="aide">
                {vieilles} plus{' '}
                {vieilles > 1
                  ? 'anciennes n’ont pas été classées. Elles ne changent'
                  : 'ancienne n’a pas été classée. Elle ne change'}{' '}
                ni ton budget ni tes prévisions.{' '}
                <button type="button" className="lien" onClick={() => setAnciennes(true)}>
                  Les voir aussi
                </button>
              </p>
            )}
          </>
        )}
      </div>
      {large && o && (
        <aside className="volet-detail" aria-label="Détail">
          <button type="button" className="rond fermer" aria-label="Fermer le détail" onClick={() => setChoisi(null)}>
            <X size={20} aria-hidden />
          </button>
          <Detail key={o.id} o={o} fermer={() => setChoisi(null)} ouvrir={allerA} />
        </aside>
      )}
      {!large && o && choisi && (
        <Feuille titre="Détail" fermer={() => setChoisi(null)}>
          <Detail key={o.id} o={o} fermer={() => setChoisi(null)} ouvrir={allerA} />
        </Feuille>
      )}
      {large && !o && !g && L.length > 0 && (
        <aside className="volet-detail" aria-label="Résumé de la liste">
          <Resume
            L={L}
            filtre={!!filtre}
            aClasser={aClasser}
            voir={(c) => {
              setCat(c);
              setN(60);
            }}
          />
        </aside>
      )}
      {large && !o && g && (
        <aside className="volet-detail" aria-label="Commerce">
          <button type="button" className="rond fermer" aria-label="Fermer le détail" onClick={() => setGroupe(null)}>
            <X size={20} aria-hidden />
          </button>
          <DetailCommerce key={g.cle} g={g} ouvrir={allerA} />
        </aside>
      )}
      {!large && !o && g && (
        <Feuille titre="Commerce" fermer={() => setGroupe(null)}>
          <DetailCommerce key={g.cle} g={g} ouvrir={allerA} />
        </Feuille>
      )}
      {feuille === 'importer' && <Importer fermer={() => setFeuille(null)} />}
      {feuille === 'ajouter' && <Ajouter fermer={() => setFeuille(null)} />}
    </div>
  );
}
