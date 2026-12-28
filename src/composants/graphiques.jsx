// Les dessins de Marge : la courbe du mois, le trajet d’un solde et le ruban. On les parcourt à la souris, au doigt ou avec les flèches du clavier.
import { useId, useLayoutEffect, useRef, useState } from 'react';
import { couleur } from '../moteur/categories.js';
import { eur } from '../moteur/outils.js';

/** Mesure la largeur et suit la colonne visée. */
function useViseur(n) {
  const boite = useRef(null);
  const [w, setW] = useState(0);
  const [choisi, setChoisi] = useState(null);
  useLayoutEffect(() => {
    const o = new ResizeObserver(([e]) => setW(Math.round(e.contentRect.width)));
    o.observe(boite.current);
    return () => o.disconnect();
  }, []);
  const borne = (k) => Math.max(0, Math.min(n - 1, k));
  const i = choisi === null ? null : borne(choisi);
  const viser = (e, total) => {
    const r = boite.current.getBoundingClientRect();
    setChoisi(borne(Math.floor(((e.clientX - r.left) / r.width) * total)));
  };
  const gestes = (total, repos) => ({
    onPointerDown: (e) => {
      if (e.pointerType !== 'mouse') e.currentTarget.setPointerCapture?.(e.pointerId);
      viser(e, total);
    },
    onPointerMove: (e) => {
      if (e.pointerType === 'mouse' || e.buttons) viser(e, total);
    },
    onPointerLeave: () => setChoisi(null),
    onPointerUp: (e) => e.pointerType !== 'mouse' && setChoisi(null),
    onPointerCancel: () => setChoisi(null),
    onBlur: () => setChoisi(null),
    onKeyDown: (e) => {
      const d = { ArrowLeft: -1, ArrowRight: 1, PageDown: -7, PageUp: 7 }[e.key];
      if (d) {
        e.preventDefault();
        setChoisi(borne((i ?? repos) + d));
      } else if (e.key === 'Home') setChoisi(0);
      else if (e.key === 'End') setChoisi(n - 1);
      else if (e.key === 'Escape') setChoisi(null);
    },
  });
  return { boite, w, i, gestes };
}
const Bulle = ({ x, w, children }) => (
  <span
    className="bulle"
    style={{ transform: `translateX(${Math.max(0, Math.min(w - 150, x > w / 2 ? x - 162 : x + 12))}px)` }}
    aria-hidden
  >
    {children}
  </span>
);

/** Le voile de couleur sous une courbe, du plus dense au transparent. */
const Degrade = ({ id, haut, bas, classe = '' }) => (
  <defs>
    <linearGradient id={id} className={`degrade ${classe}`} gradientUnits="userSpaceOnUse" x1="0" x2="0" y1={haut} y2={bas}>
      <stop offset="0" />
      <stop offset="1" />
    </linearGradient>
  </defs>
);
/** Courbe douce qui ne monte jamais plus haut que ses points (interpolation monotone). */
function douce(P) {
  const n = P.length;
  if (n < 3) return P.map(([x, y], i) => `${i ? 'L' : 'M'}${x},${y}`).join('');
  const h = [];
  const s = [];
  for (let i = 0; i < n - 1; i++) {
    h.push(P[i + 1][0] - P[i][0]);
    s.push((P[i + 1][1] - P[i][1]) / h[i]);
  }
  const m = [s[0]];
  for (let i = 1; i < n - 1; i++) m.push(s[i - 1] * s[i] <= 0 ? 0 : (2 * s[i - 1] * s[i]) / (s[i - 1] + s[i]));
  m.push(s[n - 2]);
  let d = `M${P[0][0]},${P[0][1]}`;
  for (let i = 0; i < n - 1; i++)
    d += `C${P[i][0] + h[i] / 3},${P[i][1] + (m[i] * h[i]) / 3} ${P[i + 1][0] - h[i] / 3},${P[i + 1][1] - (m[i + 1] * h[i]) / 3} ${P[i + 1][0]},${P[i + 1][1]}`;
  return d;
}
/** Ce que tu as dépensé depuis le 1er, comparé au mois d'avant. c vient de courbe(). */
export function Courbe({ c, nomJour, nomAvant, hauteur = 240 }) {
  const id = useId();
  const { boite, w, i, gestes } = useViseur(c.nb);
  const auj = c.jours.length - 1;
  const haut = 14;
  const sol = hauteur - 26;
  const marge = 58;
  const large = Math.max(1, w - marge);
  const max = Math.max(c.depense, c.avant.at(-1)?.total || 0, 1);
  const X = (k) => 6 + (k / (c.nb - 1)) * (large - 12);
  const Y = (v) => haut + (1 - v / max) * (sol - haut);
  const trace = (L) => douce(L.slice(0, c.nb).map((j, k) => [X(k), Y(j.total)]));
  const k = i ?? auj;
  const ici = c.jours[k];
  const avant = c.avant[Math.min(k, c.avant.length - 1)];
  const finAvant = c.avant.at(-1);
  const yA = finAvant ? Y(finAvant.total) : 0;
  const yC = Y(c.depense);
  const serre = finAvant && Math.abs(yA - yC) < 18;
  const reperes = w > 620 ? [1, 5, 10, 15, 20, 25, c.nb] : [1, 10, 20, c.nb];
  return (
    <div
      ref={boite}
      className="dessin"
      style={{ height: hauteur }}
      role="slider"
      tabIndex={0}
      aria-label="Dépenses du mois, jour par jour"
      aria-valuemin={1}
      aria-valuemax={c.nb}
      aria-valuenow={k + 1}
      aria-valuetext={`Le ${k + 1} : ${ici ? `${eur(ici.total)} dépensés` : 'à venir'}${avant ? `, ${eur(avant.total)} en ${nomAvant}` : ''}`}
      {...gestes(c.nb, auj)}
    >
      {w > 0 && (
        <svg width={w} height={hauteur} aria-hidden>
          <line className="sol" x1="0" x2={large} y1={sol} y2={sol} />
          {i !== null && <line className="guide" x1={X(k)} x2={X(k)} y1={haut} y2={sol} />}
          <Degrade id={id} haut={haut} bas={sol} />
          {c.jours.length > 1 && (
            <path className="aire" fill={`url(#${id})`} d={`${trace(c.jours)}L${X(auj)},${sol}L${X(0)},${sol}Z`} />
          )}
          {c.avant.length > 0 && <path className="trace avant" d={trace(c.avant)} />}
          <path className="trace dessine" pathLength="1" d={trace(c.jours)} />
          {i !== null && avant && <circle className="point avant" cx={X(k)} cy={Y(avant.total)} r="4.5" />}
          {ici && <circle className="point" cx={X(k)} cy={Y(ici.total)} r="5.5" />}
          {finAvant && (
            <text
              className="axe"
              x={w}
              y={(serre ? (yA < yC ? Math.min(yA, yC - 18) : Math.max(yA, yC + 18)) : yA) + 5}
              textAnchor="end"
            >
              {eur(finAvant.total)}
            </text>
          )}
          <text className="axe fort" x={w} y={yC + 5} textAnchor="end">
            {eur(c.depense)}
          </text>
          {reperes.map((j) => (
            <text
              key={j}
              className="axe"
              x={X(j - 1)}
              y={hauteur - 5}
              textAnchor={j === 1 ? 'start' : j === c.nb ? 'end' : 'middle'}
            >
              {j}
            </text>
          ))}
        </svg>
      )}
      {w > 0 && i !== null && (
        <Bulle x={X(k)} w={large}>
          <span>{nomJour(k + 1)}</span>
          <b>{ici ? eur(ici.total) : 'À venir'}</b>
          {avant && (
            <span>
              {eur(avant.total)} en {nomAvant}
            </span>
          )}
        </Bulle>
      )}
    </div>
  );
}

/** Un solde dans le temps, par jour ou par mois. points : [{ solde, prevu, nom, cote }]. Plein : réel. Pointillé : estimé. Sous zéro, la ligne devient rouge. */
export function Trajet({ points, hauteur = 200, titre, gauche, droite, depart = 0 }) {
  const n = points.length;
  const { boite, w, i, gestes } = useViseur(n);
  const id = useId();
  const haut = 26;
  const bas = 26;
  const max = Math.max(...points.map((p) => p.solde), 1);
  const min = Math.min(...points.map((p) => p.solde), 0);
  const X = (k) => 6 + (k / Math.max(1, n - 1)) * (w - 12);
  const Y = (v) => haut + (1 - (v - min) / (max - min)) * (hauteur - haut - bas);
  const zero = Y(0);
  const P = points.map((p, k) => [X(k), Y(p.solde)]);
  const coupe = points.findIndex((p) => p.prevu);
  const reel = coupe < 0 ? P : P.slice(0, coupe);
  const estime = coupe < 0 ? [] : P.slice(Math.max(0, coupe - 1));
  const k = i ?? depart;
  const p = points[k];
  const creux = points.reduce((m, x, j) => (x.solde < points[m].solde ? j : m), 0);
  return (
    <div
      ref={boite}
      className="dessin"
      style={{ height: hauteur }}
      role="slider"
      tabIndex={0}
      aria-label={titre}
      aria-valuemin={0}
      aria-valuemax={n - 1}
      aria-valuenow={k}
      aria-valuetext={`${p.nom} : ${eur(p.solde)}${p.prevu ? ', estimé' : ''}`}
      {...gestes(n, depart)}
    >
      {w > 0 && (
        <svg width={w} height={hauteur} aria-hidden>
          <defs>
            <clipPath id={`${id}h`}>
              <rect x="-6" y="-6" width={w + 12} height={zero + 6} />
            </clipPath>
            <clipPath id={`${id}b`}>
              <rect x="-6" y={zero} width={w + 12} height={hauteur - zero} />
            </clipPath>
          </defs>
          <line className="sol" x1="0" x2={w} y1={zero} y2={zero} />
          {i !== null && <line className="guide" x1={X(k)} x2={X(k)} y1={haut - 8} y2={hauteur - bas} />}
          <Degrade id={`${id}g`} haut={haut} bas={zero} />
          <g clipPath={`url(#${id}h)`}>
            {P.length > 2 && (
              <path className="aire" fill={`url(#${id}g)`} d={`${douce(P)}L${X(n - 1)},${zero}L${X(0)},${zero}Z`} />
            )}
          </g>
          {['h', 'b'].map((z) => (
            <g key={z} clipPath={`url(#${id}${z})`} className={z === 'b' ? 'sous-zero' : ''}>
              {reel.length > 1 && <path className="trace" d={douce(reel)} />}
              {estime.length > 1 && <path className="trace estime" d={douce(estime)} />}
            </g>
          ))}
          {i === null && points[creux].solde < 0 && (
            <circle className="point rouge" cx={X(creux)} cy={Y(points[creux].solde)} r="5" />
          )}
          {i !== null && <circle className={`point${p.solde < 0 ? ' rouge' : ''}`} cx={X(k)} cy={Y(p.solde)} r="5.5" />}
          <text className="axe" x="0" y={hauteur - 5}>
            {gauche}
          </text>
          <text className="axe" x={w} y={hauteur - 5} textAnchor="end">
            {droite}
          </text>
        </svg>
      )}
      {w > 0 && i !== null && (
        <Bulle x={X(k)} w={w}>
          <span>{p.nom}</span>
          <b>{eur(p.solde)}</b>
        </Bulle>
      )}
    </div>
  );
}

/** Range des périodes sur le moins de lignes possible, sans qu'elles se touchent. */
export function rangees(bandes, X, longueur = () => 0, w = Infinity) {
  const fins = [];
  return bandes.map((b) => {
    const x1 = X(b.de);
    const x2 = Math.max(X(b.a), x1 + 8);
    const debut = Math.min(x1, w - longueur(b)); // près du bord droit, le nom commence avant sa bande
    const texte = Math.max(x2, debut + longueur(b));
    let r = fins.findIndex((f) => f <= debut - 6);
    if (r < 0) {
      r = fins.length;
      fins.push(0);
    }
    fins[r] = texte;
    return { ...b, x1, x2, r };
  });
}
/**
 * L'avenir d'un solde : une valeur écrite à intervalle régulier, et dessous ce qui change dans la vie, daté sur le même axe.
 * Un montant tous les deux mois, ou plus espacé si l'écran est étroit.
 * points : [{ solde, cote, nom, court, annee }]. bandes : [{ id, nom, montant, de, a, cat, incertain }], en nombre de mois.
 */
export function Horizon({ points, bandes = [], hauteur = 300, titre }) {
  const n = points.length;
  const { boite, w, i, gestes } = useViseur(n);
  const id = useId();
  const haut = 40;
  const sol = hauteur - 30;
  const max = Math.max(...points.map((p) => p.solde), 1);
  const min = Math.min(...points.map((p) => p.solde), 0);
  const g = w < 500 ? 17 : 26;
  const X = (k) => g + (k / Math.max(1, n - 1)) * (w - g * 2);
  const Y = (v) => haut + (1 - (v - min) / (max - min)) * (sol - haut);
  const zero = Y(0);
  const P = points.map((p, k) => [X(k), Y(p.solde)]);
  const ligne = douce(P);
  const cote = points.some((x) => x.cote > 0) ? douce(points.map((x, j) => [X(j), Y(x.cote || 0)])) : null;
  const pas = [2, 3, 4, 6].find((x) => X(x) - X(0) >= 43) || 6;
  const serre = X(pas) - X(0) < 56;
  const dire = (v) => (serre ? eur(v).replace(/\s?€/, '') : eur(v));
  /* à l'étroit, le signe € saute : la légende le dit */ const cles = points
    .map((p, k) => ({ ...p, k }))
    .filter((p) => p.k > 0 && p.k % pas === 0);
  const etiquette = (b) => (w < 500 ? b.nom : `${b.nom}  ${b.montant}`);
  const longueur = (b) => 20 + 7.1 * etiquette(b).length;
  const B = rangees(bandes, X, longueur, w);
  const lignes = B.reduce((m, b) => Math.max(m, b.r + 1), 0);
  const p = points[i ?? 0];
  const total = hauteur + (lignes ? lignes * 34 + 10 : 0);
  return (
    <div
      ref={boite}
      className="dessin horizon"
      style={{ height: total }}
      role="slider"
      tabIndex={0}
      aria-label={titre}
      aria-valuemin={0}
      aria-valuemax={n - 1}
      aria-valuenow={i ?? 0}
      aria-valuetext={`${p.nom} : ${eur(p.solde)}`}
      {...gestes(n, 0)}
    >
      {w > 0 && (
        <svg width={w} height={hauteur} aria-hidden>
          <Degrade id={id} haut={haut} bas={zero} />
          <Degrade id={`${id}n`} haut={hauteur} bas={zero} classe="rouge" />
          <defs>
            <clipPath id={`${id}h`}>
              <rect x="-6" y="-6" width={w + 12} height={zero + 6} />
            </clipPath>
            <clipPath id={`${id}b`}>
              <rect x="-6" y={zero} width={w + 12} height={hauteur - zero} />
            </clipPath>
          </defs>
          {cles.map((c) => (
            <line key={c.k} className="fil-date" x1={X(c.k)} x2={X(c.k)} y1={Y(c.solde)} y2={sol + 6} />
          ))}
          {['h', 'b'].map((z) => (
            <g key={z} clipPath={`url(#${id}${z})`} className={z === 'b' ? 'sous-zero' : ''}>
              <path
                className="aire"
                fill={`url(#${z === 'b' ? `${id}n` : id})`}
                d={`${ligne}L${X(n - 1)},${zero}L${X(0)},${zero}Z`}
              />
              <path className="trace dessine" pathLength="1" d={ligne} />
            </g>
          ))}
          <line className="sol" x1="0" x2={w} y1={zero} y2={zero} />
          {cote && <path className="trace avant" d={cote} />}
          {i !== null && <line className="guide" x1={X(i)} x2={X(i)} y1={haut - 8} y2={sol} />}
          <circle className="point" cx={X(0)} cy={Y(points[0].solde)} r="4.5" />
          {cles.map((c) => (
            <g key={c.k} className={`cle-date${c.solde < 0 ? ' rouge' : ''}`}>
              <circle className="point" cx={X(c.k)} cy={Y(c.solde)} r="4.5" />
              <text className="axe fort" x={X(c.k)} y={Y(c.solde) - 13} textAnchor="middle">
                {dire(c.solde)}
              </text>
            </g>
          ))}
          <text className="axe" x={X(0)} y={hauteur - 8} textAnchor="middle">
            {points[0].court}
          </text>
          {cles.map((c, j) => (
            <text
              key={c.k}
              className={`axe${j && cles[j - 1].annee !== c.annee ? ' fort' : ''}`}
              x={X(c.k)}
              y={hauteur - 8}
              textAnchor="middle"
            >
              {j && cles[j - 1].annee !== c.annee ? c.annee : c.court}
            </text>
          ))}
          {i !== null && <circle className={`point${p.solde < 0 ? ' rouge' : ''}`} cx={X(i)} cy={Y(p.solde)} r="6" />}
        </svg>
      )}
      {w > 0 &&
        B.map((b) => (
          <span
            key={b.id}
            className={`bande c-${couleur(b.cat)}${b.incertain ? ' incertaine' : ''}`}
            style={{ left: b.x1, width: b.x2 - b.x1, top: hauteur + 6 + b.r * 34 }}
            aria-hidden
          >
            <span style={{ marginLeft: Math.min(0, w - b.x1 - longueur(b)) }}>
              {b.nom}
              {w >= 500 && <i>{b.montant}</i>}
            </span>
          </span>
        ))}
      {w > 0 && i !== null && (
        <Bulle x={X(i)} w={w}>
          <span>{p.nom}</span>
          <b>{eur(p.solde)}</b>
          {p.cote > 0 && <span>dont {eur(p.cote)} de côté</span>}
          {bandes
            .filter((b) => b.de === i)
            .slice(0, 2)
            .map((b) => (
              <span key={b.id}>{b.nom}</span>
            ))}
        </Bulle>
      )}
    </div>
  );
}

/** Le cours d'un titre. La ligne grise est le cours de départ : au-dessus, il a monté. */
export function CourbeCours({ c, dire, quand, hauteur = 210 }) {
  const n = c.points.length;
  const { boite, w, i, gestes } = useViseur(n);
  const haut = 12;
  const bas = 22;
  const min = Math.min(c.depart, ...c.points.map((p) => p[1]));
  const max = Math.max(c.depart, ...c.points.map((p) => p[1]));
  const X = (k) => 3 + (k / (n - 1)) * (w - 6);
  const Y = (v) => haut + (1 - (v - min) / (max - min || 1)) * (hauteur - haut - bas);
  const k = i ?? n - 1;
  const [t, v] = c.points[k];
  return (
    <div
      ref={boite}
      className={`dessin ${c.variation < 0 ? 'baisse' : 'hausse'}`}
      style={{ height: hauteur }}
      role="slider"
      tabIndex={0}
      aria-label="Cours du titre"
      aria-valuemin={0}
      aria-valuemax={n - 1}
      aria-valuenow={k}
      aria-valuetext={`${quand(t)} : ${dire(v)}`}
      {...gestes(n, n - 1)}
    >
      {w > 0 && (
        <svg width={w} height={hauteur} aria-hidden>
          <line className="sol" strokeDasharray="3 4" x1="0" x2={w} y1={Y(c.depart)} y2={Y(c.depart)} />
          {i !== null && <line className="guide" x1={X(k)} x2={X(k)} y1={haut} y2={hauteur - bas} />}
          <path
            className="trace"
            d={c.points.map(([, y], j) => `${j ? 'L' : 'M'}${X(j).toFixed(1)},${Y(y).toFixed(1)}`).join('')}
          />
          <circle className="point" cx={X(k)} cy={Y(v)} r="5" />
          <text className="axe" x="0" y={hauteur - 4}>
            {quand(c.points[0][0])}
          </text>
          <text className="axe" x={w} y={hauteur - 4} textAnchor="end">
            {quand(c.points[n - 1][0])}
          </text>
        </svg>
      )}
      {w > 0 && i !== null && (
        <Bulle x={X(k)} w={w}>
          <span>{quand(t)}</span>
          <b>{dire(v)}</b>
        </Bulle>
      )}
    </div>
  );
}
/** Deux barres par mois ou par année : ce qui rentre et ce qui sort. Chaque groupe se touche pour en voir le détail. */
export function Barres({ L, choisi, choisir, noms }) {
  const max = Math.max(1, ...L.flatMap((x) => [x.a, x.b || 0]));
  return (
    <div className="barres" style={{ '--n': L.length }}>
      {L.map((x, i) => (
        <button
          type="button"
          key={x.id}
          style={{ '--i': i }}
          aria-pressed={choisi === x.id}
          aria-label={`${x.nom} : ${[x.a, x.b].flatMap((v, k) => (noms[k] ? [`${noms[k].toLowerCase()} ${eur(v)}`] : [])).join(', ')}`}
          title={[x.nom, ...noms.map((n, k) => `${n} ${eur([x.a, x.b][k])}`)].join('\n')}
          onClick={() => choisir(x.id)}
        >
          <span className="barres-haut">
            <i className="gain" style={{ height: `${Math.max(0.5, (Math.max(0, x.a) / max) * 100)}%` }} />
            {noms[1] && <i style={{ height: `${Math.max(0.5, (Math.max(0, x.b) / max) * 100)}%` }} />}
          </span>
          <span>{x.court}</span>
        </button>
      ))}
    </div>
  );
}

/** Une barre découpée par catégorie. repere : où l'on devrait en être aujourd'hui. */
export function Ruban({ parts, total, repere, nom }) {
  const somme = parts.reduce((a, p) => a + Math.max(0, p.montant), 0);
  const base = Math.max(total, somme, 1);
  return (
    <div className="ruban" role="img" aria-label={nom}>
      <div>
        {parts
          .filter((p) => p.montant > 0)
          .map((p) => (
            <span key={p.id} className={`c-${couleur(p.id)}`} style={{ width: `${(p.montant / base) * 100}%` }} />
          ))}
      </div>
      {repere !== undefined && <i style={{ left: `${Math.min(1, (repere * total) / base) * 100}%` }} />}
    </div>
  );
}
