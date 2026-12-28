---
name: installer-palier
description: Installe Marge pour une nouvelle personne, de zéro jusqu'à un site en ligne réglé à sa situation. À utiliser quand quelqu'un demande d'installer, de déployer, de reprendre ou d'adapter ce dépôt pour lui.
---

# Installer Marge pour quelqu'un

Le pas à pas complet, avec les prix, les clés et les noms des boutons, est dans `INSTALLER.md`. Pour expliquer l'app, lis `docs/EXPLIQUER.md`.

La personne n'est peut-être pas développeuse. Une étape à la fois, des mots simples, et dis ce que tu fais.

**Jamais dans la conversation ni dans le dépôt** : mot de passe, clé de chiffrement, fichier `.pem`, IBAN, identifiants bancaires. Si la personne en colle un, dis-lui de le changer.

## 1. Comprendre, en un seul message

Demande seulement ce qui change la suite :

1. En ligne (téléphone et Claude possibles) ou seulement sur son ordinateur ?
2. Quelles banques ? Dans quel pays ?
3. Un crédit en cours ? Une carte de magasin ?
4. A-t-elle un compte Netlify et un abonnement Claude ?

Si elle ne sait pas, propose : en ligne sur Netlify, offre gratuite.

## 2. Vérifier que le code marche ici

```bash
npm install && npm run lint && npm test && npm run build
```

Tout doit passer avant de continuer.

## 3. Installer

### Sur son ordinateur

`npm run local`, puis http://localhost:8787 et le code affiché. Explique que le dossier `donnees` contient tout, clé comprise, et qu'il se sauvegarde en entier. Passe à l'étape 4.

### En ligne

1. Il lui faut **sa propre copie privée** du dépôt (« Use this template » en cochant Private, ou un nouveau dépôt privé). Ne travaille pas dans celui de la personne qui l'a partagé.
2. Crée un projet Netlify sur **son** compte, avec les outils Netlify si tu les as, sinon guide-la : [importer un projet](https://app.netlify.com/start). `netlify.toml` contient déjà tout.
3. Les deux secrets, `CLE_CHIFFREMENT` et `CODE_INSTALLATION` : le mieux est qu'elle ouvre son site, qui les fabrique et explique où les coller. Tu n'as alors jamais à les voir. À défaut, `npm run secrets` dans **son** terminal.
4. Redéploie, puis vérifie : `/api/acces` répond `{"installe":false,...}` et `/api/coffre` répond 401.
5. Dis-lui de choisir son mot de passe **tout de suite** : tant qu'il n'existe pas, le code suffit pour prendre l'app.
6. Double authentification sur Netlify.

Préviens-la que l'offre gratuite de Netlify fait tourner le serveur aux États-Unis, et que chaque mise en ligne consomme son quota.

## 4. Régler l'app à sa situation

Elle le fait elle-même dans l'app, tu la guides : revenu et dates de contrat (Prévisions), crédit (Réglages, Crédit), département (Réglages, Règles), quelques mots sur elle (Réglages, Claude).

**Banques** : Réglages, Banques. Les étapes y sont, avec les adresses à copier. Le compte Enable Banking doit être le sien, il est gratuit pour ses propres comptes. Le fichier `.pem` se dépose dans l'app, nulle part ailleurs. Si sa banque n'y est pas, elle importe des relevés.

**Claude** : Réglages, Claude. Elle ajoute l'adresse `/mcp` de son site dans ses connecteurs, puis accepte. Deux tâches programmées sont proposées au même endroit : le rangement du matin et le point de la semaine. Elles demandent un abonnement Claude payant et l'autorisation « Claude peut ranger et budgéter ». Guide-la avec l'étape 7 d'`INSTALLER.md`. Marge n'utilise pas l'API payante de Claude : ne lui demande aucune clé d'API.

## 5. Adapter le code, seulement si besoin

- Sa banque a un format de relevé inconnu : `src/moteur/imports.js`. Travaille sur un extrait où elle a remplacé les noms et les montants, et ajoute un test inventé.
- Une carte de magasin autre que PASS : inspire-toi de `src/moteur/pass.js`.
- Un autre pays : les prix de référence sont dans `src/moteur/trajet.js`, les repères donnés à Claude dans `src/moteur/resume.js` (`CONSIGNES`), l'annuaire des entreprises dans `serveur/annuaire.mjs`. Vérifie les chiffres à la source et date-les.
- Hébergeur ou nom changés : `public/confidentialite.html` et `public/conditions.html`.

Note les adaptations dans la dernière section de `CLAUDE.md`. Aucune donnée réelle dans le dépôt.

## 6. Finir

Demande ce qu'elle voudrait changer : une catégorie, une couleur, une page. Tout se personnalise, voir `docs/EXPLIQUER.md`.

Dis ce qui marche, ce que tu n'as pas pu vérifier, et la prochaine chose à faire : trier les premières dépenses avec « Tout ranger d'un trait », puis fixer un premier budget.
