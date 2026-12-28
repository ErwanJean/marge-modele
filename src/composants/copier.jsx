// Une valeur à recopier ailleurs, avec son bouton.
import { Check, Copy } from 'lucide-react';
import { useState } from 'react';
import { avertir } from '../magasin.js';

export function Copier({ texte, nom }) {
  const [fait, setFait] = useState(false);
  return (
    <div className="copier">
      <span className="aide">{nom}</span>
      <code>{texte}</code>
      <button
        type="button"
        className="rond"
        aria-label={`Copier : ${nom}`}
        onClick={async () => {
          try {
            await navigator.clipboard.writeText(texte);
            setFait(true);
            setTimeout(() => setFait(false), 2000);
          } catch {
            avertir('Copie impossible ici. Sélectionne le texte à la main.', { erreur: true });
          }
        }}
      >
        {fait ? <Check size={19} aria-hidden /> : <Copy size={19} aria-hidden />}
      </button>
    </div>
  );
}
