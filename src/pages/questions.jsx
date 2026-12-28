import { ChevronRight } from 'lucide-react';
import { useState } from 'react';
import { agir, useMagasin } from '../magasin.js';
import { Bouton, ChoixCategorie, Pastille, Titre } from '../composants/ui.jsx';
import { categorie } from '../moteur/categories.js';
import { dateLisible } from '../moteur/outils.js';
import { aRanger, questions, rangement, repondreAbonnement, repondreAnnuel } from '../moteur/veille.js';

const PISTES = ['courses', 'restos', 'sorties', 'shopping', 'voiture', 'transport'];
let remises = []; // « Plus tard » renvoie la carte à la fin de la pile, le temps de la visite
/** Une question à la fois. Chaque réponse range, retient et passe à la suivante. */
export function Questions() {
  const { etat, ops, date } = useMagasin();
  const [, tourner] = useState(0);
  const [autre, setAutre] = useState(null);
  const rang = (x) => remises.lastIndexOf(x.id);
  const L = questions(etat, ops, date)
    .map((x, i) => [x, i])
    .sort((a, b) => rang(a[0]) - rang(b[0]) || a[1] - b[1])
    .map(([x]) => x);
  const q = L[0];
  if (!q) return null;
  const compte = q.op && etat.comptes.find((c) => c.id === q.op.compte);
  const vu = (reponse) => ({ t: 'poser', liste: 'reponses', valeur: { id: q.id, reponse, date } });
  const abo = (choix, message) => agir(repondreAbonnement(q.abo, choix, date), message);
  const ranger = (cat, toujours) => {
    setAutre(null);
    const r = rangement(q, ops, cat, toujours);
    agir(
      r.commandes,
      toujours && q.cle ? `Noté, je rangerai toujours ${q.op.libelle} là` : `Rangé dans ${categorie(cat).nom}`,
      r.inverse,
    );
  };
  const choisir = autre === q.id;
  const reste = aRanger(etat, ops, date).length;
  const usuelles = [
    ...new Set([
      ...ops
        .filter((o) => o.montant < 0 && o.choix)
        .slice(0, 20)
        .map((o) => o.choix),
      ...PISTES,
    ]),
  ]
    .filter((c) => PISTES.includes(c))
    .slice(0, 3);
  const sais = (
    <Bouton
      genre="texte"
      onClick={() => {
        setAutre(null);
        const r = rangement(q, ops, 'inconnue', false);
        agir(r.commandes, 'Rangé dans Non reconnues. Je ne redemanderai plus.', r.inverse);
      }}
    >
      Je ne sais pas
    </Bouton>
  );
  const tard = L.length > 1 && (
    <Bouton
      genre="texte"
      onClick={() => {
        setAutre(null);
        remises = [...remises.filter((x) => x !== q.id), q.id];
        tourner((n) => n + 1);
      }}
    >
      Plus tard
    </Bouton>
  );
  return (
    <section className="question" aria-live="polite">
      <Titre action={<span className="aide">{L.length > 1 ? `${L.length} questions` : 'Dernière question'}</span>}>
        Marge te demande
      </Titre>
      <div className="question-corps">
        <Pastille id={q.categorie || 'a-classer'} nom={q.op?.libelle || q.abo?.nom} taille={24} />
        <div>
          <p className="question-titre">{q.titre}</p>
          {q.op && (
            <p className="question-lieu">
              {dateLisible(q.op.date, q.op.date.slice(0, 4) !== date.slice(0, 4))}
              {compte ? `, ${q.op.pass ? 'carte PASS' : compte.nom}` : ''}
              {q.op.pays ? `, ${q.op.pays}` : ''}
            </p>
          )}
          <p className="aide">{q.texte}</p>
          {q.op && (
            <a className="lien" href={`#/operations/autour/${q.op.id}`}>
              Voir les dépenses autour
              <ChevronRight size={16} aria-hidden />
            </a>
          )}
        </div>
      </div>
      {q.type === 'abonnement' && (
        <div className="actions">
          <Bouton onClick={() => abo('garde', 'Ajouté à tes dépenses fixes')}>Oui, je garde</Bouton>
          <Bouton genre="doux" onClick={() => abo('resilier', 'Noté. Résilie-le chez eux, je te préviens s’il revient')}>
            Non, à résilier
          </Bouton>
          <Bouton genre="texte" onClick={() => abo('ignore', 'Noté, ce n’est pas un abonnement')}>
            Pas un abonnement
          </Bouton>
          {tard}
        </div>
      )}
      {q.type === 'annuel' && (
        <div className="actions">
          <Bouton onClick={() => agir(repondreAnnuel(q.abo, 'garde', date), 'Ajouté à tes dépenses fixes')}>Oui, je garde</Bouton>
          <Bouton genre="doux" onClick={() => agir(repondreAnnuel(q.abo, 'resilier', date), 'Ajouté dans À régler')}>
            À résilier
          </Bouton>
          <Bouton genre="texte" onClick={() => agir(repondreAnnuel(q.abo, 'ignore', date), 'Noté, c’était un achat unique')}>
            Non, une seule fois
          </Bouton>
          {tard}
        </div>
      )}
      {q.type === 'hausse' && (
        <div className="actions">
          <Bouton
            onClick={() =>
              agir(
                [
                  vu('vu'),
                  ...(q.abo.charge
                    ? [{ t: 'poser', liste: 'charges', valeur: { id: q.abo.charge, montant: q.abo.montant } }]
                    : []),
                ],
                'Nouveau prix enregistré',
              )
            }
          >
            Je garde à ce prix
          </Bouton>
          <Bouton
            genre="doux"
            onClick={() =>
              agir(
                [vu('vu'), ...repondreAbonnement(q.abo, 'resilier', date)],
                'Noté. Résilie-le chez eux, je te préviens s’il revient',
              )
            }
          >
            À résilier
          </Bouton>
          {tard}
        </div>
      )}
      {q.type === 'verifier' && !choisir && (
        <div className="actions">
          <Bouton onClick={() => ranger(q.categorie, false)}>Oui, cette fois</Bouton>
          <Bouton genre="doux" onClick={() => ranger(q.categorie, true)}>
            Oui, toujours
          </Bouton>
          <Bouton genre="texte" onClick={() => setAutre(q.id)}>
            Non, changer
          </Bouton>
          {tard}
        </div>
      )}
      {q.type === 'classer' && !choisir && (
        <div className="actions">
          {q.idee && (
            <Bouton
              onClick={() => {
                if (q.piste) agir([{ t: 'poser', liste: 'commercants', valeur: { id: q.cle, sur: true } }]);
                ranger(q.idee, true);
              }}
            >
              {q.piste ? 'Oui, c’est ça' : `Oui, ${categorie(q.idee).nom}`}
            </Bouton>
          )}
          {usuelles
            .filter((c) => c !== q.idee)
            .slice(0, q.idee ? 2 : 3)
            .map((c) => (
              <Bouton key={c} genre="doux" onClick={() => ranger(c, true)}>
                {categorie(c).nom}
              </Bouton>
            ))}
          <Bouton genre="texte" onClick={() => setAutre(q.id)}>
            Autre
          </Bouton>
          {sais}
          {tard}
        </div>
      )}
      {choisir && <ChoixCategorie value="a-classer" onChange={(e) => ranger(e.target.value, q.type !== 'verifier')} />}
      {reste > 3 && (
        <a className="renvoi" href="#/operations/trier">
          <span>
            <b>{reste} commerces à ranger</b>
            <span>Tout faire d’un trait, un geste par réponse</span>
          </span>
          <ChevronRight size={18} aria-hidden />
        </a>
      )}
    </section>
  );
}
