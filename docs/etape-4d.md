# Étape 4d : hauteurs et tarifs hors de Bordeaux

État au 31/12/2026. Les sources sont mesurées, le plan et les cinq réponses de l'utilisateur sont notés plus bas. Les
livraisons 1 à 3 sont en ligne ; le 1er temps de la 4e (Indigo, parkings gris) est codé. **Prochain : le 2e temps d'Indigo**, les nouveaux parkings. Règles générales du projet : [CLAUDE.md](../CLAUDE.md).

Les étapes 4a (données de France), 4b (carte) et 4c (villes, « Autour de moi », adresses) sont en ligne sur `main`, sans
tag. Dernière version publiée : 0.7.1. La 0.8.0 viendra à la fin de l'étape 4, avec l'accord de l'utilisateur.

## Ce qui est décidé

- Le cœur de Portik est la hauteur. Une hauteur trop optimiste est pire qu'une hauteur inconnue.
- De deux hauteurs, la plus basse l'emporte ; une hauteur ne passe jamais d'un parking à l'autre.
- Bordeaux garde son fichier et ses règles : les nouvelles sources sont exclues de son rectangle (`BBOX_BORDEAUX`).
- Licence et mention de chaque source vérifiées avant de l'intégrer, compatibles avec l'ODbL.
- Source en panne : les dernières données valides restent.
- Noms différents : dans le doute, on ne réunit pas. Jamais d'exception en dur pour un parking.
- Ne rien recopier du site web de Grand Poitiers.
- Prix : source et date dans la fiche, pas de pastille si le prix est ancien ou douteux.
- Payant sans prix connu : une petite pastille « € » discrète, et un bouton « Voir les tarifs » vers le site officiel
  quand on le connaît.
- Montrer la liste des rapprochements, les chiffres et des captures avant de commiter ; pousser avec accord seulement.

## Sources mesurées le 30/12/2026

Toutes sont hors du rectangle de Bordeaux. Les dates sont celles des fichiers : aucune source ne date ses hauteurs.

| Source | Jeu de données | Licence | Date du fichier |
|---|---|---|---|
| Paris | [stationnement-en-ouvrage](https://opendata.paris.fr/explore/dataset/stationnement-en-ouvrage/) | ODbL | 30/12/2026 |
| Saemes | [referentiel-parkings-saemes](https://opendata.saemes.fr/explore/dataset/referentiel-parkings-saemes/) | Licence Ouverte | 26/11/2026 |
| Nantes, lieux | [lieux-stationnement-nantes-metropole](https://data.nantesmetropole.fr/explore/dataset/244400404_lieux-stationnement-nantes-metropole/) | Licence Ouverte | 30/12/2026 |
| Nantes, prix | [tarification-horaire](https://data.nantesmetropole.fr/explore/dataset/244400404_parkings-publics-parcs-relais-nantes-metropole-tarification-horaire/) | Licence Ouverte | 05/01/2026 |
| Toulouse | [parcs-de-stationnement](https://data.toulouse-metropole.fr/explore/dataset/parcs-de-stationnement/) | Licence Ouverte 2.0 | 25/12/2026 |
| Toulouse, parcs relais | [parkings-relais](https://data.toulouse-metropole.fr/explore/dataset/parkings-relais/) | Licence Ouverte 2.0 | 27/12/2026 |
| Lyon | [Parkings Lyon Parc Auto (v2)](https://www.data.gouv.fr/datasets/parkings-lyon-parc-auto-de-la-metropole-de-lyon-v2) | Licence Ouverte 2.0 | 15/12/2026 |
| Orléans | [om-mobilite-parcs-stationnement](https://data.orleans-metropole.fr/explore/dataset/om-mobilite-parcs-stationnement/) | Licence Ouverte 2.0 | 30/12/2026 |
| BNLS (écartée) | [Base nationale des lieux de stationnement](https://www.data.gouv.fr/datasets/5ea1add4a5a7dac3af82310a) | ODbL | 17/09/2025 |

Accès : sauf Lyon et la BNLS, `https://<domaine>/api/explore/v2.1/catalog/datasets/<jeu>/exports/json` (les jeux de Nantes
gardent leur préfixe `244400404_`). Lyon : GeoJSON du service WFS `lyon-parc-auto`, couche
`lpa_mobilite.parking_lpa_2_0_0`, adresse sur la page du jeu. Certaines réponses arrivent compressées (gzip).

### Champs utiles et pièges

- **Hauteur** : `hauteur_max` en centimètres (Paris, Nantes, Orléans), en mètres (Toulouse) ; `hauteur_maximum` en mètres
  (Saemes) ; `vehicleheightlimitinm` en mètres (Lyon). `0` et `N/A` veulent dire inconnue.
- **Paris** : `tarif_1h`, date d'application `date_th`, liste des entrées. Une date vaut 1900 : à écarter. `mis_a_jour`
  vaut juin 2026 pour tous les parkings publics, donc ce n'est pas l'âge de chaque prix.
- **Saemes** : `horaire_vl_1h00_1_hr`, daté par `date_d_application_des_tarifs`. Deux hauteurs trompeuses : Reuilly-Diderot
  3,50 m (Paris : 1,85 m) et Gare Bercy Seine 4,00 m (OSM : 1,90 m).
- **Nantes** : le prix du jeu « lieux » est plus bas que la grille 2026 dans les parkings du centre (3,30 € au lieu de
  3,40 €) : prendre la grille. Un prix à 0 n'y veut pas toujours dire gratuit (Gare Sud 1).
- **Lyon** : prix au quart d'heure, daté par offre (`lastUpdate`). Fois quatre, il est identique au `tarif_1h` du jeu des
  opérateurs de la Métropole pour les 26 parkings comparables. 6 parkings publics ont un tarif progressif, sans prix simple.
- **Toulouse** : prix sans date. Capitole (3,60 €) et Victor Hugo (3,50 €) correspondent au site d'Indigo ; les autres ne
  sont pas contrôlés.
- **Orléans** : aucun prix.

## Hauteurs : ce que ça apporte

Avant : 5 099 parkings de France hors Bordeaux, dont 2 248 avec une hauteur (parking ou entrée). Parkings ouverts au public
seulement :

| Source | Gris qui auraient une hauteur | Nouveaux parkings avec hauteur | Hauteurs actuelles abaissées |
|---|---|---|---|
| Paris | 24 | 35 | 2 |
| Saemes | 10 | 17 | 1 |
| Nantes | 17 | 31 | 0 |
| Toulouse | 11 | 2 | 4 |
| Lyon | 4 | 9 | 0 |
| Orléans | 2 | 14 | 2 |
| **Total sans doublons** | **61** | **96** (50 en ouvrage, 46 en enclos ou en surface) | **9** |

- Environ 7 % de hauteurs en plus. Gain le plus net à Paris : dans un rayon de 6 km, 49 parkings sur 214 ont une hauteur.
- Rien pour Poitiers ni Périgueux dans ces six villes (un parking de Périgueux chez Indigo, voir plus bas).
- 8 rapprochements restent douteux, à trancher à la main ou à laisser de côté.
- Nantes : 16 ouvrages publics sur 25 dépassent 2 m. Garder la règle « hauteur peut-être partielle » (orange au mieux
  au-dessus de 1,80 m).
- Sur les 36 parkings publics de Paris sans aucun parking OSM proche dans Portik, 35 ont une entrée OSM à moins de 120 m. Les
  sources des villes règlent donc une partie des 540 parkings connus seulement par une entrée (étape à part).
- Parkings réservés aux abonnés, non comptés ici : 41 à Paris, 29 chez Saemes (avec des doublons), 5 à Lyon, 2 à Nantes.

Méthode de mesure, à revoir avant de coder : rapprochement sûr si un mot du nom est commun à moins de 200 m, ou si le parking
OSM le plus proche est sans nom, à moins de 60 m et nettement plus près que les autres. Deux sources à moins de 80 m comptent
pour un seul nouveau parking. Ces chiffres sont donc automatiques, pas vérifiés un par un.

Autres villes regardées : Montpellier (ODbL) et Saint-Étienne (ODbL) compléteraient 6 parkings gris chacune ; La Rochelle et
Angers, aucun.

## BNLS : écartée complètement

Décidé avec l'utilisateur le 31/12/2026, pour ces raisons :

- Sa page est marquée « Obsolète » et invite à ne pas utiliser ces données.
- Elle décrit la hauteur comme celle qui permet d'entrer dans « au moins un espace du parking », alors que le schéma officiel
  actuel parle de l'accès et du stationnement. Le sens de ses hauteurs est donc incertain.
- Exemple de Poitiers : 2,00 m pour Toumaï, alors que Grand Poitiers annonce 1,90 m aux niveaux 2 à 5. Le grand parking Toumaï
  est gris dans Portik ; il passerait au vert pour un véhicule de 1,89 m.
- Comparée aux villes à jour : 229 hauteurs égales, 13 trop hautes, 7 plus basses ; 132 prix trop bas sur 159.
- Hors de ces villes, elle compléterait 35 parkings gris et en ajouterait 92 avec hauteur, dont 22 en ouvrage.

## Tarifs

| Source | Parkings avec un prix d'une heure | Date des prix |
|---|---|---|
| Paris | 84 | 56 depuis moins de 12 mois, 63 depuis moins de 18 mois |
| Saemes | 34, en partie les mêmes qu'à Paris | 31 de janvier 2026 |
| Nantes | 34 rapprochés | grille 2026 |
| Lyon | 26 | tous de 2026 |
| Toulouse | 18 | aucune date |
| Orléans | 0 | – |
| OSM (`charge`) | 45 | 35 saisis en 2026, les autres de 2019 à 2023 |

- **OSM** : 539 parkings de France ont un tag `charge`, dont 79 dans Portik et 45 avec un prix à l'heure. Portik ne lit pas
  encore ce tag. La date de l'élément n'est pas celle du prix : il faut l'historique OSM, ou `check_date`.
- **Payants sans prix** : 1 693 parkings payants aujourd'hui, dont environ 1 550 resteraient sans prix.
- **Liens** : 420 payants ont déjà un site. Sur un échantillon de 60, 11 liens répondent 404 ou 410 et un site n'existe plus.

## Autres données ouvertes, mesurées le 31/12/2026

Cherchées sur data.gouv.fr, transport.data.gouv.fr et les portails des villes, dans les fichiers eux-mêmes. Même méthode de
mesure que plus haut, refaite ce jour (six villes prévues : 60 gris complétés et 100 nouveaux, au lieu de 61 et 96). « Gris » :
parking de Portik sans hauteur qui en aurait une. « Nouveau » : parking public avec hauteur, absent de Portik ou pas rapproché
avec certitude. Chiffres automatiques, pas vérifiés un par un. Hauteurs et prix d'une heure : nombre dans le fichier.

### À garder, par gain réel

| Rang | Source | Licence | Date réelle | Parkings | Hauteurs | Prix 1 h | Gris | Nouveaux | Portik gagnerait un prix |
|---|---|---|---|---|---|---|---|---|---|
| 1 | [Indigo, NeTEx](https://www.data.gouv.fr/datasets/indigo-open-data-parkings) | ODbL | republié chaque jour, hauteurs non datées | 619 | 578, dont 491 de 2 m ou moins | 0 | 111 | 214 | 0 |
| 2 | [Montpellier](https://www.data.gouv.fr/datasets/5f3f9612a0ca851af8d8aef0) | ODbL | 03/11/2026 | 39 | 31 | 0 | 5 | 14 | 0 |
| 3 | [Grand Paris Seine Ouest](https://data.seineouest.fr/explore/dataset/parkings/) (Boulogne, Issy, Meudon…) | Licence Ouverte | 31/12/2026 | 51 | 30 | 0 | 7 | 17 | 0 |
| 4 | [Saint-Étienne](https://transport.data.gouv.fr/datasets/lieux-de-stationnement-de-saint-etienne-metropole) | ODbL | 22/10/2026 | 53 | 7 | 19, surtout des parcs relais | 6 | 0 | 0 |
| 5 | [Strasbourg](https://data.strasbourg.eu/explore/dataset/parkings/) | Licence Ouverte | fiches d'octobre à décembre 2026 | 39 | 14, dans le texte | 0 | 5 | 0 | 0 |
| 6 | [Angers](https://data.angers.fr/explore/dataset/angers_stationnement/) | ODbL | 24/02/2026 | 18 | 18 | 18, dont 12 à 0 € alors que le parking est payant | 0 | 3 | 12 |
| 7 | [La Rochelle, tarifs](https://www.data.gouv.fr/datasets/6088a69631d514e2fa9bacce) et [lieux](https://www.data.gouv.fr/datasets/6088a6981f75adef6b9bacd1) | Licence Ouverte | 31/12/2026, prix non datés | 19 | 10 | 10 | 0 | 1 | 8 |
| 8 | [Rennes, Citédia](https://data.rennesmetropole.fr/explore/dataset/export-api-parking-citedia/) | ODbL | flux en direct, prix non datés | 10 | 0 | 10 | 0 | 0 | 6 |

Petits compléments sans enjeu : Mont-Saint-Michel (Licence Ouverte 2.0, 27/03/2026, 12 hauteurs sur 16),
Caen (domaine public, 30/06/2026, 3 sur 3), Bons-en-Chablais (Licence Ouverte 2.0, 15/07/2026, 2 sur 2).

Lyon : le jeu « [Parkings des opérateurs](https://www.data.gouv.fr/datasets/66a17a1773cf77f5339e2653) » (Licence Ouverte 2.0,
décembre 2026) a 193 parkings, mais 135 réservés aux abonnés, et n'ajoute aucune hauteur à celui de Lyon Parc Auto.

### Indigo : ce que valent les hauteurs

Deux fichiers. L'**APDS** (552 parkings) n'a ni hauteur ni prix : sa grille tarifaire (`rateTables`) est vide. Le **NeTEx** a la
hauteur (`MaximumHeight`, en mètres, alors que le profil français montre des centimètres), sans prix.

Hauteurs comparées à OSM, à Bordeaux Métropole et aux villes, sur les noms communs à moins de 200 m (un parking peut compter deux
fois ; ces sources ne sont pas toujours indépendantes d'Indigo) :

| Hauteur d'Indigo | Comparées | Égales | Indigo plus bas | Indigo plus haut (dangereux) |
|---|---|---|---|---|
| 2 m ou moins, contre OSM, Bordeaux et villes | 139 | 113 | 18 | 8, de 5 à 10 cm |
| 2 m ou moins, contre Paris | 57 | 52 | 4 | 1, de 5 cm |
| Plus de 2 m, contre toutes | 22 | 8 | 2 | **12, jusqu'à 1,40 m** |

- **Au-dessus de 2 m : ne pas les prendre.** Van Gogh 2,70 m (Paris : 1,90 m), Du Barry 2,70 m (Toulouse : 1,90 m), Pompidou
  2,40 m (Metz : 1,90 m), Salinières 2,65 m (Bordeaux Métropole : 2 m). C'est parfois la hauteur du premier niveau
  seulement : Hautepierre 2,25 m, « autres niveaux : 2,05 m » selon Strasbourg.
- 37 parkings ont 3,70 m, souvent des enclos : sans doute une valeur par défaut.
- 1,90 m revient très souvent (350 des 428 hauteurs retenues), mais les comparaisons ne montrent pas de valeur par défaut trompeuse.
- **Abonnés** : aucun champ ne le dit. Sans moyen de paiement, un parking est écarté (74) ; cela n'attrape pas tout : 4 des
  46 parkings de Paris avec paiement y sont réservés aux abonnés. À croiser avec Paris.
- **Rapprochements** : refuser si OSM donne un autre exploitant. 79 des 214 nouveaux ont déjà un parking de Portik à moins de
  200 m, sans certitude : risque de doublon, liste à relire.
- **Gain net, en plus des six villes prévues : 98 gris et 189 nouveaux.** Avec Indigo, le total passe de 60 à 158 gris et de 100 à
  289 nouveaux. Parmi les gris : Paris 20, Marseille 10, Toulouse 4, Nice 2, Lille 2, Périgueux 1.
- Bordeaux reste à part. Indigo y donne 1,85 m à P3 et P4 Belcier (Bordeaux Métropole : 1,88 m), écart déjà noté dans
  `data/a-verifier-sur-le-terrain.md`.
- Licence : ODbL avec les « conditions particulières » de transport.data.gouv.fr, à relire avant d'intégrer. Mention : Indigo Group.

### Bordeaux : le jeu des tarifs de février 2026

[parkings-tarifs-2026-fevrier](https://datahub.bordeaux-metropole.fr/explore/dataset/parkings-tarifs-2026-fevrier/), Licence Ouverte :
94 parkings communs avec Portik, 81 grilles identiques, 13 différentes, en général un peu plus
chères chez nous (prix sans doute relevés depuis).

- **Il confirme nos deux doutes** : P3 Belcier Arrêt Minute, 1 h à 8,00 € (chez nous 0,20 €, sans doute 8,20 €) ; P4 Belcier, 2 h à
  14,00 € (chez nous 144,00 €, sans doute 14,40 €).
- **Il ne doit pas corriger** : il est plus ancien et a ses propres erreurs (P4, 30 min à 46 € ; Aéroport P0, 2 h à 168 €).
- Utile comme contrôle : signaler un prix très loin de celui de février. Aujourd'hui, il ne trouve rien que Portik ne signale déjà.

### Prix : à savoir

- **Rennes** : 2,40 € l'heure à Colombier et Hoche, comme sur le site de l'exploitant le 31/12/2026. La date de 2017 affichée par le
  portail est celle de la création du jeu.
- **La Rochelle** : première heure gratuite en journée dans les 9 parkings (le 10e est l'aire de camping-cars). Les prix changent
  entre le jour, la nuit et la soirée : lire la période.
- **Angers** : 0 € la première heure, puis payant : « 1 h gratuite », à vérifier avant de l'afficher.
- **Saemes** publie aussi un [fichier au format national](https://www.data.gouv.fr/datasets/67ae08f94acdf77e659ca077) (Licence
  Ouverte, juin 2026) qui dit quels parkings sont réservés aux abonnés (27 sur 64) : utile dès la 3e livraison.

### Écartées

| Source | Contenu | Raison |
|---|---|---|
| Metz | 20 parkings, 20 hauteurs, 17 prix | Aucune licence indiquée ; prix dépassés (République : 1,70 €, 1,90 € en novembre 2026) |
| Roubaix | 107 parkings, 8 hauteurs, 9 prix | Aucune licence indiquée |
| Grenoble | 68 parkings, 68 hauteurs, 45 prix | Août 2023 ; surtout des parcs relais de surface |
| Rouen | 9 parkings, 9 hauteurs, 9 prix | Septembre 2024 : prix de plus de 18 mois, un seul gris complété |
| Toulon | 122 parkings, 15 hauteurs | Hauteurs de 2022, sauf une de 2024, toutes à 1,90 m |
| Chambéry | 16 parkings, 16 hauteurs, 16 prix | Juillet 2020 |
| Saint-Louis Agglomération | 28 parkings, 5 hauteurs | Février 2024, aucun gris complété |
| Aéroport de Beauvais | 6 parkings, 4 hauteurs, 6 prix | Fichier de 2022 |
| Beauvais (ville), Avignon, Digne | Prix anciens, aucune hauteur dans les deux premiers | 2021, 2019 et 2020 ; fichier de Digne introuvable |
| Nice | 170 parkings, ni hauteur ni prix | 2014 |
| Marseille et Aix | 43 parkings, 34 parcs relais, 80 en direct | Ni hauteur ni prix |
| Lille | 29 parkings en direct, 12 parcs relais | Ni hauteur ni prix |
| Brest, Le Havre, Annecy, Mulhouse, Clermont-Ferrand, Tours, Poitiers | Lieux ou places libres | Ni hauteur ni prix |
| Dijon | Fiche de 2022 | Lien mort |

Marseille, Nice et Lille ne gagnent donc des hauteurs que par Indigo.

**Pour plus tard** : rien d'utile sur data.gouv.fr au nom d'Effia, Q-Park, Interparking, Eiffage ou Metpark (seulement des bornes de
recharge et des véhicules propres).

## Réponses de l'utilisateur (31/12/2026)

1. **BNLS** : écartée complètement.
2. **Parkings réservés aux abonnés** qui manquent dans Portik : pas ajoutés.
3. **Âge d'un prix** : 18 mois au plus pour garder sa pastille, avec la date du prix dans la fiche.
4. **Toulouse** : prix dans la fiche avec « date inconnue », sans pastille.
5. **Ordre** : celui du plan ci-dessous.
6. **Indigo** : 4e livraison, avant les autres villes, avec ses hauteurs de 2 m ou moins seulement (règles plus bas).
7. **Tarifs de Bordeaux de février 2026** : ils servent à repérer les prix douteux, jamais à les corriger.
8. **Petites villes** (Montpellier, Grand Paris Seine Ouest, Saint-Étienne, Strasbourg, Angers, La Rochelle, Rennes) : à la fin.

## Plan validé

Une livraison à la fois : captures avant chaque commit, push sur `main` seulement avec l'accord de l'utilisateur, sans
tag, puis test sur son téléphone (Redmi). Le partage OSM reste sur sa branche `partage-osm`.

1. « Voir les tarifs », « Chercher les tarifs » et la pastille « € ». **Fait.**
2. Noter soi-même un prix. **Fait.**
3. Paris et Saemes, hauteurs. **Fait.**
4. Indigo, en deux temps : les parkings gris (**codé le 31/12/2026**), puis les nouveaux (**prochain**).
5. Nantes, Toulouse, Lyon, Orléans.
6. Prix des villes et d'OSM, avec source et date.
7. Les petites villes : hauteurs et prix.

Ensuite, la 4e : textes, README et ses captures, version 0.8.0.

### 1re livraison : liens, recherche, pastille « € » (faite)

- **Liens** vérifiés chaque lundi. Page introuvable ou site disparu : dès la première vérification, « Chercher les tarifs »
  remplace le bouton. Le lien reste dans les données jusqu'à la deuxième vérification, une semaine plus tard, et le bouton
  revient tout seul si la page remarche. Un site qui bloque les robots ou répond mal garde son bouton. Le bouton dit « Voir les tarifs », ou « Site du parking » si le lien
  mène à l'accueil et pas aux tarifs.
- **Sans prix ni lien**, parking payant ou dont on ne sait pas s'il l'est : « Chercher les tarifs » ouvre une recherche web déjà
  remplie (« tarif parking Hôtel de Ville Poitiers »). Seulement sur appui, avec le nom et la ville, jamais la position. Pas de
  bouton sans vrai nom. Une ligne dans « À propos ». Moteur : DuckDuckGo, région France.
- **Pastille « € »** : payant, prix inconnu. Impossible à confondre avec un prix ou avec « gratuit ». Si on ne sait pas que
  c'est payant, pas de pastille. Liste et fiche ; sur la carte de près seulement, en dernière priorité, sans jamais cacher une
  hauteur ni un prix.
- **En ligne le 31/12/2026** : 5 083 parkings sur 5 230 ont leur commune ; 191 « Voir les tarifs », 287 « Site du parking »,
  91 liens introuvables (dont la page des tarifs de Poitiers). La deuxième vérification, le lundi au moins 6 jours plus tard,
  retire des données ceux qui le sont encore. Rapport dans le résumé du workflow de déploiement.

### 2e livraison : noter un prix (faite)

- Le prix d'une heure, ou « gratuit » ; on peut le modifier, l'effacer, et le retrouver dans « Mes corrections ».
- Gardé sur le téléphone et dans la sauvegarde, avant les sources, « noté par toi le… », compté pour « le moins cher » ; après
  18 mois, plus de pastille et la fiche propose de le vérifier. Le prix de la source, s'il y en a un, revient alors.
- Aussi, sans obligation : d'autres durées (30 min, 2 h, 3 h, 4 h, 10 h, 24 h, nuit), derrière « + Ajouter d'autres durées »,
  et une note libre. En tableau dans la fiche. Sans prix d'1 h noté, la carte garde celui de la source ; si
  elle n'en a pas, pas de prix, jamais calculé. Prix bizarre :
  un avertissement, sans empêcher d'enregistrer.
- « Chercher » (ou « Voir les tarifs », « Site du parking ») et « Noter » (ou « Modifier ») : deux boutons côte à côte.
- « Chercher les tarifs » reste dans la fiche quand un prix est noté, pour revoir le prix de 2 h ou vérifier s'il a changé.
- Le bleu plein du moins cher demande au moins deux parkings visibles au tarif connu, gratuits compris.
- « Mes corrections » : « Effacer la hauteur » et « Effacer le prix », chacun à part.

### Hauteurs des villes et d'Indigo (3e à 5e livraisons)

- Partout hors de Bordeaux, une seule hauteur de plus de 2 m dans un parking couvert reste orange au mieux au-dessus de
  1,80 m, quelle que soit la source. La correction de l'utilisateur reste prioritaire.

### 3e livraison : Paris et Saemes (en ligne le 31/12/2026)

- **Résultat** : 5 139 parkings hors de Bordeaux (5 101 avant), dont 2 311 avec une hauteur (2 249 avant). À moins de 6 km
  du centre de Paris : 107 parkings avec hauteur sur 250, contre 49 sur 213.
- **44 parkings d'OSM rapprochés** sûrement, **38 ajoutés**, **13 fiches douteuses**, ni complétées ni ajoutées.
- **Deux hauteurs baissent** : Hôtel de Ville, de 1,85 à 1,80 m ; Alban Satragne - Magenta, de 1,90 à 1,85 m.
- **Saemes seul suffit** : son type « résidentiel » désigne ses parkings réservés aux abonnés, comme son fichier au format
  national. Porte d'Orléans y est placé dans le 9e arrondissement : fiche écartée, celle de la Ville est bonne.
- **Vérifiés par l'adresse** : Joffre, à 196 m du centre du parking OSM (4 des 5 entrées de la Ville à moins de 35 m d'une
  entrée OSM), et Wagram Courcelles, sans nom dans OSM (103 ter et 107 rue Jouffroy d'Abbans, entrée OSM à 17 m, 1,90 m aussi).
- **Parkings réservés aux abonnés déjà dans Portik** d'après OSM : Saint-Placide, Suffren, Gouraud, Récollets, Hector Malot,
  Charléty Thomire, Frémicourt et Mairie du 19e. Étiquette « abonnés » et cadenas, « selon la Ville de Paris ». Leur hauteur
  n'est pas reprise.
- **Dates** : aucune des deux sources ne date ses hauteurs, la fiche ne donne donc pas de date pour elles.
- **Prix** : pas lus, ils viendront avec la 6e livraison.
- **Les 13 douteux**, laissés de côté (décidé avec l'utilisateur) :

| Fiche | Hauteur | Parking voisin dans Portik | Distance | Remarque |
|---|---|---|---|---|
| Bercy Relais Mercure | 1,90 m | Parking Public Bercy (Novotel - Ibis) | 1 m | Même adresse, 69 rue de Bercy |
| Bercy Seine Véhicules Légers | 1,90 m | Paris Bercy Seine | 18 m | Lui, ou la fiche suivante |
| Gare Bercy Seine | 4,00 m | Paris Bercy Seine | 0 m | Hauteur suspecte |
| Bords de Seine Freyssinet | 1,90 m | Parc Vincent Auriol - Bibliothèque | 8 m | Peut-être le même |
| Odéon | 1,90 m | Parking École de Médecine | 58 m | Sans doute deux parkings |
| Lyon Diderot | 1,90 m | Parc Paris-Lyon | 97 m | Sans doute deux parkings |
| Rond Point des Champs Élysées | 1,90 m | Zenpark Champs-Elysées - Roosevelt | 97 m | Sans doute deux parkings |
| Bibliothèque F. Mitterrand | 1,90 m | Zenpark Bibliothèque François Mitterrand | 39 m | 1 012 et 12 places : deux parkings |
| Maine Basch Alésia | 1,90 m | Parking (sans nom) | 44 m | Rien ne le confirme |
| Alma George V | 1,90 m | Alma Georges V | 156 m | Déjà à 1,90 m |
| Marceau Étoile | 1,90 m | Q-Park Marceau - Champs-Elysées | 21 m | Déjà à 1,90 m |
| Gare de Houilles | 1,90 m | Parc de stationnement régional | 6 m | Déjà à 1,90 m |
| Porte d'Orléans (Saemes) | 1,85 m | aucun | | Mal placée, à 6,6 km de la fiche de la Ville |

  Un nom corrigé dans OpenStreetMap suffit pour qu'une fiche soit reconnue à la génération suivante.

### 4e livraison : Indigo (décidé le 31/12/2026, 1er temps codé)

- **En deux temps** : d'abord compléter les 111 parkings gris ; ensuite ajouter les nouveaux, une fois triés les 79 doublons
  possibles. Dans le doute, on n'ajoute pas.
- **La plus basse l'emporte** : si une autre source donne une hauteur plus basse, c'est elle qui compte. La correction de
  l'utilisateur reste prioritaire.
- **Plus de 2 m** : jamais utilisée ni affichée. Le parking reste gris s'il n'a rien d'autre.
- **Fiche** : « selon Indigo, hauteur non datée ». Pour un nouveau parking, elle précise que l'accès est à vérifier, car il est
  peut-être réservé aux abonnés.
- **Bordeaux** (précisé par l'utilisateur) : une hauteur d'Indigo de 2 m ou moins est prise seulement si elle est plus basse
  que la nôtre. Aujourd'hui, seulement les trois Belcier : l'utilisateur a lu 1,85 m sur leur panneau, comme Indigo. Les autres
  écarts ne changent rien, et aucun parking n'est ajouté ni complété. Hauteurs d'Indigo différentes des nôtres (Bordeaux Métropole), au 31/12/2026 :

| Parking | Chez nous | Indigo |
|---|---|---|
| P3 Belcier, P3 Belcier Arrêt Minute, P4 Belcier | 1,88 m | **1,85 m, plus bas** |
| CHU Groupe Hospitalier Pellegrin | 4,00 m | 3,70 m, sans doute une valeur par défaut |
| Tourny | 1,85 m | 1,90 m |
| Les Bassins | 1,85 m | 1,90 m |
| Ars - Belcier | 1,90 m | 2,00 m |
| Bourse - Jaurès | 2,00 m, 2,60 m dans une partie | 2,65 m |
| Salinières | 2,00 m | 2,65 m |
| Aéroport P1 Proxi | 2,30 m | 3,70 m, sans doute une valeur par défaut |

**1er temps, résultat du 31/12/2026** (hors de Bordeaux, liste complète dans le rapport de génération) :

- **118 parkings gris complétés**, dont 23 avaient déjà une hauteur à une entrée. Avec une hauteur : 2 406 parkings sur 5 139
  (2 311 avant).
- **8 hauteurs baissent**, de 5 à 20 cm : Cœur de Ville à Vernon, Saint Jacques à Metz, Vieux Lille, Grande Plage à Biarritz, Hôtel de
  Ville à Albertville, Turbigo Saint-Denis et Pierre Charron à Paris, Marie Curie à Nogent-sur-Marne.
- **Contrôle** : sur 89 parkings communs dont nous avions déjà la hauteur, 78 sont égales, 8 plus basses
  chez Indigo et 3 plus hautes, de 5 à 10 cm (Henri Dunant 1,90 m contre 1,80 ; Marché Notre-Dame 2,00 contre 1,90 ; Magenta 1,90
  contre 1,85). Sur les parkings gris, quelques hauteurs peuvent donc être un peu trop hautes, sans qu'on sache lesquelles.
- **60 douteux**, listés plus bas : rien ne change. **22 parkings gris reconnus** gardent leur gris : plus de 2 m, aucun moyen de paiement, ou hauteur
  inconnue. **161 absents de Portik**, à trier au 2e temps.
- **Règle plus stricte que pour Paris** : autre exploitant dans OSM, refusé ; même nom à plus de 100 m, il faut l'exploitant ou la
  capacité ; nom contenu dans l'autre à plus de 60 m, il faut la capacité.
- **Autre preuve exigée** (décidé avec l'utilisateur : un gris vaut mieux qu'un faux vert) : pour un parking OSM sans nom, et pour un
  nom trop courant à plus de 50 m, il faut aussi la même capacité, le même exploitant ou la même rue. « Trop courant » : porté dans au
  moins 3 endroits à plus de 5 km les uns des autres, compté dans les données. 7 parkings sont passés dans les douteux : Casino à
  Hyères, et six sans nom à Biarritz, Melun, Poissy, Saint-Germain-en-Laye, Montreuil et L'Haÿ-les-Roses. Indigo ne donne pas
  d'adresse dans son fichier : la rue ne servira qu'avec d'autres sources.
- **À décider** : cette règle ne vaut que pour Indigo. Étendue à Paris et Saemes, elle retirerait la hauteur de Hoche et de Wagram
  Courcelles (vérifié par l'adresse, à la main) et l'étiquette « abonnés » de Suffren.
- **Licence** : ODbL et [conditions particulières](https://doc.transport.data.gouv.fr/presentation-et-mode-demploi-du-pan/conditions-dutilisation-des-donnees/licence-odbl)
  de transport.data.gouv.fr. Source et licence citées dans « À propos » et le README. Une base dérivée « de même nature » et de même
  emprise doit être republiée sur transport.data.gouv.fr. Notre lecture : Portik ne corrige pas la base d'Indigo, il en reprend des
  hauteurs dans une autre base, qui reste publique et sous ODbL ; rien à republier là-bas. À revoir au 2e temps, qui reprendra des
  parkings entiers.

#### Les 60 douteux d'Indigo, au 31/12/2026

Ni complétés, ni ajoutés. Une donnée ajoutée dans OpenStreetMap (nom, exploitant ou capacité) peut suffire pour que le parking soit reconnu à
la génération suivante.

| Ville | Fiche d'Indigo | Hauteur | Parking voisin dans Portik | Sa hauteur | Distance | Raison |
|---|---|---|---|---|---|---|
| Arcachon | Centre-Ville Gare | 1,85 m | [Parking](https://www.openstreetmap.org/way/825974088) | inconnue | 51 m | un autre parking tout près, d’un autre nom |
| Argenteuil | Val D’Argent Sud | 1,90 m | [Montesquieu](https://www.openstreetmap.org/way/70349041) | inconnue | 19 m | un autre parking tout près, d’un autre nom |
| Arpajon | Centre-Ville | 1,80 m | [Parking du Jeu de Paume](https://www.openstreetmap.org/way/274498412) | inconnue | 39 m | un autre parking tout près, d’un autre nom |
| Arpajon | Dauvilliers | 2,00 m | [Parc de Stationnement Dauvilliers](https://www.openstreetmap.org/node/4868485061) | 2,00 m | 4 m | capacités trop différentes (106 et 50 places) |
| Arpajon | Victor Hugo | 1,80 m | [Marché  – Victor Hugo](https://www.openstreetmap.org/node/583360984) | 1,80 m | 15 m | exploitant différent (Urbis Park) |
| Asnières-sur-Seine | Hôtel de ville | 1,90 m | [Mairie](https://www.openstreetmap.org/way/643076019) | inconnue | 29 m | un autre parking tout près, d’un autre nom |
| Bagnolet | Centre Commercial Bel Est | 1,90 m | [Parking](https://www.openstreetmap.org/node/288328431) | inconnue | 56 m | un autre parking tout près, d’un autre nom |
| Biarritz | Kléber | 1,85 m | [Parking](https://www.openstreetmap.org/way/670005120) | inconnue | 24 m | sans nom dans OSM, sans autre preuve |
| Boulogne-Billancourt | Bellefeuille | 1,80 m | [Belle Feuille](https://www.openstreetmap.org/node/805008611) | inconnue | 20 m | un autre parking tout près, d’un autre nom |
| Bron | Galeries Lafayette Bron | 1,90 m | [Parking silo des Galeries Lafayettes](https://www.openstreetmap.org/relation/18039961) | inconnue | 179 m | noms qui se ressemblent (« galeries ») |
| Courbevoie | Courbevoie Jacques Cartier | 1,90 m | [Jacques Cartier](https://www.openstreetmap.org/node/431622741) | 1,95 m | 141 m | nom proche, mais trop loin pour en être sûr |
| Courbevoie | Jacques Cartier | 1,95 m | [Jacques Cartier](https://www.openstreetmap.org/node/431622741) | 1,95 m | 141 m | même nom, mais trop loin pour en être sûr |
| Dunkerque | Centre Commercial Pôle Marine | 2,00 m | [Parking Centre-Gare](https://www.openstreetmap.org/way/669391573) | inconnue | 199 m | noms qui se ressemblent (« centre ») |
| Grenoble | Parcs-relais | 1,90 m | [P+R Vallier-Catane](https://www.openstreetmap.org/way/42107075) | inconnue | 0 m | un autre parking tout près, d’un autre nom |
| Hyères | Casino | 1,90 m | [Parking du Casino](https://www.openstreetmap.org/node/487091166) | inconnue | 92 m | nom trop courant, sans autre preuve |
| Hyères | Gambetta | 1,90 m | [parking Olbia](https://www.openstreetmap.org/node/1371312236) | inconnue | 36 m | un autre parking tout près, d’un autre nom |
| Issy-les-Moulineaux | Hôtel de Ville | 1,90 m | [Parking](https://www.openstreetmap.org/node/10115842481) | inconnue | 41 m | un autre parking tout près, d’un autre nom |
| L'Haÿ-les-Roses | Halle du Marché | 1,90 m | [Parking](https://www.openstreetmap.org/way/1073929508) | inconnue | 0 m | sans nom dans OSM, sans autre preuve |
| Lille | Euralille Gare C (Les Géants) | 1,90 m | [Parking Lille Les Géants - Gare C](https://www.openstreetmap.org/relation/18735405) | 1,90 m | 30 m | noms qui se ressemblent (« gare geants ») |
| Lille | Rues Piétonnes - Le 31 | 1,90 m | [Parking Bethune-Lafayette](https://www.openstreetmap.org/node/2419557170) | inconnue | 21 m | un autre parking tout près, d’un autre nom |
| Lyon | Lyon Vaise | 1,90 m | [UrbisPark](https://www.openstreetmap.org/node/1364640823) | inconnue | 20 m | exploitant différent (http://www.urbispark.fr/html/lyon_park1.php) |
| Malakoff | Hôtel de Ville | 1,90 m | [Parking du Centre-Ville](https://www.openstreetmap.org/node/5195102660) | inconnue | 22 m | noms qui se ressemblent (« ville ») |
| Mantes-la-Jolie | Normandie | 1,90 m | [Place Henri Dunant](https://www.openstreetmap.org/way/44378446) | inconnue | 29 m | un autre parking tout près, d’un autre nom |
| Marseille | Bourse - Musée d’Histoire | 1,90 m | [Parking](https://www.openstreetmap.org/node/428474921) | inconnue | 54 m | un autre parking tout près, d’un autre nom |
| Meaux | Cité administrative | 1,90 m | [Q-Park Meaux - Cité Administrative](https://www.openstreetmap.org/node/3356960944) | inconnue | 11 m | exploitant différent (Q-Park) |
| Melun | Victor Hugo | 1,90 m | [Parking](https://www.openstreetmap.org/node/1518648993) | inconnue | 28 m | sans nom dans OSM, sans autre preuve |
| Montreuil | Mairie | 1,90 m | [Parking](https://www.openstreetmap.org/node/1966299434) | inconnue | 16 m | sans nom dans OSM, sans autre preuve |
| Nancy | Gare Thiers | 1,90 m | [Gare Thiers](https://www.openstreetmap.org/node/3898242662) | 1,90 m | 51 m | exploitant différent (Métropole du Grand Nancy) |
| Nancy | Saint-Léon | 2,00 m | [Parking Saint-Léon](https://www.openstreetmap.org/node/8362524282) | 2,00 m | 34 m | exploitant différent (Métropole du Grand Nancy) |
| Nevers | Saint-Pierre | 1,85 m | [Saint-Pierre](https://www.openstreetmap.org/node/1664249665) | inconnue | 191 m | même nom, mais trop loin pour en être sûr |
| Nice | Barla | 1,90 m | [Parking Arson](https://www.openstreetmap.org/node/1667973912) | inconnue | 30 m | un autre parking tout près, d’un autre nom |
| Nice | Lenval | 1,90 m | [CALIFORNIE](https://www.openstreetmap.org/node/9366225360) | 1,75 m | 40 m | un autre parking tout près, d’un autre nom |
| Nice | Palais Méditerranée | 1,90 m | [Palais de la Mediterranee](https://www.openstreetmap.org/node/3393824478) | inconnue | 9 m | exploitant différent (Semiacs) |
| Nogent-sur-Marne | Baltard | 1,90 m | [Parking Baltard](https://www.openstreetmap.org/way/1569467066) | inconnue | 102 m | capacités trop différentes (600 et 291 places) |
| Paris | Alma George V | 1,90 m | [Alma Georges V](https://www.openstreetmap.org/node/831929556) | 1,90 m | 169 m | noms qui se ressemblent (« alma ») |
| Paris | Bibliothèque François Mitterrand | 1,90 m | [Parking Zenpark Paris - Bibliothèque François Mitterrand](https://www.openstreetmap.org/node/3891996989) | inconnue | 22 m | exploitant différent (Zenpark) |
| Paris | Bords de Seine - Freyssinet | 1,90 m | [Parc Vincent Auriol - Bibliothèque](https://www.openstreetmap.org/node/319178470) | inconnue | 29 m | un autre parking tout près, d’un autre nom |
| Paris | Gaîté-Montparnasse | 1,90 m | [Parking Maine Montparnasse](https://www.openstreetmap.org/node/14020831079) | inconnue | 117 m | noms qui se ressemblent (« montparnasse ») |
| Paris | Gare de Lyon | 1,90 m | [Parc Paris-Lyon](https://www.openstreetmap.org/node/252115504) | inconnue | 50 m | noms qui se ressemblent (« lyon ») |
| Paris | Haussmann Galeries Lafayette | 1,90 m | [Indigo Haussmann C&A](https://www.openstreetmap.org/node/2662859354) | inconnue | 126 m | nom proche, mais trop loin pour en être sûr |
| Paris | Haussmann Printemps | 1,90 m | [Indigo Haussmann C&A](https://www.openstreetmap.org/node/2662859354) | inconnue | 183 m | nom proche, mais trop loin pour en être sûr |
| Paris | Louvre | 1,90 m | [Parking](https://www.openstreetmap.org/way/132822707) | inconnue | 53 m | un autre parking tout près, d’un autre nom |
| Paris | Odéon | 1,90 m | [Parking École de Médecine](https://www.openstreetmap.org/node/3473297596) | inconnue | 44 m | un autre parking tout près, d’un autre nom |
| Paris | Opéra | 1,90 m | [Indigo Haussmann C&A](https://www.openstreetmap.org/node/2662859354) | inconnue | 38 m | un autre parking tout près, d’un autre nom |
| Paris | Opéra Bastille | 1,90 m | [Q-Park Opéra Bastille](https://www.openstreetmap.org/node/616877672) | inconnue | 35 m | exploitant différent (Q-Park) |
| Paris | Paris-Lyon | 1,80 m | [Parc Paris-Lyon](https://www.openstreetmap.org/node/252115504) | inconnue | 119 m | exploitant différent (Urbispark) |
| Paris | Rond Point des Champs Elysées | 1,90 m | [Parking Zenpark Champs-Elysées - Roosevelt](https://www.openstreetmap.org/node/3016494336) | inconnue | 88 m | noms qui se ressemblent (« champs elysees ») |
| Poissy | Hôtel de Ville (République) | 1,90 m | [Parking](https://www.openstreetmap.org/node/474743453) | inconnue | 9 m | sans nom dans OSM, sans autre preuve |
| Rezé | Confluent | 1,90 m | [Parking](https://www.openstreetmap.org/way/397702024) | inconnue | 50 m | un autre parking tout près, d’un autre nom |
| Saint-Germain-en-Laye | Lisière Pereire Parc Relais | 1,90 m | [Parking](https://www.openstreetmap.org/node/10211875860) | inconnue | 24 m | sans nom dans OSM, sans autre preuve |
| Saint-Germain-en-Laye | Pologne | 1,90 m | [Parking Vinci](https://www.openstreetmap.org/node/1699458698) | inconnue | 16 m | plusieurs parkings tout près |
| Saint-Maur-des-Fossés | La Varenne Chennevières | 1,80 m | [La Varenne](https://www.openstreetmap.org/way/175931609) | inconnue | 12 m | capacités trop différentes (775 et 346 places) |
| Tignes | Lavachet Digue | 1,90 m | [Parking du Lavachet](https://www.openstreetmap.org/node/468737186) | 2,65 m | 75 m | capacités trop différentes (40 et 100 places) |
| Tignes | Tichot | 1,90 m | [Parking Tufs](https://www.openstreetmap.org/way/1358558600) | inconnue | 3 m | un autre parking tout près, d’un autre nom |
| Toulouse | Gare - Marengo | 1,80 m | [Médiathèque Marengo](https://www.openstreetmap.org/node/1912020220) | 1,90 m | 57 m | noms qui se ressemblent (« marengo ») |
| Tourcoing | Centre | 1,90 m | [Parking Hôtel de Ville](https://www.openstreetmap.org/way/77586827) | 1,90 m | 6 m | un autre parking tout près, d’un autre nom |
| Valenciennes | Dentellières | 1,90 m | [Dentellières](https://www.openstreetmap.org/node/5725385333) | inconnue | 79 m | exploitant différent (SAEM) |
| Vanves | Marché | 1,90 m | [Parking Saint-Rémy](https://www.openstreetmap.org/node/178772890) | inconnue | 9 m | un autre parking tout près, d’un autre nom |
| Versailles | Reine-Richaud | 1,90 m | [Parking Rive Droite](https://www.openstreetmap.org/way/134900663) | inconnue | 9 m | un autre parking tout près, d’un autre nom |
| Vincennes | Marigny Château | 1,90 m | [Marigny Château](https://www.openstreetmap.org/node/2144775932) | 1,90 m | 13 m | exploitant différent (EFFIA) |

## Données en local

`npm run data:france` (dossier `public/data/france/`, ignoré par git).
