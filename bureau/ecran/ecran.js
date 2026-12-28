// L'écran affiché avant Marge : il demande l'adresse au premier lancement, puis ouvre le site.
// La vérification et la mémoire sont dans src/adresse.rs.
const appeler = (commande, valeurs) => window.__TAURI_INTERNALS__.invoke(commande, valeurs);
const $ = (id) => document.getElementById(id);

const ERREURS = {
  vide: 'Écris ton adresse Marge.',
  format: 'Cette adresse n’est pas complète. Exemple : mon-adresse.netlify.app',
  https: 'Cette adresse n’est pas protégée. Elle doit commencer par https://',
  'pas-marge': 'Un site répond à cette adresse, mais ce n’est pas Marge. Vérifie chaque lettre.',
  injoignable: 'Aucune réponse. Vérifie ta connexion à Internet, puis l’adresse.',
  panne: 'Le site répond, mais il est en panne. Réessaie dans quelques minutes.',
  ecriture: 'Windows refuse de retenir l’adresse. Redémarre l’app et réessaie.',
};
const expliquer = (e) => ERREURS[e] || 'Marge n’a pas pu s’ouvrir. Réessaie.';
const sansProtocole = (a) => a.replace(/^https:\/\//, '').replace(/\/$/, '');

function montrer(nom) {
  for (const s of document.querySelectorAll('section')) s.hidden = s.id !== nom;
}
function demander(connue) {
  montrer('demande');
  $('erreur').textContent = '';
  $('annuler').hidden = !connue;
  $('adresse').value = connue ? sansProtocole(connue) : '';
  $('adresse').focus();
  $('adresse').select();
}
async function entrer(connue) {
  $('ou').textContent = sansProtocole(connue);
  montrer('attente');
  try {
    await appeler('ouvrir', { texte: connue }); // la fenêtre passe ensuite à Marge
  } catch (e) {
    $('panne-titre').textContent = e === 'pas-marge' ? 'Marge n’est plus à cette adresse' : 'Marge ne répond pas';
    $('panne-texte').textContent = `${sansProtocole(connue)}. ${expliquer(e)}`;
    montrer('panne');
    $('reessayer').focus();
  }
}

$('formulaire').addEventListener('submit', async (e) => {
  e.preventDefault();
  const b = $('ouvrir');
  if (b.disabled) return;
  b.disabled = true;
  b.textContent = 'Vérification…';
  $('erreur').textContent = '';
  $('adresse').removeAttribute('aria-invalid');
  try {
    await appeler('ouvrir', { texte: $('adresse').value });
  } catch (x) {
    $('erreur').textContent = expliquer(x);
    $('adresse').setAttribute('aria-invalid', 'true');
    $('adresse').focus();
  } finally {
    b.disabled = false;
    b.textContent = 'Ouvrir Marge';
  }
});

const connue = await appeler('adresse_connue');
$('reessayer').addEventListener('click', () => entrer(connue));
$('autre').addEventListener('click', () => demander(connue));
$('annuler').addEventListener('click', () => entrer(connue));
if (connue && location.hash !== '#changer') entrer(connue);
else demander(connue);
