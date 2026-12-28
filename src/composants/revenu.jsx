import { useState } from 'react';
import { agir, avertir, useMagasin } from '../magasin.js';
import { Bouton, Champ, Choix, Feuille, Interrupteur, Nombre, valeurs } from './ui.jsx';
import { moisPayes, TYPES_REVENU } from '../moteur/calculs.js';
import { netStage } from '../moteur/documents.js';
import { dateLisible, eur, identifiant, jourDe } from '../moteur/outils.js';

/** « Du 11 janvier au 9 juillet 2027 » */
export const quandRevenu = (r) => {
  const d = r.debutContrat;
  const f = r.finContrat;
  return d && f
    ? `Du ${dateLisible(d, d.slice(0, 4) !== f.slice(0, 4))} au ${dateLisible(f, true)}`
    : d
      ? `Dès le ${dateLisible(d, true)}`
      : f
        ? `Jusqu’au ${dateLisible(f, true)}`
        : 'Tous les mois';
};
/** Un revenu, avec ses dates. Le principal vit dans le profil, les autres dans leur liste : même formulaire pour tous. */
export function FicheRevenu({ r, fermer }) {
  const { etat } = useMagasin();
  const principal = r ? r.id === 'principal' : !(etat.profil.revenu > 0);
  const x = r || {};
  const [type, setType] = useState(x.typeRevenu || (principal ? 'stage' : 'job'));
  const [brut, setBrut] = useState(!!x.revenuBrut);
  const [m, setM] = useState(x.revenuBrut || x.revenu || '');
  const [sur, setSur] = useState(principal || x.sur !== false);
  const [erreur, setErreur] = useState('');
  const net = netStage(Number(m) || 0);
  const enBrut = type === 'stage' && brut;
  const garder = (e) => {
    e.preventDefault();
    const v = valeurs(e.target);
    if (!(v.revenu > 0)) return setErreur('Indique un montant.');
    if (v.finContrat && v.debutContrat > v.finContrat)
      return avertir('Le dernier jour doit suivre le premier.', { erreur: true });
    const f = {
      typeRevenu: type,
      revenuBrut: enBrut ? v.revenu : null,
      revenu: enBrut ? net : v.revenu,
      jourRevenu: v.jourRevenu,
      debutContrat: v.debutContrat || null,
      finContrat: v.finContrat || null,
      jourCloture: v.jourCloture,
      ...moisPayes(v),
    };
    fermer();
    return agir(
      [
        principal
          ? { t: 'fusionner', cle: 'profil', valeur: { ...f, nomRevenu: v.nom } }
          : {
              t: 'poser',
              liste: 'revenus',
              valeur: { id: x.id || identifiant(), nom: v.nom || TYPES_REVENU[type], ...f, sur, actif: x.actif !== false },
            },
      ],
      'Revenu enregistré',
    );
  };
  const retirer = () => {
    fermer();
    if (principal)
      agir(
        [
          {
            t: 'fusionner',
            cle: 'profil',
            valeur: {
              revenu: null,
              revenuBrut: null,
              nomRevenu: '',
              debutContrat: null,
              finContrat: null,
              debutRevenu: '',
              finRevenu: '',
            },
          },
        ],
        'Revenu supprimé',
        [{ t: 'fusionner', cle: 'profil', valeur: etat.profil }],
      );
    else {
      const brutR = etat.revenus.find((y) => y.id === x.id);
      agir([{ t: 'retirer', liste: 'revenus', id: x.id }], 'Revenu supprimé', [{ t: 'poser', liste: 'revenus', valeur: brutR }]);
    }
  };
  return (
    <Feuille
      titre={r ? r.nom : principal ? 'Ton revenu' : 'Nouveau revenu'}
      fermer={fermer}
      pied={
        <>
          {r && (
            <Bouton genre="texte danger" onClick={retirer}>
              Supprimer
            </Bouton>
          )}
          <Bouton type="submit" form="rev">
            Enregistrer
          </Bouton>
        </>
      }
    >
      <form id="rev" onSubmit={garder}>
        <Champ
          nom="Nom"
          name="nom"
          defaultValue={principal ? etat.profil.nomRevenu || '' : x.nom || ''}
          maxLength={50}
          placeholder="Stage, job d’été, alternance…"
        />
        <Champ nom="Type" value={type} onChange={(e) => setType(e.target.value)}>
          {Object.entries(TYPES_REVENU).map(([k, n]) => (
            <option key={k} value={k}>
              {n}
            </option>
          ))}
        </Champ>
        {type === 'stage' && (
          <Choix
            nom="Ton montant est"
            options={[
              ['net', 'Net, sur ton compte'],
              ['brut', 'Brut, sur la convention'],
            ]}
            valeur={brut ? 'brut' : 'net'}
            onChange={(y) => setBrut(y === 'brut')}
          />
        )}
        <Nombre
          nom={enBrut ? 'Montant brut par mois' : 'Montant net par mois'}
          name="revenu"
          min="0"
          value={m}
          onChange={(e) => setM(e.target.value)}
          erreur={erreur}
          aide={
            enBrut && m > 0
              ? `Environ ${eur(net)} sur ton compte, pour un temps plein.`
              : 'Pour un mois complet. Les mois incomplets sont calculés au prorata.'
          }
        />
        <div className="deux">
          <Champ
            nom="Premier jour"
            name="debutContrat"
            type="date"
            defaultValue={x.debutContrat || (x.debutRevenu ? jourDe(x.debutRevenu, 1) : '')}
          />
          <Champ
            nom="Dernier jour"
            name="finContrat"
            type="date"
            defaultValue={x.finContrat || (x.finRevenu ? jourDe(x.finRevenu, 31) : '')}
            aide="Vide : sans fin."
          />
        </div>
        {!principal && (
          <Interrupteur
            nom="C’est signé"
            aide="Sinon, il compte dans les prévisions mais pas dans ce que tu peux dépenser."
            actif={sur}
            onChange={setSur}
          />
        )}
        <details>
          <summary>Jour de paie</summary>
          <div className="deux">
            <Champ
              nom="Versé le"
              name="jourRevenu"
              type="number"
              min="1"
              max="31"
              inputMode="numeric"
              defaultValue={x.jourRevenu ?? ''}
              aide="Vide : repéré dans tes relevés."
            />
            <Champ
              nom="Paie arrêtée le"
              name="jourCloture"
              type="number"
              min="1"
              max="31"
              inputMode="numeric"
              defaultValue={x.jourCloture ?? ''}
              aide="Vide : mois entier."
            />
          </div>
        </details>
      </form>
    </Feuille>
  );
}
