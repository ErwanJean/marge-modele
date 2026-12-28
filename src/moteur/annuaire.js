// Retrouve un commerce dans l'annuaire public des entreprises (recherche-entreprises.api.gouv.fr, gratuit, sans compte).
// Seuls partent le nom du commerce et le département : ni montant, ni date, ni rien sur toi.
import { cleCommercant } from './categories.js';
import { normaliser } from './outils.js';

const NAF = [
  [/^10\.7|^47\.(11|21|22|23|24|25|29|26|81)/, 'courses'],
  [/^56/, 'restos'],
  [/^47\.30|^45|^52\.21|^77\.1[12]|^85\.53/, 'voiture'],
  [/^49|^52\.2/, 'transport'],
  [/^47\.7[34]|^86|^75|^96\.02/, 'sante'],
  [/^55|^79|^51/, 'voyages'],
  [/^85\.51|^59\.14|^9[0-3]|^82\.30/, 'sorties'],
  [/^61/, 'telecom'],
  [/^65|^66\.2/, 'assurance'],
  [/^85/, 'etudes'],
  [/^47|^95|^96|^32\.1/, 'shopping'],
]; // l'immobilier est laissé de côté : trop de sociétés civiles portent un nom courant
export const categorieNaf = (code) => NAF.find(([r]) => r.test(code || ''))?.[1] || null;
const IDF = ['75', '77', '78', '91', '92', '93', '94', '95'];
/** Où chercher d'abord : les départements choisis, et toute l'Île-de-France dès que l'un d'eux en fait partie. Ensuite, la France entière. */
export function zones(profil) {
  const D = [
    ...new Set(
      String(profil?.departement || '')
        .toUpperCase()
        .match(/\b(\d{2,3}|2[AB])\b/g) || [],
    ),
  ];
  return D.some((d) => IDF.includes(d)) ? [...new Set([...D, ...IDF])] : D;
}
/** Une recherche faite avec les anciennes règles se refait une fois. */
export const VERSION_RECHERCHE = 2;
const lettres = (t) => normaliser(t).replace(/[^A-Z0-9]/g, '');
const FORMES = /\b(SARL|SAS|SA|EURL|SASU|SNC|EIRL|ETS|SOCIETE)\b/g;
const nu = (t) => lettres(normaliser(t).replace(FORMES, ' '));
const propre = (t) => t.toLowerCase().replace(/(^|[\s-])\p{L}|(?<=[\s-]\p{L}|^\p{L})['’]\p{L}/gu, (m) => m.toUpperCase());
/** « X.y.z. Nancy » -> ['X.Y.Z.', 'X.Y.Z. NANCY']. Le dernier mot est souvent la ville. */
export function requetes(libelle) {
  const t = normaliser(libelle)
    .replace(/^(SUMUP|HPY|MOL|SP|NYA) ?\*? ?/, '')
    .trim();
  const m = t.split(' ');
  return m.length > 1 ? [m.slice(0, -1).join(' '), t] : [t];
}
/**
 * Rapproche un libellé des résultats de l'annuaire. Même nom, à la lettre près, toujours.
 * sur : la ville du libellé correspond, ou le nom est assez long et porté par une seule entreprise. Sinon c'est une simple piste, à confirmer.
 */
export function choisir(resultats, libelle) {
  const t = normaliser(libelle);
  const [court, long] = requetes(libelle);
  const entier = nu(long || court);
  const sansVille = long ? nu(court) : '';
  const B = [];
  for (const r of resultats || [])
    for (const e of (r.matching_etablissements?.length ? r.matching_etablissements : [r.siege || {}]).filter(
      (x) => x.etat_administratif !== 'F',
    )) {
      const ville = normaliser(e.libelle_commune || (e.adresse || '').replace(/^.*\d{5} /, ''));
      const fin = t.split(' ').at(-1);
      const ici = ville.split(/[ -]/).some((v) => v.length > 3 && (t.includes(v) || (fin.length >= 4 && v.startsWith(fin))));
      const societe = [r.nom_complet, ...(r.nom_complet || '').split(/[()]/)].filter(Boolean).map(nu);
      const enseignes = [...(e.liste_enseignes || []), e.nom_commercial].filter(Boolean).map(nu);
      const memeSociete = societe.includes(entier) || (ici && societe.includes(sansVille));
      const memeEnseigne = enseignes.includes(entier) || (ici && enseignes.includes(sansVille));
      if ((!memeSociete && !memeEnseigne) || entier.length < 3) continue;
      const enseigne = e.liste_enseignes?.[0] || e.nom_commercial || '';
      B.push({
        ici,
        memeSociete,
        nom: propre(
          (ici || memeEnseigne || nu(enseigne) === entier || r.voisin ? enseigne : '') || (r.nom_complet || '').split(' (')[0],
        ),
        adresse: propre((e.adresse || '').replace(/\s+/g, ' ')).slice(0, 90),
        categorie: categorieNaf(e.activite_principale || r.activite_principale),
        siren: r.siren || r.nom_complet,
      });
    }
  const L = B.some((x) => x.ici) ? B.filter((x) => x.ici) : B;
  const seul = new Set(L.map((x) => x.siren)).size === 1;
  const [a] = L;
  if (!a) return null;
  const { nom, adresse, categorie, siren } = a;
  if (!categorie && !a.ici) return null;
  return { nom, adresse, categorie, siren, ici: a.ici, seul, sur: seul && a.ici, long: a.memeSociete && entier.length >= 7 };
}
/** Les noms qui méritent une recherche : inconnus, français, jamais cherchés. Les plus coûteux d'abord. La carte PASS coupe les noms à 7 lettres : trop court pour chercher. */
export function aIdentifier(etat, ops, max = 15) {
  const vus = new Set((etat.commercants || []).filter((c) => c.nom || c.par || (c.v || 1) >= VERSION_RECHERCHE).map((c) => c.id));
  const G = {};
  for (const o of ops) {
    if (o.categorie !== 'a-classer' || o.montant >= 0 || o.etranger || /^(virement|opération|chèque|retrait)/i.test(o.libelle))
      continue;
    const cle = cleCommercant(o.libelle);
    if (!cle || cle.length < 3 || vus.has(cle) || (o.pass && o.libelle.length <= 7)) continue;
    (G[cle] ||= { cle, libelle: o.libelle, poids: 0, nb: 0 }).poids -= o.montant;
    G[cle].nb++;
    if (o.libelle.length > G[cle].libelle.length) G[cle].libelle = o.libelle;
  }
  return Object.values(G)
    .sort((a, b) => b.poids + b.nb * 8 - a.poids - a.nb * 8)
    .slice(0, max);
}
