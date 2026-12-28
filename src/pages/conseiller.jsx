import { ArrowUp, Check, Trash2 } from 'lucide-react';
import { useEffect, useState } from 'react';
import { agir, APERCU, avertir, recharger, useMagasin } from '../magasin.js';
import { ChosesARegler } from './regler.jsx';
import { Bouton, Onglets, Tete, Titre, useLarge } from '../composants/ui.jsx';
import { Planche } from '../composants/planche.jsx';
import { demande, ECRITURES, GESTES, lienClaude, pistes } from '../moteur/conseiller.js';
import { aujourdhui, dateLisible, identifiant } from '../moteur/outils.js';

const LIEU = 'palier-claude';
export const choisirLieu = (v) => {
  try {
    localStorage.setItem(LIEU, v);
  } catch {
    /* réglage facultatif */
  }
};
export const lieu = () => {
  try {
    return localStorage.getItem(LIEU) === 'app';
  } catch {
    return false;
  }
};
/** Ouvre Claude avec la question déjà écrite. Elle est notée dans le fil : la réponse viendra se ranger dessous. Elle est aussi copiée, au cas où Claude s'ouvrirait vide. */
export async function poserAClaude(question, { brut = false } = {}) {
  if (APERCU) return avertir('Dans l’aperçu, Claude n’est pas relié.', { erreur: true });
  try {
    await navigator.clipboard.writeText(brut ? question : demande(question));
  } catch {
    /* la question est aussi dans le lien */
  }
  const a = Object.assign(document.createElement('a'), { href: lienClaude(question, lieu(), brut), rel: 'noreferrer' });
  if (!lieu()) a.target = '_blank';
  a.click();
  if (!brut)
    agir([
      {
        t: 'poser',
        liste: 'conseils',
        valeur: {
          id: identifiant(),
          date: aujourdhui(),
          quand: Date.now(),
          question: question.trim().slice(0, 600),
          titre: question.trim().slice(0, 80),
          texte: '',
        },
      },
    ]);
  return avertir('Question copiée. Si Claude s’ouvre vide, colle-la.');
}

/** Chaque visite de Claude, en clair : ce qu'il a lu et ce qu'il a changé. */
export function Visites({ journal }) {
  const heure = (t) => new Date(t).toLocaleString('fr-FR', { day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' });
  if (!journal?.length)
    return (
      <p className="rien">
        Aucune visite enregistrée pour l’instant. Claude vient seulement quand tu lui parles, ou quand une tâche programmée se
        lance.
      </p>
    );
  return (
    <ul className="visites">
      {journal.map((v) => {
        const E = Object.keys(v.outils);
        const change = E.filter((x) => ECRITURES.has(x));
        const lu = E.filter((x) => !ECRITURES.has(x));
        return (
          <li key={v.debut}>
            <b>{heure(v.debut)}</b>
            <span>
              Il{' '}
              {[...change, ...lu]
                .map((x) => GESTES[x] || 'a utilisé un outil')
                .filter((x, i, T) => T.indexOf(x) === i)
                .join(', ')}
              .
            </span>
          </li>
        );
      })}
    </ul>
  );
}

const AIDE = [
  [
    'Ta question part dans Claude',
    'Marge ouvre Claude avec ta question. Claude lit tes comptes, ton budget et tes documents, puis te répond. Sa réponse revient ici, sous ta question.',
  ],
  [
    'Discuter',
    'Ton abonnement Claude marche dans les pages de Claude, pas dans une autre app. La discussion s’ouvre donc dans une page privée de Claude, qui lit Marge et y garde les réponses.',
  ],
  [
    'Chaque jour',
    'Une tâche programmée dans Claude peut ranger les nouvelles dépenses et te laisser un mot. Tu la règles dans Réglages, Claude.',
  ],
];
const ATTENTE = 24 * 3600e3;
/** L'adresse de la page de discussion : celle des réglages, sinon celle fournie à la mise en ligne. */
export const pageClaude = (etat) => etat.preferences.pageClaude || import.meta.env.VITE_PAGE_CLAUDE || '';
/** Ouvre la discussion dans une fenêtre étroite, collée à droite de l'écran : Marge reste visible à côté. */
const aCote = (url) => {
  const l = 480;
  window.open(
    url,
    'palier-claude',
    `popup,noreferrer,width=${l},height=${screen.availHeight},left=${(screen.availLeft || 0) + screen.availWidth - l},top=${screen.availTop || 0}`,
  );
};
export function Conseiller() {
  const large = useLarge('(min-width: 1080px)');
  const { etat, ops, date, serveur } = useMagasin();
  const [q, setQ] = useState('');
  const [tout, setTout] = useState(false);
  const ordinateur = !/iPhone|iPad|Android/.test(navigator.userAgent);
  const P = pistes(etat, ops, date).slice(0, 4);
  const N = etat.conseils.filter((c) => !c.budget || c.fait).sort((a, b) => (a.id < b.id ? 1 : -1));
  const L = tout ? N : N.slice(0, 4);
  useEffect(() => {
    recharger().catch(() => {});
  }, []); // Claude a pu écrire depuis la dernière visite
  const envoyer = (e) => {
    e?.preventDefault();
    if (q.trim()) {
      poserAClaude(q);
      setQ('');
    }
  };
  const retirer = (n) =>
    agir([{ t: 'retirer', liste: 'conseils', id: n.id }], 'Supprimé', [{ t: 'poser', liste: 'conseils', valeur: n }]);
  const page = pageClaude(etat);
  return (
    <div className="page conseiller">
      <Tete titre="Conseiller" aide={AIDE}>
        {page && (
          <a
            className="bouton plein"
            href={page}
            target="_blank"
            rel="noreferrer"
            onClick={(e) => {
              if (ordinateur && innerWidth > 1000) {
                e.preventDefault();
                aCote(page);
              }
            }}
          >
            Discuter avec Claude
          </a>
        )}
      </Tete>
      <Onglets
        ici="conseiller"
        liens={[
          ['conseiller', 'Conseiller'],
          ['regler', 'À régler'],
        ]}
      />
      <div className="duo">
        <div className="pile">
          <Planche>
            <h2 className="cache">Poser une question</h2>
            <form className="demande" onSubmit={envoyer}>
              <label className="cache" htmlFor="question">
                Ta question
              </label>
              <textarea
                id="question"
                rows={2}
                value={q}
                onChange={(e) => setQ(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && !e.shiftKey && ordinateur) envoyer(e);
                }}
                placeholder="Est-ce que je tiens jusqu’à la fin du mois ?"
              />
              <button type="submit" className="rond plein" disabled={!q.trim()} aria-label="Demander à Claude">
                <ArrowUp size={21} aria-hidden />
              </button>
            </form>
            <div className="pistes">
              {P.map((p) => (
                <button type="button" key={p.titre} onClick={() => poserAClaude(p.question)}>
                  {p.titre}
                </button>
              ))}
            </div>
            {!serveur?.claude && !APERCU && (
              <a className="conseil info" href="#/reglages/claude">
                <span>
                  <b>Relie d’abord Marge à Claude</b>
                  <span>Trois étapes, une seule fois. Ton abonnement suffit.</span>
                </span>
                <span className="conseil-action">Relier</span>
              </a>
            )}
          </Planche>
          {L.length > 0 && (
            <section>
              <Titre>Le fil</Titre>
              <div className="fil">
                {L.map((n) => (
                  <article key={n.id}>
                    {n.question && <p className="fil-question">{n.question}</p>}
                    {n.texte ? (
                      <div className="fil-reponse">
                        <header>
                          <h3>{n.titre}</h3>
                          <span className="aide">{dateLisible(n.date, true)}</span>
                        </header>
                        <p className="texte-long">{n.texte}</p>
                        <div className="actions">
                          <Bouton
                            genre="texte"
                            aria-pressed={!!n.fait}
                            onClick={() => agir([{ t: 'poser', liste: 'conseils', valeur: { id: n.id, fait: !n.fait } }])}
                          >
                            <Check size={17} aria-hidden />
                            {n.fait ? 'Fait' : 'Marquer comme fait'}
                          </Bouton>
                          <Bouton genre="texte" aria-label={`Supprimer : ${n.titre}`} onClick={() => retirer(n)}>
                            <Trash2 size={17} aria-hidden />
                          </Bouton>
                        </div>
                      </div>
                    ) : (
                      <div className="fil-attente">
                        <span className="aide">
                          {Date.now() - (n.quand || 0) < ATTENTE
                            ? 'En attente de la réponse de Claude.'
                            : 'Claude n’a pas laissé de réponse ici.'}
                        </span>
                        <Bouton
                          genre="texte"
                          onClick={() => {
                            retirer(n);
                            poserAClaude(n.question);
                          }}
                        >
                          Reposer
                        </Bouton>
                        <Bouton genre="texte" aria-label="Supprimer cette question" onClick={() => retirer(n)}>
                          <Trash2 size={17} aria-hidden />
                        </Bouton>
                      </div>
                    )}
                  </article>
                ))}
              </div>
              {N.length > 4 && (
                <button type="button" className="lien" onClick={() => setTout(!tout)}>
                  {tout ? 'Voir moins' : `Voir les ${N.length - 4} plus anciennes`}
                </button>
              )}
            </section>
          )}
        </div>
        {large && (
          <div className="pile cote">
            <ChosesARegler />
          </div>
        )}
      </div>
    </div>
  );
}
