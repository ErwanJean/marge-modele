# Détails techniques

Pour installer l'app, lis le [README](../README.md). Pour la carte du code, [CLAUDE.md](../CLAUDE.md).

## Comment c'est fait

| Partie | Où | Rôle |
|---|---|---|
| Écrans | `src/pages`, `src/composants`, `src/style.css` | Ce que tu vois (React) |
| Calculs | `src/moteur` | Prêt, budget, prévisions, catégories, lecture des relevés. Aucune dépendance |
| Serveur | `serveur` | Connexion, chiffrement, banques, notifications, accès de Claude |
| En ligne | `netlify` | Deux fonctions qui appellent le serveur |

Les données tiennent dans un seul fichier chiffré (AES-256-GCM). La clé reste sur le serveur, à part des données. L'app doit pouvoir les lire pour t'envoyer des alertes et répondre à Claude : ce n'est donc pas un chiffrement de bout en bout. Sur Netlify, le fichier chiffré est rangé à Francfort, mais l'offre gratuite fait tourner le serveur aux États-Unis (Ohio) : c'est là que les données sont déchiffrées le temps de chaque demande. Choisir un serveur en Europe demande l'offre Pro. Pour que rien ne sorte de chez toi, utilise la version sur ton ordinateur ci-dessous.

## Essayer sur ton PC

Il faut Node 22 ou plus récent. Dans ce dossier :

```bash
npm install
```

```bash
npm run local
```

Ouvre http://localhost:8787 et entre le code d'installation affiché. Tout reste dans le dossier `donnees`. Sauvegarde ce dossier entier : sans `secrets.json`, les données sont illisibles. Dans ce mode, l'iPhone et Claude ne peuvent pas joindre l'app.

## Mettre en ligne sur Netlify

1. Crée un site à partir de ce dossier. Commande `npm run build`, dossier publié `dist` (déjà dans `netlify.toml`).
2. Ajoute deux variables d'environnement secrètes : `CLE_CHIFFREMENT` (32 octets en base64) et `CODE_INSTALLATION` (12 caractères au hasard ou plus).
3. Déploie, ouvre l'adresse, entre le code et choisis ton mot de passe.
4. Active la double authentification sur ton compte Netlify.

Pour créer la clé :

```bash
node -e "console.log(require('crypto').randomBytes(32).toString('base64'))"
```

Garde cette clé dans un gestionnaire de mots de passe. Si tu la changes ou la perds, les données déjà enregistrées ne s'ouvrent plus ; il faut alors repartir d'une sauvegarde (Réglages, Mes données).

## Installer

- iPhone : ouvre l'adresse dans Safari, Partager, « Sur l'écran d'accueil ». Les notifications ne marchent que depuis cette icône. L'app iPhone ci-dessous est facultative.
- Windows : l'app Windows ci-dessous, ou l'adresse dans Edge ou Chrome, puis l'icône d'installation à droite de la barre d'adresse. Seule cette deuxième façon reçoit les notifications.

Quand le logo change, `node scripts/icones.mjs` refait les icônes des deux apps à partir de `public/icone.svg` et `public/onglet.svg`.

## L'app Windows

Dossier `bureau`, faite avec Tauri. C'est une fenêtre qui affiche le site de la personne : elle ne contient ni données ni calculs, et suit donc chaque mise en ligne sans être réinstallée. Tout le monde a le même installateur. Au premier lancement, elle demande l'adresse, vérifie que Marge y répond et la retient.

- L'installateur se construit sur GitHub (`.github/workflows/windows.yml`) à chaque demande de fusion qui touche `bureau`, ou à la main dans l'onglet Actions. Il est dans les fichiers du passage, sous le nom « installateur ».
- `tests/bureau.mjs` pilote la vraie fenêtre sur Windows, du premier lancement à la panne du site.
- Le site n'a accès à aucune commande de l'app. Seul l'écran livré avec elle peut changer l'adresse (`bureau/capabilities/ecran.json`).
- La banque s'ouvre dans la fenêtre, car elle doit revenir dans Marge. Le titre affiche alors son nom de domaine. Les autres liens partent dans le navigateur.
- L'app s'est d'abord appelée Palier. L'installateur retire l'ancienne (`bureau/ancien-nom.nsh`) et garde l'adresse et la connexion. L'identifiant `app.palier.bureau` ne doit donc pas changer.
- L'installateur n'est pas signé : Windows affiche un avertissement au premier lancement.
- WebView2, le moteur de la fenêtre, [ne gère pas les notifications](https://learn.microsoft.com/en-us/microsoft-edge/webview2/concepts/browser-features).

## L'app iPhone

Projet Xcode `iphone/Marge.xcodeproj`, en Swift, sans dépendance. Comme l'app Windows, elle affiche le site et ne contient ni données ni calculs. Elle ajoute un écran d'adresse, un verrou (Face ID ou le code, à l'ouverture et après une minute d'absence) et cache les comptes dans l'aperçu des apps ouvertes.

- Elle se construit sur un Mac de GitHub (`.github/workflows/iphone.yml`), sans signature et sans compte Apple. Le fichier `Marge.ipa` est dans les fichiers du passage, sous le nom « Marge-iPhone ». Compter 0,062 $ par minute, pris sur les 12 $ offerts chaque mois.
- `iphone/Tests/Parcours.swift` touche l'écran d'un iPhone simulé pendant que `tests/iphone.mjs` tient le site.
- La banque s'ouvre dans l'app, sous un bandeau qui donne son nom de domaine. Les autres liens partent dans Safari.
- Les clés d'accès du site (Face ID dans Safari) et les notifications demandent un compte développeur payant : l'app les masque.

### L'installer depuis Windows, gratuitement

[AltStore Classic](https://faq.altstore.io/altstore-classic/how-to-install-altstore-windows) signe l'app avec un compte Apple gratuit. Il faut iOS 17.4 ou plus.

1. Installe iTunes, puis AltServer, sur le PC. Branche l'iPhone et accepte de faire confiance à l'ordinateur.
2. Dans iTunes, active la synchronisation en Wi-Fi de l'iPhone. Depuis l'icône d'AltServer, choisis « Install AltStore ».
3. Sur l'iPhone, fais confiance au compte dans Réglages, Général, VPN et gestion de l'appareil. Active le mode développeur dans Réglages, Confidentialité et sécurité.
4. Mets `Marge.ipa` dans l'app Fichiers, puis dans AltStore : My Apps, « + », et choisis le fichier.

Une app installée ainsi s'arrête au bout de 7 jours. AltStore la renouvelle seul quand l'iPhone est sur le même Wi-Fi que le PC et qu'AltServer y tourne : règle-le pour s'ouvrir avec Windows. Sans PC, son réglage [Remote AltServer](https://faq.altstore.io/altstore-classic/no-computer-instructions) fait la même chose en Wi-Fi. Si le délai passe, l'app ne s'ouvre plus jusqu'au renouvellement ; les données sont sur le site et ne risquent rien.

## Widget iPhone

`iphone/widget.js` est un script pour l'app gratuite Scriptable : il lit `GET /api/widget` avec une clé à part et affiche « À dépenser ». Réglages, Widget iPhone le copie avec la bonne adresse et crée la clé. Le serveur ne garde que l'empreinte de la clé ; l'iPhone range la clé dans le trousseau de Scriptable. Les widgets de l'app Claude ne conviennent pas : ils refusent les données d'argent personnel venues d'un connecteur.

## Relier les banques

Réglages, Banques : les cinq étapes y sont, avec les adresses à copier. Enable Banking demande une page de confidentialité et des conditions d'utilisation : ce sont `public/confidentialite.html` et `public/conditions.html`, à adapter si tu changes d'hébergeur. Le fichier `.pem` est une clé privée, il ne se partage pas. L'accord avec chaque banque dure 180 jours au plus ; l'app te prévient avant de le renouveler.

Hors connexion bancaire : Carrefour Banque, le crédit, et le détail des actions Trade Republic (à importer en CSV).

## Relier Claude

Dans Réglages > Claude, copie l'adresse du serveur, ajoute-la dans les connecteurs de Claude, puis choisis « Connect ». Marge s'ouvre et demande ton accord. Aucune clé d'API n'est nécessaire : les questions passent par ton abonnement Claude.

Par défaut, Claude lit seulement. Il peut voir ta situation, chercher une opération, tester un scénario et lister ce qui est à vérifier. Si tu l'autorises, il peut aussi ranger, fixer un budget et noter ta réponse sur un abonnement. La connexion suit OAuth 2.1 avec PKCE (`serveur/oauth.mjs`) ; seules les adresses de Claude sont acceptées. Un accès inutilisé pendant 90 jours expire.

## Ce que Marge vérifie seul

`src/moteur/veille.js` repère les abonnements (même nom, prix proche, intervalle régulier), les hausses de prix et les dépenses au classement incertain. Chaque réponse est retenue. `src/moteur/horizon.js` compare les dépenses au budget et prévient avant un dépassement. Rien de tout cela n'utilise Claude.

## Modifier l'app

```bash
npm run dev
```

```bash
npm test
```

Le parcours complet dans un navigateur demande Playwright : `npm run build`, puis `node tests/parcours.mjs`. Il crée ses propres données et une fausse banque.

- Ajouter une catégorie : `src/moteur/categories.js`
- Ajouter le format d'une banque : `src/moteur/imports.js`
- Changer les couleurs : les premières lignes de `src/style.css`
- Changer l'heure des lectures automatiques : `netlify/functions/planifie.mts` (heure universelle)

## Relevés de la carte PASS

BNP affiche seulement « Carrefour Banque » pour chaque achat. Dépose les relevés PDF de Carrefour Banque dans Opérations > Importer : `src/moteur/pass.js` retrouve chaque magasin et complète le prélèvement du même montant, sans créer de doublon. Les PDF sont lus dans le navigateur, ils ne sont pas envoyés au serveur.

## Fiabilité des données

`src/moteur/sante.js` garde un solde par jour et par compte, puis vérifie que les opérations expliquent la différence au centime. Il signale aussi les mois sans relevé et les dépenses arrivées par deux chemins. C'est affiché dans Réglages, Mes données. `valide()` dans `coffre.js` refuse une opération sans date réelle ou sans montant.

## Libellés et rangement

`src/moteur/libelles.js` rend les libellés lisibles, reconnaît les virements entre les comptes du titulaire, les livrets, les proches et les achats à l'étranger. `src/moteur/categories.js` range ensuite. Les mois passés surtout à l'étranger ne servent pas à calculer un mois type.

## Couleurs et graphiques

Un fond gris très clair et uni, des panneaux blancs avec une ombre légère, le chiffre clé sur le premier. La couleur sert à agir, à suivre une courbe ou à reconnaître une catégorie. Elle est choisie dans `src/moteur/categories.js` (`COULEURS`) et ses valeurs sont en tête de `src/style.css`, une série pour le clair et une pour le sombre. Les graphiques sont dessinés en SVG dans `src/composants/graphiques.jsx`, sans bibliothèque : `Courbe` (le mois), `Horizon` (les prévisions, un montant tous les deux mois et les périodes de vie dessous), `Trajet`, `Barres`, `Ruban`.

## Dépenses fixes et dates de contrat

- Budget > Dépenses fixes : loyer, assurance, abonnements, au mois, au trimestre ou à l'année. L'app les retire de ce qu'il reste à dépenser et coche celles déjà passées sur le compte. Le calcul est dans `src/moteur/charges.js`.
- Prévisions : premier et dernier jour du contrat, et jour d'arrêt de la paie. Les mois incomplets sont estimés au prorata des jours du lundi au vendredi.

## Relevés PDF de BNP

`src/moteur/releve-bnp.js` lit les relevés de compte chèques et de livrets avec la position de chaque mot. Il se fie au contenu, jamais au nom du fichier. Chaque relevé est vérifié : solde de départ + opérations = solde de fin. L'app signale les doublons et les mois absents que la connexion à la banque ne couvre pas.

## Ne rien écraser

Une opération reçue est comparée à celles déjà connues avant d'être ajoutée (`rapprocher` dans `src/moteur/coffre.js`). Entre un fichier et la banque : même compte, même montant, trois jours d'écart au plus. Entre deux fichiers : le même jour. Les paiements en attente sont montrés à part : ils comptent dans le solde du jour, pas dans le budget. Quand la banque renomme une opération en la validant, `remplacees` remplace l'ancienne et garde la catégorie et la note choisies.

## Commerces inconnus

`serveur/annuaire.mjs` interroge l'annuaire public recherche-entreprises.api.gouv.fr (7 requêtes par seconde au plus). Il envoie un nom de commerce et un département. Un nom trouvé est adopté si la ville correspond, ou s'il est long et unique en France. Sinon il devient une question. Réglage : Règles, Reconnaître les commerces.

## Périodes, choses à régler, installation en un fichier

- `src/moteur/periodes.js` : bilan d'un stage, d'un échange ou d'un voyage, et séjours repérés dans les paiements.
- La liste `taches` contient ce qu'il reste à faire, à vérifier ou à décider. Claude peut en ajouter.
- Une dépense fixe avec un `payeur` est affichée sans toucher au budget.
- Un même commerçant peut vendre plusieurs abonnements : une entrée `commercants` avec `base`, `montant` et `jour` ou `mois` leur donne chacun leur nom.
- `src/moteur/lot.js` lit un fichier `{ "application": "palier-lot", "commandes": [...] }`. Il montre son contenu avant de l'appliquer, et le poser deux fois ne double rien.

## Règles de gestion

Toutes les règles de calcul, de classement, de budget et de prévision sont dans [REGLES.md](REGLES.md).
