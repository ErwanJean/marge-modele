import { Activity, Bitcoin, Cpu, Droplet, Euro, Gem, Globe, Percent, Plus, RefreshCw, Search } from 'lucide-react';
import { useEffect, useState } from 'react';
import { agir, APERCU, appel, avertir, demander, expliquer, useMagasin } from '../magasin.js';
import { Cours } from '../composants/cours.jsx';
import { Planche } from '../composants/planche.jsx';
import { poserAClaude } from './conseiller.jsx';
import { Bouton, Champ, Feuille, Jauge, Montant, Nombre, Onglets, Pastille, Tete, Titre, valeurs } from '../composants/ui.jsx';
import { bilanFictif, FRAIS, INDICES, score, verdictChances } from '../moteur/bourse.js';
import { BOURSE } from '../moteur/conseiller.js';
import { arrondi, dateLisible, eur, pct, plusJours } from '../moteur/outils.js';

const signe = (n, d = 1) => (n === null || n === undefined ? '' : `${n > 0 ? '+' : n < 0 ? '−' : ''}${pct(Math.abs(n), d)}`);
const nombre = (x, type) =>
  type === 'eur'
    ? eur(x, x < 1000 ? 2 : 0)
    : type === 'usd'
      ? `${x.toLocaleString('fr-FR', { maximumFractionDigits: x < 1000 ? 2 : 0 })} $`
      : type === 'pct'
        ? pct(x)
        : type === 'taux'
          ? x.toLocaleString('fr-FR', { maximumFractionDigits: 3 })
          : x.toLocaleString('fr-FR', { maximumFractionDigits: x < 100 ? 1 : 0 });
const Mini = ({ points }) => {
  const min = Math.min(...points);
  const h = Math.max(...points) - min || 1;
  return (
    <svg className="mini" viewBox="0 0 100 32" preserveAspectRatio="none" aria-hidden>
      <polyline points={points.map((p, i) => `${(i / (points.length - 1)) * 100},${30 - ((p - min) / h) * 28}`).join(' ')} />
    </svg>
  );
};
let garde = null; // l'état du marché reste en mémoire pendant la visite

/** Un repère visuel par ligne. Les drapeaux sont dessinés : Windows n'affiche pas les drapeaux emoji. */
const etoiles = Array.from({ length: 8 }, (_, k) => [
  12 + 5.4 * Math.sin((k * Math.PI) / 4),
  12 - 5.4 * Math.cos((k * Math.PI) / 4),
]);
const DRAPEAUX = {
  fr: (
    <>
      <path fill="#20409a" d="M0 0h8v24H0z" />
      <path fill="#fff" d="M8 0h8v24H8z" />
      <path fill="#e1343e" d="M16 0h8v24h-8z" />
    </>
  ),
  eu: (
    <>
      <path fill="#1c449c" d="M0 0h24v24H0z" />
      {etoiles.map(([x, y]) => (
        <circle key={`${x}-${y}`} cx={x} cy={y} r="1.15" fill="#ffd23c" />
      ))}
    </>
  ),
  us: (
    <>
      <path fill="#fff" d="M0 0h24v24H0z" />
      <path stroke="#d0333f" strokeWidth="2.67" d="M0 1.33h24M0 6.67h24M0 12h24M0 17.33h24M0 22.67h24" />
      <path fill="#2b3f86" d="M0 0h12v13.33H0z" />
    </>
  ),
};
const REPERES = {
  'EUNL.DE': [Globe, 'bleu'],
  '^FCHI': 'fr',
  '^STOXX50E': 'eu',
  '^GSPC': 'us',
  '^IXIC': [Cpu, 'violet'],
  '^VIX': [Activity, 'rouge'],
  'GC=F': [Gem, 'jaune'],
  'BZ=F': [Droplet, 'ardoise'],
  'EURUSD=X': [Euro, 'turquoise'],
  '^TNX': [Percent, 'vert'],
  'BTC-EUR': [Bitcoin, 'orange'],
};
const Repere = ({ symbole }) => {
  const r = REPERES[symbole] || [Percent, 'gris'];
  if (typeof r === 'string')
    return (
      <span className="pastille petite drapeau">
        <svg viewBox="0 0 24 24" aria-hidden>
          {DRAPEAUX[r]}
        </svg>
      </span>
    );
  const [I, teinte] = r;
  return (
    <span className={`pastille petite c-${teinte}`}>
      <I size={17} aria-hidden />
    </span>
  );
};
function Indice({ i, x, ouvrir }) {
  const ton = (n) => (n === null || Math.abs(n) < 0.05 ? '' : n > 0 !== !!i.inverse ? 'gain' : 'perte');
  return (
    <li>
      <button type="button" onClick={ouvrir}>
        <Repere symbole={i.symbole} />
        <span className="ligne-texte">
          <span className="ligne-titre">{i.nom}</span>
          <span className="ligne-sous">{nombre(x.cours, i.type)}</span>
        </span>
        <Mini points={x.points} />
        <span className="indice-var">
          <b className={ton(x.jour)}>{signe(x.jour)}</b>
        </span>
      </button>
    </li>
  );
}

/** Choisir un titre, un montant, un objectif et une date. Le passé du titre dit si l'objectif est réaliste. */
function Placer({ fermer }) {
  const { date } = useMagasin();
  const [q, setQ] = useState('');
  const [L, setL] = useState(null);
  const [t, setT] = useState(null);
  const [montant, setMontant] = useState(100);
  const [cible, setCible] = useState(105);
  const [echeance, setEcheance] = useState(plusJours(date, 60));
  const [etude, setEtude] = useState(null);
  const [attente, setAttente] = useState(false);
  const jours = Math.max(1, Math.round((Date.parse(echeance) - Date.parse(date)) / 864e5)) || 1;
  const objectif = montant > 0 ? cible / montant - 1 : 0;
  useEffect(() => {
    if (q.trim().length < 2) {
      setL(null);
      return undefined;
    }
    const m = setTimeout(
      () =>
        appel('/marche/chercher', { q }).then(
          (r) => setL(r.titres),
          (e) =>
            avertir(e.message === 'apercu' ? 'Dans l’aperçu, la recherche n’est pas reliée.' : expliquer(e.message), {
              erreur: true,
            }),
        ),
      350,
    );
    return () => clearTimeout(m);
  }, [q]);
  useEffect(() => {
    if (!t || !(objectif > 0)) {
      setEtude(null);
      return undefined;
    }
    const m = setTimeout(
      () =>
        appel('/marche/etudier', { symbole: t.symbole, jours, objectif }).then(
          (r) => setEtude(r.etude || 'absent'),
          () => setEtude('absent'),
        ),
      400,
    );
    return () => clearTimeout(m);
  }, [t, jours, objectif]);
  const garder = async (e) => {
    e.preventDefault();
    const v = valeurs(e.target);
    if (!(cible > montant)) return avertir('L’objectif doit dépasser le montant placé.', { erreur: true });
    setAttente(true);
    const r = await demander(
      '/fictifs/placer',
      { symbole: t.symbole, nom: t.nom, montant, cible, echeance, raison: v.raison, siFaux: v.siFaux },
      'Placement fictif créé',
    );
    setAttente(false);
    return r && fermer();
  };
  const c = etude && etude !== 'absent' ? etude.chances : null;
  return (
    <Feuille
      titre={t ? t.nom : 'Placer de l’argent fictif'}
      fermer={fermer}
      pied={
        t && (
          <>
            <Bouton
              genre="texte"
              onClick={() => {
                setT(null);
                setEtude(null);
              }}
            >
              Changer de titre
            </Bouton>
            <Bouton type="submit" form="fic" attente={attente}>
              Placer
            </Bouton>
          </>
        )
      }
    >
      {!t ? (
        <>
          <Champ
            nom="Entreprise ou fonds"
            type="search"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Airbus, Nvidia, MSCI World…"
            autoFocus
            aide="Aucun argent réel n’est engagé et aucun ordre n’est passé."
          />
          {L && (
            <div className="liste">
              {L.map((x) => (
                <button type="button" className="ligne" key={x.symbole} onClick={() => setT(x)}>
                  <span className="ligne-texte">
                    <span className="ligne-titre">{x.nom}</span>
                    <span className="ligne-sous">
                      {x.symbole}
                      {x.place ? `, ${x.place}` : ''}
                    </span>
                  </span>
                </button>
              ))}
              {!L.length && <p className="rien">Aucun titre à ce nom.</p>}
            </div>
          )}
        </>
      ) : (
        <form id="fic" onSubmit={garder}>
          <Cours symbole={t.symbole} />
          <div className="deux">
            <Nombre nom="Je place" value={montant} min="1" onChange={(e) => setMontant(Number(e.target.value))} />
            <Nombre
              nom="J’espère avoir"
              value={cible}
              min="1"
              onChange={(e) => setCible(Number(e.target.value))}
              aide={objectif > 0 ? `Soit ${signe(objectif * 100, 1)}.` : 'Plus que le montant placé.'}
            />
          </div>
          <Champ
            nom="À quelle date"
            type="date"
            value={echeance}
            min={plusJours(date, 1)}
            onChange={(e) => setEcheance(e.target.value)}
            aide={`Dans ${jours} jours. Marge relèvera le cours ce jour-là.`}
          />
          {c && (
            <div className="attention">
              <p>
                <b>
                  {verdictChances(c.part)} : {c.part < 0.01 && c.part > 0 ? 'moins de 1 %' : pct(c.part * 100, 0)} des périodes de{' '}
                  {jours} jours
                </b>
              </p>
              <p>
                Sur {c.annees} ans, ce titre a gagné au moins {signe(objectif * 100, 0)} en {jours} jours dans cette proportion.
                Le plus souvent, il a fini entre {signe(c.bas * 100, 0)} et {signe(c.haut * 100, 0)}. Le passé ne dit pas
                l’avenir.
              </p>
            </div>
          )}
          {etude === 'absent' && <p className="aide">Cours ou historique indisponible pour ce titre.</p>}
          <Champ
            nom="Pourquoi ça monterait"
            name="raison"
            multiligne={3}
            maxLength={1500}
            placeholder="Une commande, une baisse des taux, un conflit qui se calme…"
          />
          <Champ nom="Ce qui me donnerait tort" name="siFaux" multiligne={2} maxLength={600} />
        </form>
      )}
    </Feuille>
  );
}
const ETATS = { ouvert: '', reussi: 'Objectif atteint', gagne: 'Gagnant, sans atteindre l’objectif', perdu: 'Perdant' };
function Fiche({ x, fermer }) {
  const { date } = useMagasin();
  const b = bilanFictif(x, date);
  const [attente, setAttente] = useState(false);
  const vendre = async () => {
    setAttente(true);
    const r = await demander('/fictifs/vendre', { id: x.id }, 'Vendu au cours du moment');
    setAttente(false);
    if (r) fermer();
  };
  return (
    <Feuille
      titre={x.nom}
      fermer={fermer}
      pied={
        <>
          <Bouton
            genre="texte danger"
            onClick={() => {
              fermer();
              agir([{ t: 'retirer', liste: 'fictifs', id: x.id }], 'Placement fictif supprimé', [
                { t: 'poser', liste: 'fictifs', valeur: x },
              ]);
            }}
          >
            Supprimer
          </Bouton>
          {!x.clos && (
            <Bouton attente={attente} onClick={vendre}>
              Vendre maintenant
            </Bouton>
          )}
        </>
      }
    >
      {!x.symbole.startsWith('EX') && <Cours symbole={x.symbole} />}
      <dl className="compte">
        <div>
          <dt>Placé le {dateLisible(x.achat, true)}</dt>
          <dd>{eur(x.montant, 2)}</dd>
        </div>
        <div>
          <dt>{x.clos ? `Vendu le ${dateLisible(x.clos.date, true)}` : 'Vaut aujourd’hui'}</dt>
          <dd>{eur(b.valeur, 2)}</dd>
        </div>
        <div>
          <dt>Frais, achat et vente</dt>
          <dd>{eur(-FRAIS, 2)}</dd>
        </div>
        <div className="total">
          <dt>{b.gain >= 0 ? 'Gain' : 'Perte'}</dt>
          <dd>{eur(b.gain, 2)}</dd>
        </div>
        <div>
          <dt>Objectif au {dateLisible(x.echeance, true)}</dt>
          <dd>{eur(x.cible, 2)}</dd>
        </div>
        {b.reference !== null && (
          <div>
            <dt>Le même argent dans un fonds monde</dt>
            <dd>{eur(b.reference, 2)}</dd>
          </div>
        )}
      </dl>
      {x.raison && (
        <>
          <h3>{x.par === 'claude' ? 'Le raisonnement de Claude' : 'Ton raisonnement'}</h3>
          <p className="texte-long">{x.raison}</p>
        </>
      )}
      {x.siFaux && (
        <>
          <h3>Ce qui donnerait tort</h3>
          <p className="texte-long">{x.siFaux}</p>
        </>
      )}
      {x.chances && (
        <p className="aide">
          Au départ, {pct(x.chances.part * 100, 0)} des périodes passées de même durée avaient atteint cet objectif.
        </p>
      )}
    </Feuille>
  );
}
const Bilan = ({ s, nom }) => (
  <div>
    <dt>{nom}</dt>
    <dd>
      {eur(s.gain, 2)}
      <span className="aide">
        {s.reussis} {s.reussis > 1 ? 'objectifs atteints' : 'objectif atteint'} sur {s.nb}
        {s.reference !== null ? `, le fonds monde : ${eur(s.reference, 2)}` : ''}
      </span>
    </dd>
  </div>
);

const AIDE = [
  [
    'Le marché',
    'La température du jour : grands indices, or, pétrole, euro. Cours publics de Yahoo Finance, parfois retardés de quelques minutes.',
  ],
  [
    'Argent fictif',
    'Tu paries, ou Claude parie, sans argent réel. Marge relève le résultat le jour dit et le compare à un simple fonds monde.',
  ],
  [
    'Avant d’y mettre du vrai argent',
    `D’abord ta réserve pour le crédit, puis une réserve pour les imprévus. Personne ne prédit un cours, et ${FRAIS} € de frais sur 100 € font déjà ${pct(arrondi(FRAIS), 0)} à regagner.`,
  ],
];
export function Bourse() {
  const { etat, date } = useMagasin();
  const [m, setM] = useState(garde);
  const [attente, setAttente] = useState(false);
  const [ouvert, setOuvert] = useState(null);
  const [plus, setPlus] = useState(null);
  const tous = [
    ...INDICES,
    ...etat.placements
      .filter((p) => p.symbole)
      .map((p) => ({ symbole: p.symbole, nom: p.nom, texte: 'Un de tes placements réels, suivi dans Comptes.' })),
  ];
  const vu = tous.find((i) => i.symbole === plus);
  const L = [...etat.fictifs].sort((a, b) => !!a.clos - !!b.clos || (a.echeance < b.echeance ? -1 : 1));
  const S = ['moi', 'claude'].map((k) => [k, score(L, date, k)]).filter(([, s]) => s);
  const lire = async (forcer) => {
    setAttente(true);
    try {
      const r = APERCU ? { marche: (await import('../apercu.js')).MARCHE } : await demander('/marche', { forcer });
      if (r?.marche) {
        garde = r.marche;
        setM(r.marche);
      } else if (r) avertir('Les cours sont indisponibles pour le moment.', { erreur: true });
    } finally {
      setAttente(false);
    }
  };
  useEffect(() => {
    if (!m || Date.now() - m.quand > 20 * 60e3) lire(false);
  }, []);
  const monde = m?.indices.find((x) => x.symbole === 'EUNL.DE');
  const peur = m?.indices.find((x) => x.symbole === '^VIX');
  const humeur =
    peur &&
    `Le marché est ${peur.cours < 15 ? 'calme' : peur.cours < 22 ? 'plutôt serein' : peur.cours < 30 ? 'nerveux' : 'très inquiet'}.`;
  return (
    <div className="page">
      <Tete titre="Bourse" aide={AIDE}>
        <button type="button" className="fraicheur" onClick={() => lire(true)} disabled={attente}>
          <RefreshCw size={15} className={attente ? 'en-cours' : ''} aria-hidden />
          {attente
            ? 'Lecture des cours…'
            : m
              ? new Date(m.quand).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })
              : 'Lire les cours'}
        </button>
      </Tete>
      <Onglets
        ici="bourse"
        liens={[
          ['comptes', 'Comptes'],
          ['bourse', 'Bourse'],
        ]}
      />
      <div className="duo bourse">
        <div className="pile">
          {monde && (
            <Planche>
              <p className="heros-nom">Les actions du monde, en un mois</p>
              <p className="chiffre">{signe(monde.mois)}</p>
              {humeur && <p className="phrase">{humeur}</p>}
            </Planche>
          )}
          <section>
            <Titre>Le marché</Titre>
            {m ? (
              <ul className="indices">
                {INDICES.map((i) => [i, m.indices.find((x) => x.symbole === i.symbole)])
                  .filter(([, x]) => x)
                  .map(([i, x]) => (
                    <Indice key={i.symbole} i={i} x={x} ouvrir={() => setPlus(i.symbole)} />
                  ))}
              </ul>
            ) : (
              <p className="rien" aria-busy={attente}>
                {attente ? 'Lecture des cours…' : 'Les cours ne sont pas disponibles pour le moment.'}
              </p>
            )}
            <p className="aide">Variation du jour. Touche une ligne pour voir sa courbe et ce que c’est.</p>
          </section>
        </div>
        <div className="pile">
          <section>
            <Titre
              action={
                <button type="button" className="lien" onClick={() => setOuvert('placer')}>
                  <Plus size={17} aria-hidden />
                  Placer
                </button>
              }
            >
              Argent fictif
            </Titre>
            <p className="phrase">Pour apprendre sans rien risquer : une raison, un objectif, une date, puis le résultat.</p>
            {S.length > 0 && (
              <dl className="deux-bilans">
                {S.map(([k, s]) => (
                  <Bilan key={k} s={s} nom={k === 'moi' ? 'Tes paris terminés' : 'Ceux de Claude'} />
                ))}
              </dl>
            )}
            {L.length ? (
              <div className="fictifs">
                {L.map((x) => {
                  const b = bilanFictif(x, date);
                  return (
                    <button type="button" key={x.id} onClick={() => setOuvert(x)}>
                      <span className="fictif-haut">
                        <Pastille id="investissement" nom={x.nom} />
                        <span className="ligne-texte">
                          <span className="ligne-titre">{x.nom}</span>
                          <span className="ligne-sous">
                            {x.clos ? ETATS[b.etat] : `${eur(x.montant)} pour viser ${eur(x.cible)}`}
                            {x.par === 'claude' ? ', par Claude' : ''}
                          </span>
                        </span>
                        <span className="ligne-droite">
                          <Montant v={b.gain} signe />
                          {!x.clos && <span className="ligne-sous">{b.reste > 0 ? `encore ${b.reste} j` : 'se termine'}</span>}
                        </span>
                      </span>
                      {!x.clos && (
                        <Jauge part={Math.max(0, b.part)} nom={`${Math.round(Math.max(0, b.part) * 100)} % de l’objectif`} />
                      )}
                    </button>
                  );
                })}
              </div>
            ) : (
              <p className="rien">Aucun placement fictif pour l’instant.</p>
            )}
            <div className="actions">
              <Bouton onClick={() => setOuvert('placer')}>
                <Search size={18} aria-hidden />
                Choisir un titre
              </Bouton>
              <Bouton genre="doux" onClick={() => poserAClaude(BOURSE, { brut: true })}>
                Une idée de Claude
              </Bouton>
            </div>
          </section>
        </div>
      </div>
      {vu && (
        <Feuille titre={vu.nom} fermer={() => setPlus(null)}>
          <Cours symbole={vu.symbole} sansDevise={['points', 'taux', 'pct'].includes(vu.type)} />
          <p>{vu.texte}</p>
        </Feuille>
      )}
      {ouvert === 'placer' ? (
        <Placer fermer={() => setOuvert(null)} />
      ) : (
        ouvert && <Fiche x={etat.fictifs.find((y) => y.id === ouvert.id) || ouvert} fermer={() => setOuvert(null)} />
      )}
    </div>
  );
}
