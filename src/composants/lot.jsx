import { Check } from 'lucide-react';
import { useState } from 'react';
import { agir, useMagasin } from '../magasin.js';
import { lireLot } from '../moteur/lot.js';
import { Bouton, Feuille } from './ui.jsx';

export const estLot = (texte) => {
  try {
    return JSON.parse(texte)?.application === 'palier-lot';
  } catch {
    return false;
  }
};
/** Montre ce que contient un fichier d'installation avant de l'appliquer. */
export function Lot({ texte, fermer }) {
  const { etat } = useMagasin();
  const [attente, setAttente] = useState(false);
  let r;
  try {
    r = lireLot(texte, etat);
  } catch {
    return (
      <Feuille titre="Fichier non reconnu" fermer={fermer}>
        <p>Ce fichier n’a pas le format attendu. Rien n’a été changé.</p>
      </Feuille>
    );
  }
  const poser = async () => {
    setAttente(true);
    for (let i = 0; i < r.commandes.length; i += 400)
      if (!(await agir(r.commandes.slice(i, i + 400), i + 400 >= r.commandes.length ? 'Tout est installé' : undefined))) break;
    fermer();
  };
  return (
    <Feuille
      titre="Installer ce fichier"
      fermer={fermer}
      pied={
        <>
          <Bouton genre="doux" onClick={fermer}>
            Annuler
          </Bouton>
          <Bouton attente={attente} onClick={poser}>
            Installer
          </Bouton>
        </>
      }
    >
      <p>Marge va ajouter ou compléter :</p>
      <ul className="constats">
        {r.resume.map((x) => (
          <li key={x}>
            <Check size={18} aria-hidden />
            {x}
          </li>
        ))}
      </ul>
      {r.absents.length > 0 && (
        <p className="erreur">
          Je n’ai pas trouvé le compte {r.absents.map((x) => x.slice(1)).join(', ')} : ses opérations seront laissées de côté.
        </p>
      )}
      <p className="aide">Rien n’est effacé. Tu pourras revenir à la copie de ce matin dans Réglages, Mes données.</p>
    </Feuille>
  );
}
