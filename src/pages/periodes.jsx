import { BriefcaseBusiness, Flag, GraduationCap, Plane } from 'lucide-react';
import { useMemo, useState } from 'react';
import { agir, useMagasin } from '../magasin.js';
import { Bouton, Champ, Choix, Feuille, Jauge, Nombre, Ligne, Pastille, Titre, Vide, valeurs } from '../composants/ui.jsx';
import { Ruban } from '../composants/graphiques.jsx';
import { aUneMise, miseDePeriode } from '../moteur/calculs.js';
import { gainsParPeriode } from '../moteur/gains.js';
import { bilanPeriode, contratsSansPeriode, sejours, TYPES_PERIODE } from '../moteur/periodes.js';
import { dateLisible, ecartJours, eur, identifiant } from '../moteur/outils.js';

const ICONES = { voyage: Plane, etudes: GraduationCap, travail: BriefcaseBusiness, autre: Flag };
const TEINTES = { voyage: 'bleu', etudes: 'violet', travail: 'vert', autre: 'gris' };
const Rond = ({ type }) => {
  const I = ICONES[type] || Flag;
  return (
    <span className={`pastille c-${TEINTES[type] || 'gris'}`}>
      <I size={20} strokeWidth={1.75} aria-hidden />
    </span>
  );
};
const bornes = (p) => {
  if (!p.fin && p.debut > new Date().toISOString().slice(0, 10)) return `Dès le ${dateLisible(p.debut, true)}`;
  const an = (d) => d.slice(0, 4);
  return p.fin
    ? `${dateLisible(p.debut, an(p.debut) !== an(p.fin))} au ${dateLisible(p.fin, true)}`
    : `Depuis le ${dateLisible(p.debut, true)}`;
};
const duree = (n) => (n < 14 ? `${n} jours` : n < 60 ? `${Math.round(n / 7)} semaines` : `${Math.round(n / 30.4)} mois`);

export function FichePeriode({ p, fermer }) {
  const { etat, date } = useMagasin();
  const [debut, setDebut] = useState(p?.debut || '');
  const [fin, setFin] = useState(p?.fin || '');
  const [mise, setMise] = useState(p?.mise ?? '');
  const [type, setType] = useState(p?.type || 'voyage');
  const [erreur, setErreur] = useState('');
  const garder = (e) => {
    e.preventDefault();
    const v = valeurs(e.target);
    if (!v.nom || !v.debut) return setErreur('Indique un nom et une date de début.');
    if (v.fin && v.fin < v.debut) return setErreur('La fin doit suivre le début.');
    fermer();
    return agir(
      [
        {
          t: 'poser',
          liste: 'periodes',
          valeur: {
            id: p?.id || identifiant(),
            nom: v.nom,
            type,
            debut: v.debut,
            fin: v.fin || null,
            note: v.note,
            mise: mise === '' ? null : Number(mise),
          },
        },
      ],
      'Période enregistrée',
    );
  };
  const vivante = !fin || fin >= date;
  const total = debut && fin && fin >= debut ? miseDePeriode({ debut, fin, mise }) : null;
  return (
    <Feuille
      titre={p?.nom || 'Nouvelle période'}
      fermer={fermer}
      pied={
        <>
          {p?.id && !p.neuve && (
            <Bouton
              genre="texte danger"
              onClick={() => {
                fermer();
                agir([{ t: 'retirer', liste: 'periodes', id: p.id }], 'Période supprimée', [
                  { t: 'poser', liste: 'periodes', valeur: p },
                ]);
              }}
            >
              Supprimer
            </Bouton>
          )}
          <Bouton type="submit" form="periode">
            Enregistrer
          </Bouton>
        </>
      }
    >
      <form id="periode" onSubmit={garder}>
        <Champ
          nom="Nom"
          name="nom"
          defaultValue={p?.nom}
          maxLength={50}
          placeholder="Stage, échange, vacances…"
          autoFocus={!p}
          erreur={erreur}
        />
        <Choix nom="Type" options={Object.entries(TYPES_PERIODE)} valeur={type} onChange={setType} />
        <div className="deux">
          <Champ nom="Début" type="date" name="debut" value={debut} onChange={(e) => setDebut(e.target.value)} required />
          <Champ nom="Fin" type="date" name="fin" value={fin} onChange={(e) => setFin(e.target.value)} aide="Vide : sans fin." />
        </div>
        {vivante && (
          <Nombre
            nom="À mettre de côté chaque mois"
            name="mise"
            min="0"
            value={mise}
            onChange={(e) => setMise(e.target.value)}
            aide={
              total !== null
                ? `Environ ${eur(total)} sur toute la période. Un mois incomplet compte au prorata des jours.`
                : `Vide : ton montant habituel${etat.profil.miseDeCote ? `, ${eur(etat.profil.miseDeCote)}` : ''}.`
            }
          />
        )}
        <Champ
          nom="Note"
          name="note"
          defaultValue={p?.note || ''}
          maxLength={300}
          placeholder="Ce qui aide à comprendre tes dépenses"
        />
      </form>
    </Feuille>
  );
}
/** Ce qui est vraiment parti de côté pendant la période, face à ce qui était prévu. */
function Objectif({ p, cote }) {
  const prevu = miseDePeriode(p);
  const fait = Math.max(0, cote);
  return (
    <div className="objectif">
      <span className="part-haut">
        <span>Mis de côté</span>
        <span className="part-chiffres">
          <b>{eur(fait)}</b> {prevu ? `sur ${eur(prevu)} prévus` : `, ${eur(p.mise)} prévus par mois`}
        </span>
      </span>
      {prevu > 0 && <Jauge id="epargne" part={fait / prevu} nom={`${eur(fait)} mis de côté sur ${eur(prevu)}`} />}
    </div>
  );
}
/** Une période à venir en une ligne : quand, et combien y mettre de côté. */
export const LignePeriode = ({ p, date, ouvrir }) => (
  <Ligne
    avant={<Rond type={p.type} />}
    titre={p.nom}
    sous={`${bornes(p)}${p.debut > date ? `, dans ${ecartJours(date, p.debut)} jours` : ''}`}
    droite={
      aUneMise(p) ? <span className="montant">{eur(p.mise)} par mois</span> : <span className="lien">Choisir un montant</span>
    }
    sousDroite={miseDePeriode(p) ? `${eur(miseDePeriode(p))} en tout` : undefined}
    onClick={ouvrir}
  />
);
/** Mettre de côté, période par période : celles qui viennent, les contrats sans période, et une à créer. */
export function PlanPeriodes({ ouvrir }) {
  const { etat, date } = useMagasin();
  const L = etat.periodes.filter((p) => !p.fin || p.fin >= date).sort((a, b) => (a.debut < b.debut ? -1 : 1));
  const C = contratsSansPeriode(etat, date);
  return (
    <>
      <p>
        Un montant à mettre de côté pour chaque moment : ton stage, ton alternance, un voyage à préparer. Le reste du temps, c’est
        ton montant habituel.
      </p>
      {L.length > 0 && (
        <div className="liste">
          {L.map((p) => (
            <LignePeriode key={p.id} p={p} date={date} ouvrir={() => ouvrir(p)} />
          ))}
        </div>
      )}
      {C.length > 0 && (
        <>
          <h3>Tes prochains contrats</h3>
          <div className="liste">
            {C.map((c) => (
              <Ligne
                key={c.id}
                avant={<Rond type="travail" />}
                titre={c.nom}
                sous={bornes(c)}
                droite={<span className="lien">Ajouter</span>}
                onClick={() => ouvrir({ ...c, neuve: true })}
              />
            ))}
          </div>
        </>
      )}
    </>
  );
}
function Bilan({ p, gagne, ouvrir }) {
  const { ops, date } = useMagasin();
  const b = useMemo(() => bilanPeriode(p, ops, date), [p, ops, date]);
  const connu = ops.length && p.debut >= ops.at(-1).date;
  return (
    <section className="periode">
      <button type="button" className="periode-tete" onClick={ouvrir}>
        <Rond type={p.type} />
        <span className="ligne-texte">
          <span className="ligne-titre">{p.nom}</span>
          <span className="ligne-sous">{bornes(p)}</span>
        </span>
        <span className="lien">Modifier</span>
      </button>
      <dl className="trois">
        <div>
          <dt>Dépensé</dt>
          <dd>{eur(b.depense)}</dd>
        </div>
        <div>
          <dt>Par jour</dt>
          <dd>{eur(b.parJour)}</dd>
        </div>
        <div>
          <dt>{gagne ? 'Gagné' : 'Reçu'}</dt>
          <dd className="gain">{eur(gagne ? gagne.total : b.recu)}</dd>
        </div>
      </dl>
      {aUneMise(p) && Number(p.mise) > 0 && <Objectif p={p} cote={b.cote} />}
      {b.categories.length > 0 && (
        <>
          <Ruban
            parts={b.categories.map((c) => ({ id: c.id, montant: c.montant }))}
            total={b.depense}
            nom={`Dépenses de ${p.nom} par catégorie`}
          />
          <div className="postes">
            {b.categories.slice(0, 4).map((c) => (
              <a key={c.id} href={`#/operations/periode/${p.id}/${c.id}`}>
                <Pastille id={c.id} taille={15} />
                <span>{c.nom}</span>
                <b>{eur(c.montant)}</b>
              </a>
            ))}
          </div>
        </>
      )}
      <p className="aide">
        {b.enCours ? `En cours, jour ${b.jours}` : `Sur ${duree(b.jours)}`}
        {!connu && ', historique incomplet'}. <a href={`#/operations/periode/${p.id}`}>Voir les {b.nb} opérations</a>
      </p>
    </section>
  );
}
/** Les périodes de vie, affichées dans Bilan. */
export function Periodes({ ajout, fini }) {
  const { etat, ops, date } = useMagasin();
  const [ouvert, setOuvert] = useState(null);
  const L = [...etat.periodes].sort((a, b) => (a.debut < b.debut ? 1 : -1));
  const futures = L.filter((p) => p.debut > date).reverse();
  const vecues = L.filter((p) => p.debut <= date);
  const S = useMemo(() => sejours(etat, ops), [etat, ops]);
  const G = useMemo(() => new Map(gainsParPeriode(etat.periodes, ops).periodes.map((x) => [x.p.id, x])), [etat.periodes, ops]);
  return (
    <>
      {S.length > 0 && (
        <section>
          <Titre>Repérés dans tes paiements</Titre>
          <div className="liste">
            {S.slice(0, 4).map((s) => (
              <Ligne
                key={s.id}
                avant={<Rond type="voyage" />}
                titre={s.nom}
                sous={`${bornes(s)}, ${s.nb} paiements`}
                droite={<span className="lien">Ajouter</span>}
                onClick={() => setOuvert({ ...s, neuve: true })}
              />
            ))}
          </div>
        </section>
      )}
      {futures.length > 0 && (
        <section>
          <Titre>Bientôt</Titre>
          <div className="liste">
            {futures.map((p) => (
              <LignePeriode key={p.id} p={p} date={date} ouvrir={() => setOuvert(p)} />
            ))}
          </div>
        </section>
      )}
      {L.length ? (
        <div className="periodes">
          {vecues.map((p) => (
            <Bilan key={p.id} p={p} gagne={G.get(p.id)} ouvrir={() => setOuvert(p)} />
          ))}
        </div>
      ) : (
        <Vide
          titre="Tes dépenses, replacées dans ta vie"
          action={<Bouton onClick={() => setOuvert({})}>Ajouter une période</Bouton>}
        >
          Un stage, un échange, des vacances : Marge calcule ce que chaque moment t’a coûté, et Claude en tient compte.
        </Vide>
      )}
      {(ouvert || ajout) && (
        <FichePeriode
          p={ouvert?.id || ouvert?.neuve ? ouvert : null}
          fermer={() => {
            setOuvert(null);
            fini();
          }}
        />
      )}
    </>
  );
}
