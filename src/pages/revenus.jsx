import { ChevronRight } from 'lucide-react';
import { useMemo, useState } from 'react';
import { useMagasin } from '../magasin.js';
import { Barres } from '../composants/graphiques.jsx';
import { Planche } from '../composants/planche.jsx';
import { Compteur, Feuille, Jauge, Ligne, Montant, Pastille, Titre, Vide } from '../composants/ui.jsx';
import { gains, gainsParPeriode } from '../moteur/gains.js';
import { dateLisible, eur, majuscule, moisCourt, moisDe, nomMois, titreMois } from '../moteur/outils.js';

const paies = (n) => `${n} ${n > 1 ? 'paies' : 'paie'}`;
const part = (x) => (x < 0.01 ? 'moins de 1 %' : `${Math.round(x * 100)}\u00a0%`);
const entre = (du, au) =>
  moisDe(du) === moisDe(au)
    ? titreMois(moisDe(du), true)
    : `${majuscule(nomMois(moisDe(du), true))} à ${nomMois(moisDe(au), true)}`;
/** Chaque paie, une par une : la preuve derrière le total. */
function Paies({ titre, ops, fermer }) {
  return (
    <Feuille titre={titre} fermer={fermer}>
      <dl className="compte">
        {ops.map((o) => (
          <div key={o.id}>
            <dt>
              <a href={`#/operations/voir/${o.id}`}>{dateLisible(o.date, true)}</a>
            </dt>
            <dd>{eur(o.montant, 2)}</dd>
          </div>
        ))}
        <div className="total">
          <dt>{paies(ops.length)}</dt>
          <dd>
            {eur(
              ops.reduce((a, o) => a + o.montant, 0),
              2,
            )}
          </dd>
        </div>
      </dl>
    </Feuille>
  );
}
/** Ce que la personne a gagné : le total, puis par employeur, par période de travail, et le reste à part. */
export function Revenus({ an, ouvrirAn }) {
  const { etat, ops, date } = useMagasin();
  const g = useMemo(() => gains(ops, an), [ops, an]);
  const P = useMemo(() => gainsParPeriode(etat.periodes, ops), [etat.periodes, ops]);
  const [ouvert, setOuvert] = useState(null);
  if (!g.entrees)
    return (
      <Vide titre={an ? `Aucune rentrée connue en ${an}` : 'Aucune rentrée connue'}>
        Tes paies apparaîtront ici dès que ta banque les aura transmises.
      </Vide>
    );
  const max = g.employeurs[0]?.total || 1;
  const mois = Object.keys(g.parMois).sort();
  const barres = an
    ? Array.from({ length: 12 }, (_, i) => `${an}-${String(i + 1).padStart(2, '0')}`)
        .filter((m) => m <= moisDe(date))
        .map((m) => ({ id: m, nom: titreMois(m, true), court: moisCourt(m).replace('.', '').slice(0, 4), a: g.parMois[m] || 0 }))
    : Object.keys(g.parAn)
        .sort()
        .map((a) => ({ id: a, nom: a, court: a, a: g.parAn[a] }));
  const contrats = P.periodes.filter((x) => x.p.debut <= date && (!an || x.ops.some((o) => o.date.startsWith(an))));
  return (
    <div className="duo">
      <div className="pile">
        <Planche>
          <p className="heros-nom">
            {an ? `Gagné en travaillant, en ${an}` : `Gagné en travaillant, depuis ${nomMois(mois[0] || moisDe(date), true)}`}
          </p>
          <p className="chiffre">
            <Compteur v={g.total} />
          </p>
          <p className="phrase">
            {g.nb > 0 ? (
              <>
                {paies(g.nb)}, soit <b>{eur(g.total / g.moisPayes)}</b> en moyenne les mois où tu as été payé. C’est du net : ce
                qui est arrivé sur ton compte.
              </>
            ) : (
              'Aucune paie reçue sur cette période.'
            )}
          </p>
        </Planche>
        {g.nb > 0 && (
          <section>
            {' '}
            <Barres
              L={barres}
              choisir={(id) =>
                an
                  ? setOuvert({
                      titre: titreMois(id, true),
                      ops: g.employeurs.flatMap((e) => e.ops).filter((o) => moisDe(o.date) === id),
                    })
                  : ouvrirAn(id)
              }
              noms={['Gagné']}
            />
          </section>
        )}
        {g.employeurs.length > 0 && (
          <section>
            <Titre>Par employeur</Titre>
            <div className="parts">
              {g.employeurs.map((e) => (
                <button type="button" key={e.cle} className="part" onClick={() => setOuvert({ titre: e.nom, ops: e.ops })}>
                  <span className="part-haut">
                    <span className="part-nom">
                      <Pastille id="salaire" nom={e.nom} />
                      <span className="ligne-texte">
                        <span className="ligne-titre">{e.nom}</span>
                        <span className="ligne-sous">
                          {entre(e.du, e.au)}, {paies(e.nb)}
                        </span>
                      </span>
                    </span>
                    <span className="part-chiffres">
                      <b>{eur(e.total)}</b> {part(e.total / g.total)}
                    </span>
                  </span>
                  <Jauge id="salaire" part={e.total / max} nom={`${e.nom}, ${eur(e.total)}`} />
                </button>
              ))}
            </div>
          </section>
        )}
      </div>
      <div className="pile cote">
        <section>
          <Titre>Par contrat</Titre>
          {contrats.length ? (
            <div className="liste contrats">
              {contrats.map((x) => (
                <Ligne
                  key={x.p.id}
                  avant={<Pastille id="salaire" nom={x.p.nom} />}
                  titre={x.p.nom}
                  sous={x.p.fin ? entre(x.p.debut, x.p.fin) : `Depuis ${nomMois(moisDe(x.p.debut), true)}`}
                  droite={<span className="montant">{eur(x.total)}</span>}
                  sousDroite={x.mois > 1 ? `${eur(x.parMois)} par mois` : undefined}
                  onClick={x.nb ? () => setOuvert({ titre: x.p.nom, ops: x.ops }) : undefined}
                />
              ))}
            </div>
          ) : (
            <p className="rien">Ajoute tes contrats dans « Par période », avec le type Travail.</p>
          )}
          {an && contrats.length > 0 && <p className="aide">Le total du contrat entier, même s’il déborde de {an}.</p>}
          <a className="lien" href="#/bilan/periodes">
            Ajouter ou corriger un contrat
            <ChevronRight size={16} aria-hidden />
          </a>
        </section>
        {(g.autres.length > 0 || g.frais.nb > 0) && (
          <section>
            <Titre>Le reste de tes rentrées</Titre>
            <div className="liste">
              {g.autres
                .filter((x) => Math.abs(x.total) >= 0.5)
                .map((x) => (
                  <Ligne
                    key={x.id}
                    id={x.id}
                    titre={x.nom}
                    sous={`${x.nb} fois`}
                    droite={<Montant v={x.total} centimes={false} />}
                    lien={`#/operations/categorie/${x.id}`}
                  />
                ))}
              {g.frais.nb > 0 && (
                <Ligne
                  avant={<Pastille id="autres-revenus" />}
                  titre="Frais remboursés"
                  sous="De l’argent que tu avais avancé"
                  droite={<Montant v={g.frais.total} centimes={false} />}
                />
              )}
            </div>
            <p className="aide">
              Avec tes paies, <b>{eur(g.entrees)}</b> sont rentrés en tout.
            </p>
          </section>
        )}
      </div>
      {ouvert && ouvert.ops.length > 0 && <Paies titre={ouvert.titre} ops={ouvert.ops} fermer={() => setOuvert(null)} />}
    </div>
  );
}
