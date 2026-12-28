import { Check, FileUp } from 'lucide-react';
import { useRef, useState } from 'react';
import { agir, useMagasin } from '../magasin.js';
import { Bouton, Champ, Feuille } from '../composants/ui.jsx';
import { rapprocher } from '../moteur/coffre.js';
import { decoder, identifier, lireFichier } from '../moteur/imports.js';
import { dateLisible, eur, identifiant, plusJours } from '../moteur/outils.js';
import { commandesPass, enLignes, lirePass, relierPass } from '../moteur/pass.js';
import { assembler, lireReleveBNP, operationsBNP } from '../moteur/releve-bnp.js';
import { estLot, Lot } from '../composants/lot.jsx';

const ERREURS = {
  pdf: 'Je sais lire les relevés PDF de BNP et de la carte PASS, pas celui-ci. Pour une autre banque, il faut son relevé au format CSV : la marche à suivre est juste en dessous.',
  'pdf-abime': 'Ce PDF n’a pas pu être lu. Télécharge-le à nouveau, puis réessaie.',
  'pdf-seul': 'Dépose les PDF à part, sans mélanger avec un autre format.',
  excel: 'Ce fichier est un classeur Excel. Ouvre-le et enregistre-le au format CSV.',
  vide: 'Ce fichier est vide.',
  illisible: 'Je n’ai pas reconnu les colonnes de ce fichier. Envoie-le à Claude pour qu’il ajoute ce format.',
};
const BANQUES = {
  bnp: ['BNP Paribas', 'courant', /bnp/i],
  revolut: ['Revolut', 'courant', /revolut/i],
  'trade-republic': ['Trade Republic', 'courtier', /trade/i],
  autre: ['Nouveau compte', 'courant', /$^/],
};

/** Résultat de la lecture : ce qui est nouveau, ce qui est vérifié, ce qui manque. */
function ReleveBNP({ r, fermer, retour }) {
  const { etat } = useMagasin();
  const courants = etat.comptes.filter((c) => c.type === 'courant');
  const compte = (courants.find((c) => /bnp/i.test(c.nom)) || courants[0])?.id || 'c-bnp';
  const cc = r.releves.filter((x) => x.type === 'cheques');
  const lignes = operationsBNP(cc, compte);
  const c = rapprocher(lignes, etat.operations);
  const livrets = Object.values(r.dernier).filter((x) => x.type === 'livret' && x.cloture !== null);
  const depuisBanque = etat.operations
    .filter((o) => o.compte === compte && o.source === 'banque')
    .reduce((m, o) => (!m || o.date < m ? o.date : m), '');
  const trous = r.trous.filter((t) => t.nom !== 'BNP Paribas' || !depuisBanque || t.du < depuisBanque); // la connexion à la banque couvre déjà le reste
  const n = (x, un, des) => `${x.toLocaleString('fr-FR')} ${x > 1 ? des : un}`;
  const poser = () => {
    const cmd = [];
    if (!courants.length)
      cmd.push({
        t: 'poser',
        liste: 'comptes',
        valeur: {
          id: compte,
          nom: 'BNP Paribas',
          type: 'courant',
          solde: cc.at(-1)?.cloture ?? null,
          dateSolde: cc.at(-1)?.au || null,
        },
      });
    for (const l of livrets) {
      const x = etat.comptes.find((k) => k.type === 'epargne' && k.nom.toLowerCase() === l.nom.toLowerCase());
      if (!x || !x.dateSolde || x.dateSolde < l.au)
        cmd.push({
          t: 'poser',
          liste: 'comptes',
          valeur: {
            id: x?.id || `livret-${l.nom.toLowerCase().replace(/\s+/g, '-')}`,
            nom: x?.nom || l.nom,
            type: 'epargne',
            solde: l.cloture,
            dateSolde: l.au,
          },
        });
    }
    if (lignes.length) cmd.push({ t: 'ajouterOps', lignes });
    fermer();
    agir(cmd, c.ajoutees.length ? `${n(c.ajoutees.length, 'opération ajoutée', 'opérations ajoutées')}` : 'Tout était déjà là');
  };
  return (
    <Feuille
      titre="Relevés BNP"
      fermer={fermer}
      pied={
        <>
          <Bouton genre="doux" onClick={retour}>
            Changer de fichiers
          </Bouton>
          <Bouton onClick={poser} disabled={r.faux.length > 0 && !lignes.length}>
            Ajouter
          </Bouton>
        </>
      }
    >
      <p className="grand">{n(c.ajoutees.length, 'nouvelle opération', 'nouvelles opérations')}</p>
      <ul className="constats">
        <li>
          <Check size={18} aria-hidden />
          {n(r.releves.length, 'relevé différent lu', 'relevés différents lus')}
          {r.doublons > 0 && `, ${n(r.doublons, 'doublon ignoré', 'doublons ignorés')}`}
        </li>
        {c.doublons > 0 && (
          <li>
            <Check size={18} aria-hidden />
            {n(c.doublons, 'opération déjà connue, elle ne compte', 'opérations déjà connues, elles ne comptent')} pas deux fois
          </li>
        )}
        {r.faux.length === 0 && r.ruptures.length === 0 && (
          <li>
            <Check size={18} aria-hidden />
            Tous les soldes tombent justes au centime
          </li>
        )}
      </ul>
      {r.faux.length > 0 && (
        <p className="erreur" role="alert">
          {n(r.faux.length, 'relevé ne tombe', 'relevés ne tombent')} pas juste, à partir du {dateLisible(r.faux[0].du, true)}.
          Vérifie avant d’ajouter.
        </p>
      )}
      {trous.length > 0 && (
        <div className="attention">
          <b>Il manque des relevés</b>
          <p>Télécharge ceux-ci chez BNP, puis dépose-les ici :</p>
          <ul className="manques">
            {trous.map((t) => (
              <li key={t.nom + t.du}>
                {t.nom === 'BNP Paribas' ? 'Compte chèques' : t.nom}, du {dateLisible(plusJours(t.du, 1), true)} au{' '}
                {dateLisible(t.au, true)}
              </li>
            ))}
          </ul>
        </div>
      )}
      {r.autres > 0 && <p className="aide">{n(r.autres, 'autre fichier laissé', 'autres fichiers laissés')} de côté.</p>}
    </Feuille>
  );
}

export function Importer({ fermer, compte: impose }) {
  const { etat, date } = useMagasin();
  const [r, setR] = useState(null);
  const [erreur, setErreur] = useState('');
  const [compte, setCompte] = useState('');
  const [survol, setSurvol] = useState(false);
  const champ = useRef(null);
  const [pass, setPass] = useState(null);
  const [lecture, setLecture] = useState('');
  const [bnp, setBnp] = useState(null);
  const [lot, setLot] = useState(null);
  const lirePDFs = async (L) => {
    if (import.meta.env.MODE === 'apercu') throw new Error('illisible');
    const { pagesPDF } = await import('../pdf.js');
    const R = { pass: [], bnp: [], autres: [] };
    for (const [i, f] of L.entries()) {
      setLecture(L.length > 1 ? `Lecture ${i + 1} sur ${L.length}` : 'Lecture…');
      let pages;
      try {
        pages = await pagesPDF(new Uint8Array(await f.arrayBuffer()));
      } catch {
        if (L.length === 1) throw new Error('pdf-abime');
        R.autres.push(f.name);
        continue;
      }
      const b = lireReleveBNP(pages);
      const p = !b && lirePass(pages.flatMap((x) => enLignes(x)));
      if (b) R.bnp.push(b);
      else if (p) R.pass.push(p);
      else R.autres.push(f.name);
    }
    if (!R.pass.length && !R.bnp.length) throw new Error('pdf');
    R.pass.sort((x, y) => (x.debut < y.debut ? -1 : 1));
    return R;
  };
  const ouvrir = async (fichiers) => {
    const tous = [...(fichiers || [])];
    const f = tous[0];
    if (!f) return;
    setErreur('');
    if (/\.json$/i.test(f.name)) {
      const t = await f.text();
      return estLot(t) ? setLot(t) : setErreur(ERREURS.illisible);
    }
    const pdf = tous.filter((x) => /\.pdf$/i.test(x.name));
    if (pdf.length) {
      try {
        if (pdf.length < tous.length) throw new Error('pdf-seul');
        const R = await lirePDFs(pdf);
        if (R.bnp.length) setBnp({ ...assembler(R.bnp), autres: R.autres.length + R.pass.length });
        else
          setPass({
            releves: R.pass,
            ...relierPass(
              R.pass.flatMap((x) => x.achats),
              etat.operations,
            ),
          });
      } catch (e) {
        setErreur(ERREURS[e.message] || ERREURS['pdf-abime']);
      }
      setLecture('');
      return;
    }
    try {
      const x = lireFichier(decoder(new Uint8Array(await f.arrayBuffer())), f.name);
      const b = BANQUES[x.type] || BANQUES.autre;
      setR(x);
      setCompte(
        impose || etat.comptes.find((c) => b[2].test(c.nom))?.id || (x.type === 'autre' && etat.comptes[0]?.id) || 'nouveau',
      );
    } catch (e) {
      setErreur(ERREURS[e.message] || ERREURS.illisible);
    }
  };
  const id = compte === 'nouveau' ? `c-${r?.type}` : compte;
  const lignes = r ? identifier(r.operations, id).map((o) => ({ ...o, source: 'fichier' })) : [];
  const c = r && rapprocher(lignes, etat.operations);
  const dates = lignes.map((o) => o.date).sort();
  const importer = () => {
    const b = BANQUES[r.type] || BANQUES.autre;
    const cmd = [];
    const neuf = compte === 'nouveau' && !etat.comptes.some((x) => x.id === id);
    const actuel = etat.comptes.find((x) => x.id === id);
    const solde = r.solde ?? r.soldeCalcule ?? null;
    const dateSolde = r.dateSolde || dates.at(-1) || date;
    if (neuf)
      cmd.push({
        t: 'poser',
        liste: 'comptes',
        valeur: { id, nom: b[0], type: b[1], solde, dateSolde: solde === null ? null : dateSolde },
      });
    else if (solde !== null && (!actuel?.dateSolde || actuel.solde === null || dateSolde >= actuel.dateSolde))
      cmd.push({ t: 'poser', liste: 'comptes', valeur: { id, solde, dateSolde } });
    cmd.push({ t: 'ajouterOps', lignes });
    for (const p of r.positions) {
      const connu = etat.placements.find((x) => x.isin === p.isin);
      cmd.push({
        t: 'poser',
        liste: 'placements',
        valeur: {
          id: connu?.id || identifiant() + p.isin,
          isin: p.isin,
          nom: p.nom,
          enveloppe: connu?.enveloppe || 'Compte-titres',
          quantite: p.quantite,
          cout: p.cout,
          valeur: p.valeur,
          dateValeur: p.datePrix || date,
        },
      });
    }
    fermer();
    agir(cmd, `${c.ajoutees.length} ${c.ajoutees.length > 1 ? 'opérations ajoutées' : 'opération ajoutée'}`);
  };
  if (lot) return <Lot texte={lot} fermer={fermer} />;
  if (bnp) return <ReleveBNP r={bnp} fermer={fermer} retour={() => setBnp(null)} />;
  if (pass)
    return (
      <Feuille
        titre="Carte PASS"
        fermer={fermer}
        pied={
          <>
            <Bouton genre="doux" onClick={() => setPass(null)}>
              Changer de fichiers
            </Bouton>
            <Bouton
              disabled={!pass.relies.length}
              onClick={() => {
                fermer();
                agir(commandesPass(pass.relies), `${pass.relies.length} achats ont retrouvé leur magasin`);
              }}
            >
              Compléter
            </Bouton>
          </>
        }
      >
        <p className="grand">
          {pass.relies.length
            ? `${pass.relies.length} ${pass.relies.length > 1 ? 'achats reliés' : 'achat relié'} à leur prélèvement`
            : pass.deja
              ? 'Tout est déjà complété'
              : 'Aucun prélèvement correspondant'}
        </p>
        <p className="aide">
          {pass.releves.length} {pass.releves.length > 1 ? 'relevés lus' : 'relevé lu'}, du{' '}
          {dateLisible(pass.releves[0].debut, true)} au {dateLisible(pass.releves.at(-1).fin, true)}.{' '}
          {pass.deja > 0 && `${pass.deja} déjà complétés. `}
          {pass.releves.every((x) => x.juste)
            ? 'Les totaux correspondent au centime près.'
            : 'Un total ne tombe pas juste : vérifie que chaque relevé est complet.'}
        </p>
        {pass.seuls.length > 0 && (
          <p className="aide">
            {pass.seuls.length} {pass.seuls.length > 1 ? 'achats n’ont' : 'achat n’a'} pas de prélèvement dans Marge, souvent
            parce que ton historique BNP commence après. {pass.seuls.length > 1 ? 'Ils ne seront' : 'Il ne sera'} pas{' '}
            {pass.seuls.length > 1 ? 'ajoutés' : 'ajouté'}.
          </p>
        )}
        <div className="liste apercu-import">
          {[...pass.relies]
            .sort((a, b) => a.achat.montant - b.achat.montant)
            .slice(0, 5)
            .map(({ achat, op }) => (
              <div className="ligne" key={op.id}>
                <Check size={18} aria-hidden />
                <span className="ligne-texte">
                  <span className="ligne-titre">{achat.nom}</span>
                  <span className="ligne-sous">{dateLisible(achat.date, true)}</span>
                </span>
                <span className="montant">{eur(achat.montant, 2)}</span>
              </div>
            ))}
        </div>
      </Feuille>
    );
  return (
    <Feuille
      titre="Importer un relevé"
      fermer={fermer}
      pied={
        r && (
          <>
            <Bouton genre="doux" onClick={() => setR(null)}>
              Changer de fichier
            </Bouton>
            <Bouton onClick={importer} disabled={!lignes.length}>
              Importer
            </Bouton>
          </>
        )
      }
    >
      {!r ? (
        <>
          <button
            type="button"
            className={`depot${survol ? ' dessus' : ''}`}
            onClick={() => champ.current.click()}
            onDragOver={(e) => {
              e.preventDefault();
              setSurvol(true);
            }}
            onDragLeave={() => setSurvol(false)}
            onDrop={(e) => {
              e.preventDefault();
              setSurvol(false);
              ouvrir(e.dataTransfer.files);
            }}
          >
            <FileUp size={28} strokeWidth={1.5} aria-hidden />
            <b>{lecture || 'Choisir un fichier'}</b>
            <span>
              {lecture
                ? 'Tes fichiers restent sur cet appareil'
                : 'CSV de ta banque, ou PDF de BNP et de la carte PASS, tous à la fois'}
            </span>
          </button>
          <input
            ref={champ}
            type="file"
            multiple
            accept=".csv,.txt,.ofx,.tsv,.pdf,.json,text/csv,application/pdf,application/json"
            hidden
            onChange={(e) => {
              ouvrir(e.target.files);
              e.target.value = '';
            }}
            aria-label="Fichier du relevé"
          />
          {erreur && (
            <p className="erreur" role="alert">
              {erreur}
            </p>
          )}
          <div className="guides">
            <details>
              <summary>Depuis Carrefour Banque (carte PASS)</summary>
              <p>
                Dans ton espace client, télécharge tes relevés PDF et dépose-les tous ici. BNP n’affiche que « Carrefour Banque »
                : Marge retrouve le magasin de chaque achat, sans rien compter deux fois.
              </p>
            </details>
            <details>
              <summary>Depuis BNP Paribas</summary>
              <p>
                Le plus complet : télécharge tes relevés PDF mensuels et dépose-les tous. Marge se fie à leur contenu, ignore les
                doublons et te dit quels mois manquent. Pour les derniers jours, sur le site : ouvre ton compte, puis « + » à
                droite de la recherche et « Télécharger mes opérations ». La banque donne environ 31 jours à la fois.
              </p>
            </details>
            <details>
              <summary>Depuis Revolut</summary>
              <p>Ouvre ton compte en euros, puis « Relevé ». Choisis la période et le format Excel ou CSV.</p>
            </details>
            <details>
              <summary>Depuis Trade Republic</summary>
              <p>Profil, « Relevés de compte », puis « Export des transactions ».</p>
            </details>
          </div>
        </>
      ) : (
        <>
          <p className="grand">
            {r.format} : {c.ajoutees.length} {c.ajoutees.length > 1 ? 'nouvelles opérations' : 'nouvelle opération'}
          </p>
          <p className="aide">
            {dates.length > 0 && `Du ${dateLisible(dates[0], true)} au ${dateLisible(dates.at(-1), true)}. `}
            {c.doublons > 0 && `${c.doublons} déjà connues, elles ne seront pas comptées deux fois. `}
            {r.ignorees > 0 && `${r.ignorees} lignes sans montant ignorées. `}
            {r.positions.length > 0 && `${r.positions.length} placements reconnus.`}
          </p>
          <Champ nom="Compte" value={compte} onChange={(e) => setCompte(e.target.value)}>
            {etat.comptes.map((x) => (
              <option key={x.id} value={x.id}>
                {x.nom}
              </option>
            ))}
            <option value="nouveau">Nouveau compte</option>
          </Champ>
          <div className="liste apercu-import">
            {c.ajoutees.slice(0, 4).map((o) => (
              <div className="ligne" key={o.id}>
                <span className="ligne-texte">
                  <span className="ligne-titre">{o.libelle}</span>
                  <span className="ligne-sous">{dateLisible(o.date)}</span>
                </span>
                <span className="montant">{eur(o.montant, 2)}</span>
              </div>
            ))}
          </div>
        </>
      )}
    </Feuille>
  );
}
