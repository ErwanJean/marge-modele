import { useEffect, useState } from 'react';
import { APERCU, appel } from '../magasin.js';
import { eur, pct } from '../moteur/outils.js';
import { CourbeCours } from './graphiques.jsx';
import { Choix } from './ui.jsx';

const DUREES = [
  ['1d', 'Jour'],
  ['1mo', 'Mois'],
  ['1y', 'Année'],
  ['5y', '5 ans'],
];
const garde = new Map(); // un cours lu reste en mémoire dix minutes
const prix = (x, d) =>
  d === 'EUR'
    ? eur(x, 2)
    : `${x.toLocaleString('fr-FR', { maximumFractionDigits: x < 10 ? 4 : 2 })}${{ USD: ' $', GBP: ' £' }[d] || ''}`;
/** Le cours d'un titre, sur la durée choisie. taux : pour un indice ou un taux, l'unité n'est pas une monnaie. */
export function Cours({ symbole, sansDevise }) {
  const [duree, setDuree] = useState('1mo');
  const [c, setC] = useState(null);
  const cle = `${symbole}|${duree}`;
  useEffect(() => {
    let vivant = true;
    const g = garde.get(cle);
    if (g && Date.now() - g.quand < 6e5) {
      setC(g.c);
      return undefined;
    }
    setC(null);
    (APERCU
      ? import('../apercu.js').then((m) => m.courbeExemple(symbole, duree))
      : appel('/marche/courbe', { symbole, duree }).then((r) => r.courbe)
    ).then(
      (x) => {
        garde.set(cle, { c: x, quand: Date.now() });
        if (vivant) setC(x);
      },
      () => vivant && setC('absent'),
    );
    return () => {
      vivant = false;
    };
  }, [cle]);
  const d = sansDevise ? '' : c?.devise;
  const quand = (t) =>
    new Date(t).toLocaleString(
      'fr-FR',
      duree === '1d'
        ? { hour: '2-digit', minute: '2-digit' }
        : { day: 'numeric', month: 'short', ...(duree === '1mo' ? {} : { year: 'numeric' }) },
    );
  return (
    <div className="cours">
      <Choix nom="Durée" options={DUREES} valeur={duree} onChange={setDuree} />
      {c === 'absent' ? (
        <p className="rien">Cours indisponible pour ce titre en ce moment.</p>
      ) : !c ? (
        <div className="cours-attente" aria-busy="true" />
      ) : (
        <>
          <p className="courbe-chiffre">
            <b>{prix(c.cours, d)}</b>
            <span className={c.variation >= 0 ? 'gain' : 'perte'}>
              {c.variation > 0 ? '+' : c.variation < 0 ? '−' : ''}
              {pct(Math.abs(c.variation))}{' '}
              {{ '1d': 'aujourd’hui', '1mo': 'en un mois', '1y': 'en un an', '5y': 'en cinq ans' }[duree]}
            </span>
          </p>
          <CourbeCours c={c} dire={(v) => prix(v, d)} quand={quand} />
          <p className="aide">
            Entre {prix(c.bas, d)} et {prix(c.haut, d)} sur la durée.
          </p>
        </>
      )}
    </div>
  );
}
