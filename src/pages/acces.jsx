import { startAuthentication } from '@simplewebauthn/browser';
import { Fingerprint } from 'lucide-react';
import { useState } from 'react';
import { Copier } from '../composants/copier.jsx';
import { appel, demarrer, expliquer, IPHONE, recharger, useMagasin } from '../magasin.js';
import { Logo } from '../app.jsx';
import { Bouton, Champ, valeurs } from '../composants/ui.jsx';

export const Panne = ({ texte }) => (
  <div className="plein-ecran">
    <Logo taille={64} />
    <h1>Marge ne répond pas</h1>
    <p>{texte}</p>
    <Bouton onClick={() => demarrer()}>Réessayer</Bouton>
  </div>
);
export function Acces({ installer }) {
  const m = useMagasin();
  const cles = m.cles && !IPHONE; // une clé d'accès ne s'ouvre pas dans l'app iPhone, qui a son propre Face ID
  const [erreur, setErreur] = useState('');
  const [attente, setAttente] = useState(false);
  const faire = async (f) => {
    setAttente(true);
    setErreur('');
    try {
      await f();
      await recharger();
    } catch (e) {
      setErreur(e.name === 'NotAllowedError' ? 'La vérification a été annulée.' : expliquer(e.message));
    }
    setAttente(false);
  };
  const envoyer = (e) => {
    e.preventDefault();
    const v = valeurs(e.target);
    if (installer && v.motDePasse !== v.encore) return setErreur('Les deux mots de passe sont différents.');
    return faire(() =>
      appel(
        installer ? '/installer' : '/connexion',
        installer ? { code: v.code, motDePasse: v.motDePasse } : { motDePasse: v.motDePasse },
      ),
    );
  };
  const visage = () =>
    faire(async () => {
      const { options, defi } = await appel('/cle/options', {});
      await appel('/cle/connexion', { defi, reponse: await startAuthentication({ optionsJSON: options }) });
    });
  return (
    <div className="plein-ecran acces">
      <div className="acces-corps">
        <Logo taille={64} />
        <h1>{installer ? 'Protège ton app' : 'Marge'}</h1>
        {installer && (
          <p>
            Tes données seront chiffrées et accessibles à toi seul. Choisis une phrase que tu retiendras : personne ne peut la
            retrouver à ta place.
          </p>
        )}
        {!installer && cles && (
          <Bouton large attente={attente} onClick={visage}>
            <Fingerprint size={20} aria-hidden />
            Face ID ou Windows Hello
          </Bouton>
        )}
        <form onSubmit={envoyer}>
          <input type="text" name="utilisateur" autoComplete="username" value="Palier" readOnly hidden />
          {installer && <Champ nom="Code d’installation" name="code" autoComplete="off" required autoFocus />}
          <Champ
            nom="Mot de passe"
            type="password"
            name="motDePasse"
            autoComplete={installer ? 'new-password' : 'current-password'}
            minLength={installer ? 12 : undefined}
            required
            aide={installer ? '12 caractères au moins.' : undefined}
          />
          {installer && <Champ nom="Encore une fois" type="password" name="encore" autoComplete="new-password" required />}
          {erreur && (
            <p className="erreur" role="alert">
              {erreur}
            </p>
          )}
          <Bouton type="submit" large genre={!installer && cles ? 'doux' : 'plein'} attente={attente}>
            {installer ? 'Créer mon espace' : 'Entrer'}
          </Bouton>
        </form>
      </div>
    </div>
  );
}
/** Une valeur au hasard, fabriquée dans ce navigateur et montrée une seule fois. */
const hasard = (n) => crypto.getRandomValues(new Uint8Array(n));
const enBase64 = (o) => btoa(String.fromCharCode(...o));
const enCode = (o) => [...o].map((x) => x.toString(16).padStart(2, '0')).join('');
/** Première visite d'un site tout neuf : il lui manque ses deux secrets. Personne d'autre ne peut les choisir à la place de la personne. */
export function Configurer() {
  const [v] = useState(() => ({ cle: enBase64(hasard(32)), code: enCode(hasard(8)) }));
  return (
    <div className="plein-ecran acces">
      <div className="acces-corps large">
        <Logo taille={64} />
        <h1>Encore deux réglages</h1>
        <p>
          Ce site est neuf. Il lui faut une clé pour chiffrer tes données, et un code pour que toi seul puisses l’ouvrir la
          première fois.
        </p>
        <ol className="etapes">
          <li>
            <p>
              Dans Netlify, ouvre ton projet, puis <b>Project configuration</b> et <b>Environment variables</b>. Ajoute ces deux
              variables, marquées comme secrètes :
            </p>
            <Copier nom="CLE_CHIFFREMENT" texte={v.cle} />
            <Copier nom="CODE_INSTALLATION" texte={v.code} />
          </li>
          <li>
            <p>
              Garde la clé dans ton gestionnaire de mots de passe. Sans elle, tes données ne s’ouvrent plus, et personne ne peut
              la retrouver.
            </p>
          </li>
          <li>
            <p>
              Dans <b>Deploys</b>, choisis <b>Trigger deploy</b>. Reviens ici après une minute, entre le code, et choisis ton mot
              de passe.
            </p>
          </li>
        </ol>
        <Bouton large onClick={() => demarrer()}>
          C’est fait, réessayer
        </Bouton>
        <p className="aide">
          Ces valeurs sont fabriquées dans ton navigateur. Elles changent à chaque visite : copie-les avant de quitter la page.
        </p>
      </div>
    </div>
  );
}
