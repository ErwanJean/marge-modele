import { ChevronRight, Plus } from 'lucide-react';
import { useMemo, useState } from 'react';
import { useMagasin } from '../magasin.js';
import { Barres, Ruban } from '../composants/graphiques.jsx';
import { Planche } from '../composants/planche.jsx';
import { Bouton, Choix, Feuille, Jauge, Onglets, Pastille, Tete, Titre, Vide } from '../composants/ui.jsx';
import { bilans } from '../moteur/bilan.js';
import { eur, moisCourt, moisDe, titreMois } from '../moteur/outils.js';
import { Periodes } from './periodes.jsx';
import { Revenus } from './revenus.jsx';

const AIDE = [
  [
    'Regarder en arrière',
    'Trois vues : le résumé de l’année, ce que tu as gagné par employeur, et chaque période de ta vie. Pour ce mois-ci, va dans Budget.',
  ],
  [
    'Ce qui n’y est pas',
    'Les virements entre tes propres comptes ne sont ni une dépense ni un revenu, même si ta banque les affiche comme des sorties. L’argent d’un prêt n’est pas un revenu.',
  ],
  [
    'Créer une période',
    'Dans « Par période » : un stage, un voyage, un échange, avec ses dates. Marge additionne tout ce qui s’y est passé.',
  ],
  ['« Mis de côté »', 'Ce qui est parti sur un livret ou en placements, moins ce que tu as repris.'],
];
const VUES = [
  ['resume', 'Résumé'],
  ['revenus', 'Ce que j’ai gagné'],
  ['periodes', 'Par période'],
];
function Detail({ b, nom, lien }) {
  const [tout, setTout] = useState(false);
  const max = b.categories[0]?.montant || 1;
  const total = b.depenses || 1;
  const L = tout ? b.categories : b.categories.slice(0, 7);
  return (
    <section>
      <Titre>Où est parti l’argent</Titre>
      {b.categories.length ? (
        <>
          <Ruban
            parts={b.categories.map((x) => ({ id: x.id, montant: x.montant }))}
            total={total}
            nom="Répartition par catégorie"
          />
          <div className="parts">
            {L.map((x) => {
              const c = (
                <>
                  <span className="part-haut">
                    <span className="part-nom">
                      <Pastille id={x.id} />
                      {x.nom}
                    </span>
                    <span className="part-chiffres">
                      <b>{eur(x.montant)}</b> {Math.round((x.montant / total) * 100)}&nbsp;%
                    </span>
                  </span>
                  <Jauge id={x.id} part={x.montant / max} nom={`${x.nom}, ${eur(x.montant)}`} />
                </>
              );
              return lien ? (
                <a key={x.id} className="part" href={lien(x.id)}>
                  {c}
                </a>
              ) : (
                <div key={x.id} className="part">
                  {c}
                </div>
              );
            })}
          </div>
        </>
      ) : (
        <p className="rien">Aucune dépense connue {nom}.</p>
      )}
      {b.categories.length > 7 && (
        <button type="button" className="lien" onClick={() => setTout(!tout)}>
          {tout ? 'Voir moins' : `Voir les ${b.categories.length - 7} autres`}
        </button>
      )}
    </section>
  );
}

function Annees({ B, an, setAn }) {
  const { ops, date } = useMagasin();
  const [mois, setMois] = useState(null);
  const [detail, setDetail] = useState(false);
  const courant = moisDe(date);
  if (!ops.length)
    return (
      <Vide
        titre="Rien à comparer pour l’instant"
        action={
          <a className="bouton plein" href="#/reglages/banques">
            Relier une banque
          </a>
        }
      >
        Dès que tes opérations arrivent, tu verras ici chaque mois et chaque année.
      </Vide>
    );
  const M = B.mois.filter((m) => an === 'tout' || m.startsWith(an));
  const b = mois ? B.parMois[mois] : an === 'tout' ? B.total : B.parAnnee[an];
  const n = mois ? 1 : M.length;
  const nom = mois ? titreMois(mois, true) : an === 'tout' ? `Depuis ${titreMois(B.mois[0], true).toLowerCase()}` : an;
  const barres =
    an === 'tout'
      ? [...B.annees]
          .reverse()
          .map((a) => ({ id: a, nom: a, court: a, a: B.parAnnee[a].entrees, b: B.parAnnee[a].depenses + B.parAnnee[a].credit }))
      : M.map((m) => ({
          id: m,
          nom: titreMois(m, true),
          court: moisCourt(m).replace('.', '').slice(0, 4),
          a: B.parMois[m].entrees,
          b: B.parMois[m].depenses + B.parMois[m].credit,
        }));
  const choisir = (id) => {
    if (an === 'tout') {
      setAn(id);
      setMois(null);
    } else setMois(mois === id ? null : id);
  };
  return (
    <>
      <div className="duo">
        <div className="pile">
          <section>
            <h2 className="cache">Rentrées et dépenses</h2>
            <Barres L={barres} choisi={mois} choisir={choisir} noms={['Rentré', 'Dépensé']} />
            <p className="cles">
              <span>
                <i className="cle gain" />
                Rentré
              </span>
              <span>
                <i className="cle" />
                Dépensé
              </span>
              <span className="aide">Touche une barre pour {an === 'tout' ? 'ouvrir l’année' : 'voir le mois'}</span>
            </p>
          </section>
          <Detail
            b={b}
            nom={mois ? 'ce mois-là' : 'cette année'}
            lien={mois ? (c) => `#/operations/categorie/${c}/${mois}` : null}
          />
        </div>
        <div className="pile cote avant">
          <Planche>
            <Titre
              action={
                mois && (
                  <button type="button" className="lien" onClick={() => setMois(null)}>
                    Toute l’année
                  </button>
                )
              }
            >
              {nom}
            </Titre>
            <p className="heros-nom">{b.reste < 0 ? 'Dépensé de plus que gagné' : 'Il est resté'}</p>
            <p className="chiffre">{eur(Math.abs(b.reste))}</p>
            <dl className="compte">
              <div>
                <dt>Rentré</dt>
                <dd>{eur(b.entrees)}</dd>
              </div>
              <div>
                <dt>Dépensé</dt>
                <dd>{eur(-b.depenses)}</dd>
              </div>
              {b.credit > 0 && (
                <div>
                  <dt>Mensualités du crédit</dt>
                  <dd>{eur(-b.credit)}</dd>
                </div>
              )}
            </dl>
            {b.emprunte > 0 && (
              <p className="aide">
                Le prêt de {eur(b.emprunte)} reçu {mois ? 'ce mois-là' : 'pendant ce temps'} n’est pas compté comme un revenu.
                C’est lui qui a comblé l’écart.
              </p>
            )}
            {n > 1 && (
              <p className="phrase">
                En moyenne, <b>{eur(b.entrees / n)}</b> rentrés et <b>{eur((b.depenses + b.credit) / n)}</b> dépensés par mois
                {!mois && (an === 'tout' || courant.startsWith(an)) ? ', mois en cours compris' : ''}.
              </p>
            )}
            <button type="button" className="lien" onClick={() => setDetail(true)}>
              Le détail des rentrées
              <ChevronRight size={16} aria-hidden />
            </button>
          </Planche>
        </div>
      </div>
      {detail && (
        <Feuille titre={`${nom} : ce qui est rentré`} fermer={() => setDetail(false)}>
          <dl className="compte">
            {b.rentrees.map((x) => (
              <div key={x.id}>
                <dt>{x.nom}</dt>
                <dd>{eur(x.montant)}</dd>
              </div>
            ))}
            <div className="total">
              <dt>Rentré</dt>
              <dd>{eur(b.entrees)}</dd>
            </div>
            {Math.abs(b.cote) > 0.5 && (
              <div>
                <dt>{b.cote > 0 ? 'Mis de côté' : 'Repris sur ton épargne'}</dt>
                <dd>{eur(Math.abs(b.cote))}</dd>
              </div>
            )}
            {b.nbInternes > 0 && (
              <div>
                <dt>Virements entre tes comptes, pas comptés ({b.nbInternes})</dt>
                <dd>{eur(b.internes)}</dd>
              </div>
            )}
          </dl>
          {b.nbInternes > 0 && (
            <a className="lien" href="#/operations/categorie/virement">
              Voir ces virements
            </a>
          )}
        </Feuille>
      )}
    </>
  );
}

export function Bilan({ suite = [] }) {
  const { etat, ops } = useMagasin();
  const B = useMemo(() => bilans(ops), [ops]);
  const vue = VUES.some(([v]) => v === suite[0]) ? suite[0] : 'resume';
  const demande = suite.find((x) => B.annees.includes(x) || x === 'tout');
  const [an, setAn] = useState(demande || B.annees[0]);
  const [ajout, setAjout] = useState(false);
  return (
    <div className="page">
      <Tete titre="Bilan" aide={AIDE}>
        {vue === 'periodes'
          ? etat.periodes.length > 0 && (
              <Bouton genre="doux" onClick={() => setAjout(true)}>
                <Plus size={18} aria-hidden />
                Ajouter une période
              </Bouton>
            )
          : B.annees.length > 0 && (
              <select className="annee" aria-label="Année" value={an} onChange={(e) => setAn(e.target.value)}>
                {B.annees.map((a) => (
                  <option key={a} value={a}>
                    {a}
                  </option>
                ))}
                {B.annees.length > 1 && <option value="tout">Depuis le début</option>}
              </select>
            )}
      </Tete>
      <Onglets
        ici="bilan"
        liens={[
          ['operations', 'Opérations'],
          ['bilan', 'Bilan'],
        ]}
      />
      <Choix
        nom="Vue"
        options={VUES}
        valeur={vue}
        onChange={(v) => {
          location.hash = v === 'resume' ? '/bilan' : `/bilan/${v}`;
        }}
      />
      {vue === 'periodes' ? (
        <Periodes ajout={ajout} fini={() => setAjout(false)} />
      ) : vue === 'revenus' ? (
        <Revenus an={an === 'tout' ? null : an} ouvrirAn={setAn} />
      ) : (
        <Annees key={an} B={B} an={an} setAn={setAn} />
      )}
    </div>
  );
}
