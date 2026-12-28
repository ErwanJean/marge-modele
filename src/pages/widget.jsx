// Réglages, Widget iPhone : le montant « À dépenser » sur l'écran d'accueil, par l'app gratuite Scriptable.
import { useState } from 'react';
import script from '../../iphone/widget.js?raw';
import { avertir, demander, useMagasin } from '../magasin.js';
import { Copier } from '../composants/copier.jsx';
import { Bouton, Titre } from '../composants/ui.jsx';
import { dateLisible } from '../moteur/outils.js';

export function Widget() {
  const { serveur } = useMagasin();
  const [cle, setCle] = useState(null);
  const [attente, setAttente] = useState(false);
  const w = serveur.widget;
  const creer = async () => {
    setAttente(true);
    const r = await demander('/widget/cle');
    setAttente(false);
    if (r) setCle(r.cleWidget);
  };
  const copier = async () => {
    try {
      await navigator.clipboard.writeText(script.replace('https://ton-adresse', location.origin));
      avertir('Script copié. Colle-le dans Scriptable.');
    } catch {
      avertir('Copie impossible ici.', { erreur: true });
    }
  };
  return (
    <>
      <p>
        « À dépenser » sur ton écran d’accueil, sans ouvrir Marge. Le widget passe par Scriptable, une app gratuite. Il lit ce
        seul montant et ne peut rien changer. Fais ces étapes depuis ton iPhone.
      </p>
      <section>
        <Titre>Installer le widget</Titre>
        <ol className="etapes">
          <li>
            <p>
              Installe{' '}
              <a href="https://apps.apple.com/fr/app/id1405459188" target="_blank" rel="noreferrer">
                Scriptable
              </a>{' '}
              depuis l’App Store.
            </p>
          </li>
          <li>
            <p>Copie le script. Dans Scriptable, touche +, colle-le et nomme-le Marge.</p>
            <Bouton genre="doux" onClick={copier}>
              Copier le script
            </Bouton>
          </li>
          <li>
            <p>Crée ta clé et copie-la. Dans Scriptable, lance le script et colle-la quand il la demande.</p>
            {cle ? (
              <>
                <Copier nom="Clé du widget" texte={cle} />
                <p className="attention">Cette clé ne s’affichera plus. Ne la colle nulle part ailleurs.</p>
              </>
            ) : (
              <Bouton genre="doux" attente={attente} onClick={creer}>
                {w ? 'Créer une nouvelle clé' : 'Créer une clé'}
              </Bouton>
            )}
            {w && !cle && <p className="aide">Une nouvelle clé coupe l’ancienne.</p>}
          </li>
          <li>
            <p>
              Appuie longtemps sur l’écran d’accueil, ajoute un widget Scriptable, touche-le et choisis Marge dans « Script ».
            </p>
          </li>
        </ol>
      </section>
      <section>
        <Titre>Sur l’écran verrouillé</Titre>
        <p>
          Le montant y reste caché : le widget dit seulement « Rien à signaler » ou « À regarder ». Pour l’afficher quand même,
          écris montant dans le champ « Parameter » du widget.
        </p>
      </section>
      <p className="aide">iOS décide quand il rafraîchit un widget : le montant peut avoir une heure de retard, parfois plus.</p>
      {w && (
        <section>
          <Titre>Le widget est autorisé</Titre>
          <p>
            Depuis le {dateLisible(w.depuis, true)},{' '}
            {w.dernier ? `dernière lecture le ${dateLisible(w.dernier, true)}` : 'pas encore utilisé'}.
          </p>
          <Bouton
            genre="texte danger"
            onClick={async () => {
              if (await demander('/widget/retirer', {}, 'Le widget n’a plus accès')) setCle(null);
            }}
          >
            Couper l’accès
          </Bouton>
        </section>
      )}
    </>
  );
}
