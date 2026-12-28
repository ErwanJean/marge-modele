import { useState } from 'react';
import { agir, useMagasin } from '../magasin.js';
import { revenusIncertains } from '../moteur/planb.js';
import { eur, nomMois } from '../moteur/outils.js';
import { Bouton, Champ, Feuille, Nombre, Titre, valeurs } from './ui.jsx';

const minuscule = (t) => t[0].toLowerCase() + t.slice(1);
const quand = (m) => nomMois(m, true);

function Cas({ titre, x, jusque }) {
  return (
    <div>
      <h3>{titre}</h3>
      <p className={`credit-montant${x.plusBas.solde < 0 ? ' negatif' : ''}`}>
        {eur(x.plusBas.solde)} <span>au plus bas</span>
      </p>
      <p className="aide">
        En {quand(x.plusBas.mois)}
        {x.plusBas.mois !== jusque && `, puis ${eur(x.fin.solde)} fin ${quand(jusque)}`}.
        {x.credits > 0 && (
          <>
            <br />
            Jusqu’à {eur(x.credits)} de crédit par mois.
          </>
        )}
      </p>
    </div>
  );
}

/** Les deux cas côte à côte, avec ou sans un revenu pas encore signé. */
export function PlanB({ c, ouvrir }) {
  const h = c.hypotheses;
  const nom = minuscule(c.revenu.nom);
  const compte = [
    h.ecole && `${eur(h.ecole)} d’école`,
    h.loyer && `${eur(h.loyer)} de loyer par mois`,
    h.report && c.reportable && `le crédit repoussé de ${h.report} mois`,
    h.pret && `un second prêt de ${eur(h.pret)}`,
  ].filter(Boolean);
  return (
    <section id="planb">
      <Titre
        action={
          <button type="button" className="lien" onClick={ouvrir}>
            Modifier
          </button>
        }
      >
        Avec ou sans {nom}
      </Titre>
      <div className="credit-periodes">
        <Cas titre="Avec" x={c.avec} jusque={c.jusque} />
        <Cas titre="Sans" x={c.sans} jusque={c.jusque} />
      </div>
      <p className="phrase">
        {c.sans.manque > 0 ? (
          <>
            Sans {nom}, tu passes sous zéro dès <b>{quand(c.sans.premierNegatif.mois)}</b>.
          </>
        ) : (
          `Même sans ${nom}, tu tiens jusqu’en ${quand(c.jusque)}.`
        )}
        {!h.ecole && ' Si tu devais payer l’école toi-même, ajoute son prix.'}
      </p>
      {compte.length > 0 && (
        <p className="aide">
          Le cas « sans » compte {new Intl.ListFormat('fr').format(compte)}.
          {c.coutReport > 0 && ` Repousser le crédit coûterait ${eur(c.coutReport)} en tout, si ta banque accepte.`}
        </p>
      )}
    </section>
  );
}

export function FichePlanB({ c, fermer }) {
  const { etat } = useMagasin();
  const h = c.hypotheses;
  const choix = revenusIncertains(etat);
  const avant = etat.profil.planB || null;
  const [revenu, setRevenu] = useState(h.revenu);
  const loyerPrevu = etat.evenements.find((e) => e.id === 'logement');
  const enregistrer = (planB, message) => {
    fermer();
    return agir([{ t: 'fusionner', cle: 'profil', valeur: { planB } }], message, [
      { t: 'fusionner', cle: 'profil', valeur: { planB: avant } },
    ]);
  };
  const garder = (e) => {
    e.preventDefault();
    const v = valeurs(e.target);
    // un loyer laissé tel quel continue de suivre celui des prévisions
    if (loyerPrevu && v.loyer === Math.abs(loyerPrevu.montant)) v.loyer = null;
    if (loyerPrevu && v.loyerDes === loyerPrevu.debut) v.loyerDes = null;
    return enregistrer({ ...avant, ...v, revenu }, 'Hypothèses enregistrées');
  };
  return (
    <Feuille
      titre={`Sans ${minuscule(c.revenu.nom)}`}
      fermer={fermer}
      pied={
        <>
          {avant && (
            <Bouton genre="texte" onClick={() => enregistrer(null, 'Hypothèses effacées')}>
              Tout effacer
            </Bouton>
          )}
          <Bouton type="submit" form="planb-form">
            Enregistrer
          </Bouton>
        </>
      }
    >
      <form id="planb-form" onSubmit={garder}>
        <p className="aide">Ces montants servent seulement à comparer. Ils ne changent ni ton budget ni ta courbe.</p>
        {choix.length > 1 && (
          <Champ nom="Revenu à retirer" value={revenu} onChange={(e) => setRevenu(e.target.value)}>
            {choix.map((r) => (
              <option key={r.id} value={r.id}>
                {r.nom}
              </option>
            ))}
          </Champ>
        )}
        <Nombre
          nom="École à payer toi-même"
          name="ecole"
          min="0"
          defaultValue={h.ecole || ''}
          aide="En alternance, c’est l’employeur qui la paie."
        />
        <div className="deux">
          <Champ nom="Premier paiement" type="month" name="ecoleDes" defaultValue={h.ecoleDes} required />
          <Champ
            nom="En combien de fois"
            type="number"
            name="ecoleFois"
            min="1"
            max="12"
            defaultValue={h.ecoleFois}
            aide="Un paiement par mois"
          />
        </div>
        {!h.loyerFixe && (
          <div className="deux">
            <Nombre nom="Loyer par mois" name="loyer" min="0" defaultValue={h.loyer || ''} />
            <Champ nom="À partir de" type="month" name="loyerDes" defaultValue={h.loyerDes} required />
          </div>
        )}
        {c.reportable && (
          <div className="deux">
            <Champ
              nom="Repousser le crédit de"
              type="number"
              name="report"
              min="0"
              max="24"
              suffixe="mois"
              defaultValue={h.report || ''}
              aide="Ta banque doit accepter."
            />
            <Champ
              nom="Indemnité de report"
              type="number"
              name="indemnite"
              min="0"
              max="20"
              step="any"
              inputMode="decimal"
              suffixe="%"
              defaultValue={h.indemnite || ''}
              aide="Part de chaque mensualité reportée, écrite dans ton offre."
            />
          </div>
        )}
        <div className="deux">
          <Nombre nom="Second prêt" name="pret" min="0" defaultValue={h.pret || ''} />
          <Champ
            nom="Taux"
            type="number"
            name="pretTaux"
            min="0"
            max="25"
            step="any"
            inputMode="decimal"
            suffixe="%"
            defaultValue={h.pretTaux || ''}
            aide="Vide : 0 %"
          />
        </div>
        <Champ nom="Prêt reçu en" type="month" name="pretDes" defaultValue={h.pretDes} required />
        <div className="deux">
          <Champ
            nom="Attente avant de rembourser"
            type="number"
            name="pretDiffere"
            min="0"
            max="84"
            suffixe="mois"
            defaultValue={h.pretDiffere}
            aide="Tu ne paies que les intérêts."
          />
          <Champ
            nom="Puis rembourser en"
            type="number"
            name="pretDuree"
            min="1"
            max="180"
            suffixe="mois"
            defaultValue={h.pretDuree}
            aide="Hors assurance"
          />
        </div>
      </form>
    </Feuille>
  );
}
