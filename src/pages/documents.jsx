import {
  Check,
  FileUp,
  FileText,
  GraduationCap,
  Landmark,
  PiggyBank,
  ReceiptText,
  ShieldCheck,
  BriefcaseBusiness,
  TriangleAlert,
} from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { agir, APERCU, appel, avertir, demander, useMagasin } from '../magasin.js';
import { Bouton, Champ, Feuille, Ligne, Titre, valeurs } from '../composants/ui.jsx';
import { moisPayes } from '../moteur/calculs.js';
import { RANGER } from '../moteur/conseiller.js';
import { essentiel, estArchive, lireDocument, lisible, propositions, TYPES_DOCUMENT, verifier } from '../moteur/documents.js';
import { dateLisible, identifiant } from '../moteur/outils.js';
import { poserAClaude } from './conseiller.jsx';
import { estLot, Lot } from '../composants/lot.jsx';

const ICONES = {
  paie: ReceiptText,
  travail: BriefcaseBusiness,
  pret: GraduationCap,
  assurance: ShieldCheck,
  epargne: PiggyBank,
  banque: Landmark,
  scolarite: GraduationCap,
  autre: FileText,
};
const Rond = ({ type }) => {
  const I = ICONES[type] || FileText;
  return (
    <span className="pastille">
      <I size={20} strokeWidth={1.75} aria-hidden />
    </span>
  );
};
const UTILITE = [
  ['Fiches de paie', 'vérifier que chaque paie est bien arrivée, au bon montant'],
  ['Contrats de travail', 'connaître les dates et le salaire, pour les prévisions'],
  ['Crédit', 'la mensualité, l’assurance, les conditions de report'],
  ['Assurances et banque', 'ce que tu paies, et quand tu peux arrêter'],
];
const morceau = (t) => (t.length > 3500 ? `${t.slice(0, 3500)}…` : t);

function Fiche({ d, neuf, fermer }) {
  const { etat, ops, date } = useMagasin();
  const [texte, setTexte] = useState(neuf ? d.texte : null);
  const [fait, setFait] = useState([]);
  const v = verifier(d, ops);
  const P = propositions(d, etat, date);
  useEffect(() => {
    if (!neuf && d.texteComplet && !APERCU)
      appel('/documents/lire', { id: d.id }).then(
        (r) => setTexte(r.texte),
        () => {},
      );
  }, []);
  const garder = async (e) => {
    e.preventDefault();
    const f = valeurs(e.target);
    fermer();
    const { texte: t, ...fiche } = d;
    const complet = neuf ? !!t : !!d.texteComplet;
    if (neuf && t && !APERCU && !(await demander('/documents/texte', { id: d.id, texte: t }))) return;
    agir(
      [
        {
          t: 'poser',
          liste: 'documents',
          valeur: {
            ...fiche,
            titre: f.titre || 'Document',
            organisme: f.organisme,
            type: f.type,
            date: f.date || null,
            resume: f.resume,
            lien: /^https:\/\//.test(f.lien) ? f.lien : null,
            texteComplet: complet,
            ajoute: d.ajoute || date,
          },
        },
      ],
      'Document rangé',
    );
  };
  const appliquer = (p) => {
    setFait([...fait, p.id]);
    agir(
      p.commandes || [{ t: 'fusionner', cle: 'profil', valeur: { ...p.dates, ...moisPayes({ ...etat.profil, ...p.dates }) } }],
      p.message,
    );
  };
  const retirer = () => {
    fermer();
    if (APERCU) agir([{ t: 'retirer', liste: 'documents', id: d.id }], 'Document supprimé');
    else demander('/documents/retirer', { id: d.id }, 'Document supprimé');
  };
  return (
    <Feuille
      titre={neuf ? 'Voici ce que j’ai lu' : d.titre}
      fermer={fermer}
      pied={
        <>
          {!neuf && (
            <Bouton genre="texte danger" onClick={retirer}>
              Supprimer
            </Bouton>
          )}
          <Bouton type="submit" form="doc">
            {neuf ? 'Ranger' : 'Enregistrer'}
          </Bouton>
        </>
      }
    >
      {d.champs?.length > 0 && (
        <dl className="compte">
          {d.champs.map(([n, x]) => (
            <div key={n}>
              <dt>{n}</dt>
              <dd>{lisible(x, dateLisible)}</dd>
            </div>
          ))}
        </dl>
      )}
      {v && (
        <p className={v.ok ? 'constat' : 'constat attention'}>
          {v.ok ? <Check size={18} aria-hidden /> : <TriangleAlert size={18} aria-hidden />}
          {v.ok
            ? `Bien reçu sur ton compte le ${dateLisible(v.op.date, true)}.`
            : 'Je ne retrouve pas ce versement sur tes comptes.'}
        </p>
      )}
      {!neuf &&
        P.filter((p) => !fait.includes(p.id)).map((p) => (
          <button type="button" key={p.id} className="conseil info" onClick={() => appliquer(p)}>
            <span>
              <b>{p.titre}</b>
              <span>{p.texte}</span>
            </span>
            <span className="conseil-action">Appliquer</span>
          </button>
        ))}
      {!neuf && d.lien && (
        <a className="bouton doux" href={d.lien} target="_blank" rel="noreferrer">
          Ouvrir l’original
        </a>
      )}
      <form id="doc" onSubmit={garder}>
        <Champ nom="Nom" name="titre" defaultValue={d.titre} maxLength={80} />
        <div className="deux">
          <Champ nom="Organisme" name="organisme" defaultValue={d.organisme || ''} maxLength={60} placeholder="BNP, Matmut…" />
          <Champ nom="Type" name="type" defaultValue={d.type}>
            {Object.entries(TYPES_DOCUMENT).map(([k, n]) => (
              <option key={k} value={k}>
                {n}
              </option>
            ))}
          </Champ>
        </div>
        <Champ nom="Date" type="date" name="date" defaultValue={d.date || ''} />
        <Champ
          nom="À retenir"
          name="resume"
          multiligne={4}
          defaultValue={d.resume || ''}
          maxLength={6000}
          placeholder="Une clause, une condition, une échéance…"
        />
        <Champ
          nom="Lien vers l’original"
          name="lien"
          type="url"
          defaultValue={d.lien || ''}
          placeholder="https://drive.google.com/…"
          aide="Marge garde la fiche et le texte, pas le PDF."
        />
      </form>
      {texte && (
        <details>
          <summary>Texte complet</summary>
          <p className="texte-brut">{morceau(texte)}</p>
        </details>
      )}
    </Feuille>
  );
}

export function Documents() {
  const { etat, date } = useMagasin();
  const [ouvert, setOuvert] = useState(null);
  const [lecture, setLecture] = useState('');
  const [images, setImages] = useState([]);
  const [survol, setSurvol] = useState(false);
  const champ = useRef(null);
  const [lot, setLot] = useState(null);
  const L = etat.documents;
  const fiches = async (f) => {
    const j = JSON.parse(await f.text());
    if (j?.application !== 'palier-documents' || !Array.isArray(j.documents)) throw new Error('format');
    const propres = j.documents
      .filter((d) => d?.titre && TYPES_DOCUMENT[d.type])
      .slice(0, 200)
      .map((d) => ({
        id: L.find((x) => x.titre === d.titre && x.organisme === (d.organisme || ''))?.id || identifiant(),
        type: d.type,
        titre: String(d.titre).slice(0, 80),
        organisme: String(d.organisme || '').slice(0, 60),
        date: /^\d{4}-\d\d-\d\d$/.test(d.date || '') ? d.date : null,
        champs: (Array.isArray(d.champs) ? d.champs : []).filter((x) => Array.isArray(x) && x.length === 2).slice(0, 25),
        resume: String(d.resume || '').slice(0, 6000),
        lien: /^https:\/\//.test(d.lien || '') ? d.lien : null,
        ajoute: d.ajoute || null,
      }));
    await agir(
      propres.map((valeur) => ({ t: 'poser', liste: 'documents', valeur })),
      `${propres.length} fiches rangées`,
    );
  };
  const deposer = async (fichiers) => {
    const F = [...(fichiers || [])];
    if (!F.length) return;
    const vus = [];
    const photos = [];
    let ko = 0;
    for (const [i, f] of F.entries()) {
      setLecture(F.length > 1 ? `Lecture ${i + 1} sur ${F.length}` : 'Lecture…');
      try {
        if (/\.json$/i.test(f.name)) {
          const t = await f.text();
          if (estLot(t)) setLot(t);
          else await fiches(f);
          continue;
        }
        if (!/\.pdf$/i.test(f.name)) {
          photos.push(f.name);
          continue;
        }
        if (import.meta.env.MODE === 'apercu') {
          avertir('Dans l’aperçu, la lecture des PDF n’est pas reliée.', { erreur: true });
          break;
        }
        const { lignesPDF } = await import('../pdf.js');
        const d = lireDocument(await lignesPDF(new Uint8Array(await f.arrayBuffer())), f.name);
        if (d) vus.push({ id: identifiant() + i, ...d });
        else photos.push(f.name);
      } catch {
        ko++;
      }
    }
    setLecture('');
    setImages(photos);
    if (ko) avertir(`${ko} ${ko > 1 ? 'fichiers n’ont pas pu être lus' : 'fichier n’a pas pu être lu'}.`, { erreur: true });
    if (vus.length === 1) setOuvert({ d: vus[0], neuf: true });
    else if (vus.length) {
      for (const d of vus) if (!(await demander('/documents/texte', { id: d.id, texte: d.texte }))) return;
      agir(
        vus.map(({ texte, ...d }) => ({
          t: 'poser',
          liste: 'documents',
          valeur: { ...d, texteComplet: true, ajoute: new Date().toISOString().slice(0, 10) },
        })),
        `${vus.length} documents rangés`,
      );
    }
  };
  const [archives, setArchives] = useState(false);
  const tri = (a, b) => ((a.date || '') < (b.date || '') ? 1 : -1);
  const vifs = L.filter((d) => !estArchive(d, date));
  const vieux = L.filter((d) => estArchive(d, date)).sort(tri);
  const groupes = Object.entries(TYPES_DOCUMENT)
    .map(([k, nom]) => [k, nom, vifs.filter((d) => d.type === k).sort(tri)])
    .filter((g) => g[2].length);
  const Un = ({ d }) => (
    <Ligne
      avant={<Rond type={d.type} />}
      titre={d.organisme || d.titre}
      sous={d.organisme ? d.titre : undefined}
      droite={<span className="aide">{essentiel(d)}</span>}
      onClick={() => setOuvert({ d })}
    />
  );
  return (
    <>
      <section>
        <button
          type="button"
          className={`depot${survol ? ' dessus' : ''}`}
          disabled={!!lecture}
          onClick={() => champ.current.click()}
          onDragOver={(e) => {
            e.preventDefault();
            setSurvol(true);
          }}
          onDragLeave={() => setSurvol(false)}
          onDrop={(e) => {
            e.preventDefault();
            setSurvol(false);
            deposer(e.dataTransfer.files);
          }}
        >
          <FileUp size={26} strokeWidth={1.5} aria-hidden />
          <b>{lecture || 'Déposer des PDF'}</b>
          <span>Un contrat, une fiche de paie, un relevé de livret</span>
        </button>
        <input
          ref={champ}
          type="file"
          multiple
          accept=".pdf,.json,application/pdf,application/json"
          hidden
          aria-label="Documents"
          onChange={(e) => {
            deposer(e.target.files);
            e.target.value = '';
          }}
        />
        {images.length > 0 && (
          <div className="attention" role="status">
            <p>
              <b>{images.length > 1 ? `${images.length} documents sont des photos` : `${images[0]} est une photo`}</b>
            </p>
            <p>Marge ne sait lire que le texte. Claude sait lire les images : donne-lui le fichier, il range la fiche ici.</p>
            <Bouton genre="doux" onClick={() => poserAClaude(RANGER, { brut: true })}>
              Le faire lire par Claude
            </Bouton>
          </div>
        )}
      </section>
      <details>
        <summary>À quoi servent ces documents ?</summary>
        <div className="reponse">
          <p>
            Chaque fiche garde les chiffres et les dates d’un contrat, avec le lien vers l’original dans ton Drive. Claude les
            consulte quand ta question en dépend.
          </p>
          <ul className="points">
            {UTILITE.map(([t, x]) => (
              <li key={t}>
                <b>{t}</b> : {x}
              </li>
            ))}
          </ul>
          <p>
            Le PDF est lu sur ton appareil et n’est pas gardé. IBAN, numéro de sécurité sociale, téléphone et e-mail sont effacés.
          </p>
        </div>
      </details>
      <div className="pile serree">
        {groupes.map(([k, nom, D]) => (
          <section key={k}>
            <Titre>{nom}</Titre>
            <div className="liste">
              {D.map((d) => (
                <Un key={d.id} d={d} />
              ))}
            </div>
          </section>
        ))}
        {vieux.length > 0 && (
          <section>
            <button type="button" className="lien" aria-expanded={archives} onClick={() => setArchives(!archives)}>
              {archives ? 'Masquer les archives' : `Voir les archives (${vieux.length})`}
            </button>
            {archives && (
              <>
                <p className="aide">Contrats terminés et paies de plus d’un an. Ils ne servent plus aux calculs.</p>
                <div className="liste">
                  {vieux.map((d) => (
                    <Un key={d.id} d={d} />
                  ))}
                </div>
              </>
            )}
          </section>
        )}
      </div>
      {lot && <Lot texte={lot} fermer={() => setLot(null)} />}
      {ouvert && <Fiche key={ouvert.d.id} {...ouvert} fermer={() => setOuvert(null)} />}
    </>
  );
}
