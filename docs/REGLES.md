# Règles de gestion de Marge

La version pour l'utilisateur est dans l'app : Réglages, Mode d'emploi. Ce fichier sert à qui modifie le code. Quand une règle change, les deux changent.

## Opérations
- **Lecture des banques** : à l'ouverture si la dernière a plus de 3 h, et à 5 h et 16 h UTC. Chaque lecture reprend les 10 derniers jours. Seules les opérations validées entrent dans l'historique (`serveur/app.mjs`, `synchroniser`).
- **Doublons** : même compte, même montant, 3 jours d'écart au plus entre un fichier et la banque, même jour entre deux fichiers (`coffre.js`, `rapprocher`). Une opération renommée par la banque remplace l'ancienne et garde catégorie et note (`remplacees`).
- **En attente** : comptées dans le solde du jour, jamais dans le budget. La liste est remplacée à chaque lecture. Si la banque donne un solde prévu, il est comparé au solde connu augmenté des opérations validées depuis : sans cela, celles du jour compteraient deux fois (`calculs.js`, `enCours`).
- **Même commerçant** : les deux premiers mots utiles du nom affiché, sans chiffres, ville ni forme juridique, et le même sens (`cleCommercant`). Le libellé brut et le numéro SEPA ne servent pas.
- **Priorité du classement** (`categories.js`, `expliquer`) : le choix fait à la main ; une règle apprise, d'abord celle qui vise un prix ; ce que dit la banque elle-même ; la marque ou un mot sans équivoque du nom ; le registre des entreprises ou Claude ; sinon « À classer ». Un mot courant (« relais », « bar », « marché »), un achat inconnu à l'étranger, une galerie marchande ou un intermédiaire donnent seulement une suggestion.
- **Où l'on cherche** : les mots de la banque dans toute sa ligne, le commerce dans son nom seulement. Les références, codes et commissions de change sont retirés avant.
- **Certitude** : une supposition ne range rien. L'opération reste `a-classer`, avec `idee` (la suggestion), `source`, `mot` et `sur: false`. `aRanger` (`veille.js`) les groupe par nom, du plus gros montant au plus petit.
- **Stations-service** : un nom de station (« Relais », « Station ») à partir de 30 € est un plein, donc sûr. En dessous, Marge demande : ça peut être un café ou un lavage.
- **Non reconnues** : la personne a dit ne pas savoir. La dépense compte, sans budget, et n'est plus redemandée.
- **PayPal, Klarna, Alma** cachent le vendeur : chaque paiement est une question à part, et une règle vise toujours le nom et le prix. Plusieurs règles à des prix différents vivent ensemble.
- **Virement à une personne** : « Envoyé à des proches ». Une marque citée dans le motif ne compte pas.
- **Voiture et Transports** sont séparés : carburant, péage, parking et entretien d'un côté, train, métro, taxi et vélo de l'autre.
- **Changer une catégorie** ne touche que l'opération ouverte. Les autres se cochent. La règle s'active à part.
- **Supprimer une règle** laisse les opérations déjà rangées dans leur catégorie (`regles.js`, `retirerRegle`). Seules les prochaines redeviennent à classer.
- **Virement entre ses comptes** : deux montants opposés, deux comptes, quatre jours au plus, et un signe de virement. Un achat chez un commerçant reconnu n'en est jamais un.
- **Prêt reçu** : un montant égal au capital est rangé dans le crédit, jamais dans les revenus.

- **Par commerce** (`commerces.js`) : même marque connue, sinon les deux premiers mots utiles du nom, et même sens. Ranger un groupe laisse de côté ce que la personne a rangé elle-même, sauf si elle le demande.

- **Renommer** : pour tous les paiements d'un commerçant, ou seulement ceux d'un prix donné. Le prix sépare les abonnements qui arrivent sous le même nom (Apple, Google).

- **Une question tranche** : qu'est-ce qui a été acheté ? On te sert (resto, fast-food, café, cantine) : Restos. Pris en rayon (supermarché, supérette, boulangerie) : Courses. En voyage, rien ne change ; Voyages garde l'hôtel, le vol, l'excursion, la visite. Le coût d'un séjour se lit dans Bilan, par période.
- Un commerce inconnu payé à l'étranger n'a **aucune idée par défaut** : être loin ne dit pas ce qui a été acheté.
- La carte PASS coupe la ville : son nom rejoint celui d'un commerce connu seulement s'il n'y a qu'un candidat.
- La file « À classer » va du plus récent au plus ancien.
- Une dépense fixe terminée n'est plus proposée comme abonnement, sauf si un nouveau prélèvement arrive après la fin.

## Comptes
- Une banque, ses sous-comptes, un total (`comptes.js`, `etatParBanque`). La somme des banques est ce que la personne possède. Une carte à débit immédiat n'a pas de solde.

## Accueil
- **À dépenser** (`horizon.js`, `libre`) : le plus petit de trois montants, ce que permet le revenu du mois, ce que permettent les comptes, ce qui doit tenir jusqu'à la paie. `resteBudget` l'accompagne : quand le montant dépasse ce que laissent les catégories, l'accueil et Budget disent que la différence est la marge. Les mots autour du montant viennent de `annonce.js`, pour l'accueil comme pour le widget.

## Budget
- Un budget vaut pour son mois et les suivants, jusqu'au prochain. Les mois passés gardent le leur (`enveloppes.js`).
- Il repart à zéro chaque mois. Le reste n'est pas reporté.
- Proposition : revenu signé du mois au prorata, moins crédit, moins épargne au prorata, moins dépenses fixes et trajet ; le reste suit les habitudes, les envies étant réduites au plus de 70 % (`budget.js`). Sans paie ce mois-là, elle part de l'argent présent sur les comptes.
- **Habitudes** (`calculs.js`, `moisDeBase`) : la vie actuelle dès deux mois complets avec le nouveau revenu ; sinon la dernière période de travail d'au moins quatre mois ; sinon les six derniers mois en France. Le mois le plus cher est écarté. La personne peut choisir une autre base.
- **Payé à l'année** : une part égale compte chaque mois dans le budget, le montant entier compte à sa date dans les prévisions (`charges.js`, `partsDuMois`).
- **Le jour de la paie** (`horizon.js`, `planDuMois`) : mettre de côté, investir, virer le budget du quotidien, laisser le crédit et les dépenses fixes. Une ligne se coche quand le virement réel est trouvé.
- **Cagnottes** : une étiquette sur l'argent du livret, avec un but et une date. Aucun argent ne bouge.
- Voyages, cadeaux, études et impôts sont hors budget mensuel. Sous 15 € par mois, une catégorie rejoint la marge.

- Un dépassement devient une alerte à partir de 10 €.
- Trajet : voiture, ou Navigo avec quelques allers-retours en voiture en plus.

## Documents
- Un document sert s'il porte un chiffre utilisé dans un calcul ou une échéance à venir. Sinon il reste dans le Drive. Passent en archives : les contrats finis, les paies des années déjà déclarées, les attestations fiscales utilisées.

## Revenus et prévisions
- Le revenu principal est dans `profil`, les autres dans `revenus`, avec les mêmes champs. `sur: false` : compté dans les prévisions seulement. `actif: false` : pas compté du tout.
- Les mois à venir suivent le budget du mois, sinon le mois type. L'écran donne toujours le résultat sans les revenus non signés.
- **Avec ou sans un revenu pas encore signé** (`planb.js`) : la prévision est faite deux fois, avec ce revenu compté comme acquis, et sans lui. Les autres hypothèses restent les mêmes. Le cas « sans » ajoute l'école (un paiement par mois), un loyer sans date de fin, un report du crédit et un second prêt (intérêts seuls pendant l'attente, puis mensualité constante, hors assurance). La comparaison s'arrête à la fin de ce contrat, trois ans au plus. Ces montants sont dans `profil.planB` et n'entrent dans aucun autre calcul.
- **Report du crédit** : les mois de report s'ajoutent au différé. On continue à payer ce que la banque prélève déjà, puis tout le remboursement glisse d'autant. L'indemnité est un pourcentage de chaque mensualité reportée. Un crédit déjà en remboursement ne se repousse pas dans Marge.
- Les livrets rapportent (`livrets.js`) : intérêts comptés chaque mois sur l'argent mis de côté en début de mois, versés le 31 décembre. L'argent va d'abord sur le livret au meilleur taux, jusqu'à son plafond. Un taux écrit par la personne remplace le taux légal.
- **Mettre de côté par période** (`calculs.js`, `miseDuMois`) : une période peut porter son montant par mois. Il décide des mois qu'elle touche, au prorata des jours, même si le revenu n'est pas encore signé. Deux périodes qui se chevauchent : la plus récente décide. Les autres mois gardent le montant habituel, au prorata de la paie.
- **Le mois en cours** ne compte que ce qui reste à venir, avec les mêmes règles dans la prévision (`projeter`) et la liste des prochains jours (`aVenir`) :
  - une paie reçue barre le revenu dont le montant lui ressemble (15 % près), les autres restent attendus (`revenusAttendus`) ;
  - un changement ponctuel disparaît si sa date est passée ou si une opération du mois lui ressemble (`ponctuelAttendu`) ;
  - la mensualité du crédit suit le jour où la banque l'a prélevée la dernière fois (`jourDuCredit`).
- La mensualité réellement prélevée, si elle se répète, remplace celle de l'offre jusqu'à la hausse.

## Bilan
- Trois vues : résumé de l'année, ce qui a été gagné, périodes.
- **Gagné** (`gains.js`) : les virements rangés en Salaire, donc du net reçu, à la date du virement. Regroupés par employeur. Paies, autres rentrées et frais remboursés font ensemble le « Rentré » du résumé, au centime.
- **Par contrat** : une paie rejoint la période de travail dont le nom ou la note cite l'employeur, pendant le contrat ou dans les 45 jours qui suivent. À défaut, une période sans employeur reconnu. Sinon elle reste à part.
- Des frais avancés puis rendus ne sont pas une paie.
- Dépenses et rentrées par mois, année et période (`bilan.js`). Les virements entre ses comptes et le prêt reçu ne comptent pas, l'épargne est à part.
- Le solde passé se calcule à l'envers depuis le solde du jour. Les livrets n'y sont pas, leur historique n'est pas transmis.

## À régler
- Un placement ou un livret tenu à la main se rappelle au bout de 92 jours (`rappels`). Une chose peut revenir chaque trimestre ou chaque année.

## Cohérence
Le test « les mêmes chiffres partout » compare Bilan, Budget, commerces, soldes, plan et prévision. `tests/visite.mjs` ouvre chaque écran et touche chaque bouton. Les deux passent avant toute mise en ligne.

## Écrans
- Une information a un seul endroit. Ailleurs, un lien y mène. Le détail s'ouvre à la demande.
- Sans réseau, un changement refusé disparaît de l'écran : on revient au dernier état reçu par le serveur (`magasin.js`, `confirme`). Une demande sans réponse s'arrête à 45 secondes, 90 pour une banque.
- L'accueil se charge d'abord, les autres pages juste après, en silence (`app.jsx`, `plusTard`).
- Sur téléphone, un texte se lit sur un panneau, et un nom long passe à la ligne.
- Chaque page a une aide « ? » qui dit à quoi elle sert et d'où viennent ses chiffres.

## Bourse
- Placements fictifs seulement, 2 € de frais, clos au premier relevé à partir de l'échéance. Référence : le même argent dans un fonds monde.
- « Chances » : part des périodes passées de même durée ayant atteint l'objectif, sur cinq ans. Ce n'est pas une prévision.
- Un cours qui multiplie ou divise une valeur réelle par trois est refusé.

## Claude
- Il agit à la demande ou par une tâche programmée dans Claude. Chaque visite est journalisée (`journal`, dans la serrure).
- `nouveautes` lui donne ce qui est arrivé, `identifier_commercants` enregistre un vrai nom et un site (pour le logo). Il ne change jamais ce que la personne a rangé.
- Logos : 212 marques dans `public/logos`. Les autres passent par `/api/logo/<domaine>`, qui les demande à Google une fois puis les garde.
- Un nom cherché sans succès est noté `introuvable` et n'est plus proposé.
- `discussion/index.html` est une page privée de Claude : elle parle à Claude avec l'abonnement de la personne et lit Marge par le connecteur. Tout changement y demande un appui. Son adresse se colle dans Réglages, Claude.
- Il propose un budget (`proposer_budget`), la personne l'applique. Aucun outil ne peut faire de virement.

## Accès et alertes
- Le widget iPhone a sa propre clé. Elle donne « À dépenser » et sa phrase, jamais une opération, un solde ou un compte. Sur l'écran verrouillé, le montant est caché sauf demande.
- Changer le mot de passe déconnecte les autres appareils et retire l'accès de Claude et du widget : c'est le geste de quelqu'un qui a un doute.
- Une alerte n'est notée comme envoyée que si un appareil au moins l'a reçue. Sinon elle repart au passage suivant.

## Prévisions affichées
- **Budget contre habitudes** : si le budget du mois suivant est inférieur de plus de 20 % aux derniers mois en France, la page le signale et propose la courbe au rythme réel (`previsions.jsx`, `habitude`).
- Un montant est écrit tous les deux mois, plus espacé si l'écran est trop étroit. Les périodes (contrats, loyer, crédit) sont dessinées dessous, hachurées quand elles ne sont pas sûres.

## Couleurs et planches

- Le fond est **gris très clair et uni** (presque noir en sombre, `--toile`), sans dégradé, texture ni animation : un décor derrière les chiffres gêne leur lecture. Les panneaux sont blancs (`--panneau`) et s'en détachent par une ombre légère (`--relief`).
- Chaque page s'ouvre sur **une seule planche**, le panneau qui porte son chiffre clé. Sur téléphone, Opérations n'en a pas : la liste passe d'abord.
- **La couleur appartient aux données** : une banque (`moteur/teintes.js`), une catégorie, une courbe, un gain ou une alerte. Les liens et les curseurs partagent un seul bleu. Le menu et les titres n'ont pas de couleur.
- Une carte de banque va de la teinte claire à la teinte foncée de sa banque, avec des vagues fines et fixes dont le dessin vient de son nom. Son texte est blanc, avec un contraste d'au moins 4,5 sur les deux teintes (`tests/teintes.test.mjs`).
- Une opération montre le petit logo de sa banque sous le montant, quand les comptes viennent de plusieurs banques et que la liste n'est pas déjà filtrée sur un compte (`origines` dans `src/moteur/comptes.js`).
