import {
  ChartCandlestick,
  ChartNoAxesColumn,
  ChartSpline,
  House,
  MessageCircle,
  PanelLeftClose,
  PanelLeftOpen,
  ReceiptText,
  Scale,
  Settings,
  WalletCards,
  X,
} from 'lucide-react';
import { flushSync } from 'react-dom';
import { Component, Fragment, lazy, Suspense, useEffect, useRef, useState } from 'react';
import { APERCU, fermerAvis, useMagasin } from './magasin.js';
import { Accueil } from './pages/accueil.jsx';
import { Acces, Panne, Configurer } from './pages/acces.jsx';
import { ouvertes } from './moteur/taches.js';
import { useLarge } from './composants/ui.jsx';
import { RetourBanque } from './pages/banques.jsx';
import { Autoriser } from './pages/autoriser.jsx';

/* L'accueil arrive tout de suite. Les autres pages suivent dès que l'appareil est tranquille, pour s'ouvrir sans attente, même hors ligne. */
const attendues = [];
const plusTard = (charger, nom) => {
  attendues.push(charger);
  return lazy(() => charger().then((m) => ({ default: m[nom] })));
};
const Operations = plusTard(() => import('./pages/operations.jsx'), 'Operations');
const Budget = plusTard(() => import('./pages/budget.jsx'), 'Budget');
const Comptes = plusTard(() => import('./pages/comptes.jsx'), 'Comptes');
const Bilan = plusTard(() => import('./pages/bilan.jsx'), 'Bilan');
const Previsions = plusTard(() => import('./pages/previsions.jsx'), 'Previsions');
const Conseiller = plusTard(() => import('./pages/conseiller.jsx'), 'Conseiller');
const Regler = plusTard(() => import('./pages/regler.jsx'), 'Regler');
const Bourse = plusTard(() => import('./pages/bourse.jsx'), 'Bourse');
const Reglages = plusTard(() => import('./pages/reglages.jsx'), 'Reglages');
const FenetreReglages = plusTard(() => import('./pages/reglages.jsx'), 'FenetreReglages');

const PAGES = {
  '': [House, 'Accueil', Accueil],
  operations: [ReceiptText, 'Opérations', Operations],
  budget: [ChartNoAxesColumn, 'Budget', Budget],
  previsions: [ChartSpline, 'Prévisions', Previsions],
  bilan: [Scale, 'Bilan', Bilan],
  comptes: [WalletCards, 'Comptes', Comptes],
  bourse: [ChartCandlestick, 'Bourse', Bourse],
  conseiller: [MessageCircle, 'Conseiller', Conseiller],
  regler: [MessageCircle, 'À régler', Regler],
};
// À régler est un onglet de Conseiller. Sur téléphone, la barre du bas garde cinq entrées : Prévisions, Bilan et Bourse passent en onglets.
const BARRE = ['', 'operations', 'budget', 'comptes', 'conseiller'];
const DANS = { previsions: 'budget', bilan: 'operations', bourse: 'comptes', regler: 'conseiller' };
const TOUJOURS = new Set(['regler']);
/** Les mêmes paires sur ordinateur et sur téléphone : ce qui est passé, ce qui vient, ce que tu as. */
const GROUPES = [
  ['', ['']],
  ['Passé', ['operations', 'bilan']],
  ['À venir', ['budget', 'previsions']],
  ['Ce que tu as', ['comptes', 'bourse']],
  ['Aide', ['conseiller']],
];
const ANCIENS = { patrimoine: 'comptes', periodes: 'bilan' };
const REPLI = 'palier-menu';
const lire = () => {
  const [p, ...r] = decodeURIComponent(location.hash.replace(/^#\/?/, '')).split('/');
  return p === 'reglages' && r[0] === 'revenus'
    ? ['previsions', 'revenu']
    : p === 'documents'
      ? ['reglages', 'documents', ...r]
      : p === 'periodes'
        ? ['bilan', 'periodes', ...r]
        : [ANCIENS[p] || p, ...r];
};
export const aller = (chemin) => {
  location.hash = `/${chemin}`;
};
/** Le M de Marge. Sa dernière jambe, détachée, est la part qui reste. */
export const Logo = ({ taille = 28 }) => (
  <svg className="logo" width={taille} height={taille} viewBox="96 102 320 320" aria-hidden>
    <path d="M140 376V148L256 296L372 148" />
    <path className="reste" d="M372 290V376" />
  </svg>
);

/** La barre d'état du téléphone prend la couleur du fond, y compris quand le thème choisi n'est pas celui de l'appareil. */
const peindreBarre = () => {
  if (APERCU) return;
  const toile = getComputedStyle(document.documentElement).getPropertyValue('--toile').trim();
  for (const x of document.querySelectorAll('meta[name=theme-color]')) x.content = toile;
};
/** Message court. Affiché au-dessus de tout, même d'une feuille ouverte. */
function Avis({ avis }) {
  const r = useRef(null);
  useEffect(() => {
    try {
      r.current.showPopover();
    } catch {
      /* navigateur ancien : le message reste affiché dans la page */
    }
  }, []);
  return (
    <div ref={r} popover="manual" className={`avis${avis.erreur ? ' probleme' : ''}`} role={avis.erreur ? 'alert' : 'status'}>
      <span>{avis.texte}</span>
      {avis.annuler && (
        <button type="button" onClick={avis.annuler}>
          Annuler
        </button>
      )}
      {avis.recharger && (
        <button type="button" onClick={() => location.reload()}>
          Recharger
        </button>
      )}
      <button type="button" className="avis-fermer" aria-label="Fermer ce message" onClick={fermerAvis}>
        <X size={18} aria-hidden />
      </button>
    </div>
  );
}

/** Une page qui casse ne doit jamais emporter toute l'app : le menu reste, et rien n'est perdu. */
class Filet extends Component {
  state = { erreur: null };
  static getDerivedStateFromError(erreur) {
    return { erreur };
  }
  render() {
    return this.state.erreur ? (
      <div className="page">
        <section>
          <h1>Cette page a un souci</h1>
          <p className="phrase">
            Tes données ne sont pas touchées. Recharge la page. Si ça recommence, le détail ci-dessous aidera à corriger.
          </p>
          <p className="texte-brut">{String(this.state.erreur?.message || this.state.erreur).slice(0, 300)}</p>
          <button type="button" className="bouton plein" onClick={() => location.reload()}>
            Recharger
          </button>
        </section>
      </div>
    ) : (
      this.props.children
    );
  }
}
export function App() {
  const m = useMagasin();
  const [route, setRoute] = useState(lire);
  const { theme } = m.etat.preferences;
  const page = useRef(route[0]);
  useEffect(() => {
    const f = () => {
      const n = lire();
      const poser = () => {
        setRoute(n);
        if (n[0] !== 'reglages') window.scrollTo(0, 0);
      };
      if (
        !document.startViewTransition ||
        n[0] === 'reglages' ||
        page.current === n[0] ||
        matchMedia('(prefers-reduced-motion: reduce)').matches
      )
        poser();
      else {
        const t = document.startViewTransition(() => flushSync(poser));
        t.ready.catch(() => {});
        t.finished.catch(() => {});
      }
      page.current = n[0];
    };
    addEventListener('hashchange', f);
    return () => removeEventListener('hashchange', f);
  }, []);
  useEffect(() => {
    const racine = document.documentElement;
    const systeme = matchMedia('(prefers-color-scheme: dark)');
    // L'aperçu suit aussi le thème choisi dans Claude, qu'il pose dans data-theme.
    const auto = () => ({ dark: 'sombre', light: 'clair' })[racine.dataset.theme] || (systeme.matches ? 'sombre' : 'clair');
    const f = () => {
      racine.dataset.mode = theme === 'auto' ? auto() : theme;
      peindreBarre();
    };
    f();
    systeme.addEventListener('change', f);
    const o = APERCU ? new MutationObserver(f) : null;
    o?.observe(racine, { attributes: true, attributeFilter: ['data-theme'] });
    return () => {
      systeme.removeEventListener('change', f);
      o?.disconnect();
    };
  }, [theme]);
  useEffect(() => {
    const f = (e) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        location.hash = '/operations/chercher';
        setTimeout(() => document.querySelector('.recherche input')?.focus(), 60);
      }
    };
    addEventListener('keydown', f);
    return () => removeEventListener('keydown', f);
  }, []);
  useEffect(() => {
    if (m.phase !== 'pret') return undefined;
    const t = setTimeout(() => attendues.forEach((f) => f().catch(() => {})), 600);
    return () => clearTimeout(t);
  }, [m.phase]);
  const [replie, setReplie] = useState(() => {
    try {
      return localStorage.getItem(REPLI) === 'oui';
    } catch {
      return false;
    }
  });
  const plier = () => {
    setReplie(!replie);
    try {
      localStorage.setItem(REPLI, replie ? 'non' : 'oui');
    } catch {
      /* préférence facultative */
    }
  };
  const large = useLarge('(min-width: 821px)');
  const derriere = useRef(['']);
  if (route[0] !== 'reglages') derriere.current = route;
  const [ici] = route;
  const fenetre = ici === 'reglages' && large; // sur ordinateur, les réglages s'ouvrent par-dessus la page où tu étais
  const [vue, ...suite] = fenetre ? derriere.current : route;
  const Page = vue === 'reglages' ? Reglages : PAGES[vue]?.[2] || Accueil;
  useEffect(() => {
    document.title =
      ici && (PAGES[ici]?.[1] || (ici === 'reglages' && 'Réglages'))
        ? `${ici === 'reglages' ? 'Réglages' : PAGES[ici][1]} - Marge`
        : 'Marge';
  }, [ici]);
  const avis = m.avis && <Avis avis={m.avis} key={m.avis.n} />;
  if (m.phase === 'chargement')
    return (
      <div className="plein-ecran" aria-busy="true">
        <Logo taille={64} />
      </div>
    );
  if (m.phase === 'panne') return <Panne texte={m.panne} />;
  if (m.phase === 'configurer') return <Configurer />;
  if (m.phase !== 'pret')
    return (
      <>
        <Acces installer={m.phase === 'installer'} />
        {avis}
      </>
    );
  if (location.pathname === '/retour-banque')
    return (
      <>
        <RetourBanque />
        {avis}
      </>
    );
  if (location.pathname === '/autoriser')
    return (
      <>
        <Autoriser />
        {avis}
      </>
    );
  const actif = PAGES[ici] || ici === 'reglages' ? ici : '';
  const nbRegler = ouvertes(m.etat).filter((t) => t.statut === 'ouvert').length;
  const entree = (id, I, nom) => (
    <a
      key={id}
      href={`#/${id}`}
      title={replie ? nom : undefined}
      className={!BARRE.includes(id) && id !== 'reglages' ? 'grand-ecran' : undefined}
      data-dans={DANS[actif] === id || undefined}
      aria-current={actif === id || (TOUJOURS.has(actif) && DANS[actif] === id) ? 'page' : undefined}
    >
      <I size={22} strokeWidth={1.75} aria-hidden />
      <span>{nom}</span>
      {id === 'conseiller' && nbRegler > 0 && (
        <span className="compteur" aria-label={`${nbRegler} à régler`}>
          {nbRegler}
        </span>
      )}
    </a>
  );
  return (
    <div className={`cadre${replie ? ' replie' : ''}`}>
      <nav aria-label="Pages">
        <a className="marque" href="#/">
          <Logo />
          <b>Marge</b>
        </a>
        <div className="pages">
          {GROUPES.map(([nom, ids]) => (
            <Fragment key={nom}>
              {nom && (
                <span className="groupe" aria-hidden>
                  {nom}
                </span>
              )}
              {ids.map((id) => entree(id, PAGES[id][0], PAGES[id][1]))}
            </Fragment>
          ))}
        </div>
        <div className="nav-bas">
          {APERCU && <p>Aperçu avec des données inventées</p>}
          {entree('reglages', Settings, 'Réglages')}
          <button
            type="button"
            className="plier"
            aria-expanded={!replie}
            aria-label={replie ? 'Déplier le menu' : 'Replier le menu'}
            title={replie ? 'Déplier le menu' : undefined}
            onClick={plier}
          >
            {replie ? (
              <PanelLeftOpen size={22} strokeWidth={1.75} aria-hidden />
            ) : (
              <PanelLeftClose size={22} strokeWidth={1.75} aria-hidden />
            )}
            <span>Replier</span>
          </button>
        </div>
      </nav>
      <main>
        {APERCU && <p className="bandeau">Aperçu avec des données inventées</p>}
        <Filet key={['budget', 'operations', 'bilan', 'comptes', 'previsions'].includes(vue) ? [vue, ...suite].join('/') : vue}>
          <Suspense fallback={<div className="page attente" aria-busy="true" />}>
            <Page suite={suite} />
          </Suspense>
        </Filet>
      </main>
      {fenetre && (
        <Suspense fallback={null}>
          <FenetreReglages suite={route.slice(1)} fermer={() => aller(derriere.current.join('/'))} />
        </Suspense>
      )}
      {avis}
    </div>
  );
}
