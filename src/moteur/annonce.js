// Les mots qui accompagnent « À dépenser ». L'accueil et le widget iPhone disent la même chose, parce qu'ils la lisent ici.
import { preparerOperations } from './calculs.js';
import { libre } from './horizon.js';
import { dateLisible, eur, moisDe } from './outils.js';

/** L'argent disponible dépasse ce que laisse le budget : les deux chiffres sont justes, il faut dire pourquoi ils diffèrent. */
export const auDela = (l) => l.resteBudget !== null && l.montant > Math.max(0, l.resteBudget) + 5;

/** l : le résultat de libre(). Le titre au-dessus du montant, et la phrase en dessous (vide quand il n'y a rien à ajouter). */
export function annonce(l, date) {
  const jusqua = moisDe(l.jusqua) !== moisDe(date) ? dateLisible(l.jusqua) : Number(l.jusqua.slice(8));
  if (l.montant < 0)
    return { titre: l.limite === 'attente' ? 'Il manque avant ta prochaine paie' : 'De trop ce mois-ci', suite: '' };
  const suite = auDela(l)
    ? l.resteBudget > 0.5
      ? `dont ${eur(l.resteBudget)} dans ton budget`
      : 'Ton budget est dépensé : c’est ta marge'
    : l.parJour >= 1
      ? `${eur(l.parJour)} par jour`
      : `moins de ${eur(1)} par jour`;
  return { titre: `À dépenser d’ici le\u00a0${jusqua}`, suite };
}

/** Tout ce que le widget reçoit, et rien d'autre : ni opération, ni solde, ni nom de compte. `discret` se lit sur un écran verrouillé, sans montant. */
export function pourWidget(etat, date) {
  const l = libre(etat, preparerOperations(etat), date);
  if (!l)
    return {
      montant: null,
      titre: 'Marge',
      suite: 'Indique ton revenu et tes soldes dans Marge',
      negatif: false,
      discret: 'À compléter',
    };
  const panne = etat.banques.some((b) => b.erreur === 'expiree' || (b.valideJusqu && b.valideJusqu.slice(0, 10) <= date));
  const { titre, suite } = annonce(l, date);
  return {
    montant: eur(l.montant),
    titre,
    suite: panne ? 'Banque à reconnecter' : suite,
    negatif: l.montant < 0,
    discret: panne ? 'Banque à reconnecter' : l.montant < 0 ? 'À regarder' : 'Rien à signaler',
  };
}
