# Étape 4d : hauteurs et tarifs hors de Bordeaux

État au 31/12/2026. Les sources sont mesurées, le plan et les cinq réponses de l'utilisateur sont notés plus bas. Les
livraisons 1 et 2 sont sur `main`. **Prochaine : la 3e, hauteurs de Paris et de Saemes**, pas commencée. Règles générales du projet : [CLAUDE.md](../CLAUDE.md).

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
- Rien pour Poitiers ni Périgueux.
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

## Réponses de l'utilisateur (31/12/2026)

1. **BNLS** : écartée complètement.
2. **Parkings réservés aux abonnés** qui manquent dans Portik : pas ajoutés.
3. **Âge d'un prix** : 18 mois au plus pour garder sa pastille, avec la date du prix dans la fiche.
4. **Toulouse** : prix dans la fiche avec « date inconnue », sans pastille.
5. **Ordre** : celui du plan ci-dessous.

## Plan validé

Une livraison à la fois : captures avant chaque commit, push sur `main` seulement avec l'accord de l'utilisateur, sans
tag, puis test sur son téléphone (Redmi). Le partage OSM reste sur sa branche `partage-osm`.

1. « Voir les tarifs », « Chercher les tarifs » et la pastille « € ». **Fait.**
2. Noter soi-même un prix. **Fait.**
3. Paris et Saemes. **Prochaine.**
4. Les autres villes : Nantes, Toulouse, Lyon, Orléans.
5. Prix des villes et d'OSM, avec source et date.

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

### Hauteurs des villes (3e et 4e livraisons)

- Partout hors de Bordeaux, une seule hauteur de plus de 2 m dans un parking couvert reste orange au mieux au-dessus de
  1,80 m, quelle que soit la source. La correction de l'utilisateur reste prioritaire.

## Données en local

`npm run data:france` (dossier `public/data/france/`, ignoré par git).
