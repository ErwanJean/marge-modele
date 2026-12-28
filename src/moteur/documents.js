// Lit un document (fiche de paie, contrat, assurance…) et en tire les chiffres utiles. Tout se passe sur l'appareil.
import { arrondi, dateLisible, ecartJours, eur, moisDe, normaliser } from './outils.js';

export const TYPES_DOCUMENT = {
  paie: 'Fiche de paie',
  travail: 'Contrat de travail ou de stage',
  pret: 'Crédit',
  assurance: 'Assurance',
  epargne: 'Épargne et placements',
  banque: 'Banque',
  scolarite: 'Études',
  autre: 'Autre',
};

/** Montants d'une ligne, dans l'ordre. Comprend « 1 391,24 », « 1489 70 » et « 58.09 ». */
export function montants(ligne) {
  return [...ligne.matchAll(/(?<![\d,.])(\d{1,3}(?: \d{3})+|\d+)[ ,.](\d{2})(?!\d)/g)].map((m) =>
    Number(`${m[1].replace(/ /g, '')}.${m[2]}`),
  );
}
const MOIS = [
  'JANVIER',
  'FEVRIER',
  'MARS',
  'AVRIL',
  'MAI',
  'JUIN',
  'JUILLET',
  'AOUT',
  'SEPTEMBRE',
  'OCTOBRE',
  'NOVEMBRE',
  'DECEMBRE',
];
/** Dates d'un texte, au format AAAA-MM-JJ. */
export function dates(texte) {
  const L = [];
  for (const m of texte.matchAll(/(?<!\d)(\d{1,2})[./-](\d{2})[./-](\d{4}|\d{2})(?!\d)/g)) {
    const a = m[3].length === 2 ? `20${m[3]}` : m[3];
    if (+m[2] <= 12 && +m[1] <= 31 && +m[1] > 0) L.push([m.index, `${a}-${m[2]}-${m[1].padStart(2, '0')}`]);
  }
  for (const m of normaliser(texte).matchAll(new RegExp(`(?<!\\d)(\\d{1,2})(?:ER)? (${MOIS.join('|')}) (\\d{4})`, 'g')))
    L.push([m.index, `${m[3]}-${String(MOIS.indexOf(m[2]) + 1).padStart(2, '0')}-${m[1].padStart(2, '0')}`]);
  return L.sort((a, b) => a[0] - b[0]).map((x) => x[1]);
}
/** Cache ce qui n'aide pas à comprendre et ne doit pas traîner : IBAN, numéro de sécurité sociale, téléphone, e-mail, date de naissance. */
export function masquer(t) {
  return t
    .replace(/\b[A-Z]{2}\d{2}(?: ?[A-Z0-9]{4}){3,7}(?: ?[A-Z0-9]{1,3})?\b/g, '[IBAN]')
    .replace(/[\w.+-]+@[\w-]+\.[\w.]+/g, '[e-mail]')
    .replace(/(?<!\d)[12](?: ?\d){12,14}(?!\d)/g, '[numéro]')
    .replace(/(?<!\d)(?:\+33 ?|0)[1-9](?:[ .-]?\d{2}){4}(?!\d)/g, '[téléphone]')
    .replace(/(n[ée]+(?:\(e\))?\s+le\s*:?\s*)\d{1,2}[./]\d{2}(?:[./]\d{2,4})?/gi, '$1[date]')
    .replace(/(?<![\d,.])\d(?:[ .-]?\d){9,}(?![\d,])/g, '[numéro]');
}
/** « Bouygues Telecom - Bulletin de paie - 2026-06.pdf » -> { organisme, titre, mois } */
export function lireNom(nom) {
  const n = String(nom || '')
    .replace(/\.\w{2,4}$/, '')
    .trim();
  const bnp = n.match(/^(.+?)_[A-Za-z0-9]{10,}_(20\d{2}-\d{2})-\d{2}$/);
  if (bnp) return { organisme: 'BNP Paribas', titre: bnp[1].slice(0, 80), mois: bnp[2] };
  const p = n.split(/\s+-\s+/);
  const mois = n.match(/(20\d{2})-(\d{2})/)?.[0] || '';
  return {
    organisme: p.length > 1 ? p[0].slice(0, 60) : '',
    titre: (p.length > 1
      ? p
          .slice(1)
          .filter((x) => !/^20\d{2}([-_]\d{2,4})*$/.test(x))
          .join(', ')
      : n
    ).slice(0, 80),
    mois,
  };
}

const premier = (L, r, k = 0) => {
  for (const l of L)
    if (r.test(normaliser(l))) {
      const m = montants(l);
      if (m.length > k) return m[k];
    }
  return null;
};
const LECTEURS = [
  [
    'banque',
    /RELEVE DE (LIVRET|COMPTE|LDDS|LEP|CEL|PEL)\b/,
    (L) => {
      const titre = L.find((l) => /RELEVE DE (LIVRET|COMPTE|LDDS|LEP|CEL|PEL)\b/.test(normaliser(l))) || '';
      const nom = titre
        .replace(/^.*?relev[ée] de /i, '')
        .replace(/\bP\. ?\d.*$/i, '')
        .trim()
        .toLowerCase()
        .replace(/^\w/, (c) => c.toUpperCase())
        .replace(/ a$/, ' A');
      const S = L.filter(
        (l) =>
          /SOLDE (CREDITEUR|DEBITEUR)/.test(normaliser(l)) &&
          dates(l).length &&
          montants(l.replace(/\d{2}[./]\d{2}[./]\d{4}/g, ' ')).length,
      );
      const s = S.at(-1);
      const v = s ? montants(s.replace(/\d{2}[./]\d{2}[./]\d{4}/g, ' ')).at(-1) : null;
      return {
        date: s ? dates(s).at(-1) : null,
        champs: [
          ['Compte', nom || null],
          ['Solde', v === null ? null : /DEBITEUR/.test(normaliser(s)) ? -v : v],
          ['Au', s ? dates(s).at(-1) : null],
        ],
      };
    },
  ],
  [
    'paie',
    /BULLETIN DE (PAIE|SALAIRE)/,
    (L) => {
      const net = premier(L, /NET A PAYER AVANT IMP/) ?? premier(L, /NET A PAYER/) ?? premier(L, /SALAIRE NET/);
      const brut = premier(L, /TOTAL BRUT/) ?? premier(L, /^BRUT /);
      const paie = L.find((l) => /DATE DE PAI|PAIEMENT LE/.test(normaliser(l)));
      const i = L.findIndex((l) => /\bPERIODE\b/.test(normaliser(l)) && dates(l).length);
      const P = i < 0 ? [] : dates(L.slice(i, i + 2).join(' '));
      const verse = paie ? dates(paie.slice(paie.search(/pai/i))).at(-1) : null;
      return {
        date: verse || P.at(-1) || null,
        champs: [
          ['Net versé', net],
          ['Brut', brut],
          ['Payé le', verse],
          ['Période', P.length > 1 ? [P[0], P[1]] : null],
        ],
      };
    },
  ],
  [
    'travail',
    /CONVENTION DE STAGE|CONTRAT DE TRAVAIL|CONTRAT D.? ?APPRENTISSAGE|CONTRAT DE MISSION|CONTRAT D.? ?ALTERNANCE/,
    (L, T) => {
      const stage = /CONVENTION DE STAGE/.test(normaliser(T.slice(0, 4000)));
      const p = T.match(/(?:r[ée]mun[ée]ration|gratification|salaire)[^.]{0,140}?((?:\d{1,3} )?\d{1,4}[,.]\d{2})\s*(?:€|euros)/i);
      const h =
        T.match(/(\d{1,2}(?:,\d+)?)\s*(?:heures|h)\b[^.]{0,30}(?:travail|hebdo|semaine)/i) ||
        T.match(/hebdomadaire[^.]{0,30}?(\d{1,2}(?:,\d+)?)\s*heures/i);
      const d = T.match(
        /(?:à compter du|du|date de d[ée]but\s*:?)\s*(\d{1,2}[./]\d{2}[./]\d{4})(?:[^.]{0,25}?(?:au|date de fin\s*:?)\s*(\d{1,2}[./]\d{2}[./]\d{4}))?/i,
      );
      const D = d ? dates(d[0]) : [];
      return {
        date: D[0] || null,
        champs: [
          [
            'Nature',
            stage
              ? 'Stage'
              : /INDETERMINEE/.test(normaliser(T.slice(0, 3000)))
                ? 'CDI'
                : /DETERMINEE/.test(normaliser(T.slice(0, 3000)))
                  ? 'CDD'
                  : /APPRENTI/.test(normaliser(T.slice(0, 3000)))
                    ? 'Apprentissage'
                    : null,
          ],
          [/brut/i.test(p?.[0] || '') ? 'Brut par mois' : 'Montant', p ? montants(p[0]).at(-1) : null],
          ['Heures par semaine', h ? h[1] : null],
          ['Début', D[0] || null],
          ['Fin', D[1] || null],
        ],
      };
    },
  ],
  [
    'assurance',
    /CONTRAT D.? ?ASSURANCE|AVIS D.? ?ECHEANCE|CONDITIONS PARTICULIERES/,
    (L, T) => {
      const an = premier(L, /COTISATION ANNUELLE|COTISATION.*(PAR|\/) ?AN\b/);
      const mois = an === null ? premier(L, /COTISATION MENSUELLE|PAR MOIS/) : null;
      const e = normaliser(T).match(new RegExp(`ECHEANCE[^.]{0,60}?1 ?ER (${MOIS.join('|')})`));
      const effet = L.find((l) => /PREND EFFET|DATE D.? ?EFFET/.test(normaliser(l)) && dates(l).length);
      const nom = (T.match(/\b(auto|habitation|sant[ée]|scolaire|voyage)\b/i)?.[0] || '').toLowerCase();
      return {
        date: effet ? dates(effet)[0] : null,
        champs: [
          ['Couvre', nom ? nom[0].toUpperCase() + nom.slice(1) : null],
          ['Par an', an],
          ['Par mois', mois],
          [
            'Échéance',
            e
              ? `1er ${e[1].toLowerCase().replace('fevrier', 'février').replace('aout', 'août').replace('decembre', 'décembre')}`
              : null,
          ],
          ['Depuis le', effet ? dates(effet)[0] : null],
        ],
      };
    },
  ],
  [
    'pret',
    /TABLEAU D.? ?AMORTISSEMENT|OFFRE DE (PRET|CREDIT|CONTRAT DE CREDIT)|PRET ETUDIANT|CREDIT A LA CONSOMMATION/,
    (L, T) => {
      const taux = T.match(/taux (?:d[ée]biteur|nominal|annuel)[^%]{0,60}?(\d{1,2}[,.]\d{1,3})\s*%/i);
      const taeg = T.match(/TAEG[^%]{0,80}?(\d{1,2}[,.]\d{1,3})\s*%/i);
      const duree = T.match(/(\d{2,3})\s*(?:mois|mensualit[ée]s)/i);
      return {
        date: null,
        champs: [
          ['Montant emprunté', premier(L, /MONTANT (TOTAL )?DU (CREDIT|PRET)|CAPITAL EMPRUNTE/)],
          ['Taux', taux ? `${taux[1]} %` : null],
          ['TAEG', taeg ? `${taeg[1]} %` : null],
          ['Durée', duree ? `${duree[1]} mois` : null],
          ['Assurance', premier(L, /ASSURANCE/)],
        ],
      };
    },
  ],
  [
    'epargne',
    /PERCOL|\bPERO?B?\b.*RETRAITE|PLAN D.? ?EPARGNE|EPARGNE SALARIALE|INTEREPARGNE/,
    (L) => ({
      date: dates(L.slice(0, 40).join(' '))[0] || null,
      champs: [['Total', premier(L, /TOTAL|MONTANT GLOBAL|VALORISATION/)]],
    }),
  ],
  [
    'scolarite',
    /SCOLARITE|UNIVERSITE|BUSINESS SCHOOL/,
    (L) => ({ date: dates(L.slice(0, 40).join(' '))[0] || null, champs: [['Total', premier(L, /TOTAL TTC|TOTAL/)]] }),
  ],
  ['banque', /CONVENTION DE COMPTE|CONDITIONS TARIFAIRES|BROCHURE TARIFAIRE/, () => ({ date: null, champs: [] })],
];
/** Renvoie { type, titre, organisme, date, champs: [[nom, valeur]], texte } ou null si le PDF est une image. */
export function lireDocument(lignes, nomFichier = '') {
  const texte = lignes.join('\n');
  if (texte.replace(/\s/g, '').length < 40) return null;
  const N = normaliser(texte.slice(0, 12000));
  const nom = lireNom(nomFichier);
  const trouve = LECTEURS.map((x) => [N.search(x[1]), x])
    .filter(([i]) => i >= 0)
    .sort((a, b) => a[0] - b[0])[0]?.[1];
  const r = trouve ? trouve[2](lignes, texte.replace(/\s*\n\s*/g, ' ')) : { date: null, champs: [] };
  const type = trouve?.[0] || 'autre';
  return {
    type,
    titre:
      type === 'banque' && r.champs[0]?.[0] === 'Compte' && r.champs[0][1]
        ? `Relevé ${r.champs[0][1].toLowerCase().replace(/ a$/, ' A')}`
        : nom.titre || TYPES_DOCUMENT[type],
    organisme: nom.organisme,
    date: r.date || (nom.mois ? `${nom.mois}-01` : dates(texte)[0] || null),
    champs: r.champs.filter(([, v]) => v !== null && v !== undefined && v !== ''),
    texte: masquer(texte).slice(0, 60000),
  };
}
/** Affiche une valeur : montant, date, période ou texte. */
export const lisible = (v, dateLisible) =>
  typeof v === 'number'
    ? eur(v, 2)
    : Array.isArray(v)
      ? v.map((d) => dateLisible(d, true)).join(' au ')
      : /^\d{4}-\d\d-\d\d$/.test(v)
        ? dateLisible(v, true)
        : String(v);

const valeur = (d, nom) => d.champs?.find(([n]) => n === nom)?.[1];
/** Compare le document avec ce que les banques ont envoyé. Renvoie une phrase courte, ou null. */
export function verifier(d, ops) {
  if (d.type !== 'paie' || !valeur(d, 'Net versé') || !d.date) return null;
  const n = valeur(d, 'Net versé');
  const o = ops.find((x) => Math.abs(x.montant - n) < 0.011 && Math.abs(ecartJours(x.date, d.date)) <= 15);
  const debut = ops.at(-1)?.date;
  return o ? { ok: true, op: o } : debut && d.date >= debut ? { ok: false } : null;
}
/** Ce que le document permet de compléter dans Marge. Rien n'est changé sans un appui. */
export function propositions(d, etat, date) {
  const P = [];
  const an = valeur(d, 'Par an');
  const parMois = valeur(d, 'Par mois');
  if (d.type === 'assurance' && (an || parMois) && !etat.charges.some((c) => c.categorie === 'assurance')) {
    const e = String(valeur(d, 'Échéance') || '').replace('1er ', '');
    const m = MOIS.indexOf(normaliser(e)) + 1;
    const an0 = Number(date.slice(0, 4));
    const debut = an && m ? `${an0 + (m < Number(date.slice(5, 7)) ? 1 : 0)}-${String(m).padStart(2, '0')}` : moisDe(date);
    P.push({
      id: 'charge',
      titre: `Ajouter ${an ? `${eur(an, 2)} par an` : `${eur(parMois, 2)} par mois`} à tes dépenses fixes`,
      texte: 'Seulement si c’est toi qui la paies.',
      message: 'Ajouté à tes dépenses fixes',
      commandes: [
        {
          t: 'poser',
          liste: 'charges',
          valeur: {
            id: `doc-${d.id}`,
            nom: [d.organisme, valeur(d, 'Couvre')?.toLowerCase()].filter(Boolean).join(', ') || 'Assurance',
            montant: an || parMois,
            categorie: 'assurance',
            rythme: an ? 'an' : 'mois',
            jour: 1,
            debut,
            fin: null,
          },
        },
      ],
    });
  }
  const net = valeur(d, 'Net versé');
  const recent = d.date && Math.abs(ecartJours(d.date, date)) <= 62;
  if (d.type === 'paie' && net && recent && Math.abs(net - (etat.profil.revenu || 0)) > 5)
    P.push({
      id: 'revenu',
      titre: `Prendre ${eur(net, 2)} comme revenu mensuel`,
      texte: `Aujourd’hui, Marge compte ${etat.profil.revenu ? eur(etat.profil.revenu) : 'aucun revenu'}. À éviter si ce mois était incomplet.`,
      message: 'Revenu mis à jour',
      commandes: [{ t: 'fusionner', cle: 'profil', valeur: { revenu: net } }],
    });
  const debut = valeur(d, 'Début');
  const fin = valeur(d, 'Fin');
  if (
    d.type === 'travail' &&
    debut &&
    (fin ? fin >= date : debut >= date) &&
    (debut !== etat.profil.debutContrat || (fin || null) !== (etat.profil.finContrat || null))
  )
    P.push({
      id: 'contrat',
      titre: 'Reprendre les dates de ce contrat',
      texte: 'Tes prévisions compteront le premier et le dernier mois au prorata.',
      message: 'Dates enregistrées',
      dates: { debutContrat: debut, finContrat: fin || '' },
    });
  const compte = valeur(d, 'Compte');
  const solde = valeur(d, 'Solde');
  const au = valeur(d, 'Au');
  if (d.type === 'banque' && typeof solde === 'number' && au && /LIVRET|LDDS|LEP|EPARGNE/.test(normaliser(compte))) {
    const c = etat.comptes.find((x) => x.type === 'epargne' && normaliser(x.nom).includes(normaliser(compte)));
    if (!c || !c.dateSolde || c.dateSolde < au)
      P.push({
        id: 'livret',
        titre: `${c ? 'Mettre' : 'Ajouter ton'} ${compte} ${c ? 'à' : 'avec'} ${eur(solde, 2)}`,
        texte: `Solde du relevé, au ${dateLisible(au, true)}.`,
        message: 'Livret enregistré',
        commandes: [
          {
            t: 'poser',
            liste: 'comptes',
            valeur: {
              id:
                c?.id ||
                `livret-${normaliser(compte)
                  .toLowerCase()
                  .replace(/[^a-z0-9]+/g, '-')}`,
              nom: c?.nom || compte,
              type: 'epargne',
              solde,
              dateSolde: au,
            },
          },
        ],
      });
  }
  const total = valeur(d, 'Total');
  const place = etat.placements.find((p) => p.enveloppe === 'Épargne salariale');
  if (d.type === 'epargne' && total && place && Math.abs(total - place.valeur) > 0.01)
    P.push({
      id: 'epargne',
      titre: `Mettre ${place.nom} à ${eur(total, 2)}`,
      texte: `Marge affiche ${eur(place.valeur, 2)}.`,
      message: 'Placement mis à jour',
      commandes: [{ t: 'poser', liste: 'placements', valeur: { id: place.id, valeur: total, dateValeur: d.date || date } }],
    });
  return P;
}

/**
 * Gratification de stage : du brut au net. La part sous 15 % du plafond horaire de la sécurité sociale (4,50 € par heure en 2026) ne paie pas de cotisations.
 * Le reste paie 6,90 % et 0,40 % de vieillesse, puis 9,70 % de CSG et CRDS sur 98,25 %. Vérifié au centime sur de vraies fiches de paie de stage de 2026.
 */
export function netStage(brut, heures = 151.67, seuil = 4.5) {
  const base = Math.max(0, brut - heures * seuil);
  return arrondi(brut - [0.069, 0.004, 0.9825 * 0.068, 0.9825 * 0.029].reduce((s, t) => s + arrondi(base * t), 0));
}

/** Un document qui ne sert plus aux calculs : une paie d'une année déjà déclarée, un contrat terminé, une année d'études passée, une attestation fiscale déjà utilisée. */
export function estArchive(d, date) {
  const fin = valeur(d, 'Au') || valeur(d, 'Fin') || (Array.isArray(valeur(d, 'Du')) ? valeur(d, 'Du')[1] : '');
  if (d.type === 'travail') return /^\d{4}-\d\d-\d\d$/.test(fin || '') && fin < date;
  const age = d.date ? ecartJours(d.date, date) : 0;
  const an = Number(date.slice(0, 4)) - (date.slice(5) < '06-15' ? 1 : 0);
  return (
    (d.type === 'paie' && !!d.date && Number(d.date.slice(0, 4)) < an) ||
    (d.type === 'scolarite' && age > 400) ||
    (/fiscal/i.test(d.titre || '') && age > 200)
  );
}
/** La seule information utile dans la liste, selon le type : un montant pour une paie, une date de fin pour un contrat. */
export function essentiel(d) {
  const v = (...N) => N.map((n) => valeur(d, n)).find((x) => x !== undefined && x !== null && x !== '');
  const m = (x, t = '') => (typeof x === 'number' ? `${eur(x, x % 1 ? 2 : 0)}${t}` : '');
  if (d.type === 'paie') return m(v('Net versé'));
  if (d.type === 'travail') {
    const f = v('Au', 'Fin');
    return /^\d{4}-/.test(f || '')
      ? `jusqu’au ${dateLisible(f, true)}`
      : v('Début')
        ? `depuis le ${dateLisible(v('Début'), true)}`
        : '';
  }
  if (d.type === 'pret') return m(v('Montant emprunté'));
  if (d.type === 'assurance') return m(v('Par an'), ' par an') || m(v('Par mois'), ' par mois');
  if (d.type === 'epargne') return m(v('Total'));
  return m(v('Solde', 'Par mois', 'Payé'));
}
