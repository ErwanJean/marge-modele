# Marge

Une app de finances personnelles, à soi. Elle réunit ses comptes, range les dépenses, tient un budget, prévoit les deux prochaines années et prépare un crédit. Elle s'installe sur Windows, Mac et iPhone. Elle lit les banques, sans jamais pouvoir faire de virement.

![L'accueil](docs/images/accueil.png)

| Prévoir | Ranger d'un trait |
|---|---|
| ![Les prévisions](docs/images/previsions.png) | ![Le rangement](docs/images/ranger.png) |

Les chiffres de ces images sont inventés.

## À qui c'est destiné

Chaque personne a **sa propre copie** : son site, sa clé, ses données. Il n'y a pas de serveur commun, et la personne qui partage ce dépôt ne voit rien de ce que tu y mets. L'app est pensée pour la France (banques, livrets, prêt étudiant, annuaire des entreprises), en français.

## L'installer pour toi

### Avec Claude

Le plus simple. Ouvre ce dépôt dans [Claude Code](https://claude.com/claude-code) et écris :

> Installe Marge pour moi.

Tu peux aussi lui demander « Explique-moi comment ça marche ». Claude suit [le guide d'installation](.claude/skills/installer-palier/SKILL.md) : il te pose quelques questions, met le site en ligne sur ton compte et règle l'app à ta situation.

### Sans Claude, en ligne

Suis [INSTALLER.md](INSTALLER.md), pas à pas : les comptes à créer, ce qui est gratuit, tes clés et tes banques.

### Seulement sur ton ordinateur

Rien ne sort de chez toi, mais l'iPhone et Claude ne peuvent pas joindre l'app. Il faut [Node 22](https://nodejs.org) ou plus récent.

```bash
npm install
```

```bash
npm run local
```

Ouvre http://localhost:8787 et entre le code affiché. Tout est dans le dossier `donnees` : sauvegarde-le en entier.

## Ensuite, dans l'app

1. **Ton revenu**, puis **ton crédit** si tu en as un.
2. **Tes banques** : Réglages, Banques. La lecture passe par [Enable Banking](https://enablebanking.com), gratuit pour ses propres comptes. Tu peux aussi importer des relevés CSV ou PDF.
3. **Ton budget** : Marge en propose un à partir de tes habitudes.
4. **Claude**, si tu veux : Réglages, Claude. Un abonnement suffit, sans clé d'API.

## Tes données

- Un seul fichier, chiffré en AES-256-GCM. La clé est à part, dans les réglages de ton hébergeur. L'app doit pouvoir ouvrir ce fichier pour t'alerter et répondre à Claude : le chiffrement n'est donc pas de bout en bout.
- Sur Netlify, le fichier est rangé à Francfort. L'offre gratuite fait tourner le serveur aux États-Unis : les données y sont déchiffrées le temps de chaque demande.
- Mot de passe, Face ID ou Windows Hello, blocage après cinq erreurs, 14 copies de secours.
- Vers l'extérieur, Marge envoie seulement le nom d'un commerce à l'annuaire public des entreprises, le code d'un titre à Yahoo Finance et le nom de domaine d'une marque pour son logo. Jamais un montant.

## Ce qu'elle ne fait pas

- Elle ne fait aucun virement et ne donne aucun ordre de bourse.
- Les livrets et l'épargne salariale ne sont transmis par aucune banque : leur solde se met à jour à la main.
- Ses prévisions sont des calculs à partir de tes chiffres, pas un conseil d'un professionnel.

## Modifier l'app

Tout se personnalise, à la main ou en le demandant à Claude Code : voir [INSTALLER.md](INSTALLER.md), étape 8.

| Commande | Ce qu'elle fait |
|---|---|
| `npm run dev` | L'interface, avec rechargement. Lance `npm run local` à côté pour le serveur |
| `npm test` | Les tests des calculs et du serveur |
| `npm run lint` | Les erreurs de code |
| `npm run apercu` | Une version de démonstration en un seul fichier, avec des données inventées |
| `npm run parcours` | Tout le parcours dans un vrai navigateur (demande Playwright) |

- [CLAUDE.md](CLAUDE.md) : la carte du code et les règles à respecter, pour Claude comme pour un humain
- [docs/EXPLIQUER.md](docs/EXPLIQUER.md) : le fonctionnement en clair, pour que Claude puisse te l'expliquer
- [docs/REGLES.md](docs/REGLES.md) : comment Marge compte et range
- [docs/TECHNIQUE.md](docs/TECHNIQUE.md) : les détails de chaque partie

Licence [MIT](LICENSE). Les logos de `public/logos` appartiennent à leurs marques et servent seulement à les reconnaître.
