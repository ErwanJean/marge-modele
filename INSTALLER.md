# Installer ton Marge, en partant de zéro

À la fin, tu as ton propre site, avec ton mot de passe, tes banques et tes données. La personne qui t'a donné ce code ne voit rien de ce que tu y mets.

Fais l'installation depuis un ordinateur. Le téléphone vient après.

## Ce qu'il te faut

| Compte | À quoi il sert | Prix |
|---|---|---|
| [GitHub](https://github.com/signup) | Garder ta copie du code | Gratuit |
| [Netlify](https://app.netlify.com/signup) | Faire tourner ton site | Gratuit, avec une limite expliquée plus bas |
| [Enable Banking](https://enablebanking.com/cp/applications) | Lire tes comptes bancaires | Gratuit pour tes propres comptes |
| [Claude](https://claude.ai) | Poser des questions sur ton budget | Facultatif. Le compte gratuit accepte un seul connecteur personnalisé ; les tâches automatiques demandent un abonnement payant |

Tu n'as ni clé d'API à acheter, ni nom de domaine à prendre.

Prends un mot de passe différent pour chaque service, et range-les dans un gestionnaire de mots de passe. Il te servira aussi à l'étape 3.

## 1. Fais ta copie du code

1. Connecte-toi à GitHub et ouvre la page du dépôt qu'on t'a partagé. S'il est privé, accepte d'abord l'invitation reçue par e-mail.
2. Clique sur **Use this template**, puis **Create a new repository**.
3. Choisis ton compte comme propriétaire, donne un nom (par exemple `marge`), coche **Private**, puis valide.

Tu travailles maintenant dans ta copie. Ce que tu y changes ne touche pas celle des autres.

## 2. Mets ton site en ligne

1. Dans Netlify, choisis **Add new project**, puis **Import a Git repository**, puis **GitHub**.
2. GitHub demande à quels dépôts Netlify a droit : donne-lui seulement ta copie.
3. Choisis ta copie et valide sans rien changer. Les réglages sont déjà dans le fichier `netlify.toml`.
4. Attends la fin de la construction, puis ouvre l'adresse en `.netlify.app` que Netlify te donne.

## 3. Pose tes deux clés

Ton site affiche « Encore deux réglages » avec deux valeurs, fabriquées dans ton navigateur. Elles changent à chaque visite : garde la page ouverte jusqu'au bout.

1. Copie d'abord les deux valeurs dans ton gestionnaire de mots de passe.
2. Dans Netlify, ouvre ton projet, **Project configuration**, puis **Environment variables**.
3. Ajoute `CLE_CHIFFREMENT` et `CODE_INSTALLATION`, avec leurs valeurs, en cochant **Contains secret values**.
4. Dans **Deploys**, clique sur **Trigger deploy** et attends une minute.
5. Reviens sur ton site, entre le code et choisis ton mot de passe (12 caractères au moins). Fais-le tout de suite : tant qu'il n'existe pas, le code suffit pour prendre ton app.
6. Active la double authentification sur ton compte Netlify.

`CLE_CHIFFREMENT` chiffre tes données. Si tu la perds ou la changes, elles ne s'ouvrent plus et personne ne peut les récupérer. Ne l'envoie à personne.

## 4. Branche tes banques

Dans ton Marge, ouvre **Réglages**, puis **Banques**. Les étapes y sont, avec les adresses à copier.

1. Crée ton compte Enable Banking, puis une application **Production**.
2. Colle les trois adresses que Marge te donne : retour, confidentialité, conditions.
3. Valide. Un fichier `.pem` se télécharge : c'est ta clé d'accès. Ne le partage pas et ne le mets pas sur GitHub.
4. Clique sur **Activate by linking accounts** et lie chacune de tes banques. C'est ce mode, réservé à tes propres comptes, qui est gratuit.
5. Reviens dans Marge, dépose le fichier `.pem`, puis choisis **Relier une banque**. Ta banque te demande un second accord, c'est normal.

À savoir :

- Marge lit, et ne peut faire aucun virement. Tu donnes ton accord sur le site de ta banque, Marge ne voit pas ton mot de passe bancaire.
- L'accord dure 180 jours au plus, selon la banque. Marge te prévient quand il faut le renouveler.
- BNP Paribas, Crédit Agricole, Société Générale, La Banque Postale, Crédit Mutuel, CIC, LCL, Banque Populaire et Caisse d'Épargne sont couvertes. Pour les autres, cherche dans la liste affichée par Marge.
- Les livrets et l'épargne salariale ne sont pas transmis : leur solde se met à jour à la main.
- Ta banque manque, ou tu préfères ne rien relier ? Importe des relevés CSV ou PDF, au même endroit.

## 5. Règle l'app à ta situation

1. **Prévisions** : ton revenu et ses dates.
2. **Réglages, Crédit** : ton crédit, si tu en as un.
3. **Opérations** : trie les premières dépenses avec « Tout ranger d'un trait ».
4. **Budget** : Marge en propose un à partir de tes habitudes.

Sur iPhone, ouvre ton site dans Safari, puis Partager, **Sur l'écran d'accueil**. Sur Windows, ouvre-le dans Edge ou Chrome et clique sur l'icône d'installation, à droite de l'adresse.

Ce raccourci suffit pour tout utiliser. Le dépôt contient aussi deux vraies apps, facultatives, qui affichent ton site :

- **Windows** : dans ta copie sur GitHub, onglet **Actions**, « App Windows », **Run workflow**. L'installateur est dans les fichiers du passage. Windows affiche un avertissement, car il n'est pas signé.
- **iPhone** : à éviter pour l'instant. Au 28 décembre 2026, l'outil gratuit qui l'installe (AltStore) n'arrive plus à se connecter au compte Apple ([suivi du problème](https://github.com/altstoreio/AltStore/issues/1922)). Garde l'icône sur l'écran d'accueil. Le détail est dans [docs/TECHNIQUE.md](docs/TECHNIQUE.md).

## 6. Relie Claude, si tu veux

Claude lit tes chiffres dans Marge et répond à tes questions : « Est-ce que je tiens jusqu'à la fin du mois ? », « Quels abonnements couper ? ».

1. Dans Marge, ouvre **Réglages, Claude** et copie l'adresse du serveur.
2. Colle-la dans [tes connecteurs Claude](https://claude.ai/customize/connectors), comme connecteur personnalisé, puis choisis **Connect** et accepte dans Marge.
3. Par défaut, Claude lit seulement. Pour qu'il range tes dépenses et propose un budget, active « Claude peut ranger et budgéter ». Il ne peut faire aucun virement.
4. Écris quelques mots sur toi au même endroit (études, travail, projets) : il en tient compte.

**Pas d'API payante.** Tout passe par ton compte Claude et compte dans ses limites habituelles. Le code n'appelle pas l'API de Claude et ne demande pas de clé d'API. Si tu veux un jour l'utiliser, il faudra l'ajouter au code, avec une clé facturée à l'usage.

## 7. Ce qui tourne tout seul

| Quoi | Quand | Ce qu'il faut |
|---|---|---|
| Lecture de tes banques et alertes | Chaque jour à 5 h et 16 h, heure universelle (6 h et 17 h à Paris l'hiver, 7 h et 18 h l'été) | Rien, c'est déjà en place |
| Rangement du jour par Claude | Chaque matin | Un abonnement Claude payant |
| Point de la semaine par Claude | Chaque semaine | Un abonnement Claude payant |

Les deux tâches de Claude ne sont pas créées d'avance. Pour chacune :

1. Dans Marge, **Réglages, Claude**, clique sur « Copier le rangement du jour » ou « Copier le point de la semaine ».
2. Ouvre [tes tâches Claude](https://claude.ai/code/routines), choisis **New task**, colle le texte et ne choisis aucun dépôt.
3. Choisis l'heure. Dans **Advanced settings, Connectors**, garde seulement Marge.
4. Lance-la une fois avec **Run now**, pour voir si elle te demande une autorisation.

Elles écrivent dans Marge : active d'abord « Claude peut ranger et budgéter ». Elles comptent dans les limites de ton abonnement, et tu les coupes quand tu veux.

## 8. Fais-en ton app

Le code est à toi, tu peux tout changer. Sans toucher au code : tes règles de rangement, ton budget, tes périodes de vie, le mode clair ou sombre, l'heure et le texte des tâches Claude.

Pour le reste, ouvre ta copie dans [Claude Code](https://claude.com/claude-code) et demande avec tes mots : « Ajoute une catégorie Animaux », « Change le bleu en vert », « Lis les relevés de ma banque », « Ajoute une page pour mes objectifs ». Le fichier `CLAUDE.md` lui explique le code et les règles à respecter. Demande-lui de travailler sur une branche et de te montrer le résultat avant de mettre en ligne.

| Pour changer | Où |
|---|---|
| Les catégories | `src/moteur/categories.js` |
| Les couleurs | Le début de `src/style.css` |
| L'heure de lecture des banques | `netlify/functions/planifie.mts` |
| Le format de relevé d'une banque | `src/moteur/imports.js` |
| Le texte des tâches Claude | `src/moteur/conseiller.js` |

## La limite de l'offre gratuite de Netlify

Elle donne 300 crédits par mois. Chaque mise en ligne en prend 15, les visites et les calculs en prennent un peu. L'installation en demande deux, soit 30 crédits. Si tu arrives à zéro, ton site est en pause jusqu'au mois suivant, sans facture. Évite donc d'enchaîner les petites modifications : regroupe-les.

## Où sont tes données

Dans un fichier chiffré, sur ton compte Netlify, rangé à Francfort. Avec l'offre gratuite, le serveur qui les déchiffre à chaque demande est aux États-Unis. Si ça te gêne, `npm run local` fait tout tourner sur ton ordinateur (voir le [README](README.md)), sans l'accès depuis le téléphone ni Claude.

## Si ça bloque

| Ce que tu vois | Quoi faire |
|---|---|
| « Encore deux réglages » revient après l'étape 3 | Vérifie le nom exact des deux variables, puis refais **Trigger deploy** |
| Le code est refusé | La page en a fabriqué un nouveau si tu l'as rechargée : utilise celui que tu as collé dans Netlify |
| La banque refuse l'adresse de retour | L'adresse collée chez Enable Banking doit être exactement celle affichée par Marge |
| Une banque liée ne donne rien | Elle doit être liée chez Enable Banking **et** reliée dans Marge |
| « Site not available » | Tes crédits Netlify du mois sont finis |

Avec [Claude Code](https://claude.com/claude-code), tu peux aussi ouvrir ta copie et écrire « Installe Marge pour moi » : il suit ces étapes avec toi. Ne lui colle ni clé, ni mot de passe, ni fichier `.pem`.

## Les mises à jour

Ta copie est indépendante : les nouveautés de l'original n'y arrivent pas seules. Chaque changement dans ta branche `main` met ton site à jour.

---

Prix et étapes vérifiés le 28 décembre 2026 : [offres Netlify](https://www.netlify.com/pricing/), [crédits Netlify](https://docs.netlify.com/manage/billing/billing-for-credit-based-plans/how-credits-work/), [comptes liés chez Enable Banking](https://enablebanking.com/docs/api/linked-accounts/), [banques françaises](https://enablebanking.com/docs/markets/fr/), [modèles GitHub](https://docs.github.com/en/repositories/creating-and-managing-repositories/creating-a-repository-from-a-template), [tâches programmées Claude](https://code.claude.com/docs/en/routines), [connecteurs Claude](https://support.claude.com/en/articles/11175166-get-started-with-custom-connectors-using-remote-mcp).
