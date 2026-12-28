// Le budget d'un mois. Un budget vaut pour le mois où il est fixé et pour les suivants, jusqu'au prochain : les mois passés gardent le leur.
export function enveloppesDe(etat, mois) {
  const B = etat.budgets || {};
  const k = Object.keys(B)
    .filter((m) => m <= mois)
    .sort()
    .at(-1);
  return (k ? B[k] : etat.enveloppes) || {};
}
export const aUnBudget = (etat, mois) => Object.keys(enveloppesDe(etat, mois)).length > 0;
