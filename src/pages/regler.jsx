import { Check, ChevronRight, Plus } from 'lucide-react';
import { useState } from 'react';
import { agir, useMagasin } from '../magasin.js';
import { Bouton, Champ, Choix, Feuille, Onglets, Tete, Titre, valeurs } from '../composants/ui.jsx';
import { rappels } from '../moteur/horizon.js';
import { delai, GENRES, ouvertes } from '../moteur/taches.js';
import { ajouterMois, dateLisible, identifiant } from '../moteur/outils.js';
import { poserAClaude } from './conseiller.jsx';

const STATUTS = [
  ['ouvert', 'À traiter'],
  ['attente', 'En attente'],
  ['regle', 'Réglé'],
];
/** Une chose qui revient tous les trois mois se recoche : elle reste dans la liste, avec sa prochaine date. */
export const PAS = { '': 'Une fois', trimestre: 'Tous les 3 mois', an: 'Chaque année' };
const suivante = (t, date) => {
  let d = t.echeance || date;
  do d = ajouterMois(d, t.repeter === 'an' ? 12 : 3);
  while (d <= date);
  return d;
};
const cocher = (t, date) =>
  t.repeter
    ? agir(
        [{ t: 'poser', liste: 'taches', valeur: { id: t.id, echeance: suivante(t, date), statut: 'ouvert' } }],
        `Fait. Prochain rappel le ${dateLisible(suivante(t, date), true)}`,
        [{ t: 'poser', liste: 'taches', valeur: { id: t.id, echeance: t.echeance, statut: t.statut } }],
      )
    : agir(
        [{ t: 'poser', liste: 'taches', valeur: { id: t.id, statut: t.statut === 'regle' ? 'ouvert' : 'regle' } }],
        t.statut === 'regle' ? 'Remis dans la liste' : 'Réglé',
        [{ t: 'poser', liste: 'taches', valeur: { id: t.id, statut: t.statut } }],
      );

/** Une chose à régler : on la coche à gauche, on l'ouvre à droite. */
export function Tache({ t, ouvrir }) {
  const { date } = useMagasin();
  const retard = t.echeance && t.echeance < date && t.statut !== 'regle';
  return (
    <div className={`tache${t.statut === 'regle' ? ' faite' : ''}`}>
      <button
        type="button"
        className="coche"
        aria-label={t.statut === 'regle' ? `Rouvrir : ${t.titre}` : `Marquer comme réglé : ${t.titre}`}
        aria-pressed={t.statut === 'regle'}
        onClick={() => cocher(t, date)}
      >
        {t.statut === 'regle' && <Check size={15} strokeWidth={3} aria-hidden />}
      </button>
      <button type="button" className="tache-corps" onClick={ouvrir}>
        <span className="ligne-texte">
          <span className="tache-titre">{t.titre}</span>
          <span className={`ligne-sous${retard ? ' erreur' : ''}`}>
            {t.statut === 'attente' ? 'En attente d’une réponse' : delai(t, date)}
            {t.repeter ? `, ${PAS[t.repeter].toLowerCase()}` : ''}
          </span>
        </span>
        <ChevronRight size={18} aria-hidden />
      </button>
    </div>
  );
}
export function FicheTache({ t, fermer }) {
  const { date } = useMagasin();
  const [genre, setGenre] = useState(t?.genre || 'faire');
  const [statut, setStatut] = useState(t?.statut || 'ouvert');
  const [repeter, setRepeter] = useState(t?.repeter || '');
  const [erreur, setErreur] = useState('');
  const garder = (e) => {
    e.preventDefault();
    const v = valeurs(e.target);
    if (!v.titre) return setErreur('Indique ce qu’il faut régler.');
    fermer();
    return agir(
      [
        {
          t: 'poser',
          liste: 'taches',
          valeur: {
            id: t?.id || identifiant(),
            titre: v.titre,
            detail: v.detail,
            echeance: v.echeance || null,
            genre,
            statut,
            repeter: repeter || null,
            cree: t?.cree || date,
          },
        },
      ],
      'Enregistré',
    );
  };
  return (
    <Feuille
      titre={t ? 'À régler' : 'Nouvelle chose à régler'}
      fermer={fermer}
      pied={
        <>
          {t && (
            <Bouton
              genre="texte danger"
              onClick={() => {
                fermer();
                agir([{ t: 'retirer', liste: 'taches', id: t.id }], 'Supprimé', [{ t: 'poser', liste: 'taches', valeur: t }]);
              }}
            >
              Supprimer
            </Bouton>
          )}
          <Bouton type="submit" form="tache">
            Enregistrer
          </Bouton>
        </>
      }
    >
      <form id="tache" onSubmit={garder}>
        <Champ nom="Quoi" name="titre" defaultValue={t?.titre} maxLength={90} autoFocus={!t} erreur={erreur} />
        <Choix nom="Genre" options={Object.entries(GENRES)} valeur={genre} onChange={setGenre} />
        <Champ
          nom="Détail"
          name="detail"
          multiligne={4}
          maxLength={600}
          defaultValue={t?.detail || ''}
          placeholder="Ce que tu sais déjà, ce qu’il faut demander…"
        />
        <Champ nom="Avant le" type="date" name="echeance" defaultValue={t?.echeance || ''} />
        <Champ nom="Se répète" value={repeter} onChange={(e) => setRepeter(e.target.value)}>
          {Object.entries(PAS).map(([k, n]) => (
            <option key={k} value={k}>
              {n}
            </option>
          ))}
        </Champ>
        <Choix nom="Où ça en est" options={STATUTS} valeur={statut} onChange={setStatut} />
      </form>
      {t && (
        <div className="actions">
          <Bouton
            genre="doux"
            onClick={() =>
              poserAClaude(
                `J’ai ce point à régler : ${t.titre}. ${t.detail || ''} Aide-moi à avancer : quoi faire, à qui écrire, et avec quel message ?`,
              )
            }
          >
            Demander à Claude
          </Bouton>
        </div>
      )}
    </Feuille>
  );
}
const AIDE = [
  ['Ta liste de démarches', 'Un courrier à la banque, un prélèvement à vérifier, un choix à faire. Coche quand c’est réglé.'],
  [
    'Qui l’alimente ?',
    'Toi, et Claude quand il repère quelque chose. Les rappels de mise à jour apparaissent et disparaissent tout seuls.',
  ],
];
/** Les choses à régler. Seule sur téléphone, à côté du conseiller sur ordinateur. */
export function ChosesARegler() {
  const { etat, date } = useMagasin();
  const [ouvert, setOuvert] = useState(null);
  const L = ouvertes(etat);
  const R = rappels(etat, date);
  const F = (etat.taches || []).filter((t) => t.statut === 'regle');
  return (
    <>
      <section>
        <Titre
          action={
            <button type="button" className="lien" onClick={() => setOuvert({})}>
              <Plus size={17} aria-hidden />
              Ajouter
            </button>
          }
        >
          À régler
        </Titre>
        {R.map((r) => (
          <a key={r.id} className="conseil info" href={`#/${r.lien}`}>
            <span>
              <b>{r.titre}</b>
              <span>{r.texte}</span>
            </span>
            <span className="conseil-action">
              Mettre à jour
              <ChevronRight size={18} aria-hidden />
            </span>
          </a>
        ))}
        {L.length ? (
          <div className="taches">
            {L.map((t) => (
              <Tache key={t.id} t={t} ouvrir={() => setOuvert(t)} />
            ))}
          </div>
        ) : (
          <p className="rien">
            Rien pour l’instant. Un courrier à envoyer, un prélèvement à vérifier, un choix à faire : note-le ici, Claude peut en
            ajouter aussi.
          </p>
        )}
        {F.length > 0 && (
          <details>
            <summary>
              {F.length} {F.length > 1 ? 'choses réglées' : 'chose réglée'}
            </summary>
            <div className="taches">
              {F.map((t) => (
                <Tache key={t.id} t={t} ouvrir={() => setOuvert(t)} />
              ))}
            </div>
          </details>
        )}
      </section>
      {ouvert && <FicheTache t={ouvert.id ? ouvert : null} fermer={() => setOuvert(null)} />}
    </>
  );
}
export const Regler = () => (
  <div className="page">
    <Tete titre="À régler" aide={AIDE} />
    <Onglets
      ici="regler"
      liens={[
        ['conseiller', 'Conseiller'],
        ['regler', 'À régler'],
      ]}
    />
    <ChosesARegler />
  </div>
);
