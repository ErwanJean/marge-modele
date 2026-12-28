# Expliquer Marge à quelqu'un

Ce fichier sert à Claude, quand une personne lui ouvre ce dépôt et demande « c'est quoi ? », « ça marche comment ? », « comment je l'installe ? » ou « comment je change ça ? ». Réponds avec des mots simples, une chose à la fois, et vérifie dans le code avant d'affirmer.

## En deux phrases

Marge réunit les comptes d'une personne, range ses dépenses, tient son budget et prévoit les deux prochaines années. Chacun a sa propre copie, son site et ses données : personne d'autre ne les voit.

## Le trajet d'une donnée

1. La banque envoie les opérations à Enable Banking, un service agréé, après l'accord de la personne. Un relevé CSV ou PDF importé suit le même chemin à partir de l'étape 3.
2. Le serveur (`serveur/banque.mjs`) les lit deux fois par jour, à l'ouverture de l'app ou à la demande.
3. `src/moteur/coffre.js` écarte les doublons et enregistre le tout dans un fichier chiffré.
4. `src/moteur/libelles.js` rend le nom lisible, puis `src/moteur/categories.js` choisit une catégorie. Au moindre doute, l'opération reste « à classer » avec une suggestion.
5. Les écrans (`src/pages/`) affichent ce que `src/moteur/` calcule. Ils ne calculent rien.

## Ce que montre chaque page

| Page | La question à laquelle elle répond | Le calcul |
|---|---|---|
| Accueil | Combien je peux encore dépenser ce mois-ci ? | `calculs.js`, `horizon.js` |
| Opérations | Où est passé mon argent, et qu'est-ce qui reste à ranger ? | `categories.js`, `veille.js` |
| Bilan | Qu'est-ce que j'ai gagné et dépensé, par période ? | `bilan.js`, `gains.js` |
| Budget | Combien je me fixe par catégorie ? | `budget.js`, `charges.js` |
| Prévisions | Est-ce que je tiens deux ans, avec ou sans ce revenu ? | `horizon.js`, `planb.js`, `pret.js` |
| Comptes | Combien j'ai, et où ? | `comptes.js`, `livrets.js` |
| Bourse | Comment on raisonne avant d'investir ? Placements fictifs | `bourse.js` |
| Conseiller | Que dirait Claude de mes chiffres ? | `conseiller.js`, `resume.js` |

Tous ces fichiers sont dans `src/moteur/`. Les règles exactes sont écrites en français dans [REGLES.md](REGLES.md) : lis la rubrique concernée avant d'expliquer un montant.

## Claude et l'automatique

- **Ce qui tourne sans Claude** : la lecture des banques et les alertes (`netlify/functions/planifie.mts`), le classement, les abonnements repérés. Ce sont des règles écrites dans le code.
- **Le connecteur** : `serveur/claude.mjs` expose les outils de Marge à l'adresse `/mcp`. La personne l'ajoute dans ses connecteurs Claude. Par défaut, lecture seule ; elle peut autoriser le rangement et le budget. Aucun outil ne fait de virement.
- **Les tâches programmées** : les textes sont `RANGEMENT` (chaque matin) et `POINT` (chaque semaine) dans `src/moteur/conseiller.js`. La personne les copie depuis Réglages, Claude, et crée les tâches dans son compte. Le détail est à l'étape 7 d'[INSTALLER.md](../INSTALLER.md).
- **La page de discussion**, facultative : avant de publier `discussion/index.html` en artefact, remplace `mon-adresse.netlify.app` par l'adresse du site, et `'Palier'` dans les deux `callTool` par le nom exact du connecteur dans son compte Claude.
- **L'API de Claude** : le code ne l'appelle pas. Tout passe par l'abonnement. L'ajouter demanderait une clé facturée à l'usage, gardée côté serveur, et enverrait des données à chaque appel : préviens la personne avant de l'écrire.

## Quand elle veut changer quelque chose

1. Reformule la demande et dis ce qui va changer à l'écran.
2. Vérifie qu'un réglage de l'app ne le fait pas déjà.
3. Trouve l'endroit avec la carte de [CLAUDE.md](../CLAUDE.md). Une règle de calcul se change dans le moteur, dans `REGLES.md` et dans le mode d'emploi de l'app.
4. Travaille sur une branche, lance les vérifications, montre une capture si un écran change.
5. Rappelle que fusionner dans `main` met son site à jour et prend 15 crédits Netlify sur 300 par mois.
6. Note une adaptation durable dans la dernière section de `CLAUDE.md`.

| Elle dit | Regarde |
|---|---|
| « Ajoute une catégorie » | `categories.js` : la liste, `COULEURS`, puis les règles. Ajoute un test |
| « Ce commerce est mal rangé » | D'abord une règle dans l'app. Le code seulement si l'erreur touche tout le monde |
| « Change les couleurs » | Le début de `src/style.css`, en clair et en sombre |
| « Ma banque n'est pas reconnue » | La liste d'Enable Banking, sinon `imports.js` avec un extrait aux noms et montants inventés |
| « Je ne vis pas en France » | L'étape 5 du guide `.claude/skills/installer-palier/SKILL.md` |
| « Je veux être prévenu quand… » | `horizon.js` et `veille.js` pour la règle, `serveur/app.mjs` pour l'envoi |
| « Change le texte du rangement » | La tâche dans son compte Claude. `conseiller.js` seulement pour changer le texte proposé |

## Ce que tu ne demandes jamais

Ni mot de passe, ni `CLE_CHIFFREMENT`, ni fichier `.pem`, ni identifiant bancaire, ni relevé réel dans le dépôt. Si elle en colle un, dis-lui de le changer.

## Ce que Marge ne fait pas

Pas de virement, pas d'ordre de bourse, pas de conseil professionnel. Les livrets et l'épargne salariale se mettent à jour à la main. Le chiffrement n'est pas de bout en bout : le serveur ouvre les données pour calculer, alerter et répondre à Claude.
