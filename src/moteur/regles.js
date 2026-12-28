/** Règle apprise : ce commerçant, dans ce sens, va dans cette catégorie. */
export const creerRegle = (cle, montant, categorie, prix = null) => {
  const sens = montant >= 0 ? '+' : '-';
  return { id: `${cle}|${sens}${prix ? `|${prix.toFixed(2)}` : ''}`, cle, sens, categorie, ...(prix ? { prix } : {}) };
};

/** Supprimer une règle ne défait rien : les opérations qu'elle avait rangées gardent leur catégorie, écrite sur chacune. Seules les prochaines ne la suivent plus. */
export const retirerRegle = (ops, regle) => [
  ...ops
    .filter((o) => o.regle === regle.id && !o.choix)
    .map((o) => ({ t: 'modifierOp', id: o.id, changement: { choix: o.categorie, choixPar: 'regle' } })),
  { t: 'retirer', liste: 'regles', id: regle.id },
];
