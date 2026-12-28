import { startRegistration } from '@simplewebauthn/browser';
import {
  Bell,
  BookOpen,
  ChevronLeft,
  ChevronRight,
  Database,
  FileText,
  GraduationCap,
  Landmark,
  MessageCircle,
  Monitor,
  Palette,
  ShieldCheck,
  Smartphone,
  Tags,
  X,
} from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { agir, APERCU, avertir, appel, BUREAU, demander, expliquer, IPHONE, useMagasin } from '../magasin.js';
import { aIdentifier, zones } from '../moteur/annuaire.js';
import { santeDesDonnees } from '../moteur/sante.js';
import { retirerRegle } from '../moteur/regles.js';
import { versCSV } from '../moteur/export.js';
import {
  Bouton,
  Champ,
  Choix,
  ChoixCategorie,
  Feuille,
  Interrupteur,
  Ligne,
  Marque,
  Nombre,
  Titre,
  valeurs,
} from '../composants/ui.jsx';
import { categorie, cleCommercant, regleDe } from '../moteur/categories.js';
import { coffreVide, ecrireSauvegarde, lireSauvegarde } from '../moteur/coffre.js';
import { dateLisible, eur, nomMois } from '../moteur/outils.js';
import { situation } from '../moteur/pret.js';
import { resumer } from '../moteur/resume.js';
import { POINT, RANGEMENT } from '../moteur/conseiller.js';
import { choisirLieu, lieu, Visites, pageClaude } from './conseiller.jsx';
import { Documents } from './documents.jsx';
import { Copier } from '../composants/copier.jsx';
import { Banques } from './banques.jsx';
import { Widget } from './widget.jsx';

const enregistrer = (cle, message) => (e) => {
  e.preventDefault();
  agir([{ t: 'fusionner', cle, valeur: valeurs(e.target) }], message);
};

function Credit() {
  const { etat, date } = useMagasin();
  const p = etat.pret || {};
  const s = etat.pret?.capital ? situation(etat.pret, date) : null;
  const [sur, setSur] = useState(false);
  const garder = (e) => {
    e.preventDefault();
    const v = valeurs(e.target);
    agir(
      [
        {
          t: 'fusionner',
          cle: 'pret',
          valeur: {
            ...v,
            moisDiffere: v.moisDiffere || 0,
            assuranceDiffere: v.assuranceDiffere || 0,
            assuranceRemboursement: v.assuranceRemboursement || 0,
            aVerifier: !v.verifie,
          },
        },
        { t: 'fusionner', cle: 'profil', valeur: { moisCoussin: v.moisCoussin || 3 } },
      ],
      'Crédit enregistré',
    );
  };
  return (
    <>
      {s && (
        <p>
          Les chiffres de ton contrat. Ce que tu paies et jusqu’à quand est dans <a href="#/previsions/credit">Prévisions</a>.
        </p>
      )}
      <form className="carte-form" onSubmit={garder}>
        <div className="deux">
          <Nombre nom="Montant emprunté" name="capital" min="1" required defaultValue={p.capital ?? ''} />
          <Champ nom="Taux" name="taux" type="number" step="any" min="0" suffixe="%" required defaultValue={p.taux ?? ''} />
        </div>
        <Champ nom="Argent reçu le" name="debut" type="date" required defaultValue={p.debut || ''} />
        <div className="deux">
          <Champ
            nom="Durée avant le remboursement"
            suffixe="mois"
            name="moisDiffere"
            type="number"
            min="0"
            defaultValue={p.moisDiffere ?? 0}
            aide="Tu ne paies que les intérêts et l’assurance."
          />
          <Champ
            nom="Durée du remboursement"
            suffixe="mois"
            name="moisRemboursement"
            type="number"
            min="1"
            required
            defaultValue={p.moisRemboursement ?? ''}
          />
        </div>
        <div className="deux">
          <Nombre
            nom="Assurance avant le remboursement"
            name="assuranceDiffere"
            min="0"
            defaultValue={p.assuranceDiffere ?? ''}
          />
          <Nombre
            nom="Assurance pendant le remboursement"
            name="assuranceRemboursement"
            min="0"
            defaultValue={p.assuranceRemboursement ?? ''}
          />
        </div>
        <Champ
          nom="Mensualités d’avance à viser"
          name="moisCoussin"
          type="number"
          min="1"
          max="24"
          defaultValue={etat.profil.moisCoussin}
        />
        <label className="case">
          <input type="checkbox" name="verifie" defaultChecked={!!etat.pret && !p.aVerifier} />
          <span>J’ai comparé avec le tableau d’amortissement de ma banque</span>
        </label>
        <Bouton type="submit">Enregistrer</Bouton>
        {etat.pret && (
          <Bouton genre="texte danger" onClick={() => setSur(true)}>
            Retirer ce crédit
          </Bouton>
        )}
      </form>
      {sur && (
        <Feuille
          titre="Retirer le crédit ?"
          fermer={() => setSur(false)}
          pied={
            <>
              <Bouton genre="doux" onClick={() => setSur(false)}>
                Garder
              </Bouton>
              <Bouton
                genre="danger"
                onClick={() => {
                  setSur(false);
                  agir([{ t: 'fusionner', cle: 'pret', valeur: null }], 'Crédit retiré', [
                    { t: 'fusionner', cle: 'pret', valeur: etat.pret },
                  ]);
                }}
              >
                Retirer
              </Bouton>
            </>
          }
        >
          <p>Il ne comptera plus dans ton budget ni dans tes prévisions.</p>
        </Feuille>
      )}
    </>
  );
}

/** Recherche des noms inconnus dans l'annuaire public des entreprises. */
function Annuaire() {
  const { etat, ops } = useMagasin();
  const [attente, setAttente] = useState(false);
  const trouves = etat.commercants.filter((c) => c.nom);
  const reste = aIdentifier(etat, ops, 999).length;
  const actif = etat.preferences.annuaire !== false;
  const [vus, setVus] = useState(null);
  /** Un seul clic : le serveur cherche par paquets, on enchaîne jusqu'au dernier. */
  const chercher = async () => {
    setAttente(true);
    let t = 0;
    let n = 0;
    setVus({ n: 0, total: reste });
    for (let i = 0; i < 40; i++) {
      const r = await demander('/commercants/identifier');
      if (!r) break;
      t += r.annuaire.trouves;
      n += r.annuaire.cherches || 0;
      setVus({ n, total: reste });
      if (!r.annuaire.restants || !r.annuaire.cherches) break;
    }
    setAttente(false);
    setVus(null);
    if (n)
      avertir(
        `${n} ${n > 1 ? 'noms cherchés' : 'nom cherché'} : ${t} ${t > 1 ? 'reconnus' : 'reconnu'}, ${n - t} absent${n - t > 1 ? 's' : ''} de l’annuaire`,
      );
  };
  const absents = etat.commercants.filter((c) => !c.nom).length;
  return (
    <section>
      <Titre>Reconnaître les commerces</Titre>
      <p>
        Beaucoup de noms sont abrégés par la banque. Marge les compare à l’annuaire officiel des entreprises pour retrouver le
        vrai commerce, son adresse et sa catégorie.
      </p>
      <dl className="compte serre">
        <div>
          <dt>Reconnus</dt>
          <dd>{trouves.length}</dd>
        </div>
        <div>
          <dt>Absents de l’annuaire</dt>
          <dd>{absents}</dd>
        </div>
        <div>
          <dt>Pas encore cherchés</dt>
          <dd>{reste}</dd>
        </div>
      </dl>
      {actif && reste > 0 && (
        <Bouton genre="doux" attente={attente} onClick={chercher}>
          {vus ? `${vus.n} sur ${vus.total} cherchés…` : `Chercher les ${reste} d’un coup`}
        </Bouton>
      )}
      <p className="aide">
        Sinon, Marge en cherche quelques-uns à chaque lecture des banques. Un nom absent reste « à classer » : tu le ranges une
        fois, il s’en souvient.
      </p>
      <div className="bloc">
        <Interrupteur
          nom="Chercher dans l’annuaire public"
          aide="Marge y envoie le nom du commerce et tes départements, jamais un montant ni une date."
          actif={actif}
          onChange={(v) => agir([{ t: 'fusionner', cle: 'preferences', valeur: { annuaire: v } }])}
        />
        {actif && (
          <form className="carte-form" onSubmit={enregistrer('profil', 'Départements enregistrés')}>
            <Champ
              nom="Où tu dépenses le plus souvent"
              name="departement"
              maxLength={60}
              defaultValue={zones(etat.profil).join(', ')}
              placeholder="75, 77, 92"
              aide="Des numéros de département. Marge cherche d’abord là, toute l’Île-de-France comprise si tu y es, puis dans le reste de la France."
            />
            <Bouton type="submit" genre="doux">
              Enregistrer
            </Bouton>
          </form>
        )}
      </div>
    </section>
  );
}
function Regles() {
  const { etat, ops, date } = useMagasin();
  const [ouvert, setOuvert] = useState(null);
  // Ce que chaque règle attrape, avec le nom de la banque et celui que Marge affiche.
  const R = etat.regles
    .map((r) => {
      const L = ops.filter((o) => regleDe({ ...o, vraiNom: o.libelle }, [r]));
      const [o] = L;
      const affiche = o?.libelle || r.cle[0] + r.cle.slice(1).toLowerCase();
      return {
        r,
        L,
        affiche,
        banque: o && o.origine && cleCommercant(o.origine) !== cleCommercant(affiche) ? o.origine : '',
        cat: L.find((x) => x.regle === r.id)?.categorie || r.categorie,
      };
    })
    .sort((a, b) => (a.L[0]?.date < b.L[0]?.date ? 1 : -1));
  const x = ouvert && R.find((y) => y.r.id === ouvert);
  const suite = (y) =>
    [
      y.r.prix && `Seulement à ${eur(y.r.prix, 2)}`,
      y.L.length
        ? `${y.L.length} ${y.L.length > 1 ? 'opérations' : 'opération'}, la dernière le ${dateLisible(y.L[0].date, y.L[0].date.slice(0, 4) !== date.slice(0, 4))}`
        : 'N’a pas encore servi',
    ]
      .filter(Boolean)
      .join(', ');
  return (
    <>
      <p>
        Une règle dit : quand un paiement porte ce nom, il va toujours dans cette catégorie. Marge compare avec le nom écrit par
        la banque et avec celui qu’il affiche, donc renommer un commerce ne casse rien.
      </p>
      <section>
        <Titre>Tes règles</Titre>
        {R.length ? (
          <div className="liste">
            {R.map((y) => (
              <Ligne
                key={y.r.id}
                id={y.cat}
                titre={y.affiche}
                sous={suite(y)}
                droite={<span className="aide">{categorie(y.cat).nom}</span>}
                onClick={() => setOuvert(y.r.id)}
              />
            ))}
          </div>
        ) : (
          <p className="rien">
            Aucune règle pour l’instant. Il en naît une quand tu actives « Toujours ranger ce nom » sur une opération, ou quand tu
            réponds à une question de l’accueil.
          </p>
        )}
      </section>
      <Annuaire />
      {x && (
        <Feuille
          titre={x.affiche}
          fermer={() => setOuvert(null)}
          pied={
            <Bouton
              genre="texte danger"
              onClick={() => {
                setOuvert(null);
                agir(retirerRegle(ops, x.r), 'Règle supprimée, rien ne bouge dans l’historique', [
                  { t: 'poser', liste: 'regles', valeur: x.r },
                ]);
              }}
            >
              Supprimer la règle
            </Bouton>
          }
        >
          <dl className="compte">
            {x.banque && (
              <div className="long">
                <dt>Nom écrit par la banque</dt>
                <dd>{x.banque}</dd>
              </div>
            )}
            <div className="long">
              <dt>Nom affiché</dt>
              <dd>{x.affiche}</dd>
            </div>
          </dl>
          <ChoixCategorie
            nom="Va dans"
            value={x.cat}
            onChange={(e) =>
              agir([{ t: 'poser', liste: 'regles', valeur: { ...x.r, categorie: e.target.value } }], 'Règle modifiée', [
                { t: 'poser', liste: 'regles', valeur: x.r },
              ])
            }
          />
          <p>
            {x.r.sens === '+'
              ? 'Seulement quand l’argent rentre.'
              : x.r.sens === '-'
                ? 'Seulement pour les dépenses, pas pour les remboursements.'
                : ''}{' '}
            Ce que tu as rangé toi-même ne bouge jamais.
          </p>
          <p className="aide">
            Si tu la supprimes, les opérations déjà rangées restent où elles sont. Seules les prochaines ne suivront plus.
          </p>
        </Feuille>
      )}
    </>
  );
}

function Alertes() {
  const { etat, serveur } = useMagasin();
  const a = etat.preferences.alertes;
  const [attente, setAttente] = useState(false);
  const changer = (k) => (v) => agir([{ t: 'fusionner', cle: 'preferences', valeur: { alertes: { ...a, [k]: v } } }]);
  const possible = 'serviceWorker' in navigator && 'PushManager' in window;
  const iphone = /iPhone|iPad/.test(navigator.userAgent);
  const installee = matchMedia('(display-mode: standalone)').matches || navigator.standalone;
  const activer = async () => {
    setAttente(true);
    try {
      if (APERCU) throw new Error('apercu');
      if ((await Notification.requestPermission()) !== 'granted') {
        avertir('Les notifications sont bloquées pour Marge. Autorise-les dans les réglages de l’appareil.', { erreur: true });
        return;
      }
      const { cle } = await appel('/alertes/preparer', {});
      const s = await navigator.serviceWorker.ready;
      const abo = await s.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: cle });
      if (await demander('/alertes/abonner', { abonnement: abo.toJSON() }))
        await demander('/alertes/tester', {}, 'Une notification de test vient de partir');
    } catch (e) {
      avertir(e.message === 'apercu' ? 'Dans l’aperçu, les notifications ne sont pas reliées.' : expliquer(e.message), {
        erreur: true,
      });
    } finally {
      setAttente(false);
    }
  };
  return (
    <>
      <div className="bloc">
        <Interrupteur nom="Budget dépassé ou sur le point de l’être" actif={a.budget} onChange={changer('budget')} />
        <Interrupteur nom="Grosse dépense dans les 10 jours" actif={a.gros} onChange={changer('gros')} />
        <Interrupteur nom="Placement fictif terminé" actif={a.bourse} onChange={changer('bourse')} />
        <Interrupteur nom="Abonnement ou dépense à vérifier" actif={a.questions} onChange={changer('questions')} />
        <Interrupteur nom="Compte presque vide ou bientôt négatif" actif={a.solde} onChange={changer('solde')} />
        <Interrupteur nom="Crédit à payer dans 3 jours" actif={a.credit} onChange={changer('credit')} />
        <Interrupteur nom="Banque à reconnecter" actif={a.banque} onChange={changer('banque')} />
      </div>
      <form className="carte-form" onSubmit={enregistrer('preferences', 'Seuil enregistré')}>
        <Nombre
          nom="Me prévenir quand mes comptes passent sous"
          name="seuilSolde"
          min="0"
          defaultValue={etat.preferences.seuilSolde}
        />
        <Bouton type="submit" genre="doux">
          Enregistrer
        </Bouton>
      </form>
      <section>
        <Titre>Sur cet appareil</Titre>
        {BUREAU ? (
          <p>
            L’app Windows ne reçoit pas les notifications. Active-les sur ton téléphone, ou ouvre Marge dans Edge ou Chrome sur ce
            PC.
          </p>
        ) : IPHONE ? (
          <p>
            L’app iPhone ne reçoit pas les notifications : Apple les réserve aux développeurs qui paient un abonnement. Pour les
            avoir, ouvre aussi ton adresse dans Safari, puis Partager et « Sur l’écran d’accueil ». Active-les depuis cette icône.
          </p>
        ) : !possible && !APERCU ? (
          <p>
            {iphone && !installee
              ? 'Sur iPhone, ajoute d’abord Marge à l’écran d’accueil : bouton Partager, puis « Sur l’écran d’accueil ». Ouvre-la depuis son icône et reviens ici.'
              : 'Ce navigateur ne permet pas les notifications.'}
          </p>
        ) : (
          <>
            <p>
              {serveur.notifications.appareils
                ? `${serveur.notifications.appareils} ${serveur.notifications.appareils > 1 ? 'appareils reçoivent' : 'appareil reçoit'} les alertes.`
                : 'Les alertes s’affichent déjà dans l’app. Active-les aussi en notification.'}
            </p>
            <Bouton attente={attente} onClick={activer}>
              Activer les notifications ici
            </Bouton>
          </>
        )}
      </section>
    </>
  );
}

function Claude() {
  const { etat, ops, date, serveur } = useMagasin();
  const [cle, setCle] = useState(null);
  const [attente, setAttente] = useState(false);
  const [app, setApp] = useState(lieu);
  const ordinateur = !/iPhone|iPad|Android/.test(navigator.userAgent);
  const creer = async () => {
    setAttente(true);
    const r = await demander('/claude/cle');
    setAttente(false);
    if (r) setCle(r.cleClaude);
  };
  const copier = async () => {
    try {
      await navigator.clipboard.writeText(
        `Voici ma situation financière. Dis-moi ce qui compte le plus en ce moment et quoi faire, simplement.\n\n${resumer(etat, ops, date)}`,
      );
      avertir('Résumé copié. Colle-le dans une conversation avec Claude.');
    } catch {
      avertir('Copie impossible ici.', { erreur: true });
    }
  };
  const copierTexte = (t) => async () => {
    try {
      await navigator.clipboard.writeText(t);
      avertir('Consigne copiée');
    } catch {
      avertir('Copie impossible ici.', { erreur: true });
    }
  };
  return (
    <>
      <p>
        Relie Marge à ton compte Claude : tu lui poses une question depuis l’app Claude, sur PC ou iPhone, et il lit tes vrais
        chiffres. Ça passe par ton abonnement, sans API payante. Ces questions comptent dans tes limites habituelles.
      </p>
      {serveur.claude ? (
        <section>
          <Titre>Claude est autorisé</Titre>
          <p>
            Depuis le {dateLisible(serveur.claude.depuis, true)},{' '}
            {serveur.claude.dernier ? `dernière lecture le ${dateLisible(serveur.claude.dernier, true)}` : 'pas encore utilisé'}.
            Après une mise à jour de Marge, ouvre une nouvelle conversation : une conversation déjà ouverte garde l’ancienne liste
            d’outils.
          </p>
          <Bouton genre="texte danger" onClick={() => demander('/claude/retirer', {}, 'Claude n’a plus accès')}>
            Couper l’accès
          </Bouton>
        </section>
      ) : (
        <section>
          <Titre>Relier Claude</Titre>
          <ol className="etapes">
            <li>
              <p>Copie cette adresse :</p>
              <Copier nom="Adresse du serveur" texte={serveur.connecteur} />
            </li>
            <li>
              <p>
                Ouvre{' '}
                <a href="https://claude.ai/customize/connectors" target="_blank" rel="noreferrer">
                  les connecteurs de Claude
                </a>
                , choisis « Add custom connector », colle l’adresse et valide.
              </p>
            </li>
            <li>
              <p>Choisis « Connect ». Marge s’ouvre et te demande ton accord.</p>
            </li>
          </ol>
        </section>
      )}
      <div className="bloc">
        <Interrupteur
          nom="Claude peut ranger et budgéter"
          aide="Il peut aussi ranger un document et te laisser un conseil. Sinon, il lit seulement. Aucun virement possible."
          actif={etat.preferences.claudeEcrit}
          onChange={(v) => agir([{ t: 'fusionner', cle: 'preferences', valeur: { claudeEcrit: v } }])}
        />
      </div>
      <section>
        <Titre>Ce qu’il a fait</Titre>
        <Visites journal={serveur.claude?.journal?.slice(0, 5)} />
        {ops.some((o) => o.choixPar === 'claude') && (
          <a className="lien" href="#/operations/claude">
            Voir ce qu’il a rangé
          </a>
        )}
      </section>
      <section>
        <Titre>Sans que tu demandes</Titre>
        <p>
          Claude ne vit pas dans Marge : il vient quand tu lui parles, ou quand une tâche programmée chez lui se lance. Deux
          tâches suffisent : le rangement de chaque matin et le point de chaque semaine. Tu les vois et les coupes dans{' '}
          <a href="https://claude.ai/code/routines" target="_blank" rel="noreferrer">
            tes tâches Claude
          </a>
          .
        </p>
        <div className="actions">
          <Bouton genre="doux" onClick={copierTexte(RANGEMENT)}>
            Copier le rangement du jour
          </Bouton>
          <Bouton genre="doux" onClick={copierTexte(POINT)}>
            Copier le point de la semaine
          </Bouton>
        </div>
      </section>
      <section>
        <Titre>La page de discussion</Titre>
        <p>Une page privée de Claude, reliée à Marge. Elle s’ouvre avec le bouton « Discuter avec Claude » de Conseiller.</p>
        <Champ
          nom="Adresse de la page"
          type="url"
          placeholder="https://claude.ai/artifact/…"
          defaultValue={pageClaude(etat)}
          onBlur={(e) => {
            const v = e.target.value.trim();
            if (v === pageClaude(etat)) return;
            if (v && !/^https:\/\/claude\.ai\/[\w/-]+$/.test(v)) {
              avertir('L’adresse doit commencer par https://claude.ai/', { erreur: true });
              return;
            }
            agir(
              [{ t: 'fusionner', cle: 'preferences', valeur: { pageClaude: v } }],
              v ? 'Discussion reliée' : 'Discussion retirée',
            );
          }}
        />
      </section>
      {ordinateur && (
        <section>
          <Titre>Où s’ouvrent tes questions</Titre>
          <Choix
            nom="Où ouvrir Claude"
            options={[
              ['web', 'Le navigateur'],
              ['app', 'L’app Claude'],
            ]}
            valeur={app ? 'app' : 'web'}
            onChange={(v) => {
              setApp(v === 'app');
              choisirLieu(v);
            }}
          />
        </section>
      )}
      <details>
        <summary>Relier avec une clé</summary>
        <p>À utiliser seulement si l’app te demande un en-tête d’autorisation.</p>
        {cle ? (
          <>
            <Copier nom="En-tête Authorization" texte={`Bearer ${cle}`} />
            <p className="attention">Cette clé ne s’affichera plus. Ne la colle jamais dans une conversation.</p>
          </>
        ) : (
          <Bouton genre="doux" attente={attente} onClick={creer}>
            Créer une clé
          </Bouton>
        )}
      </details>
      <section>
        <Titre>Ce que Claude doit savoir sur toi</Titre>
        <form className="carte-form" onSubmit={enregistrer('profil', 'Noté, Claude le lira avant de répondre')}>
          <Champ
            nom="En quelques mots"
            name="presentation"
            multiligne={4}
            maxLength={800}
            defaultValue={etat.profil.presentation || ''}
            placeholder="Étudiant en master, je vis chez mes parents. Je cherche une alternance pour septembre."
            aide="Études, travail, logement, projets. Pas de mot de passe ni de numéro de compte."
          />
          <Bouton type="submit" genre="doux">
            Enregistrer
          </Bouton>
        </form>
      </section>
      <section>
        <Titre>Sans connexion</Titre>
        <p>
          Copie un résumé de tes finances et colle-le dans une conversation. Il contient des totaux et des noms de commerçants,
          aucun numéro de compte.
        </p>
        <Bouton genre="doux" onClick={copier}>
          Copier mon résumé
        </Bouton>
      </section>
    </>
  );
}

const Apparence = () => {
  const { etat } = useMagasin();
  return (
    <section>
      <Titre>Luminosité</Titre>
      <p className="phrase">Le mode automatique suit celui de ton appareil.</p>
      <Choix
        nom="Thème"
        options={[
          ['auto', 'Automatique'],
          ['clair', 'Clair'],
          ['sombre', 'Sombre'],
        ]}
        valeur={etat.preferences.theme}
        onChange={(theme) => agir([{ t: 'fusionner', cle: 'preferences', valeur: { theme } }])}
      />
    </section>
  );
};

function Securite() {
  const { serveur } = useMagasin();
  const [attente, setAttente] = useState(false);
  const f = useRef(null);
  const [erreur, setErreur] = useState('');
  const visage = async () => {
    setAttente(true);
    try {
      const { options, defi } = await appel('/cle/options-ajout', {});
      await demander(
        '/cle/ajouter',
        { defi, reponse: await startRegistration({ optionsJSON: options }) },
        'Cet appareil peut ouvrir Marge',
      );
    } catch (e) {
      avertir(
        e.message === 'apercu'
          ? 'Dans l’aperçu, cette partie n’est pas reliée.'
          : e.name === 'NotAllowedError'
            ? 'La vérification a été annulée.'
            : e.name === 'InvalidStateError'
              ? 'Cet appareil est déjà enregistré.'
              : expliquer(e.message),
        { erreur: true },
      );
    }
    setAttente(false);
  };
  const mdp = async (e) => {
    e.preventDefault();
    const v = valeurs(e.target);
    if (v.nouveau.length < 12) return setErreur('Choisis au moins 12 caractères.');
    setErreur('');
    if (
      await demander(
        '/mot-de-passe',
        { ancien: v.ancien, nouveau: v.nouveau },
        'Mot de passe changé. Les autres appareils, le widget et Claude sont déconnectés',
      )
    )
      f.current.reset();
  };
  return (
    <>
      <section>
        <Titre>Face ID et Windows Hello</Titre>
        {IPHONE ? (
          <p>L’app iPhone demande Face ID ou ton code quand tu l’ouvres, et après une minute d’absence. Rien à activer ici.</p>
        ) : (
          <p>Ouvre Marge avec ton visage, ton doigt ou le code de ton PC. À activer sur chaque appareil.</p>
        )}
        {serveur.cles.length > 0 && <p className="aide">Retire ceux que tu ne reconnais pas ou que tu n’as plus.</p>}
        {serveur.cles.length > 0 && (
          <div className="liste">
            {serveur.cles.map((c) => (
              <div className="ligne" key={c.id}>
                <span className="ligne-texte">
                  <span className="ligne-titre">{c.nom}</span>
                  <span className="ligne-sous">Ajouté le {dateLisible(c.depuis, true)}</span>
                </span>
                <Bouton genre="texte danger" onClick={() => demander('/cle/retirer', { id: c.id }, 'Appareil retiré')}>
                  Retirer
                </Bouton>
              </div>
            ))}
          </div>
        )}
        {!IPHONE && (
          <Bouton attente={attente} onClick={visage}>
            Activer sur cet appareil
          </Bouton>
        )}
      </section>
      <section>
        <Titre>Appareils connectés</Titre>
        <div className="liste">
          {serveur.appareils.map((a) => (
            <div className="ligne" key={a.id}>
              <span className="ligne-texte">
                <span className="ligne-titre">{a.nom}</span>
                <span className="ligne-sous">
                  {a.ici
                    ? 'Celui-ci'
                    : `Depuis le ${new Date(a.debut).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long' })}`}
                </span>
              </span>
            </div>
          ))}
        </div>
        <div className="actions">
          {serveur.appareils.length > 1 && (
            <Bouton genre="doux" onClick={() => demander('/appareils/deconnecter', {}, 'Les autres appareils sont déconnectés')}>
              Déconnecter les autres
            </Bouton>
          )}
          <Bouton
            genre="texte"
            onClick={async () => {
              if (await demander('/deconnexion')) location.assign('/');
            }}
          >
            Me déconnecter
          </Bouton>
        </div>
      </section>
      <section>
        <Titre>Mot de passe</Titre>
        <form ref={f} className="carte-form" onSubmit={mdp}>
          <Champ nom="Actuel" name="ancien" type="password" autoComplete="current-password" required />
          <Champ
            nom="Nouveau"
            name="nouveau"
            type="password"
            autoComplete="new-password"
            required
            aide="12 caractères au moins. Les autres appareils, le widget et Claude devront se reconnecter."
            erreur={erreur}
          />
          <Bouton type="submit" genre="doux">
            Changer
          </Bouton>
        </form>
      </section>
    </>
  );
}

/** Compte par compte : ce qui est là, ce qui manque, et si les opérations expliquent le solde donné par la banque. */
function Sante() {
  const { etat, ops, date } = useMagasin();
  const S = useMemo(() => santeDesDonnees(etat, ops, date), [etat, ops, date]);
  const [doublons, setDoublons] = useState(false);
  if (!ops.length) return null;
  const loin = (d) => d.slice(0, 4) !== date.slice(0, 4);
  const constat = (c) =>
    !c.controle
      ? c.lue
        ? ['attente', 'Contrôle en cours']
        : ['', '']
      : c.controle.ecart === 0
        ? ['bon', 'Juste au centime']
        : ['ecart', `Écart de ${eur(c.controle.ecart, 2)}`];
  return (
    <section>
      <Titre>Tes données sont-elles complètes ?</Titre>
      <div className="liste">
        {S.comptes
          .filter((c) => c.nb)
          .map((c) => {
            const [etatC, mot] = constat(c);
            return (
              <div key={c.id} className="ligne sante">
                <Marque nom={c.nom} />
                <span className="ligne-texte">
                  <span className="ligne-titre">{c.nom}</span>
                  <span className="ligne-sous">
                    {c.nb.toLocaleString('fr-FR')} opérations, du {dateLisible(c.du, loin(c.du))} au{' '}
                    {dateLisible(c.au, loin(c.au))}
                  </span>
                  {c.vides.length > 0 && (
                    <span className="ligne-sous erreur">
                      Rien en{' '}
                      {c.vides
                        .slice(0, 3)
                        .map((m) => nomMois(m, true))
                        .join(', ')}
                      {c.vides.length > 3 ? ` et ${c.vides.length - 3} autres mois` : ''} : il manque peut-être un relevé.
                    </span>
                  )}
                </span>
                {mot && <span className={`verdict-donnees ${etatC}`}>{mot}</span>}
              </div>
            );
          })}
      </div>
      <p className="aide">
        « Juste au centime » : entre deux lectures, les opérations expliquent exactement le solde de ta banque. Le contrôle
        démarre après trois jours de lecture.
      </p>
      {S.doublons.length > 0 && (
        <>
          <p className="attention">
            {S.doublons.length > 1
              ? `${S.doublons.length} dépenses sont peut-être comptées`
              : 'Une dépense est peut-être comptée'}{' '}
            deux fois : même jour, même montant, même nom, arrivées par la banque et par un fichier.
            <Bouton genre="doux" onClick={() => setDoublons(true)}>
              Les voir
            </Bouton>
          </p>
          {doublons && (
            <Feuille titre="Comptées deux fois ?" fermer={() => setDoublons(false)}>
              <p className="aide">
                Retire la copie si c’est bien le même achat. Deux vrais achats identiques le même jour, ça existe aussi.
              </p>
              <div className="liste">
                {S.doublons.map((L) => {
                  const x = L.find((o) => (o.source || 'fichier') !== 'banque') || L[1];
                  return (
                    <Ligne
                      key={x.id}
                      id={x.categorie}
                      titre={x.libelle}
                      sous={dateLisible(x.date, true)}
                      droite={eur(x.montant, 2)}
                      sousDroite="Retirer la copie"
                      onClick={() =>
                        agir([{ t: 'retirerOp', id: x.id }], 'Copie retirée', [
                          { t: 'ajouterOps', lignes: [etat.operations.find((o) => o.id === x.id)] },
                        ])
                      }
                    />
                  );
                })}
              </div>
            </Feuille>
          )}
        </>
      )}
      {S.aClasser > 0 && (
        <a className="renvoi" href="#/operations/trier">
          <span>
            <b>{S.aClasser} opérations à classer</b>
            <span>Sur les 12 derniers mois</span>
          </span>
          <ChevronRight size={18} aria-hidden />
        </a>
      )}
    </section>
  );
}
function Donnees() {
  const { etat, serveur, date, ops } = useMagasin();
  const f = useRef(null);
  const [sur, setSur] = useState(null);
  const telecharger = (nom, texte, type) => {
    if (APERCU) return avertir('Dans l’aperçu, le téléchargement n’est pas relié.', { erreur: true });
    const a = Object.assign(document.createElement('a'), {
      href: URL.createObjectURL(new Blob([texte], { type })),
      download: nom,
    });
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 5000);
    return null;
  };
  const csv = () => telecharger(`marge-operations-${date}.csv`, versCSV(etat, ops), 'text/csv');
  const lire = async (x) => {
    if (!x) return;
    try {
      const e = lireSauvegarde(await x.text());
      setSur({
        titre: 'Remplacer tes données ?',
        texte: `Cette sauvegarde contient ${e.comptes.length} comptes et ${e.operations.length} opérations. Elle remplacera ce qui est dans Marge.`,
        bouton: 'Remplacer',
        faire: () => agir([{ t: 'restaurer', etat: e }], 'Sauvegarde restaurée'),
      });
    } catch {
      avertir('Ce fichier n’est pas une sauvegarde Marge.', { erreur: true });
    }
  };
  const n = (x, nom) => (x ? `${x} ${nom}${x > 1 ? 's' : ''}` : 'Aucun');
  const contenu = [
    ['Revenu', etat.profil.revenu ? `${eur(etat.profil.revenu)} par mois` : 'À indiquer'],
    ['Crédit', etat.pret?.capital ? eur(etat.pret.capital) : 'Aucun'],
    ['Comptes', n(etat.comptes.length, 'compte')],
    ['Placements', n(etat.placements.length, 'placement')],
    ['Dépenses fixes', etat.charges.length || 'Aucune'],
    ['Opérations', ops.length || 'Aucune'],
  ];
  return (
    <>
      <section>
        <Titre>Dans l’app aujourd’hui</Titre>
        <dl className="compte">
          {contenu.map(([a, b]) => (
            <div key={a}>
              <dt>{a}</dt>
              <dd>{b}</dd>
            </div>
          ))}
        </dl>
      </section>
      <Sante />
      <section>
        <Titre>Emporter mes données</Titre>
        <p>La sauvegarde n’est pas chiffrée : range-la dans un endroit sûr.</p>
        <div className="actions">
          <Bouton onClick={() => telecharger(`marge-${date}.json`, ecrireSauvegarde(etat, date), 'application/json')}>
            Télécharger une sauvegarde
          </Bouton>
          <Bouton genre="doux" onClick={csv}>
            Opérations pour Excel
          </Bouton>
        </div>
      </section>
      <section>
        <Titre>Reprendre une sauvegarde</Titre>
        <div className="actions">
          <Bouton genre="doux" onClick={() => f.current.click()}>
            Choisir un fichier
          </Bouton>
        </div>
        <input
          ref={f}
          type="file"
          accept=".json,application/json"
          hidden
          aria-label="Sauvegarde"
          onChange={(e) => {
            lire(e.target.files[0]);
            e.target.value = '';
          }}
        />
        {serveur.copies.length > 0 && (
          <>
            <p className="aide">Copies automatiques, une par jour où tes données changent :</p>
            <div className="liste">
              {serveur.copies.map((d) => (
                <Ligne
                  key={d}
                  titre={dateLisible(d, true)}
                  droite={<span className="aide">Restaurer</span>}
                  onClick={() =>
                    setSur({
                      titre: `Revenir au ${dateLisible(d)} ?`,
                      texte: 'Tes données reprendront l’état du début de cette journée.',
                      bouton: 'Revenir',
                      faire: () => demander('/copies/restaurer', { date: d }, 'Copie restaurée'),
                    })
                  }
                />
              ))}
            </div>
          </>
        )}
      </section>
      <section>
        <Titre>Repartir de zéro</Titre>
        <Bouton
          genre="texte danger"
          onClick={() =>
            setSur({
              titre: 'Tout effacer ?',
              texte:
                'Comptes, opérations, budget et crédit disparaîtront de Marge. Télécharge une sauvegarde avant si tu hésites.',
              bouton: 'Tout effacer',
              danger: true,
              faire: () => agir([{ t: 'restaurer', etat: { ...coffreVide(), banques: etat.banques } }], 'Tout est effacé'),
            })
          }
        >
          Effacer toutes mes données
        </Bouton>
      </section>
      {sur && (
        <Feuille
          titre={sur.titre}
          fermer={() => setSur(null)}
          pied={
            <>
              <Bouton genre="doux" onClick={() => setSur(null)}>
                Annuler
              </Bouton>
              <Bouton
                genre={sur.danger ? 'danger' : 'plein'}
                onClick={() => {
                  const x = sur;
                  setSur(null);
                  x.faire();
                }}
              >
                {sur.bouton}
              </Bouton>
            </>
          }
        >
          <p>{sur.texte}</p>
        </Feuille>
      )}
    </>
  );
}

/** Qui fait quoi, et quand. Les règles de calcul sont celles du moteur, écrites en clair. */
function Emploi() {
  const B = ({ titre, children }) => (
    <details>
      <summary>{titre}</summary>
      <div className="reponse">{children}</div>
    </details>
  );
  return (
    <>
      <p>Ce qui se fait tout seul, ce que tu fais, et comment Marge compte.</p>
      <section>
        <Titre>Tout seul</Titre>
        <div className="guides">
          <B titre="Lire tes banques">
            <p>
              Quand tu ouvres l’app, si la dernière lecture a plus de 3 heures. Et deux fois par jour sans toi, vers 6 h et 17 h
              (7 h et 18 h l’été). Le bouton en haut de l’accueil relit tout de suite.
            </p>
            <p>
              La banque ne prévient pas Marge : c’est Marge qui va voir. Une dépense apparaît donc à la lecture suivante, d’abord
              « en attente », puis avec son vrai nom.
            </p>
          </B>
          <B titre="Garder l’historique">
            <p>
              Rien n’est effacé. Chaque lecture relit les 10 derniers jours, ajoute ce qui est nouveau et remplace une opération
              seulement si la banque a changé son nom ou son montant de quelques centimes. Ta catégorie et ta note restent, même
              si tu supprimes une règle.
            </p>
          </B>
          <B titre="Ranger">
            <p>
              Marge range seulement ce qu’il reconnaît avec certitude : ta propre règle, ce que dit la banque, une marque connue,
              le registre des entreprises. S’il hésite, la dépense reste « À classer » avec une idée, et c’est toi qui décides.
            </p>
          </B>
          <B titre="Surveiller, prévenir">
            <p>
              Marge repère les abonnements, suit tes budgets et t’envoie les alertes choisies dans Réglages, Alertes. Il cherche
              aussi le cours de tes placements une fois par jour.
            </p>
          </B>
        </div>
      </section>
      <section>
        <Titre>À toi</Titre>
        <div className="guides">
          <B titre="Chaque semaine, 2 minutes">
            <p>
              Ouvre « Tout ranger d’un trait » dans Opérations : un commerce à la fois, un geste par réponse. Puis ajoute une note
              aux dépenses dont le nom ne dit rien.
            </p>
          </B>
          <B titre="À la fin du mois, 5 minutes">
            <p>Prépare le budget du mois suivant dans Budget. Marge propose, tu ajustes. Regarde le point du mois.</p>
          </B>
          <B titre="Tous les trois mois">
            <p>
              Mets à jour tes livrets et ton épargne salariale dans Comptes : aucune banque ne les transmet. Redonne ton accord
              aux banques quand Marge te le demande.
            </p>
          </B>
          <B titre="Quand ta vie change">
            <p>Un contrat, un loyer, un voyage : ajoute-le dans Prévisions avec ses dates.</p>
          </B>
        </div>
      </section>
      <section>
        <Titre>Claude</Titre>
        <div className="guides">
          <B titre="Quand intervient-il ?">
            <p>
              Quand tu lui parles, et à l’heure des tâches programmées dans Claude : chaque jour pour ranger, chaque semaine pour
              le point. Entre-temps, il ne voit rien. Ses visites sont dans Réglages, Claude.
            </p>
          </B>
          <B titre="Peut-il défaire ce que j’ai rangé ?">
            <p>Non. Une opération rangée par toi n’est jamais changée par une tâche automatique.</p>
          </B>
          <B titre="Que voit-il ?">
            <p>
              D’abord un résumé : soldes, budget, crédit, prévision, dates importantes, notes. Puis, si la question le demande,
              des opérations, un document rangé dans Marge ou un mois précis. Il ne lit pas ton Drive par Marge, sauf si tu lui
              demandes et qu’il y est relié de son côté.
            </p>
          </B>
          <B titre="Que peut-il changer ?">
            <p>
              Ranger, annoter, proposer un budget, ajouter une tâche, si tu l’y autorises dans Réglages, Claude. Jamais un
              virement.
            </p>
          </B>
        </div>
      </section>
      <section>
        <Titre>Comment Marge compte</Titre>
        <div className="guides">
          <B titre="Ce qu’il te reste à dépenser">
            <p>
              Le plus petit de trois montants : ce que permet ton revenu du mois, ce que permettent tes comptes, et ce qui doit
              tenir jusqu’à la prochaine paie. Le crédit, les dépenses fixes à venir et l’épargne prévue sont déjà retirés.
            </p>
            <p>
              Il peut dépasser ce qui reste dans ton budget : la différence est ta marge, l’argent que tu n’as prévu dans aucune
              catégorie. L’accueil te le dit alors sous le montant.
            </p>
          </B>
          <B titre="Les budgets">
            <p>
              Un budget est ce que tu t’autorises pendant un mois. Il repart à zéro le 1er : ce qui n’est pas dépensé reste sur
              ton compte, il ne s’ajoute pas au mois suivant. Il vaut pour son mois et les suivants, jusqu’à ce que tu en fasses
              un autre. Voyages, cadeaux et impôts se prévoient avec une cagnotte.
            </p>
          </B>
          <B titre="La proposition de budget">
            <p>
              Elle part de six mois de ta vie, en écartant le mois le plus cher de chaque catégorie. Dès que tu as deux mois
              complets avec ton nouveau revenu, elle se base sur eux.
            </p>
          </B>
          <B titre="Les abonnements payés à l’année">
            <p>Ils comptent leur part chaque mois dans le budget. La prévision, elle, compte le montant entier à sa date.</p>
          </B>
          <B titre="Les virements entre tes comptes">
            <p>Ils ne sont ni une dépense ni un revenu. L’argent envoyé sur un livret compte comme mis de côté.</p>
          </B>
          <B titre="La carte PASS">
            <p>Ses achats sont prélevés sur ton compte. Marge les montre avec le nom du magasin et ne les compte qu’une fois.</p>
          </B>
          <B titre="Les revenus pas encore signés">
            <p>
              Ils comptent dans la prévision, jamais dans ce que tu peux dépenser ni dans ta réserve. La prévision donne toujours
              le résultat sans eux.
            </p>
          </B>
          <B titre="Les prévisions">
            <p>
              Les mois à venir suivent ton budget. Sans budget, elles reprennent tes derniers mois complets, en écartant ceux
              passés à l’étranger.
            </p>
            <p>
              Si ton budget est nettement plus bas que ce que tu dépenses d’habitude, Marge te le dit et montre l’autre courbe.
            </p>
            <p>
              Pour le mois en cours, seul ce qui reste à venir est compté : une paie déjà reçue ou un achat prévu déjà payé n’y
              sont plus.
            </p>
            <p>
              Tant qu’une alternance n’est pas signée, Prévisions compare les deux cas. Sans elle, tu peux ajouter le prix de
              l’école, un loyer, un report du crédit et un second prêt. Ta courbe et ton budget ne bougent pas.
            </p>
          </B>
        </div>
      </section>
    </>
  );
}

/** Les apps Windows et iPhone écoutent cette adresse, qui n'existe pas ailleurs, et montrent leur écran d'adresse. */
const CHANGER_ADRESSE = 'https://changer.palier.invalid/';
function AppInstallee() {
  return (
    <section>
      <Titre>Adresse ouverte</Titre>
      <p>Cette app affiche ce qui se trouve à cette adresse. Changer d’adresse n’efface rien.</p>
      <p className="adresse-app">{location.host}</p>
      <a className="bouton doux" href={CHANGER_ADRESSE}>
        Changer d’adresse
      </a>
    </section>
  );
}

const SECTIONS = [
  [
    'banques',
    'Banques',
    Landmark,
    Banques,
    (m) =>
      m.etat.banques.length ? `${m.etat.banques.length} ${m.etat.banques.length > 1 ? 'reliées' : 'reliée'}` : 'Aucune reliée',
  ],
  ['credit', 'Crédit', GraduationCap, Credit, (m) => (m.etat.pret?.capital ? eur(m.etat.pret.capital) : 'Aucun')],
  ['documents', 'Documents', FileText, Documents, (m) => (m.etat.documents.length ? `${m.etat.documents.length}` : 'Aucun')],
  ['regles', 'Règles', Tags, Regles, (m) => (m.etat.regles.length ? `${m.etat.regles.length}` : 'Aucune')],
  ['alertes', 'Alertes', Bell, Alertes, () => ''],
  ['widget', 'Widget iPhone', Smartphone, Widget, (m) => (m.serveur?.widget ? 'Autorisé' : '')],
  ['claude', 'Claude', MessageCircle, Claude, (m) => (m.serveur?.claude ? 'Autorisé' : 'Pas relié')],
  [
    'apparence',
    'Apparence',
    Palette,
    Apparence,
    (m) => ({ auto: 'Automatique', clair: 'Clair', sombre: 'Sombre' })[m.etat.preferences.theme],
  ],
  ['securite', 'Sécurité', ShieldCheck, Securite, () => ''],
  ...(BUREAU ? [['windows', 'App Windows', Monitor, AppInstallee, () => '']] : []),
  ...(IPHONE ? [['iphone', 'App iPhone', Smartphone, AppInstallee, () => '']] : []),
  ['donnees', 'Mes données', Database, Donnees, () => ''],
  ['emploi', 'Mode d’emploi', BookOpen, Emploi, () => ''],
];
const FAMILLES = [
  ['Ton argent', ['banques', 'credit', 'regles', 'documents', 'donnees']],
  ['L’app', ['alertes', 'widget', 'apparence', 'securite', 'windows', 'iphone']],
  ['Aide', ['claude', 'emploi']],
];
const Menu = ({ ici, detail }) => {
  const m = useMagasin();
  return (
    <nav className="menu-reglages" aria-label="Réglages">
      {FAMILLES.map(([famille, ids]) => (
        <div key={famille} className="famille">
          <h3>{famille}</h3>
          <div>
            {SECTIONS.filter(([k]) => ids.includes(k))
              .sort((x, y) => ids.indexOf(x[0]) - ids.indexOf(y[0]))
              .map(([k, nom, I, , etat]) => (
                <a key={k} href={`#/reglages/${k}`} aria-current={k === ici ? 'page' : undefined}>
                  <I size={20} strokeWidth={1.75} aria-hidden />
                  <span>{nom}</span>
                  {detail && (
                    <>
                      <span className="aide">{etat(m)}</span>
                      <ChevronRight size={18} aria-hidden className="chevron" />
                    </>
                  )}
                </a>
              ))}
          </div>
        </div>
      ))}
    </nav>
  );
};
/** Sur téléphone : une liste, puis une page par section. */
export function Reglages({ suite }) {
  const s = SECTIONS.find((x) => x[0] === suite[0]);
  const S = s?.[3];
  if (!s)
    return (
      <div className="volet">
        <header className="tete">
          <h1>Réglages</h1>
        </header>
        <Menu detail />
      </div>
    );
  return (
    <div className="reglages-page" key={s[0]}>
      <a className="retour" href="#/reglages">
        <ChevronLeft size={20} aria-hidden />
        Réglages
      </a>
      <h1 className="grand-titre">{s[1]}</h1>
      <S />
    </div>
  );
}
/** Sur ordinateur : une fenêtre au-dessus de la page, pour ne pas la confondre avec les autres onglets. */
export function FenetreReglages({ suite, fermer }) {
  const s = SECTIONS.find((x) => x[0] === suite[0]) || SECTIONS[0];
  const S = s[3];
  const r = useRef(null);
  const f = useRef(fermer);
  f.current = fermer;
  useEffect(() => {
    const d = r.current;
    if (!d.open) d.showModal();
    d.focus(); // sinon le navigateur entoure le premier lien, et deux rubriques semblent choisies
    return () => d.open && d.close();
  }, []);
  return (
    <dialog
      ref={r}
      tabIndex={-1}
      className="fenetre"
      aria-label="Réglages"
      onCancel={(e) => {
        if (e.target !== r.current) return;
        e.preventDefault();
        f.current();
      }}
      onMouseDown={(e) => {
        if (e.target === r.current) f.current();
      }}
    >
      <div className="fenetre-corps">
        <div className="fenetre-menu">
          <h2>Réglages</h2>
          <Menu ici={s[0]} />
        </div>
        <div className="fenetre-page" key={s[0]}>
          <header>
            <h2 className="grand-titre">{s[1]}</h2>
            <button type="button" className="rond" aria-label="Fermer les réglages" onClick={() => f.current()}>
              <X size={22} aria-hidden />
            </button>
          </header>
          <div className="reglages-page">
            <S />
          </div>
        </div>
      </div>
    </dialog>
  );
}
