import { ChevronRight, Plus } from 'lucide-react';
import { useMemo, useState } from 'react';
import { Trajet } from '../composants/graphiques.jsx';
import { Planche } from '../composants/planche.jsx';
import { Cours } from '../composants/cours.jsx';
import { soldesParMois } from '../moteur/bilan.js';
import { paysage } from '../moteur/horizon.js';
import { agir, useMagasin } from '../magasin.js';
import {
  Bouton,
  Champ,
  Choix,
  Feuille,
  Ligne,
  Marque,
  Montant,
  Nombre,
  Onglets,
  Pastille,
  Tete,
  Titre,
  Vide,
  valeurs,
} from '../composants/ui.jsx';
import { argentDisponible, enCours, soldeCompte, titresVendus, TYPES_COMPTE } from '../moteur/calculs.js';
import { arrondi, dateLisible, eur, identifiant, moisDe, somme } from '../moteur/outils.js';
import { livretDe } from '../moteur/livrets.js';
import { etatParBanque } from '../moteur/comptes.js';
import { situation } from '../moteur/pret.js';
import { Importer } from './importer.jsx';

/** Achats PASS du mois : ils sont déjà dans le compte débité, on les montre sans les compter deux fois. */
const achatsCarte = (ops, mois) =>
  somme(
    ops.filter((o) => moisDe(o.date) === mois && o.montant < 0 && (o.pass || o.categorie === 'carte-pass')),
    (o) => -o.montant,
  );
function Compte({ c, modele, fermer, importer, voir }) {
  const { etat, ops, date } = useMagasin();
  const [sur, setSur] = useState(false);
  const [type, setType] = useState(c?.type || modele?.type || 'courant');
  const carte = type === 'carte';
  const actuel = c ? soldeCompte(c, ops) : null;
  const nb = c ? ops.filter((o) => o.compte === c.id).length : 0;
  const garder = (e) => {
    e.preventDefault();
    const v = valeurs(e.target);
    fermer();
    agir(
      [
        {
          t: 'poser',
          liste: 'comptes',
          valeur: {
            id: c?.id || identifiant(),
            nom: v.nom || 'Compte',
            type: v.type,
            etablissement: v.etablissement || null,
            ...(type === 'epargne' ? { taux: v.taux ?? null } : {}),
            ...(carte
              ? { solde: null, dateSolde: null, debite: v.debite || null }
              : v.solde === null
                ? { solde: null, dateSolde: null }
                : v.solde !== actuel
                  ? { solde: v.solde, dateSolde: date }
                  : {}),
          },
        },
      ],
      'Compte enregistré',
    );
  };
  const cartes =
    c?.type === 'courant'
      ? etat.comptes.filter(
          (x) => x.type === 'carte' && (x.debite || etat.comptes.find((y) => y.type === 'courant')?.id) === c.id,
        )
      : [];
  const achats = achatsCarte(ops, moisDe(date));
  if (sur)
    return (
      <Feuille
        titre={`Supprimer ${c.nom} ?`}
        fermer={fermer}
        pied={
          <>
            <Bouton genre="doux" onClick={() => setSur(false)}>
              Garder
            </Bouton>
            <Bouton
              genre="danger"
              onClick={() => {
                fermer();
                agir([{ t: 'retirer', liste: 'comptes', id: c.id }], 'Compte supprimé');
              }}
            >
              Supprimer
            </Bouton>
          </>
        }
      >
        <p>
          {nb ? `Ses ${nb} opérations seront supprimées de Marge.` : 'Il disparaîtra de Marge.'} Rien ne change dans ta banque.
        </p>
      </Feuille>
    );
  return (
    <Feuille
      titre={c ? c.nom : 'Ajouter un compte'}
      fermer={fermer}
      pied={
        <>
          {c && (
            <Bouton genre="texte danger" onClick={() => setSur(true)}>
              Supprimer
            </Bouton>
          )}
          <Bouton type="submit" form="cpt">
            Enregistrer
          </Bouton>
        </>
      }
    >
      <form id="cpt" onSubmit={garder}>
        <Champ
          nom="Nom"
          name="nom"
          defaultValue={c?.nom || modele?.nom}
          maxLength={50}
          placeholder="BNP, Livret A…"
          autoFocus={!c}
        />
        {!c?.banque && (
          <Champ
            nom="Banque"
            name="etablissement"
            list="banques-connues"
            defaultValue={c?.etablissement || ''}
            maxLength={40}
            placeholder="Nom de la banque"
            aide="Pour le ranger avec tes autres comptes de cette banque."
          />
        )}
        <datalist id="banques-connues">
          {[...new Set([...etat.banques.map((b) => b.nom), ...etat.comptes.map((x) => x.etablissement).filter(Boolean)])].map(
            (n) => (
              <option key={n} value={n} />
            ),
          )}
        </datalist>
        <Champ nom="Type" name="type" value={type} onChange={(e) => setType(e.target.value)}>
          {Object.entries(TYPES_COMPTE).map(([k, t]) => (
            <option key={k} value={k}>
              {t.nom}
            </option>
          ))}
        </Champ>
        {carte ? (
          <Champ
            nom="Débitée sur"
            name="debite"
            defaultValue={c?.debite || etat.comptes.find((x) => x.type === 'courant')?.id || ''}
            aide="Elle n’a pas de solde à elle : ses achats sont pris sur ce compte."
          >
            {etat.comptes
              .filter((x) => x.type === 'courant')
              .map((x) => (
                <option key={x.id} value={x.id}>
                  {x.nom}
                </option>
              ))}
          </Champ>
        ) : (
          <Nombre
            nom="Solde aujourd’hui"
            name="solde"
            defaultValue={actuel ?? ''}
            aide={c?.banque ? 'Mis à jour par la banque à chaque lecture.' : 'L’app ajoute ensuite les nouvelles opérations.'}
          />
        )}
        {type === 'epargne' && (
          <Nombre
            nom="Taux par an, en %"
            name="taux"
            suffixe="%"
            min="0"
            defaultValue={c?.taux ?? ''}
            placeholder={String(livretDe({ nom: c?.nom || modele?.nom || '' }).taux || '').replace('.', ',')}
            aide={
              /jeune/i.test(c?.nom || '')
                ? 'Ta banque fixe ce taux : il est dans son app. Vide : 1,7 %, le minimum légal.'
                : 'Vide : le taux légal, 1,7 % pour un Livret A.'
            }
          />
        )}
      </form>
      {cartes.map((x) => (
        <button type="button" key={x.id} className="renvoi" onClick={() => voir(x)}>
          <span>
            <b>{x.nom}</b>
            <span>Débitée ici{achats ? `, ${eur(achats, 2)} d’achats ce mois-ci, déjà comptés` : ''}</span>
          </span>
          <ChevronRight size={18} aria-hidden />
        </button>
      ))}
      {c && (
        <div className="actions">
          <Bouton genre="doux" onClick={importer}>
            Importer un relevé
          </Bouton>
          <a className="bouton texte" href="#/operations">
            Voir les opérations
          </a>
        </div>
      )}
    </Feuille>
  );
}
function Placement({ p, fermer }) {
  const { date } = useMagasin();
  const [env, setEnv] = useState(p?.enveloppe || 'Compte-titres');
  const [fonds, setFonds] = useState(p?.fonds || null);
  const total = fonds ? arrondi(somme(fonds, (f) => (Number(f.parts) || 0) * (Number(f.valeurPart) || 0))) : null;
  const changer = (i, k) => (e) =>
    setFonds(
      fonds.map((f, j) =>
        j === i ? { ...f, [k]: k === 'nom' ? e.target.value : e.target.value === '' ? '' : Number(e.target.value) } : f,
      ),
    );
  const garder = (e) => {
    e.preventDefault();
    const v = valeurs(e.target);
    fermer();
    agir(
      [
        {
          t: 'poser',
          liste: 'placements',
          valeur: {
            id: p?.id || identifiant(),
            nom: v.nom || 'Placement',
            enveloppe: env,
            valeur: fonds ? total : v.valeur || 0,
            cout: v.cout ?? p?.cout ?? null,
            bloqueJusqu: v.bloqueJusqu || null,
            dateValeur: date,
            ...(fonds ? { fonds } : {}),
          },
        },
      ],
      'Placement enregistré',
    );
  };
  return (
    <Feuille
      titre={p ? p.nom : 'Ajouter un placement'}
      fermer={fermer}
      pied={
        <>
          {p && (
            <Bouton
              genre="texte danger"
              onClick={() => {
                fermer();
                agir([{ t: 'retirer', liste: 'placements', id: p.id }], 'Placement supprimé', [
                  { t: 'poser', liste: 'placements', valeur: p },
                ]);
              }}
            >
              Supprimer
            </Bouton>
          )}
          <Bouton type="submit" form="plc">
            Enregistrer
          </Bouton>
        </>
      }
    >
      {p?.symbole && <Cours symbole={p.symbole} />}
      <form id="plc" onSubmit={garder}>
        <Champ nom="Nom" name="nom" defaultValue={p?.nom} maxLength={60} autoFocus={!p} />
        <Champ nom="Où il est logé" value={env} onChange={(e) => setEnv(e.target.value)}>
          {['Compte-titres', 'PEA', 'Assurance vie', 'Épargne salariale', 'Crypto', 'Autre'].map((x) => (
            <option key={x}>{x}</option>
          ))}
        </Champ>
        {p?.quantite > 0 && p.isin && (
          <p className="aide">
            Mis à jour chaque jour avec le cours public, pour {String(p.quantite).replace('.', ',')} part
            {p.quantite >= 2 ? 's' : ''}. Dernier relevé : {dateLisible(p.dateValeur, true)}.
          </p>
        )}
        {fonds ? (
          <fieldset className="cadre-form">
            <legend>Tes fonds</legend>
            <p className="aide">
              Le nombre de parts ne bouge pas. Recopie seulement la valeur de la part, affichée dans ton espace Natixis : Marge
              fait le calcul.
            </p>
            {fonds.map((f, i) => (
              <div key={i} className="fonds">
                <Champ nom="Fonds" value={f.nom} onChange={changer(i, 'nom')} maxLength={60} />
                <div className="deux">
                  <Champ nom="Parts" type="number" step="any" min="0" value={f.parts} onChange={changer(i, 'parts')} />
                  <Nombre nom="Valeur de la part" min="0" value={f.valeurPart} onChange={changer(i, 'valeurPart')} />
                </div>
              </div>
            ))}
            <p>
              <b>{eur(total, 2)}</b> en tout.
            </p>
            <Bouton genre="doux" onClick={() => setFonds([...fonds, { nom: '', parts: '', valeurPart: '' }])}>
              Ajouter un fonds
            </Bouton>
          </fieldset>
        ) : (
          <div className="deux">
            <Nombre nom="Vaut aujourd’hui" name="valeur" min="0" defaultValue={p?.valeur ?? ''} />
            <Nombre nom="Payé" name="cout" min="0" defaultValue={p?.cout ?? ''} />
          </div>
        )}
        {env === 'Épargne salariale' && !fonds && (
          <Bouton genre="doux" onClick={() => setFonds([{ nom: '', parts: '', valeurPart: '' }])}>
            Calculer avec les parts
          </Bouton>
        )}
        <Champ
          nom="Bloqué jusqu’au"
          type="date"
          name="bloqueJusqu"
          defaultValue={p?.bloqueJusqu || ''}
          aide="Laisse vide si tu peux vendre quand tu veux."
        />
      </form>
    </Feuille>
  );
}

const AIDE = [
  [
    'Ce que tu as, ce que tu dois',
    'L’argent disponible tout de suite, puis celui qui est placé. Le prêt n’est pas à toi : il est retiré à part.',
  ],
  [
    'Mis à jour tout seul',
    'Comptes reliés et titres : plusieurs fois par jour. Livrets et épargne salariale : à la main, aucune banque ne les transmet. Marge te le rappelle tous les trois mois.',
  ],
  ['Bourse', 'Le marché, le cours d’un titre, et des placements pour de faux.'],
];
/** L'icône d'un ensemble de titres, d'après ce qu'il contient. */
const sorteDe = (nom) => (nom === 'Crypto' ? 'crypto' : /salariale/i.test(nom) ? 'salariale' : 'titres');
const VUES = [
  ['mois', 'Ce mois'],
  ['an', 'Un an'],
  ['tout', 'Depuis le début'],
];
/** Le solde dans le temps : jour par jour ce mois-ci, puis fin de mois par fin de mois jusqu'au premier relevé. */
function Solde() {
  const { etat, ops, date } = useMagasin();
  const [vue, setVue] = useState('tout');
  const p = useMemo(() => paysage(etat, ops, date), [etat, ops, date]);
  const M = useMemo(() => soldesParMois(etat, ops, date), [etat, ops, date]);
  if (!p || M.length < 2) return null;
  const L = vue === 'an' ? M.slice(-13) : M;
  const max = M.reduce((m, x) => (x.solde > m.solde ? x : m));
  const min = M.reduce((m, x) => (x.solde < m.solde ? x : m));
  return (
    <section>
      <Titre>Le solde de tes comptes</Titre>
      <Choix nom="Durée" options={VUES} valeur={vue} onChange={setVue} />
      {vue === 'mois' ? (
        <>
          <Trajet
            hauteur={220}
            points={p.jours.map((j) => ({ ...j, nom: dateLisible(j.date) }))}
            titre="Solde de tes comptes courants, jour par jour"
            gauche={dateLisible(p.jours[0].date)}
            droite={dateLisible(p.jours.at(-1).date)}
          />
          <p className="aide">En pointillé, ce qui est estimé.</p>
        </>
      ) : (
        <>
          <Trajet
            key={vue}
            hauteur={220}
            points={L}
            depart={L.length - 1}
            creuxVisible={false}
            titre="Solde de tes comptes à la fin de chaque mois"
            gauche={L[0].nom}
            droite="Aujourd’hui"
          />
          <p className="aide">
            {vue === 'tout'
              ? `Au plus haut, ${eur(max.solde)} en ${max.nom.toLowerCase()}. Au plus bas, ${eur(min.solde)} en ${min.nom.toLowerCase()}. `
              : ''}
            Sans les livrets, dont l’historique n’est pas transmis.
          </p>
        </>
      )}
    </section>
  );
}
export function Comptes({ suite = [] }) {
  const { etat, ops, date } = useMagasin();
  const [ouvert, setOuvert] = useState(() => {
    const c = etat.comptes.find((x) => x.id === suite[0]);
    const p = etat.placements.find((x) => x.id === suite[0]);
    return c ? { c } : p ? { p } : null;
  });
  const dispo = argentDisponible(etat, ops);
  const place = somme(etat.placements, (p) => p.valeur);
  const vendus = titresVendus(etat, ops);
  const pret = etat.pret?.capital ? situation(etat.pret, date) : null;
  const bloque = somme(
    etat.placements.filter((p) => p.bloqueJusqu > date),
    (p) => p.valeur,
  );
  const banque = (c) => etat.banques.find((b) => b.id === c.banque);
  const livret = etat.comptes.some((c) => c.type === 'epargne');
  const sousCompte = (c) =>
    [
      banque(c)?.erreur && 'Connexion à refaire',
      c.fin4 && `finit par ${c.fin4}`,
      enCours(c, ops) !== 0 && `dont ${eur(enCours(c, ops), 2)} en attente`,
      c.type === 'epargne' && !c.banque && c.dateSolde && `vérifié le ${dateLisible(c.dateSolde)}`,
    ]
      .filter(Boolean)
      .join(', ');
  const montant = (l) => {
    return l.montant === null ? <span className="a-indiquer">Indiquer le solde</span> : <Montant v={l.montant} />;
  };
  const G = etatParBanque(etat, ops);
  const gain = (L) => {
    const K = L.filter((x) => x.cout);
    return K.length ? arrondi(somme(K, (x) => x.valeur - x.cout)) : null;
  };
  const signe = (g) => `${g >= 0 ? '+' : ''}${eur(g, 2)}`;
  return (
    <div className="page">
      <Tete titre="Comptes" aide={AIDE}>
        <Bouton genre="doux" onClick={() => setOuvert({ choix: true })}>
          <Plus size={18} aria-hidden />
          Ajouter
        </Bouton>
      </Tete>
      <Onglets
        ici="comptes"
        liens={[
          ['comptes', 'Comptes'],
          ['bourse', 'Bourse'],
        ]}
      />
      <div className="duo">
        <div className="pile">
          <Planche>
            <p className="heros-nom">Tu possèdes</p>
            <p className="chiffre">{dispo === null && !place ? 'À compléter' : eur((dispo || 0) + place)}</p>
            <p className="phrase">
              {dispo !== null && (
                <>
                  <b>{eur(dispo)}</b> disponibles
                  {place > 0 && (
                    <>
                      , <b>{eur(place)}</b> placés{bloque > 0 && <> dont {eur(bloque)} bloqués</>}
                    </>
                  )}
                  .{' '}
                </>
              )}
              {pret && (
                <>
                  Il te reste <a href="#/previsions/credit">{eur(pret.restant)} de crédit</a> à rembourser.
                </>
              )}
            </p>
          </Planche>
          {G.length ? (
            <div className="etablissements">
              {G.map((g) => (
                <section key={g.nom} className="etablissement">
                  <header>
                    <Marque nom={g.nom} />
                    <h2>{g.nom}</h2>
                    <b className="etablissement-total">{g.inconnu && !g.total ? '' : eur(g.total, 2)}</b>
                  </header>
                  <div className="liste">
                    {g.lignes.map((l) =>
                      l.c ? (
                        <Ligne
                          key={l.c.id}
                          avant={<Pastille id={l.c.type === 'courtier' ? 'especes' : l.c.type} taille={18} />}
                          titre={l.nom}
                          sous={sousCompte(l.c)}
                          droite={montant(l)}
                          onClick={() => setOuvert({ c: l.c })}
                        />
                      ) : l.titres.length === 1 ? (
                        <Ligne
                          key={l.nom}
                          avant={<Pastille id={sorteDe(l.nom)} taille={18} />}
                          titre={l.nom}
                          sous={
                            l.titres[0].bloqueJusqu > date
                              ? `Bloqué jusqu’en ${l.titres[0].bloqueJusqu.slice(0, 4)}`
                              : l.titres[0].nom
                          }
                          droite={<Montant v={l.montant} />}
                          sousDroite={gain(l.titres) !== null && signe(gain(l.titres))}
                          onClick={() => setOuvert({ p: l.titres[0] })}
                        />
                      ) : (
                        <details key={l.nom} className="titres">
                          <summary>
                            <Pastille id={sorteDe(l.nom)} taille={18} />
                            <span className="ligne-texte">
                              <span className="ligne-titre">{l.nom}</span>
                              <span className="ligne-sous">{l.titres.length} lignes</span>
                            </span>
                            <span className="ligne-droite">
                              <Montant v={l.montant} />
                              {gain(l.titres) !== null && <span className="ligne-sous">{signe(gain(l.titres))}</span>}
                            </span>
                          </summary>
                          <div className="liste">
                            {l.titres.map((x) => (
                              <Ligne
                                key={x.id}
                                avant={<Pastille id="investissement" nom={x.nom} />}
                                titre={x.nom}
                                droite={<Montant v={x.valeur} />}
                                sousDroite={x.cout ? signe(arrondi(x.valeur - x.cout)) : undefined}
                                onClick={() => setOuvert({ p: x })}
                              />
                            ))}
                          </div>
                        </details>
                      ),
                    )}
                    {vendus.length > 0 && g.lignes.some((l) => l.c?.type === 'courtier') && (
                      <details className="titres">
                        <summary>
                          <Pastille id="vendus" taille={18} />
                          <span className="ligne-texte">
                            <span className="ligne-titre">Déjà vendus</span>
                            <span className="ligne-sous">{vendus.length} titres</span>
                          </span>
                          <span className="ligne-droite">
                            <Montant v={somme(vendus, (v) => v.gain)} signe />
                          </span>
                        </summary>
                        <div className="liste">
                          {vendus.map((v) => (
                            <Ligne
                              key={v.nom}
                              avant={<Pastille id="titres" nom={v.nom} />}
                              titre={v.nom}
                              sous={`Acheté ${eur(v.achats, 2)}, vendu ${eur(v.ventes, 2)}, ${dateLisible(v.fin, true)}`}
                              droite={<Montant v={v.gain} signe />}
                            />
                          ))}
                        </div>
                      </details>
                    )}
                  </div>
                </section>
              ))}
            </div>
          ) : (
            <Vide
              titre="Aucun compte"
              action={
                <a className="bouton plein" href="#/reglages/banques">
                  Relier une banque
                </a>
              }
            >
              Relie une banque ou ajoute un compte à la main.
            </Vide>
          )}
          {etat.comptes.length > 0 && !livret && (
            <button type="button" className="conseil info" onClick={() => setOuvert({ compte: true, livret: true })}>
              <span>
                <b>Ajoute ton livret</b>
                <span>Les banques ne le transmettent pas. Donne son solde une fois, Marge suivra tes virements.</span>
              </span>
              <span className="conseil-action">
                Ajouter
                <ChevronRight size={18} aria-hidden />
              </span>
            </button>
          )}
        </div>
        <div className="pile cote">
          <Solde />
        </div>
      </div>
      {ouvert?.choix && (
        <Feuille titre="Ajouter" fermer={() => setOuvert(null)}>
          <div className="liste">
            <Ligne
              titre="Un compte ou un livret"
              sous="Avec son solde, tenu à la main"
              onClick={() => setOuvert({ compte: true })}
            />
            <Ligne titre="Un placement" sous="Action, fonds, épargne salariale" onClick={() => setOuvert({ placement: true })} />
            <Ligne titre="Une banque à relier" sous="Tout arrive ensuite tout seul" lien="#/reglages/banques" />
          </div>
        </Feuille>
      )}
      {ouvert?.importer ? (
        <Importer compte={ouvert.importer} fermer={() => setOuvert(null)} />
      ) : ouvert?.c || ouvert?.compte ? (
        <Compte
          key={ouvert.c?.id || 'neuf'}
          voir={(c) => setOuvert({ c })}
          c={ouvert.c}
          modele={ouvert.livret ? { nom: 'Livret A', type: 'epargne' } : undefined}
          fermer={() => setOuvert(null)}
          importer={() => setOuvert({ importer: ouvert.c.id })}
        />
      ) : (
        ouvert && !ouvert.choix && <Placement p={ouvert.p} fermer={() => setOuvert(null)} />
      )}
    </div>
  );
}
