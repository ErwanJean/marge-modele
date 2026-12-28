// Les couleurs des banques : [nom, foncé, clair]. Une carte porte toujours du texte blanc : tests/teintes.test.mjs vérifie le contraste.
import { normaliser } from './outils.js';

export const COULEURS = [
  [/BNP|HELLO/, '#00593a', '#018358'],
  [/REVOLUT/, '#1036b5', '#2f6af2'],
  [/TRADE/, '#0b0b0e', '#3a3a44'],
  [/NATIXIS|INTEREPARGNE/, '#43195f', '#8b43b8'],
  [/BOURSO/, '#a5004f', '#dc1467'],
  [/AGRICOLE/, '#005a4c', '#0d8462'],
  [/GENERALE/, '#2a0a10', '#c9152f'],
  [/LCL/, '#0b2c78', '#2f64d8'],
  [/EPARGNE/, '#8f0c20', '#df2a3f'],
  [/POSTALE/, '#0a2f86', '#2d62d6'],
  [/MUTUEL|CIC/, '#0a3d78', '#1c6fbc'],
  [/N26/, '#175349', '#2f8272'],
  [/FORTUNEO/, '#34490a', '#5f7f08'],
  [/LYDIA|SUMERIA/, '#14143a', '#4b4bd6'],
  [/QONTO/, '#1b1033', '#6b4fe0'],
];
/** [_, foncé, clair] : le blanc se lit sur les deux. */
export const teinte = (nom) => COULEURS.find(([r]) => r.test(normaliser(nom))) || [null, '#2c2f3a', '#5b6172'];
