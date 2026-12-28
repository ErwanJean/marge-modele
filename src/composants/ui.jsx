// Les pièces de l'interface, communes à toutes les pages.
import {
  ArrowLeftRight,
  BookOpen,
  Car,
  Users,
  Banknote,
  CircleQuestionMark,
  SendHorizontal,
  BriefcaseBusiness,
  Building2,
  CircleHelp,
  Clapperboard,
  Coins,
  CreditCard,
  Gift,
  GraduationCap,
  HandCoins,
  HeartPulse,
  House,
  Landmark,
  PiggyBank,
  Plane,
  Receipt,
  Repeat2,
  ShieldCheck,
  ShoppingBag,
  ShoppingBasket,
  Smartphone,
  TrainFront,
  TrendingUp,
  Utensils,
  X,
  WalletCards,
  Bitcoin,
  LockKeyhole,
  History,
} from 'lucide-react';
import { useEffect, useId, useRef, useState } from 'react';
import { CATEGORIES, couleur } from '../moteur/categories.js';
import { logoDe } from '../moteur/logos.js';
import { eur } from '../moteur/outils.js';

const APERCU = import.meta.env.MODE === 'apercu';

const ICONES = {
  salaire: BriefcaseBusiness,
  aides: HandCoins,
  proches: Users,
  etudes: BookOpen,
  interets: Coins,
  'autres-revenus': Banknote,
  logement: House,
  courses: ShoppingBasket,
  transport: TrainFront,
  voiture: Car,
  inconnue: CircleHelp,
  telecom: Smartphone,
  sante: HeartPulse,
  assurance: ShieldCheck,
  impots: Receipt,
  banque: Landmark,
  credit: GraduationCap,
  'carte-pass': CreditCard,
  restos: Utensils,
  sorties: Clapperboard,
  shopping: ShoppingBag,
  abonnements: Repeat2,
  voyages: Plane,
  cadeaux: Gift,
  envoye: SendHorizontal,
  retrait: Banknote,
  epargne: PiggyBank,
  investissement: TrendingUp,
  virement: ArrowLeftRight,
  'a-classer': CircleHelp,
  courtier: TrendingUp,
  courant: WalletCards,
  especes: Banknote,
  titres: TrendingUp,
  crypto: Bitcoin,
  salariale: LockKeyhole,
  vendus: History,
  carte: CreditCard,
  autres: Building2,
};
const Logotype = ({ l, taille, rate }) => (
  <span className={`pastille logotype${l.plein ? ' plein' : ''}`} style={taille ? { width: taille, height: taille } : undefined}>
    {l.image ? (
      <img src={l.image} alt="" loading="lazy" decoding="async" onError={rate} />
    ) : (
      <svg viewBox="0 0 24 24" width="52%" height="52%" fill={l.couleur} aria-hidden>
        <path d={l.trace} />
      </svg>
    )}
  </span>
);
const rates = new Set(); // logos introuvables : on ne les redemande pas pendant la visite
const logoPour = (nom, domaine) =>
  logoDe(nom) || (domaine && !APERCU && !rates.has(domaine) ? { image: `/api/logo/${domaine}`, plein: true } : null);
/** Le logo de la marque quand on le connaît, sinon l'icône de la catégorie. domaine : trouvé par Claude pour une marque absente de l'app. */
export function Pastille({ id, nom, domaine, taille = 20 }) {
  const [, refaire] = useState(0);
  const l = logoPour(nom, domaine);
  if (l)
    return (
      <Logotype
        l={l}
        rate={() => {
          if (domaine) {
            rates.add(domaine);
            refaire((n) => n + 1);
          }
        }}
      />
    );
  const I = ICONES[id] || CircleHelp;
  return (
    <span className={`pastille c-${couleur(id)}${id === 'a-classer' ? ' attente' : ''}`}>
      <I size={taille} strokeWidth={2} aria-hidden />
    </span>
  );
}
export const Icone = ({ id, taille = 21 }) => {
  const I = ICONES[id] || CircleHelp;
  return <I size={taille} strokeWidth={1.75} aria-hidden />;
};

/** Un grand nombre qui se compte en arrivant, une seule fois. Il part de zéro et finit toujours sur la valeur exacte. */
let compte = false;
export function Compteur({ v }) {
  const [n, setN] = useState(() => (compte || matchMedia('(prefers-reduced-motion: reduce)').matches ? v : 0));
  const de = useRef(n);
  useEffect(() => {
    compte = true;
    const a = de.current;
    if (a === v) {
      setN(v);
      return undefined;
    }
    const t0 = performance.now();
    let id;
    const pas = (t) => {
      const k = Math.min(1, (t - t0) / 650);
      const x = k === 1 ? v : a + (v - a) * (1 - (1 - k) ** 4);
      de.current = x;
      setN(x);
      if (k < 1) id = requestAnimationFrame(pas);
    };
    id = requestAnimationFrame(pas);
    return () => cancelAnimationFrame(id);
  }, [v]);
  return <>{eur(n)}</>;
}
/** Montant signé : le signe reste collé au nombre. */
export const Montant = ({ v, centimes = true, signe }) => (
  <span className={`montant${v > 0 && signe ? ' gain' : ''}`}>
    {v > 0 && signe ? '+' : ''}
    {eur(v, centimes ? 2 : 0)}
  </span>
);

export function Ligne({ id, avant, titre, domaine, sous, droite, sousDroite, onClick, actif, lien, repere }) {
  const c = (
    <>
      {avant || (id && <Pastille id={id} nom={titre} domaine={domaine} />)}
      <span className="ligne-texte">
        <span className="ligne-titre">{titre}</span>
        {sous && <span className="ligne-sous">{sous}</span>}
      </span>
      <span className="ligne-droite">
        {droite}
        {sousDroite && <span className="ligne-sous">{sousDroite}</span>}
      </span>
    </>
  );
  return lien ? (
    <a className="ligne" href={lien}>
      {c}
    </a>
  ) : onClick ? (
    <button type="button" className="ligne" aria-pressed={actif} data-repere={repere || undefined} onClick={onClick}>
      {c}
    </button>
  ) : (
    <div className="ligne">{c}</div>
  );
}
// Le rond coloré d'une banque, pour la reconnaître sans lire.
const MARQUES = [
  [/bnp/i, '#00754a'],
  [/revolut/i, '#0b57d0'],
  [/trade/i, '#2b2b31'],
  [/carrefour|pass/i, '#1b56b8'],
  [/livret|epargne|épargne/i, '#7a3fd1'],
  [/matmut/i, '#0b6e7d'],
  [/bouygues/i, '#0a6fa8'],
];
export const Marque = ({ nom, taille = 40 }) =>
  logoDe(nom) ? (
    <Logotype l={logoDe(nom)} taille={taille} />
  ) : (
    <span
      className="marque-rond"
      style={{ background: MARQUES.find(([r]) => r.test(nom))?.[1] || '#5b5b66', width: taille, height: taille }}
      aria-hidden
    >
      {(nom || '?').trim()[0]?.toUpperCase()}
    </span>
  );
/** D'où vient une opération : le logo de sa banque, petit et sous le montant, pour ne pas concurrencer celui du commerçant. */
export const Origine = ({ nom }) => (
  <span className="origine" role="img" aria-label={nom} title={nom}>
    <Marque nom={nom} taille={18} />
  </span>
);
/** Deux pages sœurs sur téléphone, où la barre du bas n'a que cinq places. */
export const Onglets = ({ liens, ici }) => (
  <nav className="onglets" aria-label="Vue">
    {liens.map(([id, nom]) => (
      <a key={id} href={`#/${id}`} aria-current={id === ici ? 'page' : undefined}>
        {nom}
      </a>
    ))}
  </nav>
);
/** Le titre d'une page. À quoi elle sert reste derrière le point d'interrogation : utile la première fois, invisible ensuite. */
export function Tete({ titre, aide, children }) {
  const [ouvert, setOuvert] = useState(false);
  return (
    <header className="tete">
      <div className="tete-titre">
        <h1>{titre}</h1>
        {aide && (
          <button type="button" className="savoir" aria-label={`À quoi sert ${titre} ?`} onClick={() => setOuvert(true)}>
            <CircleQuestionMark size={19} strokeWidth={1.75} aria-hidden />
          </button>
        )}
      </div>
      {children}
      {ouvert && (
        <Feuille titre={titre} fermer={() => setOuvert(false)}>
          <ul className="savoir-liste">
            {aide.map(([t, x]) => (
              <li key={t}>
                <b>{t}</b>
                <span>{x}</span>
              </li>
            ))}
          </ul>
        </Feuille>
      )}
    </header>
  );
}
export const Titre = ({ children, action }) => (
  <div className="titre">
    <h2>{children}</h2>
    {action}
  </div>
);
export const Bouton = ({ genre = 'plein', large, attente, children, ...p }) => (
  <button
    type="button"
    className={`bouton ${genre}${large ? ' large' : ''}`}
    {...p}
    disabled={p.disabled || attente}
    aria-busy={attente || undefined}
  >
    {attente && <span className="tourne" aria-hidden />}
    {children}
  </button>
);

export function Champ({ nom, aide, erreur, suffixe, children, ...p }) {
  const id = useId();
  const attributs = {
    id,
    'aria-describedby': aide || erreur ? `${id}-a` : undefined,
    'aria-invalid': erreur ? true : undefined,
    ...p,
  };
  return (
    <div className="champ">
      <label htmlFor={id}>{nom}</label>
      <div className="champ-boite">
        {children ? (
          <select {...attributs}>{children}</select>
        ) : p.multiligne ? (
          <textarea {...attributs} multiligne={undefined} rows={p.multiligne} />
        ) : (
          <input {...attributs} />
        )}
        {suffixe && (
          <span className="suffixe" aria-hidden>
            {suffixe}
          </span>
        )}
      </div>
      {(erreur || aide) && (
        <p id={`${id}-a`} className={erreur ? 'erreur' : 'aide'}>
          {erreur || aide}
        </p>
      )}
    </div>
  );
}
export const Nombre = (p) => <Champ type="number" inputMode="decimal" step="any" suffixe="€" {...p} />;
export function Interrupteur({ nom, aide, actif, onChange, disabled }) {
  const id = useId();
  return (
    <div className="interrupteur">
      <span>
        <label htmlFor={id}>{nom}</label>
        {aide && <span className="aide">{aide}</span>}
      </span>
      <input
        id={id}
        type="checkbox"
        role="switch"
        checked={actif}
        disabled={disabled}
        onChange={(e) => onChange(e.target.checked)}
      />
    </div>
  );
}
export const Choix = ({ nom, options, valeur, onChange }) => (
  <div className="choix" role="group" aria-label={nom}>
    {options.map(([v, t]) => (
      <button type="button" key={v} aria-pressed={v === valeur} onClick={() => onChange(v)}>
        {t}
      </button>
    ))}
  </div>
);
export const ChoixCategorie = (p) => (
  <Champ nom="Catégorie" {...p}>
    {[
      ['essentiel', 'Essentiel'],
      ['envie', 'Envies'],
      ['revenu', 'Rentrées d’argent'],
      ['avenir', 'Pour plus tard'],
      ['neutre', 'Ne compte pas'],
      ['inconnu', 'Autre'],
    ].map(([g, n]) => (
      <optgroup key={g} label={n}>
        {CATEGORIES.filter((c) => c.groupe === g).map((c) => (
          <option key={c.id} value={c.id}>
            {c.nom}
          </option>
        ))}
      </optgroup>
    ))}
  </Champ>
);

/** Feuille : monte du bas sur téléphone, s'ouvre au centre sur ordinateur. */
export function Feuille({ titre, fermer, children, pied, large }) {
  const r = useRef(null);
  const f = useRef(fermer);
  f.current = fermer;
  useEffect(() => {
    const d = r.current;
    if (!d.open) d.showModal();
    return () => d.open && d.close();
  }, []);
  return (
    <dialog
      ref={r}
      className={`feuille${large ? ' large' : ''}`}
      aria-label={titre}
      onCancel={(e) => {
        e.preventDefault();
        f.current();
      }}
      onMouseDown={(e) => {
        if (e.target === r.current) f.current();
      }}
    >
      <div className="feuille-corps">
        <header>
          <h2>{titre}</h2>
          <button type="button" className="rond" aria-label="Fermer" onClick={() => f.current()}>
            <X size={22} aria-hidden />
          </button>
        </header>
        <div className="feuille-contenu">{children}</div>
        {pied && <footer>{pied}</footer>}
      </div>
    </dialog>
  );
}
/** Formulaire : renvoie un objet, avec les nombres déjà convertis. */
export function valeurs(form) {
  const o = {};
  for (const e of form.elements) {
    if (!e.name) continue;
    o[e.name] =
      e.type === 'checkbox' ? e.checked : e.type === 'number' ? (e.value === '' ? null : Number(e.value)) : e.value.trim();
  }
  return o;
}
export const Jauge = ({ part, trop, nom, id }) => (
  <span className={`jauge${id ? ` c-${couleur(id)}` : ''}${trop ? ' trop' : ''}`} role="img" aria-label={nom}>
    <span style={{ transform: `scaleX(${Math.max(0, Math.min(1, part || 0))})` }} />
  </span>
);
export const Vide = ({ titre, children, action }) => (
  <div className="vide">
    <h2>{titre}</h2>
    {children && <p>{children}</p>}
    {action}
  </div>
);
/** Vrai quand l'écran correspond à la condition. */
export function useLarge(q = '(min-width: 1080px)') {
  const [v, setV] = useState(() => matchMedia(q).matches);
  useEffect(() => {
    const m = matchMedia(q);
    const f = () => setV(m.matches);
    m.addEventListener('change', f);
    return () => m.removeEventListener('change', f);
  }, [q]);
  return v;
}
