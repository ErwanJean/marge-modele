// Ranger vite : un commerce à la fois, un geste par réponse. Marge propose, la personne décide, et l'app retient.
import { ArrowRight, Check, X } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { agir, useMagasin } from '../magasin.js';
import { Bouton, Champ, Montant, Pastille } from '../composants/ui.jsx';
import { categorie } from '../moteur/categories.js';
import { arrondi, dateLisible, ecartJours, eur } from '../moteur/outils.js';
import { aRanger, rangement } from '../moteur/veille.js';

const SORTIES = [
  'courses',
  'restos',
  'sorties',
  'shopping',
  'transport',
  'voiture',
  'voyages',
  'sante',
  'logement',
  'abonnements',
  'cadeaux',
  'envoye',
];
const SORTIES_PLUS = ['telecom', 'assurance', 'impots', 'etudes', 'banque', 'retrait', 'investissement', 'epargne', 'virement'];
const RENTREES = ['salaire', 'aides', 'proches', 'autres-revenus', 'interets', 'virement'];

/** Ce qui s'est passé juste avant et juste après : souvent assez pour se souvenir. */
function Autour({ o }) {
  const { ops, date } = useMagasin();
  const L = useMemo(() => {
    const i = ops.findIndex((x) => x.id === o.id);
    return ops
      .slice(Math.max(0, i - 8), i + 9)
      .filter((x) => x.id !== o.id && x.categorie !== 'virement' && Math.abs(ecartJours(x.date, o.date)) <= 2)
      .sort((a, b) => Math.abs(ecartJours(a.date, o.date)) - Math.abs(ecartJours(b.date, o.date)))
      .slice(0, 4)
      .sort((a, b) => (a.date < b.date ? -1 : 1));
  }, [ops, o]);
  if (!L.length) return null;
  return (
    <div className="autour">
      <h3>Autour de ce jour-là</h3>
      <ul>
        {L.map((x) => (
          <li key={x.id}>
            <span>{x.libelle}</span>
            <span className="aide">{dateLisible(x.date, x.date.slice(0, 4) !== date.slice(0, 4))}</span>
            <Montant v={x.montant} signe />
          </li>
        ))}
      </ul>
    </div>
  );
}

export function Trier() {
  const { etat, ops, date } = useMagasin();
  const [passees, setPassees] = useState([]);
  const [plus, setPlus] = useState(false);
  const [note, setNote] = useState('');
  const titre = useRef(null);
  const Q = useMemo(() => aRanger(etat, ops, date), [etat, ops, date]);
  const [depart] = useState(() => Q.length);
  const rang = (q) => passees.lastIndexOf(q.id);
  const L = [...Q].sort((a, b) => rang(a) - rang(b)); // du plus récent au plus ancien
  const q = L[0];
  const faits = Math.max(0, depart - Q.length);
  const o = q?.op;
  const compte = o && etat.comptes.find((c) => c.id === o.compte);
  const periode =
    o &&
    etat.periodes.filter((p) => p.debut <= o.date && (!p.fin || p.fin >= o.date)).sort((a, b) => (a.debut < b.debut ? 1 : -1))[0];
  // À chaque nouveau commerce, la note repart de la sienne et le bouton touché juste avant perd son cadre bleu.
  const premier = useRef(true);
  useEffect(() => {
    setNote(o?.note || '');
    if (!premier.current) titre.current?.focus({ preventScroll: true });
    premier.current = false;
  }, [q?.id]);
  const tuiles = !o
    ? []
    : o.montant > 0
      ? RENTREES
      : [...(q.idee && !SORTIES.includes(q.idee) ? [q.idee] : []), ...SORTIES, ...(plus ? SORTIES_PLUS : [])];
  const ranger = (cat) => {
    const r = rangement(q, ops, cat, cat !== 'inconnue' && (!o.etranger || q.ids.length > 1), note);
    setPlus(false);
    agir(r.commandes, cat === 'inconnue' ? 'Rangé dans Non reconnues' : `${o.libelle} : ${categorie(cat).nom}`, r.inverse);
  };
  const tard = () => {
    setPlus(false);
    setPassees([...passees, q.id]);
  };
  const geste = useRef(null);
  geste.current = (e) => {
    if (e.metaKey || e.ctrlKey || e.altKey || /INPUT|SELECT|TEXTAREA/.test(e.target.tagName) || !q) return;
    if (e.key === 'ArrowRight') tard();
    else if (e.key === '0') ranger('inconnue');
    else if (e.key === 'Enter' && q.idee && !e.target.closest?.('button, a')) ranger(q.idee);
    else {
      const n = Number(e.key);
      if (n >= 1 && n <= 9 && tuiles[n - 1]) ranger(tuiles[n - 1]);
    }
  };
  useEffect(() => {
    const f = (e) => geste.current(e);
    addEventListener('keydown', f);
    return () => removeEventListener('keydown', f);
  }, []);
  const barre = (
    <header className="trier-tete">
      <a className="rond" href="#/operations" aria-label="Quitter le rangement">
        <X size={22} aria-hidden />
      </a>
      <span
        className="avance"
        role="progressbar"
        aria-label="Rangement"
        aria-valuemin={0}
        aria-valuemax={depart}
        aria-valuenow={faits}
      >
        <i style={{ transform: `scaleX(${depart ? faits / depart : 1})` }} />
      </span>
      <span className="aide">{Q.length ? `Encore ${Q.length} ${Q.length > 1 ? 'noms' : 'nom'}` : 'Terminé'}</span>
    </header>
  );
  if (!q)
    return (
      <div className="page trier">
        {barre}
        <section className="trier-fin">
          <span className="fini">
            <Check size={34} strokeWidth={2.4} aria-hidden />
          </span>
          <h1>Tout est rangé</h1>
          <p>
            {faits > 0
              ? `${faits} ${faits > 1 ? 'commerces reconnus' : 'commerce reconnu'}. Marge s’en souviendra.`
              : 'Il n’y a rien à ranger sur les 12 derniers mois.'}
          </p>
          <a className="bouton plein" href="#/bilan">
            Voir où part mon argent
          </a>
        </section>
      </div>
    );
  const usuelle = arrondi(q.poids);
  return (
    <div className="page trier">
      {barre}
      <div className="trier-corps">
        <section className="trier-carte" key={q.id}>
          <Pastille id={q.idee || 'a-classer'} nom={o.libelle} taille={28} />
          <h1 ref={titre} tabIndex={-1} aria-live="polite">
            {o.libelle}
          </h1>
          <p className="trier-montant">
            {q.ids.length > 1 ? eur(usuelle, 2) : eur(Math.abs(o.montant), 2)}
            {q.ids.length > 1 && <span> en {q.ids.length} fois</span>}
          </p>
          <p className="aide">
            {[dateLisible(o.date, true), compte && (o.pass ? 'carte PASS' : compte.nom), o.pays].filter(Boolean).join(', ')}
          </p>
          <p>{q.pourquoi}</p>
          {o.origine && o.origine !== o.libelle && <p className="aide">La banque écrit : {o.origine}</p>}
          <Champ
            nom={q.ids.length > 1 ? `Note, pour les ${q.ids.length}` : 'Note'}
            value={note}
            maxLength={300}
            placeholder="Hôtel avec Léa, à deux"
            autoComplete="off"
            onChange={(e) => setNote(e.target.value)}
          />
          <Autour o={o} />
        </section>
        <section className="trier-choix">
          <h2>{o.montant > 0 ? 'D’où vient cet argent ?' : 'C’était pour quoi ?'}</h2>
          {o.etranger && o.montant < 0 && (
            <p className="aide">
              Choisis ce que tu as acheté, comme en France : un repas va dans Restos, même en voyage.
              {periode && ` « ${periode.nom} » additionne déjà tout ce que ce séjour t’a coûté, dans Bilan.`}
            </p>
          )}
          <div className="tuiles">
            {tuiles.map((c, i) => (
              <button type="button" key={c} className={`tuile${c === q.idee ? ' idee' : ''}`} onClick={() => ranger(c)}>
                <Pastille id={c} taille={22} />
                <span>
                  {categorie(c).nom}
                  {categorie(c).quoi && <small>{categorie(c).quoi}</small>}
                </span>
                {c === q.idee ? <span className="tuile-note">Idée</span> : i < 9 && <kbd aria-hidden>{i + 1}</kbd>}
              </button>
            ))}
          </div>
          <div className="actions">
            {o.montant < 0 && !plus && (
              <Bouton genre="texte" onClick={() => setPlus(true)}>
                Autres catégories
              </Bouton>
            )}
            <Bouton genre="texte" onClick={() => ranger('inconnue')}>
              Je ne sais pas
            </Bouton>
            <Bouton genre="texte" onClick={tard}>
              Plus tard
              <ArrowRight size={17} aria-hidden />
            </Bouton>
          </div>
        </section>
      </div>
    </div>
  );
}
