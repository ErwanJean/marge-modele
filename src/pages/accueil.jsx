import { ArrowDown, ArrowUp, Check, ChevronRight, RefreshCw, Settings } from 'lucide-react';
import { useEffect, useState } from 'react';
import { actualiser, avertir, expliquer, useMagasin } from '../magasin.js';
import { Courbe } from '../composants/graphiques.jsx';
import { Questions } from './questions.jsx';
import { delai, ouvertes } from '../moteur/taches.js';
import { periodesDe } from '../moteur/periodes.js';
import { Feuille, Ligne, Montant, Titre, useLarge, Compteur } from '../composants/ui.jsx';
import { CarteBanque } from '../composants/carte.jsx';
import { etatParBanque } from '../moteur/comptes.js';
import { aVenir, conseils, courbe, libre } from '../moteur/horizon.js';
import { annonce, auDela } from '../moteur/annonce.js';
import { questions } from '../moteur/veille.js';
import { dateLisible, ecartJours, eur, majuscule, moisDe, nomMois } from '../moteur/outils.js';

export const quand = (d, date) => {
  const n = ecartJours(d, date);
  return n === 0 ? 'aujourd’hui' : n === 1 ? 'hier' : n === -1 ? 'demain' : dateLisible(d, d.slice(0, 4) !== date.slice(0, 4));
};

function Explication({ l, fermer }) {
  const L =
    l.limite === 'solde'
      ? [
          ['Sur tes comptes aujourd’hui', l.solde],
          ['À recevoir ce mois-ci', l.entrees],
          ['Crédit à payer', -l.creditAVenir],
          ['Prélèvements attendus', -l.charges],
          ['À mettre de côté', -l.resteAMettre],
        ]
      : [
          ['Revenu du mois', l.revenu],
          ['Repris sur ton épargne', l.reprise],
          ['Crédit', -l.credit],
          ['Argent mis de côté', -l.mise],
          ['Déjà dépensé', -l.depense],
          ['Prélèvements attendus', -l.charges],
        ];
  if (l.limite === 'attente')
    L.splice(
      0,
      L.length,
      ['Sur tes comptes aujourd’hui', l.solde],
      ['Crédit à payer', -l.creditAVenir],
      ['Prélèvements attendus', -l.charges],
    );
  return (
    <Feuille titre="D’où vient ce montant" fermer={fermer}>
      <dl className="compte">
        {L.filter(([, v]) => v).map(([n, v]) => (
          <div key={n}>
            <dt>{n}</dt>
            <dd>{eur(v, 2)}</dd>
          </div>
        ))}
        <div className="total">
          <dt>Il te reste</dt>
          <dd>{eur(l.montant, 2)}</dd>
        </div>
      </dl>
      <p className="aide">
        {l.limite === 'attente'
          ? `C’est l’argent déjà présent, qui doit tenir jusqu’à ta prochaine paie, attendue le ${dateLisible(l.jusqua)}.`
          : l.limite === 'solde'
            ? 'Ton revenu du mois permettrait plus, mais c’est ce que tes comptes peuvent couvrir. Marge garde toujours le montant le plus prudent.'
            : 'Les virements entre tes propres comptes ne comptent pas.'}
      </p>
      {auDela(l) && (
        <p className="aide">
          Dans <a href="#/budget">Budget</a>, il te reste {eur(Math.max(0, l.resteBudget))}. La différence,{' '}
          {eur(l.montant - Math.max(0, l.resteBudget))}, est ta marge : de l’argent disponible que tu n’as prévu dans aucune
          catégorie. Garde-la pour les imprévus si tu peux.
        </p>
      )}
    </Feuille>
  );
}

/** Quand les banques ont été lues pour la dernière fois, avec de quoi relancer. */
export function Fraicheur() {
  const { etat, synchro, serveur } = useMagasin();
  const [, battre] = useState(0);
  useEffect(() => {
    const t = setInterval(() => battre((n) => n + 1), 60e3);
    return () => clearInterval(t);
  }, []);
  if (!etat.banques.length || !serveur?.banque) return null;
  const d = etat.banques
    .map((b) => b.derniere)
    .filter(Boolean)
    .sort()[0];
  const min = d ? Math.max(0, Math.round((Date.now() - Date.parse(d)) / 60e3)) : null;
  const texte = synchro
    ? 'Lecture des banques…'
    : min === null
      ? 'Jamais lu'
      : min < 2
        ? 'À jour'
        : min < 60
          ? `Il y a ${min} min`
          : min < 1440
            ? `Il y a ${Math.round(min / 60)} h`
            : `Il y a ${Math.round(min / 1440)} j`;
  const lire = async () => {
    const r = await actualiser(true);
    if (!r) return;
    const ko = r.resultats.find((x) => x.erreur);
    avertir(
      ko
        ? `${ko.nom} : ${expliquer(ko.erreur)}`
        : r.nouvelles
          ? `${r.nouvelles} ${r.nouvelles > 1 ? 'nouvelles opérations' : 'nouvelle opération'}`
          : 'Tout est à jour',
      { erreur: !!ko },
    );
  };
  return (
    <button type="button" className="fraicheur" onClick={lire} disabled={synchro} aria-label={`${texte}. Relire les banques`}>
      <RefreshCw size={15} className={synchro ? 'en-cours' : ''} aria-hidden />
      {texte}
    </button>
  );
}

/** Premiers pas : ce qui manque pour que l'app soit utile, dans l'ordre. */
function Debut({ etat, ops }) {
  const E = [
    ['Ton revenu', 'Le montant que tu reçois chaque mois.', 'previsions/revenu', etat.profil.revenu > 0],
    [
      'Ton crédit',
      'Pour connaître la prochaine mensualité et t’y préparer. À passer si tu n’en as pas.',
      'reglages/credit',
      !!etat.pret?.capital,
    ],
    ['Tes comptes', 'Relie ta banque, ou importe un relevé.', 'reglages/banques', ops.length > 0],
  ];
  const suivant = E.findIndex((e) => !e[3]);
  return (
    <ol className="debut">
      {E.map(([nom, texte, lien, fait], i) => (
        <li key={nom} className={fait ? 'fait' : ''}>
          <a href={`#/${lien}`}>
            <span className="debut-rond">{fait ? <Check size={20} aria-hidden /> : i + 1}</span>
            <span>
              <b>{nom}</b>
              <span>{texte}</span>
            </span>
            <span className="cache">{fait ? 'Fait' : 'À faire'}</span>
            {i === suivant ? <span className="bouton plein">Commencer</span> : <ChevronRight size={20} aria-hidden />}
          </a>
        </li>
      ))}
    </ol>
  );
}

/** Une carte par banque, avec tout ce qu'elle contient. Le détail est dans Comptes. */
function Banques() {
  const { etat, ops } = useMagasin();
  const G = etatParBanque(etat, ops);
  if (!G.length) return null;
  return (
    <section className="cartes nu" aria-label="Tes comptes">
      {G.map((g) => {
        return (
          <CarteBanque
            key={g.nom}
            nom={g.nom}
            lien="#/comptes"
            montant={g.inconnu && !g.total ? 'À indiquer' : eur(g.total, 2)}
            detail={g.lignes.length > 1 ? `${g.lignes.length} comptes` : g.lignes[0].nom}
          />
        );
      })}
    </section>
  );
}
export function Accueil() {
  const large = useLarge('(min-width: 821px)');
  const { etat, ops, date } = useMagasin();
  const [detail, setDetail] = useState(false);
  const T = ouvertes(etat).filter((t) => t.statut === 'ouvert');
  const [moment] = periodesDe(etat, date);
  const mois = moisDe(date);
  const l = libre(etat, ops, date);
  const c = courbe(ops, date);
  const venir = aVenir(etat, ops, date, 35).slice(0, 3);
  const C = conseils(etat, ops, date).filter((x) => !x.interne && x.id !== 'a-classer');
  const nq = questions(etat, ops, date).length;
  const conseil = C.find((x) => x.ton === 'alerte') || (nq ? null : C[0]);
  const avant = nomMois(c.avantMois);
  const mots = l && annonce(l, date);
  const moins = c.ecart !== null && c.ecart < 0;
  const urgente = T.find((t) => t.echeance && ecartJours(date, t.echeance) <= 14);
  return (
    <div className="page accueil">
      <header className="tete">
        <div>
          <h1 className="tete-nom">{majuscule(nomMois(mois))}</h1>
          {moment && (
            <a className="moment" href="#/bilan/periodes">
              {moment.nom}, jour {ecartJours(moment.debut, date) + 1}
            </a>
          )}
        </div>
        <div className="tete-fin">
          <Fraicheur />
          <a className="rond mobile" href="#/reglages" aria-label="Réglages">
            <Settings size={22} strokeWidth={1.75} aria-hidden />
          </a>
        </div>
      </header>
      <div className="duo">
        <div className="pile">
          <section className={ops.length ? 'scene planche' : 'o-mois'}>
            {l ? (
              <button type="button" className="heros" onClick={() => setDetail(true)}>
                <span className="heros-nom">{mots.titre}</span>
                <span className={`heros-montant${l.montant < 0 ? ' negatif' : ''}`}>
                  <Compteur v={l.montant} />
                </span>
                <span className="heros-suite">
                  {mots.suite && <span>{mots.suite}</span>}
                  <span className="heros-lien">
                    Voir le calcul
                    <ChevronRight size={16} aria-hidden />
                  </span>
                </span>
              </button>
            ) : (
              <div className="heros">
                <span className="heros-montant mots">Bienvenue</span>
                <p>
                  {ops.length
                    ? 'Indique ton revenu et tes soldes pour voir ce qu’il te reste à dépenser.'
                    : 'Trois étapes, et ton mois se dessine ici.'}
                </p>
              </div>
            )}
            {!ops.length && <Debut etat={etat} ops={ops} />}
            {ops.length > 0 && (
              <div className="scene-courbe">
                <div className="courbe-tete">
                  <h2>Dépensé en {nomMois(mois)}</h2>
                  <p className="courbe-chiffre">
                    <b>{eur(c.depense)}</b>
                    {c.ecart !== null && Math.abs(c.ecart) >= 1 && (
                      <span className={moins ? 'gain' : ''}>
                        {moins ? <ArrowDown size={16} aria-hidden /> : <ArrowUp size={16} aria-hidden />}
                        {eur(Math.abs(c.ecart))} {moins ? 'de moins' : 'de plus'} qu’en {avant} à la même date
                      </span>
                    )}
                  </p>
                </div>
                <Courbe
                  c={c}
                  nomJour={(j) => `${j === 1 ? '1er' : j} ${nomMois(mois)}`}
                  nomAvant={avant}
                  hauteur={large ? 250 : 190}
                />
                {c.avant.length > 0 && (
                  <p className="cles">
                    <span>
                      <i className="cle" />
                      {majuscule(nomMois(mois))}
                    </span>
                    <span>
                      <i className="cle avant" />
                      {majuscule(avant)}
                    </span>
                  </p>
                )}
              </div>
            )}
          </section>
          {ops.length > 0 && large && <Banques />}
        </div>
        {ops.length > 0 && (
          <div className="pile cote">
            {conseil && (
              <a className={`conseil ${conseil.ton}`} href={`#/${conseil.lien}`}>
                <span>
                  <b>{conseil.titre}</b>
                  <span>{conseil.texte}</span>
                </span>
                <span className="conseil-action">
                  {conseil.action}
                  <ChevronRight size={18} aria-hidden />
                </span>
              </a>
            )}
            {!large && <Banques />}
            <Questions />
            <section className="o-venir">
              <Titre action={<a href="#/previsions">Prévisions</a>}>À venir</Titre>
              {venir.length ? (
                <div className="liste">
                  {venir.map((x) => (
                    <Ligne
                      key={x.id}
                      id={x.categorie === 'autres' ? undefined : x.categorie}
                      titre={x.nom}
                      sous={majuscule(quand(x.date, date))}
                      droite={<Montant v={x.montant} centimes={false} signe />}
                    />
                  ))}
                </div>
              ) : (
                <p className="rien">Rien de prévu dans les 30 prochains jours.</p>
              )}
            </section>
            {T.length > 0 && (
              <a className="renvoi seul" href="#/regler">
                <span>
                  <b>{T.length > 1 ? `${T.length} choses à régler` : 'Une chose à régler'}</b>
                  {urgente && (
                    <span>
                      {urgente.titre}, {delai(urgente, date).toLowerCase()}
                    </span>
                  )}
                </span>
                <ChevronRight size={18} aria-hidden />
              </a>
            )}
          </div>
        )}
      </div>
      {detail && l && <Explication l={l} fermer={() => setDetail(false)} />}
    </div>
  );
}
