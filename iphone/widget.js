// Marge, widget iPhone. À coller dans l'app gratuite Scriptable.
// Il lit un seul montant, « À dépenser », avec une clé qui n'ouvre rien d'autre. Il ne peut rien modifier.
// Première fois : touche le bouton de lecture, colle ta clé. Ensuite, ajoute un widget Scriptable et choisis ce script.
// Écran verrouillé : le montant reste caché. Pour l'afficher, écris « montant » dans le champ Parameter du widget.

const ADRESSE = 'https://ton-adresse'; // remplacée par la vraie quand tu copies le script depuis Marge
const CLE = 'palier-widget-cle'; // la clé et le dernier montant sont rangés dans le trousseau chiffré de Scriptable
const DERNIER = 'palier-widget-dernier';
const HEURE = 3600e3;

// Clair le jour, sombre la nuit, comme le reste de l'iPhone. Les mêmes valeurs que dans src/style.css.
const teinte = (clair, sombre) => Color.dynamic(new Color(clair), new Color(sombre));
const FOND = teinte('#ffffff', '#1c1c1f');
const ENCRE = teinte('#0d0d11', '#f5f5f8');
const DOUX = teinte('#51515b', '#adadb8');
const ROUGE = teinte('#bb2417', '#ff8675');

const oublier = (k) => Keychain.contains(k) && Keychain.remove(k);

/** Rend ce que Marge annonce. Sans réseau, le dernier montant connu sert encore une journée, avec son heure. */
async function lire() {
  if (!Keychain.contains(CLE)) return { probleme: 'Ouvre ce script dans Scriptable pour coller ta clé' };
  try {
    const r = new Request(`${ADRESSE}/api/widget`);
    r.headers = { authorization: `Bearer ${Keychain.get(CLE)}` };
    r.timeoutInterval = 15;
    const j = await r.loadJSON();
    if (r.response.statusCode === 401) {
      oublier(CLE);
      oublier(DERNIER);
      return { probleme: 'Accès coupé. Crée une nouvelle clé dans Marge' };
    }
    if (r.response.statusCode !== 200) throw new Error('reponse');
    Keychain.set(DERNIER, JSON.stringify({ ...j, lu: Date.now() }));
    return j;
  } catch {
    const d = Keychain.contains(DERNIER) ? JSON.parse(Keychain.get(DERNIER)) : null;
    if (!d || Date.now() - d.lu > 24 * HEURE) return { probleme: 'Marge ne répond pas' };
    const f = new DateFormatter();
    f.locale = 'fr_FR';
    f.dateFormat = 'HH:mm';
    return Date.now() - d.lu > 3 * HEURE
      ? { ...d, suite: `Vu ${new Date(d.lu).getDate() === new Date().getDate() ? '' : 'hier '}à ${f.string(new Date(d.lu))}` }
      : d;
  }
}

function texte(ou, mots, police, couleur, lignes = 1) {
  const t = ou.addText(mots);
  t.font = police;
  if (couleur) t.textColor = couleur;
  t.lineLimit = lignes;
  t.minimumScaleFactor = 0.6;
  return t;
}

/** Écran d'accueil, petit ou moyen : le titre, le montant, une phrase. */
function accueil(d) {
  const w = new ListWidget();
  w.backgroundColor = FOND;
  w.setPadding(16, 16, 16, 16);
  texte(w, d.probleme ? 'Marge' : d.titre, Font.mediumSystemFont(13), DOUX, 2);
  w.addSpacer();
  if (d.probleme) texte(w, d.probleme, Font.semiboldSystemFont(15), ENCRE, 4);
  else {
    if (d.montant) texte(w, d.montant, Font.boldSystemFont(38), d.negatif ? ROUGE : ENCRE);
    if (d.suite) {
      w.addSpacer(4);
      texte(w, d.suite, Font.systemFont(13), DOUX, 2);
    }
  }
  return w;
}

/** Écran verrouillé : n'importe qui peut le lire, donc aucun montant sauf si tu l'as demandé. */
function verrouille(d, famille, montrer) {
  const w = new ListWidget();
  const mots = d.probleme ? 'À ouvrir' : montrer && d.montant ? d.montant : d.discret;
  if (famille === 'accessoryInline') texte(w, `Marge : ${mots}`, Font.systemFont(13));
  else if (famille === 'accessoryCircular') {
    w.addAccessoryWidgetBackground = true;
    const t = texte(
      w,
      montrer && d.montant ? d.montant : d.probleme || d.discret !== 'Rien à signaler' ? '!' : 'OK',
      Font.boldSystemFont(17),
    );
    t.centerAlignText();
  } else {
    texte(w, 'Marge', Font.semiboldSystemFont(14));
    texte(w, mots, Font.systemFont(15), null, 2);
  }
  return w;
}

async function demanderCle() {
  const a = new Alert();
  a.title = 'Clé du widget';
  a.message = 'Dans Marge : Réglages, Widget iPhone, Créer une clé.';
  a.addSecureTextField('palier_widget_…');
  a.addAction('Enregistrer');
  a.addCancelAction('Annuler');
  if ((await a.presentAlert()) === -1) return;
  const c = a.textFieldValue(0).trim();
  if (c) Keychain.set(CLE, c);
}

const famille = config.widgetFamily || 'small';
if (config.runsInApp && !Keychain.contains(CLE)) await demanderCle();
const donnees = await lire();
const montrer = /montant/i.test(args.widgetParameter || '');
const widget = famille.startsWith('accessory') ? verrouille(donnees, famille, montrer) : accueil(donnees);
widget.url = ADRESSE;
widget.refreshAfterDate = new Date(Date.now() + HEURE); // au plus tôt : c'est iOS qui choisit le moment
Script.setWidget(widget);
if (config.runsInApp) await widget.presentSmall();
Script.complete();
