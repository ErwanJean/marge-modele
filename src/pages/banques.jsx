import { KeyRound, RefreshCw } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { agir, APERCU, appel, avertir, demander, expliquer, recharger, useMagasin } from '../magasin.js';
import { Logo } from '../app.jsx';
import { Bouton, Champ, Feuille, Interrupteur, Titre } from '../composants/ui.jsx';
import { Copier } from '../composants/copier.jsx';
import { dateLisible } from '../moteur/outils.js';
import { Importer } from './importer.jsx';

const FAVORITES = [/^bnp paribas$/i, /revolut/i, /trade republic/i];

function Relier({ fermer }) {
  const [L, setL] = useState(null);
  const [q, setQ] = useState('');
  const [attente, setAttente] = useState('');
  useEffect(() => {
    if (APERCU)
      setL(
        ['BNP Paribas', 'Revolut', 'Trade Republic', 'Boursorama', 'Crédit Agricole', 'Fortuneo'].map((nom) => ({
          nom,
          pays: 'FR',
        })),
      );
    else
      appel('/banques/liste').then(
        (r) => setL(r.banques),
        (e) => {
          avertir(expliquer(e.message), { erreur: true });
          fermer();
        },
      );
  }, []);
  const aller = async (b) => {
    setAttente(b.nom);
    const r = await demander('/banques/relier', { nom: b.nom, pays: b.pays });
    if (r?.url) location.assign(r.url);
    else setAttente('');
  };
  const rang = (b) => {
    const i = FAVORITES.findIndex((f) => f.test(b.nom));
    return i < 0 ? 9 : i;
  };
  const vues = (L || [])
    .filter((b) => b.nom.toLowerCase().includes(q.toLowerCase()))
    .sort((a, b) => rang(a) - rang(b) || a.nom.localeCompare(b.nom, 'fr'))
    .slice(0, 40);
  return (
    <Feuille titre="Choisis ta banque" fermer={fermer}>
      <Champ nom="Rechercher" type="search" value={q} onChange={(e) => setQ(e.target.value)} autoFocus />
      {!L ? (
        <p className="rien" aria-busy="true">
          Chargement de la liste…
        </p>
      ) : (
        <div className="liste">
          {vues.map((b) => (
            <button type="button" className="ligne" key={b.nom} disabled={!!attente} onClick={() => aller(b)}>
              <span className="ligne-texte">
                <span className="ligne-titre">{b.nom}</span>
                {b.essai && <span className="ligne-sous">Connexion encore en test chez Enable Banking</span>}
              </span>
              {attente === b.nom && <span className="tourne" aria-label="Ouverture" />}
            </button>
          ))}
          {!vues.length && <p className="rien">Aucune banque à ce nom.</p>}
        </div>
      )}
      <p className="aide">
        Tu donneras ton accord sur le site de ta banque. Marge ne voit jamais ton mot de passe bancaire et ne peut faire aucun
        virement.
      </p>
    </Feuille>
  );
}

export function Banques() {
  const { etat, serveur } = useMagasin();
  const [ouvert, setOuvert] = useState(null);
  const [attente, setAttente] = useState(false);
  const [appId, setAppId] = useState('');
  const [cle, setCle] = useState(null);
  const f = useRef(null);
  const fichier = async (x) => {
    if (!x) return;
    setCle({ nom: x.name, texte: await x.text() });
    const id = x.name.match(/[0-9a-f]{8}-[0-9a-f-]{27}/i)?.[0];
    if (id) setAppId(id);
  };
  const configurer = async (e) => {
    e.preventDefault();
    setAttente(true);
    const r = await demander('/banques/configurer', { appId, cle: cle?.texte }, 'Accès enregistré');
    setAttente(false);
    if (r) setCle(null);
  };
  const lire = async () => {
    setAttente(true);
    const r = await demander('/banques/synchroniser');
    setAttente(false);
    if (!r) return;
    const ko = r.synchro.resultats.filter((x) => x.erreur);
    avertir(
      ko.length
        ? `${ko[0].nom} : ${expliquer(ko[0].erreur)}`
        : r.synchro.nouvelles
          ? `${r.synchro.nouvelles} nouvelles opérations`
          : 'Tout est à jour',
      { erreur: ko.length > 0 },
    );
  };
  const heure = (t) =>
    t ? new Date(t).toLocaleString('fr-FR', { day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' }) : 'jamais';
  return (
    <>
      {serveur.banque ? (
        <section>
          <Titre
            action={
              etat.banques.length > 0 && (
                <Bouton genre="doux" attente={attente} onClick={lire}>
                  {!attente && <RefreshCw size={17} aria-hidden />}Mettre à jour
                </Bouton>
              )
            }
          >
            Banques reliées
          </Titre>
          {etat.banques.length ? (
            <div className="liste">
              {etat.banques.map((b) => (
                <button type="button" key={b.id} className="ligne" onClick={() => setOuvert(b)}>
                  <span className="ligne-texte">
                    <span className="ligne-titre">{b.nom}</span>
                    <span className={`ligne-sous${b.erreur ? ' erreur' : ''}`}>
                      {b.erreur ? expliquer(b.erreur) : `Lu le ${heure(b.derniere)}`}
                    </span>
                  </span>
                  <span className="aide">{b.erreur === 'expiree' ? 'Reconnecter' : 'Gérer'}</span>
                </button>
              ))}
            </div>
          ) : (
            <p className="rien">Aucune banque reliée pour l’instant.</p>
          )}
          <div className="actions">
            <Bouton onClick={() => setOuvert('relier')}>Relier une banque</Bouton>
          </div>
        </section>
      ) : (
        <section>
          <Titre>Relier tes banques</Titre>
          <p>
            La lecture passe par Enable Banking, un service européen agréé, gratuit pour tes propres comptes. À faire une seule
            fois, depuis ton PC.
          </p>
          <ol className="etapes">
            <li>
              <b>Crée ton compte</b>
              <p>
                Ouvre{' '}
                <a href="https://enablebanking.com/cp/applications" target="_blank" rel="noreferrer">
                  l’espace Enable Banking
                </a>{' '}
                et inscris-toi avec ton e-mail.
              </p>
            </li>
            <li>
              <b>Ajoute une application</b>
              <p>
                Choisis « Production » et laisse le site créer la clé. Nom : Marge. Description : suivi de mes propres comptes.
                Pour la protection des données, mets ton e-mail. Puis colle ces trois adresses :
              </p>
              <Copier nom="Adresse de retour (redirect URL)" texte={serveur.retour} />
              <Copier nom="Confidentialité (privacy policy)" texte={new URL('/confidentialite.html', serveur.retour).href} />
              <Copier nom="Conditions (terms of service)" texte={new URL('/conditions.html', serveur.retour).href} />
            </li>
            <li>
              <b>Garde le fichier .pem</b>
              <p>Il se télécharge quand tu valides. C’est ta clé : ne l’envoie à personne, pas même dans un chat.</p>
            </li>
            <li>
              <b>Active en liant tes comptes</b>
              <p>
                Choisis « Activate by linking accounts » et lie chacune de tes banques. Tu donneras ensuite un second accord à
                chaque banque, dans Marge : c’est normal.
              </p>
            </li>
            <li>
              <b>Termine ici</b>
              <form onSubmit={configurer}>
                <button type="button" className="depot petit" onClick={() => f.current.click()}>
                  <KeyRound size={20} aria-hidden />
                  <b>{cle ? cle.nom : 'Choisir le fichier .pem'}</b>
                </button>
                <input
                  ref={f}
                  type="file"
                  accept=".pem,.key"
                  hidden
                  aria-label="Clé privée"
                  onChange={(e) => fichier(e.target.files[0])}
                />
                <Champ
                  nom="Identifiant de l’application"
                  value={appId}
                  onChange={(e) => setAppId(e.target.value)}
                  autoComplete="off"
                  spellCheck={false}
                  aide="Rempli tout seul si le fichier porte son nom d’origine."
                />
                <Bouton type="submit" attente={attente} disabled={!cle || !appId}>
                  Enregistrer
                </Bouton>
              </form>
            </li>
          </ol>
        </section>
      )}
      <section>
        <Titre>Sans connexion</Titre>
        <p>Carrefour Banque n’est pas couverte. Tu peux aussi tout faire avec des fichiers, sans relier personne.</p>
        <div className="actions">
          <Bouton genre="doux" onClick={() => setOuvert('importer')}>
            Importer un relevé
          </Bouton>
          <a className="bouton texte" href="#/comptes">
            Ajouter un compte à la main
          </a>
        </div>
      </section>
      <section>
        <Titre>Suivre mes placements</Titre>
        <div className="bloc">
          <Interrupteur
            nom="Relire le cours de mes titres chaque jour"
            aide="Marge demande le cours à Yahoo Finance avec le code du titre, jamais la quantité ni le montant."
            actif={etat.preferences.cours !== false}
            onChange={(v) => agir([{ t: 'fusionner', cle: 'preferences', valeur: { cours: v } }])}
          />
        </div>
      </section>
      {serveur.banque && !APERCU && (
        <Bouton genre="texte danger" onClick={() => setOuvert('oublier')}>
          Oublier mon accès Enable Banking
        </Bouton>
      )}
      {ouvert === 'relier' && <Relier fermer={() => setOuvert(null)} />}
      {ouvert === 'importer' && <Importer fermer={() => setOuvert(null)} />}
      {ouvert === 'oublier' && (
        <Feuille
          titre="Oublier l’accès ?"
          fermer={() => setOuvert(null)}
          pied={
            <>
              <Bouton genre="doux" onClick={() => setOuvert(null)}>
                Garder
              </Bouton>
              <Bouton
                genre="danger"
                onClick={() => {
                  setOuvert(null);
                  demander('/banques/oublier', {}, 'Accès supprimé');
                }}
              >
                Oublier
              </Bouton>
            </>
          }
        >
          <p>Les banques ne seront plus lues. Tes comptes et opérations restent dans Marge.</p>
        </Feuille>
      )}
      {ouvert?.nom && (
        <Feuille
          titre={ouvert.nom}
          fermer={() => setOuvert(null)}
          pied={
            <>
              <Bouton
                genre="texte danger"
                onClick={() => {
                  setOuvert(null);
                  demander('/banques/retirer', { id: ouvert.id }, `${ouvert.nom} n’est plus reliée`);
                }}
              >
                Ne plus relier
              </Bouton>
              <Bouton
                onClick={async () => {
                  const r = await demander('/banques/relier', { nom: ouvert.nom, pays: ouvert.pays });
                  if (r?.url) location.assign(r.url);
                }}
              >
                Renouveler l’accord
              </Bouton>
            </>
          }
        >
          <dl className="compte">
            <div>
              <dt>Dernière lecture</dt>
              <dd>{heure(ouvert.derniere)}</dd>
            </div>
            {ouvert.valideJusqu && (
              <div>
                <dt>Accord valable jusqu’au</dt>
                <dd>{dateLisible(ouvert.valideJusqu.slice(0, 10), true)}</dd>
              </div>
            )}
            <div>
              <dt>Comptes</dt>
              <dd>
                {etat.comptes
                  .filter((c) => c.banque === ouvert.id)
                  .map((c) => c.nom)
                  .join(', ') || 'Aucun'}
              </dd>
            </div>
          </dl>
        </Feuille>
      )}
    </>
  );
}

/** Retour depuis le site de la banque. */
export function RetourBanque() {
  const fait = useRef(false);
  const [erreur, setErreur] = useState('');
  const finir = () => {
    history.replaceState(null, '', '/#/reglages/banques');
    dispatchEvent(new HashChangeEvent('hashchange'));
  };
  useEffect(() => {
    if (fait.current) return;
    fait.current = true;
    const q = new URLSearchParams(location.search);
    const corps = { code: q.get('code'), state: q.get('state'), error: q.get('error') };
    history.replaceState(null, '', '/retour-banque');
    appel('/banques/finaliser', corps).then(
      async (r) => {
        const n = r.synchro?.nouvelles || 0;
        const ko = r.synchro?.resultats?.find((x) => x.erreur);
        await recharger();
        finir();
        avertir(ko ? expliquer(ko.erreur) : `Banque reliée, ${n} opérations reçues`, { erreur: !!ko });
      },
      (e) => setErreur(expliquer(e.message)),
    );
  }, []);
  return (
    <div className="plein-ecran">
      <Logo taille={64} />
      {erreur ? (
        <>
          <h1>La banque n’est pas reliée</h1>
          <p>{erreur}</p>
          <Bouton onClick={finir}>Revenir aux réglages</Bouton>
        </>
      ) : (
        <>
          <h1>Lecture de tes comptes</h1>
          <p>La première fois, ça peut prendre une minute. Ne ferme pas cette page.</p>
          <span className="tourne grand" aria-label="En cours" />
        </>
      )}
    </div>
  );
}
