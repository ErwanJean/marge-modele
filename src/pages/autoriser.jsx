import { useState } from 'react';
import { useMagasin, demander } from '../magasin.js';
import { Logo } from '../app.jsx';
import { Bouton, Interrupteur } from '../composants/ui.jsx';

/** La page ouverte par Claude pour demander l'accès. Rien n'est accordé sans un appui sur « Autoriser ». */
export function Autoriser() {
  const { etat } = useMagasin();
  const [ecrire, setEcrire] = useState(!!etat.preferences.claudeEcrit);
  const [attente, setAttente] = useState(false);
  const demande = Object.fromEntries(new URLSearchParams(location.search));
  let local = false;
  try {
    local = new URL(demande.redirect_uri).protocol === 'http:';
  } catch {
    /* le serveur refusera */
  }
  const repondre = async (accepter) => {
    setAttente(true);
    const r = await demander('/claude/autoriser', { accepter, ecrire, demande });
    if (r?.url) location.assign(r.url);
    else setAttente(false);
  };
  return (
    <main className="plein-ecran autoriser">
      <Logo taille={64} />
      <h1>Laisser Claude lire Marge ?</h1>
      <p>
        Il verra tes soldes, tes opérations, ton budget et ton crédit pour répondre à tes questions. Il ne peut faire aucun
        virement.
      </p>
      {local && (
        <p className="attention">
          La demande vient d’un programme sur cet ordinateur. N’accepte que si tu viens de la lancer toi-même.
        </p>
      )}
      <div className="bloc">
        <Interrupteur
          nom="Claude peut ranger et budgéter"
          aide="Il pourra changer une catégorie, un budget ou noter un abonnement."
          actif={ecrire}
          onChange={setEcrire}
        />
      </div>
      <div className="actions">
        <Bouton attente={attente} onClick={() => repondre(true)}>
          Autoriser
        </Bouton>
        <Bouton genre="doux" disabled={attente} onClick={() => repondre(false)}>
          Refuser
        </Bouton>
      </div>
      <p className="aide">Tu peux couper cet accès à tout moment dans Réglages, Claude.</p>
    </main>
  );
}
