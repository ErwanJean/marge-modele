// L'état de chaque banque et de ses sous-comptes. Une seule règle : la somme des banques est ce que la personne possède.
import { soldeDuJour } from './calculs.js';
import { arrondi, somme } from './outils.js';

const mot = (n) =>
  String(n || '')
    .toLowerCase()
    .split(/\s+/)[0];
const RANG = { courant: 0, epargne: 1, courtier: 2 };
const NOMS = { courant: 'Compte courant', courtier: 'Espèces' };
/** Le nom de la banque où vit un compte, ou de l'établissement déclaré à la main. */
export const banqueDuCompte = (etat, c) => (etat.banques || []).find((b) => b.id === c.banque)?.nom || c.etablissement || c.nom;
/**
 * Pour chaque compte, la banque à montrer à côté d'une opération. Vide quand tout vient de la même : le logo n'apprendrait rien.
 */
export function origines(etat) {
  const L = etat.comptes.map((c) => [c.id, banqueDuCompte(etat, c)]);
  return new Set(L.map(([, nom]) => mot(nom))).size > 1 ? new Map(L) : new Map();
}
/**
 * Renvoie [{ nom, total, lignes }]. Une ligne est un compte { c, nom, montant } ou un ensemble de titres { titres, nom, montant }.
 * Une carte à débit immédiat n'est pas un compte : ses achats sont déjà pris sur le compte courant, elle n'apparaît pas.
 */
export function etatParBanque(etat, ops) {
  const G = [];
  const groupe = (nom) => {
    let g = G.find((x) => mot(x.nom) === mot(nom));
    if (!g) G.push((g = { nom, lignes: [] }));
    return g;
  };
  for (const c of etat.comptes) {
    if (c.type === 'carte') continue;
    const nom = banqueDuCompte(etat, c);
    const g = groupe(nom);
    g.lignes.push({
      c,
      rang: RANG[c.type] ?? 5,
      nom: NOMS[c.type] && !g.lignes.some((l) => l.c?.type === c.type) ? NOMS[c.type] : c.nom,
      montant: soldeDuJour(c, ops),
    });
  }
  const courtier = G.find((g) => g.lignes.some((l) => l.c?.type === 'courtier'));
  for (const p of etat.placements) {
    const salariale = p.enveloppe === 'Épargne salariale';
    const crypto = p.enveloppe === 'Crypto';
    const chez = salariale
      ? groupe('Natixis')
      : courtier && ['Compte-titres', 'Crypto'].includes(p.enveloppe)
        ? courtier
        : groupe(p.enveloppe || 'Placements');
    const nom = salariale
      ? 'Épargne salariale'
      : crypto
        ? 'Crypto'
        : chez === courtier
          ? 'Actions et fonds'
          : p.enveloppe || 'Placements';
    let l = chez.lignes.find((x) => x.titres && x.nom === nom);
    if (!l) chez.lignes.push((l = { titres: [], nom, montant: 0, rang: crypto ? 4 : 3 }));
    l.titres.push(p);
    l.montant = arrondi(l.montant + (Number(p.valeur) || 0));
  }
  for (const g of G) {
    g.lignes.sort((a, b) => a.rang - b.rang);
    g.inconnu = g.lignes.some((l) => l.montant === null);
    g.total = arrondi(somme(g.lignes, (l) => l.montant || 0));
  }
  return G.sort((a, b) => (b.lignes[0].c?.type === 'courant') - (a.lignes[0].c?.type === 'courant'));
}
