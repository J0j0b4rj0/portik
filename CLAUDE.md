# Portik — consignes pour Claude

PWA (Android et iOS) qui indique les parkings où une voiture passe en hauteur. Données ouvertes, pas de
serveur, pas de compte : tout ce qui est personnel (garage, corrections) reste sur le téléphone (IndexedDB).
Tout le projet est en **français** : code (identifiants), commentaires, interface, commits, docs.

Le [README](README.md) décrit les fonctionnalités, les sources et la structure ;
[CONTRIBUTING.md](CONTRIBUTING.md) les conventions ; [CHANGELOG.md](CHANGELOG.md) l'historique.

## Stack

- Svelte 5 (runes : `$state`, `$derived`, fichiers `*.svelte.ts` pour l'état partagé) + Vite + TypeScript.
- MapLibre GL JS, tuiles OpenFreeMap (sans clé).
- vite-plugin-pwa en mode `prompt` : l'appli ne se recharge jamais seule, un bandeau propose la mise à jour.
- Vitest pour les tests, svelte-check pour les types, sharp pour les icônes.
- Node 24 ; les scripts `.ts` de `scripts/` sont lancés directement par `node` (sans compilation).
- Build statique, chemins relatifs (`base: './'`) : GitHub Pages sous `/portik/`, futur Capacitor.

## Commandes

```sh
npm run check   # types
npm test        # tests unitaires
npm run build   # build de production dans dist/
npm run icons   # régénère public/icons/* et public/favicon.ico
npm run captures   # refait les captures du README (docs/captures/), Chrome requis
npm run data:parkings          # parkings Bordeaux (Bordeaux Métropole + Overpass)
npm run data:france            # parkings de France (Overpass), rapport dans .cache/france/rapport.md, puis data:liens
npm run data:liens             # communes et liens des parkings (3 min la première fois), rapport dans .cache/liens/rapport.md
npm run data:communes          # communes de métropole (recherche d'une ville), une fois par an
npm run data:voitures -- --hors-ligne   # refusionne le CSV de compléments, sans réseau
```

Sous Windows, lancer Vitest depuis un chemin qui commence par `C:\` en **majuscule** (`cd /C/Users/...`) :
avec `c:\`, Vitest se charge deux fois et échoue (« failed to find the current suite »).

## Où sont les données

- `public/data/parkings-bordeaux.json` : instantané généré par `scripts/parkings/` (fusion Bordeaux Métropole
  + OpenStreetMap), régénéré en CI ; l'instantané commité sert de secours si une source tombe.
- `public/data/france/` : France hors du rectangle de Bordeaux (`BBOX_BORDEAUX`), en carreaux de 1°, d'après OSM
  (`scripts/parkings/index-france.ts`). **Jamais dans `main`** (ignoré par git) : régénéré le lundi ou à la main dans
  la branche `donnees-france`, toujours réduite à un commit. Source en panne ou données en forte baisse (`refus`) :
  les dernières valides restent. Complété par la Ville de Paris, Saemes (`scripts/parkings/sources/villes.ts`) et Indigo (`sources/indigo.ts`) ; leurs
  dernières fiches valides sont dans `villes.json`, même branche, non publié avec l'appli. Avant d'intégrer une source : vérifier licence et mention, compatibles ODbL.
- `data/communes.json` : communes de métropole, à la position de leur mairie (INSEE, IGN, Licence Ouverte 2.0 ;
  `scripts/communes/`). Le téléphone ne la télécharge qu'à la première recherche.
- `data/voitures-wikidata.json` : export brut Wikidata (`scripts/fetch-cars.ts`, PR mensuelle par
  `.github/workflows/voitures.yml`).
- `data/voitures-complements.csv` : hauteurs ajoutées à la main pour les modèles sans hauteur sur Wikidata.
  **Fichier tenu par l'utilisateur** dans un tableur (UTF-8, séparateur `;`, colonnes `hauteur_mm`, `source`,
  `date_consultation`). Ne pas le réécrire ni le reformater ; s'il apparaît modifié dans `git status`, ce
  sont ses saisies : demander avant de le commiter. Une hauteur sans source fait échouer le déploiement.
- `public/data/voitures.json` : catalogue servi à l'appli = Wikidata + compléments (la hauteur la plus grande
  l'emporte), produit par `scripts/voitures/` à chaque déploiement.
- `assets/` : logos sources (`Portik.png` logo complet, `Portik_icone.png` « P » simple).
- `data/a-verifier-sur-le-terrain.md` : écarts de hauteur ou de tarif signalés par l'utilisateur, à vérifier sur
  place. On n'en tire jamais de correction des données.

## Où on en est (31/12/2026)

Étape 4, la France entière : en ligne sur `main` au fur et à mesure, sans tag ; une seule version à la fin, la 0.8.0
(dernière publiée : 0.7.1).

- **Fait** : 4a (données de France), 4b (carte), 4c (villes, « Autour de moi », villes enregistrées, durées courtes, hauteur
  connue à l'entrée, sorties trop basses, recherche d'une adresse).
- **En cours, 4d** ([docs/etape-4d.md](docs/etape-4d.md) : sources mesurées, décisions, plan). Fait : « Voir les tarifs »,
  « Chercher les tarifs » et la pastille « € » (1re livraison), « Noter un prix », avec
  d'autres durées et une note (2e), hauteurs de Paris et de Saemes (3e), hauteurs d'Indigo pour les parkings gris (4e,
  1er temps). **Prochaine : le 2e temps d'Indigo**, ajouter les parkings absents, une fois les doublons triés ; puis Nantes, Toulouse, Lyon et Orléans, puis les prix des villes et d'OSM, hors du rectangle de Bordeaux, puis les petites villes. Une
  livraison à la fois ; montrer captures, fusions et chiffres avant de commiter. La BNLS (base nationale des lieux de
  stationnement) est **écartée** : obsolète, hauteurs trop optimistes.
- **Puis 4e** : textes, README et ses captures, version 0.8.0 avec l'accord de l'utilisateur.
- **À part** : les parkings de France connus seulement par une entrée OSM (540 environ), pas encore affichés.

## Règles du verdict et des données

Validées par l'utilisateur ; tests dans `tests/acces.test.ts`, `tests/sens.test.ts` et `tests/merge.test.ts`.

- **La plus basse l'emporte** (`src/lib/acces.ts`) : le verdict se fait entrée par entrée, sur la plus basse des
  hauteurs du parking et de l'entrée. La fiche montre alors cette vraie limite en gros, puis le parking et l'entrée
  avec leurs sources. Une entrée sans hauteur suit simplement celle du parking, et peut donc être verte ; elle n'est
  ramenée à orange au mieux que si une autre entrée du même parking a une hauteur connue plus basse que le
  parking. Un parking sans hauteur reste gris, sauf si le véhicule dépasse toutes ses entrées, toutes connues
  (rouge). Marge de 0 à 2 cm : orange « Très risqué ».
- **Hauteur connue à l'entrée seulement** (`interieurInconnu`, `src/lib/acces.ts`) : « 1,90 m à l'entrée, intérieur
  inconnu », orange au mieux, jamais vert, même avec une grande marge (« Ça passe peut-être ») ; rouge si le véhicule
  dépasse toutes les entrées, toutes connues ; gris si une autre entrée est sans hauteur (« trop bas par l'entrée
  connue »). Entrée peut-être une sortie : traitée pareil, avec « (à vérifier) ».
- **Pouvoir ressortir** (`avecSorties`, même fichier) : toutes les sorties connues et trop basses, rouge « tu ne pourrais
  pas ressortir » et la hauteur de la sortie en gros ; une autre sortie possible ou un doute, orange au mieux avec
  l'avertissement. Une entrée compte comme sortie possible sauf si elle est à sens unique (`sensUnique`, publié à la
  génération seulement quand une sortie a une hauteur). Vaut aussi quand la hauteur du parking est connue.
- **La correction de l'utilisateur passe avant tout**, parking et entrées ; la fiche rappelle la hauteur
  OpenStreetMap de l'entrée qu'elle remplace.
- Hauteurs d'entrée et de sortie : écrire « 1,80 m selon OpenStreetMap », jamais « affiché » (rien ne garantit
  que ce soit le panneau).
- **Tri des sorties**, à la génération des données (`scripts/parkings/sens.ts`) : sens unique de la voie, côté
  du contour OSM du parking, pente des rampes des souterrains. Pas la distance au centre du parking, trompeuse.
  Sorties retirées des entrées (gardées pour signaler une sortie plus basse que le parking), accès piétons
  écartés, sens douteux gardé en « Entrée à vérifier (peut-être une sortie) » ; si tous les points d'un parking
  semblent des sorties, tous restent des entrées à vérifier. Sans les voies dans la réponse d'Overpass, garder
  l'instantané.
- **Fusion des doublons** (`fusionnerDoublons`, `scripts/parkings/merge.ts`) : même nom aux mots génériques
  près (« parking », « parc relais », « mixte »), jamais un nom vide ; au moins une fiche officielle ; à moins
  de 150 m (30 m entre deux fiches officielles) ; jamais deux fiches ayant chacune leur comptage en direct.
  De deux hauteurs, la plus basse est gardée et la remarque donne les deux avec leur source ; le texte d'un
  parc relais reste visible, sans additionner la capacité ; les références de la fiche absorbée suivent, pour
  que favoris et corrections du téléphone la retrouvent (`src/lib/empreinte.ts`). Chaque fusion est écrite dans
  le journal de génération : montrer la liste à l'utilisateur avant d'élargir la règle.
- **Tarif d'une heure** (`src/lib/tarif.ts`, `tests/tarif.test.ts`) : « 2,40 €/h », « Gratuit », « 1 h gratuite »
  (« 2 h gratuites »…), « 4,50 € forfait » (même prix de 15 min à 10 h). Inconnu : pas de pastille, jamais
  « Gratuit ». Incohérences cherchées à la génération (prix qui baisse quand la durée augmente, « Nuit » à part ;
  gratuit contredit par les prix ; payant à 0 € partout, sauf si le texte de la source dit que le parking
  lui-même est gratuit, `confirmeGratuite`), jamais corrigées : ce contrôle passe avant « tout à 0 € = Gratuit ». La fiche marque le plus petit nombre de lignes qui explique l'incohérence ; la pastille
  disparaît dès que le tarif 1 h fait partie d'une paire incohérente (règle prudente).
- **Pastille du tarif** : même taille que la hauteur, juste en dessous (sur la carte et dans la Liste, à droite),
  tout en bleu : payant = fond blanc, contour et texte bleus ; gratuit (« 2 h gratuites » compris) = fond bleu
  clair ; le moins cher = bleu plein, texte blanc, même gratuit (carte seulement). Elle ne cache ni une hauteur
  ni un marqueur voisin. Repli à droite du marqueur pour le moins cher seulement, si la place sous la hauteur
  est prise ou s'il y serait coupé. Au zoom 14, tout est réduit (texte à 11 px), taille normale au zoom 16 ;
  aucune hauteur ne doit disparaître (compter sur un échantillon de vues avant et après tout changement).
- **Le moins cher** (pastille bleu plein, jamais une couleur de verdict) : parmi les parkings dont le marqueur est
  entier dans la partie vraiment visible de la carte (hors bandeau du véhicule et fiche du bas), où le véhicule
  passe (vert, orange ; sans véhicule : tous). Tarif inconnu ou douteux, ou réservé à la clientèle : jamais.
  Seulement si au moins deux parkings visibles ont un tarif connu (gratuits, trop bas et réservés compris) : seul, un
  prix garde son contour bleu.
  Ex æquo : tous, au plus 3, les plus proches du centre de la partie visible. Priorité quand la place manque :
  hauteur, tarif bleu, autres tarifs, puis nom. La pastille bleue doit être entière à l'écran.
- **Tri « moins cher (1 h) » de la Liste** : favoris en tête ; avec véhicule, où je passe, puis hauteur inconnue,
  puis trop bas, puis réservés aux autocars où l'on passe en hauteur ; dans chaque groupe par prix, tarifs
  inconnus ou douteux en fin de groupe.
- **Parkings superposés** (`src/lib/superposes.ts`) : à moins de 10 m, un seul marqueur à l'affichage, jamais
  déplacés ni fusionnés dans les données. Hauteur « 1,85 à 1,88 m » s'ils diffèrent, étoile si l'un est favori,
  seuls ceux affichés comptent (« Où je passe ») ; un seul restant : marqueur normal. Appui : choix du parking ;
  depuis la Liste, les Favoris ou un lien, la fiche s'ouvre directement.
- **Accès restreint** (`src/lib/restriction.ts`, `tests/restriction.test.ts`), lu à la génération : abonnés,
  résidents, clientèle, sur réservation, fermé. Seules des formules explicites (« Abonnés seulement », « Réservation
  obligatoire », « fermé pour travaux depuis », « réouverture fin 2026 »…) donnent une étiquette ; « N places
  réservées », parc mixte, abonnements (prix) : rien ; texte ambigu : pas d'étiquette, section « Accès » de
  `data/a-verifier-sur-le-terrain.md` (écrite en local par `npm run data:parkings`) et jamais le moins cher.
  `PAYANT_RESERVE_ABONNES` seul, sans prix publié : « abonnés » selon Bordeaux Métropole, et à vérifier.
  `access=customers` d'OSM seulement sur un parking connu d'OSM seul (posé à tort sur des parkings publics) ;
  `access=permit` : à vérifier. Le champ `etat` de Bordeaux Métropole est l'état en direct : jamais lu à la
  génération. Dates : fermé jusqu'à la date (« fin 2026 » = 31/12), puis « réouverture à vérifier » pendant 3 mois
  sans confirmation (jamais en bleu, liste à vérifier), puis plus rien ; même calcul sur le téléphone. Fermé
  contredit par le comptage en direct : on garde « fermé », la fiche le signale. Jamais masqués, sauf autocars.
- **Réservé aux autocars** (même module) : toutes les places réservées aux autocars (« 9 emplacements réservés
  aux autocars » sur 9) ou formule explicite (« réservé aux autocars ») ; une partie des places : rien ; capacité
  inconnue : à vérifier. L'emporte sur tout, fermé compris. Masqué par défaut pour tous les véhicules (carte,
  Liste, compteurs, « Où je passe », moins cher : `masqueParDefaut`), retrouvé par la recherche de la Liste avec
  l'étiquette « autocars », affiché en favori ; « Réservé aux autocars » au-dessus du verdict de la fiche.
  Véhicule qui passe (vert, orange) : verdict gris neutre sans coche « Hauteur suffisante, mais réservé aux
  autocars » (fiche, Liste, Favoris, `passeMaisAutocars`) ; apparence « autocars » (`apparence`) : marqueur
  blanc à contour gris avec un petit bus gris foncé (dessiné, à la place du cadenas), pastille de hauteur à
  contour gris partout (carte, Liste, fiche, Favoris), étoile de favori gardée. Ne compte jamais comme « ça
  passe » : ni dans la couleur des bulles et des superposés (`RANG_APPARENCE`, après le gris), ni dans « Où je
  passe », même en favori. Trop bas : rouge et voiture barrée ; hauteur inconnue : gris, comme d'habitude.
- **Accès non précisé** (`accesNonPrecise`, même module) : parking connu d'OSM seul sans nom, exploitant, tarif
  ou gratuité (`fee`, `charge`), hauteur (parking ou entrée) ni tag access : peut-être privé. Étiquette dans la
  Liste et la fiche (« Ce parking est peut-être privé, vérifie avant d'y aller. »), point d'interrogation gris
  foncé en SVG (`IconeQuestion`, jamais rouge), garde sa couleur, jamais le
  moins cher, dans la Liste après les autres hauteurs inconnues ; ligne avec le lien OSM dans la section
  « Accès » de la liste à vérifier. Corrigé dans OSM, jamais par une exception en dur.
- **Entrée nommée** (`rattacherParNom`, `scripts/parkings/merge.ts`) : au parking que son nom désigne, parmi ceux
  à moins de 150 m, avec au moins 2 mots d'avance (hors mots communs à tous les voisins) ; sinon le contour le plus
  proche. Chaque déplacement est écrit dans le journal de génération.
- **France** (`scripts/parkings/france.ts`, `tests/france.test.ts`) : les règles de Bordeaux ne changent pas ; celles
  propres à la France passent par des paramètres facultatifs de `merge.ts`. Ce qui touche le rectangle de Bordeaux est à
  Bordeaux, le reste à la France ; un parking est dans un carreau et un seul, d'après son point. Deux éléments OSM
  sont réunis s'ils sont accolés, de même nom (150 m, capacités à 10 % près, couverts) ou au même endroit (l'un sans
  nom dans le contour de l'autre) ; jamais si chaque nom a un mot que l'autre n'a pas, ni un arrêt minute avec son
  parking. Un nom d'exploitant n'est pas un nom vide (« Parking Tisséo » et « Métro Arènes 1 » restent deux
  parkings) : dans le doute, on ne réunit pas. Fiches réunies qui se contredisent sur `fee` : gratuité
  inconnue. La hauteur d'une entrée reste à l'entrée, et une hauteur ne passe jamais d'un parking à l'autre.
  Chaque fusion est dans le rapport : montrer la liste à l'utilisateur avant
  d'élargir la règle.
- **Villes et gérants** (`scripts/parkings/rapprocher.ts`, `tests/villes-sources.test.ts`) : Ville de Paris et Saemes, hauteurs
  seulement, rien dans le rectangle de Bordeaux. Leurs deux fiches d'un même parking sont d'abord réunies (300 m, même nom) ; même nom bien plus
  loin : fiche mal placée, écartée. Puis rapprochées d'OSM si c'est sûr : même nom ou nom contenu dans l'autre (200 m, sans
  exploitant opposé ni capacité du simple au double, sauf 2 mots communs à moins de 30 m), même endroit et même capacité (30 m,
  10 %), ou OSM sans nom et seul tout près (40 m). Dans le doute (noms qui se ressemblent, ou un autre parking à moins de
  60 m) : ni complété, ni ajouté, dans le rapport. La plus basse l'emporte, la remarque donne toutes les sources.
  Réservés aux abonnés (« résidentiel » chez Saemes) : jamais ajoutés ; déjà connus d'OSM, ils reçoivent seulement
  l'étiquette « abonnés » (« selon la Ville de Paris »), pas la hauteur. Un nouveau parking reprend les
  entrées d'OSM sans parking qui portent son nom, avec leur hauteur ; type « Couvert ». Montrer les douteux et les hauteurs
  qui baissent à l'utilisateur avant d'élargir la règle.
- **Indigo** (`scripts/parkings/rapprocher-indigo.ts`, `sources/indigo.ts`, `tests/indigo.test.ts`) : après les villes. Hauteurs de 2 m
  ou moins seulement, au-dessus jamais utilisées ni affichées ; prises si elles manquent ou sont plus basses que la nôtre, sinon
  rien ne change. « Selon Indigo, hauteur non datée » (`selonHauteur`). Rapprochement plus strict que pour les villes : refusé si
  un autre exploitant est connu (Vinci = Indigo) ; même nom à plus de 100 m, ou nom contenu dans l'autre à plus de 60 m : il faut
  aussi la capacité (ou l'exploitant, pour le même nom) ; « surface » n'est pas l'ouvrage. Parking OSM sans nom, ou nom trop courant
  (porté dans 3 endroits à plus de 5 km, compté dans les données) à plus de 50 m : il faut une autre preuve, capacité, exploitant ou
  rue (`autrePreuve`) ; un gris vaut mieux qu'un faux vert. Les douteux sont listés dans `docs/etape-4d.md`. Sans moyen de paiement, ou réservé aux
  abonnés selon Paris ou Saemes : hauteur pas prise, sans étiquette. Indigo ne prouve pas qu'un parking est public. À Bordeaux
  (`abaisserBordeaux`) : seulement une hauteur plus basse que la nôtre, rien n'est complété ni ajouté ; source en panne, les hauteurs
  déjà abaissées le restent (`reprendreIndigo`). Les absents de Portik sont dans le rapport, pas ajoutés.
- **Hauteur peut-être partielle** (`hauteurPeutEtrePartielle`, `src/lib/carreaux.ts` ; `evaluer`,
  `src/lib/compatibilite.ts` ; `tests/carreaux.test.ts`) : France hors Bordeaux, parking couvert (souterrain, silo,
  mixte) dont la seule hauteur dépasse 2 m (Hôtel de Ville de Poitiers : 2,90 m au rez-de-chaussée, 1,90 m
  ailleurs). La règle des 10 cm s'applique aussi sous 1,90 m : vert jusqu'à 1,80 m (accessoires compris), orange au
  mieux au-dessus, rouge au-dessus de la hauteur connue. « Ça passe peut-être » : jamais la marge (trop rassurante),
  mais « 2,90 m connus, peut-être moins dans une partie du parking » (`phrasePartielle`), puis « Vérifie le panneau » ;
  à moins de 10 cm de la hauteur connue ou sans véhicule, l'avertissement complet (`NOTE_PARTIELLE`). Même verdict partout ; une correction de l'utilisateur l'efface.
- **Carreaux de France** (`src/lib/carreaux.ts`, `src/lib/france.svelte.ts`) : chargés à partir du zoom 8, avec ceux des
  favoris et des corrections, toujours chargés ; de plus loin, bulles neutres (jamais une couleur de verdict) qui
  comptent tous les parkings, donc sans les nombres de « Où je passe » ni des inconnus. Un
  favori ou une correction dont l'endroit n'est pas chargé n'est ni « disparu », ni rattaché, ni modifié. Hors de
  Bordeaux, la Liste et le compte de « Où je passe » portent sur 30 km autour du centre de la carte (300 au plus).
- **Lieu choisi** (`src/lib/lieu.ts`, `src/lib/tri.ts`, `src/lib/communes.ts`, avec leurs tests) : une ville, ou « Autour
  de moi ». La Liste et « Où je passe » portent sur 5 km autour, élargis à 10, 20 puis 30 km sous 5 parkings. Le bandeau
  et la Liste montrent toujours le même lieu (`lieuDeVue`) : son nom à moins de 5 km, « autour de Poitiers » jusqu'à 10 km si
  la Liste va jusque-là (ou fiche ouverte dans le rayon) ; ailleurs ou vu de loin, le lieu est oublié. La carte ramenée à
  moins de 5 km de la dernière ville choisie ou d'une ville enregistrée la reprend, sauf après ✕, tant que la carte reste
  là. Le bouton rond de la carte vaut « Autour de moi », qui suit la position. Tri « ça passe d'abord » : verdict,
  puis réservés, fermés et non précisés en bas de leur groupe (pas ceux seulement « à vérifier », sans étiquette), puis
  distance, ou marge sans lieu. La position n'est demandée que sur appui et n'est jamais enregistrée.
- **Adresses** (`src/lib/adresses.ts`, `tests/adresses.test.ts`) : service de géocodage de la Géoplateforme (IGN), appelé
  seulement sur appui de « Chercher cette adresse » ou de la touche Entrée, jamais pendant la frappe ; avec le centre de la
  ville choisie, jamais la position. Entrée (`src/lib/recherche.ts`, `tests/recherche.test.ts`) choisit sans rien envoyer la
  ville ou le parking proposé de ce nom exact (homonymes : à l'utilisateur de choisir), sinon cherche l'adresse, et ferme le
  clavier ; un double appui n'envoie qu'une recherche. Jamais « 0 parking » sous une recherche d'adresse. Aucune
  adresse enregistrée : ni réglage, ni sauvegarde, ni cache (`no-store`), ni historique (décidé avec l'utilisateur) ; près d'une adresse cherchée ou de la position, la dernière zone vue est arrondie à 1 km
  (`departARetenir`). Choix entre les résultats, sauf un seul et sûr. Rayon de 1 km, puis 2, 5, 10, 20 et 30 sous
  5 parkings ; repère sombre sans texte, qui ne cache aucune hauteur. ✕ ramène à la ville choisie avant l'adresse.
- **Villes enregistrées** (`src/lib/villes.ts`, `tests/villes.test.ts`) : étoile dans le menu, la Liste et Paramètres › Mes
  villes ; dans la sauvegarde. Importer une sauvegarde d'avant les villes n'efface jamais celles du téléphone, même en
  remplaçant tout. Menu du haut court : 3 véhicules et 3 villes au plus, dont toujours ceux choisis ; il tient sans
  défiler sur 360 × 700. Leurs carreaux (30 km autour) sont gardés hors ligne (`garderCarreaux`, `src/lib/france.svelte.ts`),
  redemandés à chaque ouverture ; Paramètres › Mes villes dit s'ils sont là.
- **Durée courte** (`src/lib/duree.ts`, `tests/duree.test.ts`) : arrêt minute (`load-unload`, ou nom explicite, sauf « longue
  durée ») ou moins d'une heure : étiquette dans la Liste, encadré dans la fiche, et dans « ça passe d'abord » en bas de son
  groupe, avant les réservés et les fermés ; jamais le moins cher. Nombre sans unité dans OSM (« 48 ») : « durée limitée », on ne devine pas.
- **Noms du fond de carte** (`src/lib/nomsCarte.ts`) : en français s'ils existent, sinon le nom local, jamais l'anglais.
- **Étiquettes des entrées** (`Carte.svelte`) : jamais sous un point d'entrée, le sien ou celui d'une voisine ; sur une
  ligne si possible, pour ne pas passer sous la fiche.
- **Pastilles de hauteur qui se gênent** (`src/lib/placement.ts`, `tests/placement.test.ts`) : le verdict d'abord, puis
  celle qui a le moins de voisines, puis l'ordre des données ; jamais l'ordre interne de MapLibre, qui change avec les
  carreaux chargés.
- **Lien vers les tarifs** (`src/lib/liens.ts`, `scripts/liens/`, `tests/liens.test.ts`, `tests/liens-verification.test.ts`) :
  liens visités chaque lundi. Mort (404, 410, nom de site inexistant) : plus de bouton dès la première visite, « Chercher les
  tarifs » à la place, le lien reste dans les données ; mort deux semaines de suite : retiré des données. Le bouton revient
  si le site répond. Robots refusés, panne ou certificat mal installé : bouton gardé. « Voir les tarifs » seulement si la page montre des montants de
  stationnement, jamais une page d'accueil ; sinon « Site du parking ». Sans prix ni lien, payant ou inconnu : « Chercher les
  tarifs », recherche web avec le nom et la ville, seulement sur appui, jamais la position ; pas de bouton sans vrai nom
  (« Parking », « P2 », exploitant seul). Mémoire des visites et communes : `suivi.json`, dans la branche `donnees-france`.
- **Pastille « € »** (`payantSansPrix`, `src/lib/tarif.ts`) : payant d'après la source, prix d'une heure inconnu ou douteux.
  Petit rond gris, jamais bleu ni allongé comme un tarif. Payant ou non inconnu : pas de pastille. Liste, fiche, et carte à
  partir du zoom 16, placée en dernier : elle ne cache ni hauteur, ni tarif, ni nom, ni marqueur, ni entrée.
- **Prix noté** (`src/lib/prix.ts`, `src/lib/corrections.ts`, `tests/prix.test.ts`) : prix d'une heure ou « gratuit », et si l'on veut
  d'autres durées (30 min, 2, 3, 4, 10, 24 h, nuit) et une note libre, dans la correction du parking (`prixHeure`,
  `prixDurees`, `prixRemarque`, `prixLe`), jamais envoyés. En tableau dans la fiche. Pastille et moins cher : le prix d'1 h
  seulement, jamais calculé. S'il n'est pas noté, celui de la source (Grands Hommes, seule la nuit notée : « 3,20 €/h ») ; si
  elle n'en a pas, pas de prix sur la carte (« € » si elle dit payant). Dans la fiche, chaque tableau a son titre : « noté par
  toi le… », « Prix de Bordeaux Métropole », et la pastille est du côté qui donne le prix d'1 h. Prix bizarre
  (`prixEtonnant`) : signalé, jamais refusé. Avant les sources, « noté par toi le… », compté pour « le
  moins cher » ; le tableau de la source reste dessous. Au-delà de 18 mois, plus de pastille, la source reprend la main et la
  fiche propose de le vérifier (« Toujours valable » le remet à la date du jour). « Chercher les tarifs » reste, comme sans
  prix noté. Prix et hauteur corrigée ont chacun leur date et s'effacent à part (« Effacer la hauteur » emporte sa note, un
  parking masqué le reste) ; réunir deux corrections (import, parkings fusionnés) garde le plus récent de chacun. Une
  sauvegarde d'avant les prix n'efface jamais ceux du téléphone, même en remplaçant tout.
- **Boutons sous les tarifs** (`PrixParking.svelte`) : côte à côte, même taille, une seule ligne à 360 px. À gauche « Chercher »,
  « Voir les tarifs » ou « Site du parking » ; à droite « Noter », ou « Modifier » ; « Noter un prix » en pleine largeur s'il est
  seul. Textes complets pour les lecteurs d'écran. « Effacer mon prix » reste un petit lien dessous.
- **Remarques de la source** (`remarqueLisible`, `src/lib/format.ts`, `tests/format.test.ts`) : presque toute en majuscules (80 %, mois
  à part), une remarque passe en écriture normale, sigles gardés ; sinon elle ne change pas. À l'affichage seulement (fiche et
  encadré « Fermé ») : la donnée et la lecture des accès (`restriction.ts`) gardent le texte brut.
- **Clavier ouvert** (`BottomSheet.svelte`) : la fiche en plein écran se place au-dessus du clavier (`visualViewport`), le
  champ choisi reste visible ; les boutons du formulaire des prix restent collés au bas de la fiche.
- **Jamais d'exception en dur pour un parking** : passer par les données (OSM, corrigé sur place par
  l'utilisateur) ou par ses corrections.

## Commits et publication

- **Conventional Commits en français** : `feat(garage): ajouter…`, `fix(fiche): …`, `data(voitures): …`.
  Portées : `carte`, `fiche`, `liste`, `garage`, `donnees`, `pwa`, `voitures`.
- Dernière ligne de chaque message de commit, exactement : `Co-Authored-By: Claude <noreply@anthropic.com>`.
- **`git add` avec des fichiers nommés, jamais `git add -A` ni `git add .`** : l'utilisateur dépose des
  fichiers dans le dépôt pendant le travail. Relire `git status --short` avant chaque commit, chaîner
  `git add … && git commit …` avec `&&`, vérifier `git show --stat HEAD` avant de pousser.
- Tout changement visible par les utilisateurs va dans `CHANGELOG.md`, section « Non publié » (Ajouté,
  Modifié, Corrigé, Supprimé = écran « Nouveautés » de l'appli ; Technique = GitHub seulement).
- Avant de pousser : `npm run check`, `npm test`, `npm run build` doivent passer.
- Une version (commit `chore(release)`, tag `vX.Y.Z`, Release GitHub) ne part jamais sans l'accord explicite
  de l'utilisateur. Une étape = une version mineure (étape 2 = 0.3.0, étape 3 = 0.4.0). La 0.5.0 (filtre
  « Où je passe », verdict par entrée) s'est intercalée : l'étape 4 du README sera la 0.8.0 (voir « Où on en est »).
- Le dépôt est public : ne rien pousser que l'utilisateur n'a pas vu passer (récapitulatif à chaque push).

## Conventions de code

- Logique sans interface dans `src/lib/` (testée dans `tests/`), composants dans `src/components/`.
- Aucune clé ni secret. Le téléphone n'appelle jamais Overpass : seuls le flux des places libres et la recherche
  d'une adresse sont en direct. La recherche web des tarifs est un simple lien, ouvert sur appui.
- Couleurs du manifeste et de `index.html` définies une seule fois dans `vite.config.ts` (`BLEU`, `FOND`).
