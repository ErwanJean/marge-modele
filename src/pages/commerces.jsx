import { useMemo, useState } from 'react';
import { agir, useMagasin } from '../magasin.js';
import { Bouton, Choix, ChoixCategorie, Interrupteur, Ligne, Montant, Pastille, Titre } from '../composants/ui.jsx';
import { categorie, cleCommercant } from '../moteur/categories.js';
import { creerRegle } from '../moteur/coffre.js';
import { commerces, prixSuccessifs, rangerGroupe } from '../moteur/commerces.js';
import { retirerRegle } from '../moteur/regles.js';
import { dateLisible, eur, majuscule, moisDe, nomMois } from '../moteur/outils.js';
import { quand } from './accueil.jsx';

const fois = (n) => `${n} fois`;
/** La liste : un commerce par ligne, le plus fréquent ou le plus cher en premier. */
export function ListeCommerces({ L, choisi, choisir }) {
  const [tri, setTri] = useState('nb');
  const [n, setN] = useState(40);
  const G = useMemo(() => commerces(L, tri), [L, tri]);
  return (
    <>
      <Choix
        nom="Trier"
        options={[
          ['nb', 'Les plus fréquents'],
          ['total', 'Les plus chers'],
        ]}
        valeur={tri}
        onChange={setTri}
      />
      {G.length > 0 && (
        <div className="liste commerces">
          {G.slice(0, n).map((g) => (
            <Ligne
              key={g.cle}
              id={g.categories[0][0]}
              titre={g.nom}
              domaine={g.exemple.domaine}
              sous={
                g.categories.length > 1
                  ? `${categorie(g.categories[0][0]).nom} et ${g.categories.length - 1} ${g.categories.length > 2 ? 'autres' : 'autre'}`
                  : categorie(g.categories[0][0]).nom
              }
              droite={<Montant v={g.sens === '-' ? -g.total : g.total} signe />}
              sousDroite={fois(g.nb)}
              actif={choisi === undefined ? undefined : choisi === g.cle}
              onClick={() => choisir(g.cle)}
            />
          ))}
        </div>
      )}
      {G.length > n && (
        <Bouton genre="doux" large onClick={() => setN(n + 60)}>
          Afficher plus
        </Bouton>
      )}
      {!G.length && <p className="rien">Aucun commerce ne correspond.</p>}
    </>
  );
}
/** Un commerce : ce qu'il a coûté, sa catégorie, et chaque passage. */
export function DetailCommerce({ g, ouvrir }) {
  const { etat, ops, date } = useMagasin();
  const [cat, setCat] = useState(g.categories[0][0]);
  const [tout, setTout] = useState(false);
  const [n, setN] = useState(8);
  const r = rangerGroupe(g, etat.operations, cat, tout);
  const nom = categorie(cat).nom;
  const P = g.categories[0][0] === 'abonnements' ? prixSuccessifs(g.ops).slice(-3) : [];
  const connue = cat !== 'a-classer';
  const cles = [...new Set(g.ops.map((o) => cleCommercant(o.libelle)).filter(Boolean))];
  const signe = g.sens === '-' ? -1 : 1;
  const regle = (c) => etat.regles.find((x) => x.cle === c && (!x.sens || x.sens === g.sens));
  const actif = connue && cles.every((c) => regle(c)?.categorie === cat);
  const ranger = () =>
    agir(r.commandes, `${r.nb} ${r.nb > 1 ? 'opérations rangées' : 'opération rangée'} dans ${nom}`, r.inverse);
  const basculer = (v) => {
    const avant = cles.map(regle).filter(Boolean);
    const neuves = cles.map((c) => creerRegle(c, signe, cat));
    agir(
      v ? neuves.map((x) => ({ t: 'poser', liste: 'regles', valeur: x })) : avant.flatMap((x) => retirerRegle(ops, x)),
      v ? `${g.nom} ira toujours dans ${nom}` : 'Règle supprimée, rien ne bouge dans l’historique',
      [
        ...(v ? neuves.map((x) => ({ t: 'retirer', liste: 'regles', id: x.id })) : []),
        ...avant.map((x) => ({ t: 'poser', liste: 'regles', valeur: x })),
      ],
    );
  };
  return (
    <div className="detail">
      <div className="detail-tete">
        <Pastille id={g.categories[0][0]} nom={g.exemple.libelle} domaine={g.exemple.domaine} taille={24} />
        <div>
          <p className="detail-nom">{g.nom}</p>
          <p className="aide">
            {fois(g.nb)} depuis le {dateLisible(g.ops.at(-1).date, true)}
          </p>
        </div>
      </div>
      <p className="detail-montant">
        <Montant v={signe * g.total} signe />
      </p>
      {P.length > 1 && (
        <p className="abo">
          <span>
            <b>Le prix a changé.</b>{' '}
            {P.map(
              (x, i) =>
                `${eur(x.montant, 2)} ${i === P.length - 1 ? `depuis ${nomMois(moisDe(x.du), true)}` : `de ${nomMois(moisDe(x.du), true)} à ${nomMois(moisDe(x.au), true)}`}`,
            ).join(', puis ')}
            .
          </span>
        </p>
      )}
      <p className="aide">
        {eur(g.moyenne, 2)} à chaque fois en moyenne{g.mois > 1 ? `, sur ${g.mois} mois différents` : ''}.
      </p>
      <ChoixCategorie
        nom="Catégorie"
        value={cat}
        onChange={(e) => setCat(e.target.value)}
        aide={g.categories.length > 1 ? g.categories.map(([c, k]) => `${categorie(c).nom} ${k}`).join(', ') : undefined}
      />
      {connue && r.nb > 0 && (
        <Bouton onClick={ranger}>
          Ranger {r.nb > 1 ? `ces ${r.nb} opérations` : 'cette opération'} dans {nom}
        </Bouton>
      )}
      {connue && r.aMoi > 0 && (
        <Interrupteur
          nom={`Y compris ${r.aMoi > 1 ? `les ${r.aMoi}` : 'celle'} que tu as ${r.aMoi > 1 ? 'rangées' : 'rangée'} toi-même`}
          actif={tout}
          onChange={setTout}
        />
      )}
      {connue && cles.length > 0 && (
        <Interrupteur nom={`Toujours ranger ce nom dans ${nom}`} aide="Pour les prochaines." actif={actif} onChange={basculer} />
      )}
      <section className="memes">
        <Titre>Chaque passage</Titre>
        <ul>
          {g.ops.slice(0, n).map((x) => (
            <li key={x.id}>
              <button type="button" onClick={() => ouvrir(x.id)}>
                <span>
                  <span>{majuscule(quand(x.date, date))}</span>
                  <span className="ligne-sous">
                    {[categorie(x.categorie).nom, x.libelle !== g.nom && x.libelle, x.note].filter(Boolean).join(', ')}
                  </span>
                </span>
                <Montant v={x.montant} signe />
              </button>
            </li>
          ))}
        </ul>
        {g.ops.length > n && (
          <button type="button" className="lien" onClick={() => setN(n + 40)}>
            Voir {Math.min(40, g.ops.length - n)} de plus
          </button>
        )}
      </section>
    </div>
  );
}
