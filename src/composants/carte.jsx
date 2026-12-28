// Une carte par banque, gravée comme une vraie : la couleur de la banque et des vagues fixes, différentes pour chacune.
import { teinte } from '../moteur/teintes.js';
import { empreinte, retenir } from '../moteur/outils.js';
import { Marque } from './ui.jsx';

/** Des lignes ondulées qui se croisent, comme sur un billet. Le nom fixe la fréquence et le décalage : une banque garde toujours le même dessin. */
const guilloche = retenir((nom) => {
  const g =
    parseInt(
      empreinte(nom)
        .replace(/[^0-9a-z]/gi, '')
        .slice(0, 5),
      36,
    ) || 1;
  const f = 2 + (g % 3);
  const f2 = 3 + (g % 4);
  const d = (g % 7) / 7;
  const L = [];
  for (let j = 0; j < 22; j++) {
    let p = '';
    for (let k = 0; k <= 44; k++) {
      const x = k / 44;
      const y =
        50 +
        (j - 10.5) * 2.1 +
        Math.sin(x * Math.PI * f + j * 0.11 + d * 6) * (16 + j * 0.7) +
        Math.cos(x * Math.PI * f2 - j * 0.09) * 9;
      p += `${k ? 'L' : 'M'}${(x * 200 - 10).toFixed(1)},${y.toFixed(1)}`;
    }
    L.push(p);
  }
  return L.join('');
});

export function CarteBanque({ nom, montant, detail, lien }) {
  const [, a, b] = teinte(nom);
  return (
    <a className="carte-banque" href={lien} style={{ '--a': a, '--b': b }}>
      <svg className="gravure" viewBox="0 0 180 100" preserveAspectRatio="xMidYMid slice" aria-hidden>
        <path d={guilloche(nom)} />
      </svg>
      <span className="carte-nom">
        <Marque nom={nom} taille={24} />
        {nom}
      </span>
      <b>{montant}</b>
      <span className="carte-detail">{detail}</span>
    </a>
  );
}
