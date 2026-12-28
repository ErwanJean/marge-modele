// Un fichier unique qui installe tout d'un coup : comptes, historique, documents, périodes, tâches. Préparé hors de l'app, relu ici avant d'être appliqué.
import { LISTES, rapprocher } from './coffre.js';
import { identifier } from './imports.js';
import { TYPES_COMPTE } from './calculs.js';

const NOMS = {
  documents: ['document', 'documents'],
  taches: ['chose à régler', 'choses à régler'],
  periodes: ['période', 'périodes'],
  charges: ['dépense fixe', 'dépenses fixes'],
  placements: ['placement', 'placements'],
  commercants: ['commerçant identifié', 'commerçants identifiés'],
  regles: ['règle', 'règles'],
  comptes: ['compte mis à jour', 'comptes mis à jour'],
  reponses: ['réponse', 'réponses'],
  revenus: ['revenu', 'revenus'],
  evenements: ['changement prévu', 'changements prévus'],
};
const RETIRABLES = { charges: 'nom', taches: 'titre', regles: 'cle', evenements: 'nom', revenus: 'nom' };
const RETIRES = {
  charges: ['dépense fixe retirée', 'dépenses fixes retirées'],
  taches: ['tâche retirée', 'tâches retirées'],
  regles: ['règle retirée', 'règles retirées'],
  evenements: ['changement retiré', 'changements retirés'],
  revenus: ['revenu retiré', 'revenus retirés'],
};
/** « @bnp » désigne le compte courant dont le nom contient bnp, « @trade » le compte de courtage. */
export function trouverCompte(etat, jeton) {
  const m = jeton.slice(1).toLowerCase();
  const L = etat.comptes.filter((c) => c.type !== 'carte' && (c.nom || '').toLowerCase().includes(m));
  return (L.find((c) => c.banque) || L[0])?.id || null;
}
export function lireLot(texte, etat) {
  const j = JSON.parse(texte);
  if (j?.application !== 'palier-lot' || !Array.isArray(j.commandes)) throw new Error('format');
  const K = [];
  const n = {};
  const moins = {};
  let ops = 0;
  let connues = 0;
  const absents = new Set();
  for (const c of j.commandes) {
    if (c.t === 'poser' && LISTES.includes(c.liste) && c.liste !== 'banques' && c.valeur && typeof c.valeur.id === 'string') {
      const v = { ...c.valeur };
      if (c.liste === 'comptes') {
        if (v.type && !TYPES_COMPTE[v.type]) throw new Error('format');
        const jumeau = etat.comptes.find((x) => x.type === v.type && (x.nom || '').toLowerCase() === (v.nom || '').toLowerCase());
        if (jumeau) v.id = jumeau.id;
        if (v.id.startsWith('@')) {
          const id = trouverCompte(etat, v.id);
          const compte = etat.comptes.find((x) => x.id === id);
          if (!compte || Object.entries(c.si || {}).some(([k, x]) => compte[k] !== x)) continue;
          v.id = id;
        }
      } // si : seulement tant que le compte est dans l'état prévu
      if (c.liste === 'documents') {
        v.id = etat.documents.find((d) => d.titre === v.titre && (d.organisme || '') === (v.organisme || ''))?.id || v.id;
        v.champs = (Array.isArray(v.champs) ? v.champs : []).filter((x) => Array.isArray(x) && x.length === 2).slice(0, 25);
        v.resume = String(v.resume || '').slice(0, 6000);
      }
      if (['periodes', 'charges', 'revenus', 'evenements'].includes(c.liste))
        v.id = etat[c.liste].find((x) => (x.nom || '').toLowerCase() === (v.nom || '').toLowerCase())?.id || v.id;
      if (c.liste === 'taches') {
        const t = etat.taches.find((x) => x.titre === v.titre);
        if (t) {
          v.id = t.id;
          if (v.statut !== 'regle') v.statut = t.statut;
        }
      } // une chose déjà réglée le reste
      if (c.liste === 'placements')
        v.id =
          etat.placements.find((p) => (v.isin ? p.isin === v.isin : (p.nom || '').toLowerCase() === (v.nom || '').toLowerCase()))
            ?.id || v.id;
      K.push({ t: 'poser', liste: c.liste, valeur: v });
      if (c.liste !== 'commercants' || v.nom) n[c.liste] = (n[c.liste] || 0) + 1;
    } else if (c.t === 'retirer' && RETIRABLES[c.liste] && typeof c.nom === 'string') {
      const x = etat[c.liste].find((y) => String(y[RETIRABLES[c.liste]] || '').toLowerCase() === c.nom.toLowerCase());
      if (x) {
        K.push({ t: 'retirer', liste: c.liste, id: x.id });
        moins[c.liste] = (moins[c.liste] || 0) + 1;
      }
    } else if (c.t === 'fusionner' && c.cle === 'profil' && c.valeur) {
      K.push({ t: 'fusionner', cle: 'profil', valeur: c.valeur });
      n.profil = 1;
    } else if (c.t === 'ajouterOps' && Array.isArray(c.lignes)) {
      const compte = String(c.compte || '').startsWith('@') ? trouverCompte(etat, c.compte) : c.compte;
      if (!compte) {
        absents.add(c.compte);
        continue;
      }
      const bonnes = c.lignes
        .filter((l) => /^\d{4}-\d\d-\d\d$/.test(l.date) && Number.isFinite(l.montant))
        .map((l) => ({
          date: l.date,
          montant: l.montant,
          libelle: String(l.libelle || '').slice(0, 120),
          brut: String(l.brut || '').slice(0, 200),
          source: 'fichier',
          ...(l.ref ? { ref: String(l.ref).slice(0, 80) } : {}),
          ...(l.indice ? { indice: l.indice } : {}),
        }));
      const lignes = identifier(bonnes, compte); // mêmes identifiants qu'un import dans l'app : déposer ensuite les PDF ne double rien
      const r = rapprocher(lignes, etat.operations);
      ops += r.ajoutees.length;
      connues += r.doublons;
      K.push({ t: 'ajouterOps', lignes });
    } else throw new Error('format');
  }
  const resume = [
    ...(ops || connues
      ? [
          `${ops.toLocaleString('fr-FR')} ${ops > 1 ? 'anciennes opérations' : 'ancienne opération'}${connues ? ` (${connues} déjà connues, jamais comptées deux fois)` : ''}`,
        ]
      : []),
    ...Object.entries(n)
      .filter(([k]) => NOMS[k])
      .map(([k, x]) => `${x} ${NOMS[k][x > 1 ? 1 : 0]}`),
    ...(n.profil ? ['ton revenu et ton trajet'] : []),
    ...Object.entries(moins).map(([k, x]) => `${x} ${RETIRES[k][x > 1 ? 1 : 0]}`),
  ];
  return { commandes: K, resume, absents: [...absents] };
}
