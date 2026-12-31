# Journal des modifications

Toutes les évolutions notables de Portik sont consignées ici.

Le format s'inspire de [Keep a Changelog](https://keepachangelog.com/fr/1.1.0/) et le projet suit le
[versionnage sémantique](https://semver.org/lang/fr/).

Ce fichier alimente l'écran « Nouveautés » de l'appli et les notes des Releases GitHub. Les sections
« Ajouté », « Modifié », « Corrigé » et « Supprimé » s'adressent aux utilisateurs ; la section « Technique »
n'apparaît que sur GitHub.

## [Non publié]

### Ajouté

- Carte : les parkings de toute la France métropolitaine, d'après OpenStreetMap. De loin, des bulles donnent leur
  nombre ; en zoomant, les hauteurs apparaissent. Les parkings des endroits déjà vus restent disponibles sans
  connexion. La Liste montre ceux qui entourent le centre de la carte.
- Chercher une ville : dans le menu du haut (« Où ») ou dans la Liste. La carte s'y place, et la Liste montre les
  parkings autour avec leur distance, à 5 km ou plus loin s'il y en a peu. Accents et tirets facultatifs, « St » pour
  « Saint ». Ramener la carte sur la dernière ville choisie, ou sur une ville enregistrée, y revient. La liste des villes se télécharge à la première recherche, puis marche sans connexion.
- Chercher une adresse : tape-la au même endroit, puis touche « Chercher cette adresse », ou Entrée (🔍) sur le clavier.
  La Liste montre les parkings à 1 km autour, plus loin s'il y en a moins de 5, et un repère marque l'adresse sur la
  carte. Les adresses de la ville choisie passent en premier. Entrée choisit aussi, sans rien envoyer, la ville ou le
  parking dont tu as tapé le nom exact. L'adresse n'est envoyée au service public d'adresses qu'à ce moment-là, et n'est jamais
  enregistrée (Paramètres › À propos, « Vie privée »).
- « Autour de moi », dans le même menu ou par le bouton rond de la carte, et le tri « les plus proches ».
- Villes enregistrées : touche l'étoile à côté d'une ville (menu du haut ou Liste) pour la retrouver dans ce menu. Toutes
  sont dans Paramètres › Mes villes, et dans la sauvegarde. Leurs parkings sont gardés sur le téléphone, pour servir sans
  connexion (le fond de carte se limite aux endroits déjà vus). Le menu reste court : trois véhicules et trois villes au plus.
- Arrêts minute et durées de moins d'une heure bien visibles : « ⏱️ 30 min max » dans la Liste, encadré dans la fiche.
- Portik se rouvre sur la dernière zone vue (Bordeaux la première fois).
- Noms de la carte en français quand ils existent (Belgique, Pays-Bas, « 9e Arrondissement »…), sinon le nom local.
- Parkings dont la hauteur n'est connue qu'à l'entrée : « 1,90 m à l'entrée, intérieur inconnu », en orange au mieux, au
  lieu de « hauteur inconnue ».
- Sorties trop basses : « Tu ne pourrais pas ressortir », en rouge, si toutes les sorties sont connues et trop basses pour
  ta voiture ; en orange avec un avertissement s'il y a peut-être une autre sortie.
- Hors de Bordeaux, un parking couvert dont la seule hauteur connue dépasse 2 m peut être plus bas ailleurs à
  l'intérieur. Au-dessus de 1,80 m, ton véhicule y est en orange au mieux : « Ça passe peut-être », avec la hauteur
  connue, sans la marge. Ta correction reste prioritaire.
- Tarifs : dans la fiche, « Voir les tarifs » ouvre la page des tarifs du parking, ou « Site du parking » si l'on n'y a pas
  trouvé de prix. Sans prix ni site, « Chercher les tarifs » ouvre une recherche web déjà remplie avec le nom du parking et
  sa ville, seulement quand tu appuies, jamais avec ta position.
- Petit « € » dans un rond gris : parking payant dont le prix n'est pas connu (Liste, fiche, et carte de près).
- « Noter un prix », dans la fiche : le prix d'une heure que tu as vu, ou « gratuit », et si tu veux d'autres durées (de
  30 min à 24 h, et la nuit) et une petite note. Un prix bizarre est signalé, sans t'empêcher de l'enregistrer. La fiche
  les montre en tableau ; sur la carte et dans la Liste, c'est le prix d'une heure (celui de la source si tu ne l'as pas
  noté). Il passe avant ceux des sources et compte pour le moins cher. Tu peux le modifier ou l'effacer, et le retrouver dans
  Paramètres › Mes corrections et dans la sauvegarde. Il reste sur ton téléphone. Après 18 mois, il n'est plus affiché
  sur la carte ni dans la Liste, et la fiche te propose de le vérifier. « Chercher les tarifs » reste dans la fiche.
- Paris et banlieue : les hauteurs publiées par la Ville de Paris et par Saemes s'ajoutent à celles d'OpenStreetMap. Au
  centre de Paris, deux fois plus de parkings ont leur hauteur, et 38 parkings publics qui manquaient apparaissent. Si
  les sources ne sont pas d'accord, la plus basse compte, et la fiche les donne toutes. Les parkings réservés aux abonnés selon la
  Ville de Paris ont l'étiquette « abonnés » et le cadenas.
- Indigo : ses hauteurs s'ajoutent à 118 parkings qui n'en avaient pas, dans toute la France (Marseille, Paris, Toulouse,
  Biarritz…). Seulement celles de 2 m ou moins, et seulement si c'est sûrement le même parking. Indigo ne dit pas de quand
  elles datent : la fiche l'écrit, « Selon Indigo, hauteur non datée ». Si une autre source donne une hauteur plus basse,
  c'est elle qui compte. À Bordeaux, seuls les trois parkings Belcier changent : 1,85 m au lieu de 1,88 m.
- Dans la fiche, deux boutons côte à côte : « Chercher » (ou « Voir les tarifs », « Site du parking ») et « Noter ».

### Modifié

- Fiche : les remarques de Bordeaux Métropole ont leur titre, et celles écrites tout en majuscules passent en écriture
  normale (« Fermé pour travaux depuis décembre 2023 »).
- Tri « ça passe d'abord » : les parkings réservés ou fermés, les arrêts minute et les durées de moins d'une heure passent
  en bas de leur groupe.
- Un arrêt minute ou une durée de moins d'une heure n'est plus jamais « le moins cher ».
- Carte : le moins cher n'est en bleu plein que si au moins deux parkings visibles ont un prix connu (gratuit compris).
- Mes corrections : « Effacer la hauteur » remplace « Annuler la correction ». Un parking masqué le reste : « Réafficher »
  le fait revenir.
- Durées maximales écrites en français (« max 2 h » au lieu de « max 2 hours »).

### Corrigé

- Le point d'une entrée ne cache plus un bout de son étiquette ni de celle d'une entrée voisine (on lisait
  « 1 90 m » au lieu de « 1,90 m »).
- Fiche : clavier ouvert, le champ que tu remplis reste visible au-dessus de lui.
- Fiche : une hauteur en cours de saisie ne reste plus ouverte quand tu touches un autre parking sur la carte.

### Technique

- Données ouvertes d'Indigo (NeTEx, ODbL) lues à la génération, pour la France et pour Bordeaux, sans dépendance de plus.
  Source en panne : ses dernières hauteurs valides restent.
- Données ouvertes de la Ville de Paris (ODbL) et de Saemes (Licence Ouverte) rapprochées d'OpenStreetMap à la génération de
  la France : au moindre doute, rien n'est complété ni ajouté, et le cas est dans le rapport. Parkings réservés aux abonnés
  jamais ajoutés. Source en panne : ses dernières fiches valides servent (`villes.json`, branche `donnees-france`).
- Liens des parkings visités chaque lundi (`npm run data:liens`) : plus de bouton dès qu'un lien est mort (404, 410, site
  disparu), retiré des données s'il l'est deux semaines de suite ; un site qui refuse les robots garde le sien. Commune de chaque parking par géocodage
  inverse (Géoplateforme, IGN). Seuls les liens http et https venant des sources sont ouverts.
- Partage sur OpenStreetMap, étape 0 : connexion à un compte du serveur de test d'OSM (OAuth 2.0 avec PKCE,
  droit `write_api` seul, sans serveur ni secret), retour dans Portik, déconnexion qui révoque le jeton.
  Visible seulement en mode test (paramètre caché `?osm-test`, bandeau « MODE TEST ») ; jeton rangé dans une
  base à part, jamais dans la sauvegarde. Aucun envoi de données, et le vrai serveur n'est pas branché.
- Données de la France entière d'après OpenStreetMap (étape 4a), en carreaux de 1°. Rafraîchies le
  lundi ou à la main, dans la branche `donnees-france` (un seul commit) ; les dernières valides sont gardées si la
  source est en panne. Le fichier de Bordeaux et ses règles ne changent pas.
- Carte par carreaux (étape 4b) : chargés selon l'endroit regardé, gardés hors ligne (120 fichiers au plus) et
  retéléchargés seulement s'ils ont changé. Fiches OSM réunies qui se contredisent sur la gratuité : inconnue.
  Le déploiement échoue si la branche `donnees-france` existe mais ne peut pas être lue.
- Pastilles de hauteur qui se gênent, à verdict égal : celle qui a le moins de voisines est placée d'abord. L'ordre ne
  dépend plus des parkings chargés ailleurs.
- Adresses : service de géocodage de la Géoplateforme (IGN, Base Adresse Nationale, Licence Ouverte 2.0), sans clé, une
  requête par appui, sans cache. La dernière zone vue n'est retenue qu'à 1 km près autour d'une adresse cherchée ou de la
  position.
- Entrées à sens unique publiées (`sensUnique`) quand une sortie du parking a une hauteur : pour savoir si l'on peut
  ressortir ailleurs. Sans cette information, le doute l'emporte (orange, pas rouge).
- Liste des 34 746 communes de métropole (étape 4c), INSEE et IGN, Licence Ouverte 2.0 : `npm run data:communes`, une
  fois par an.

## [0.7.1] - 2026-12-25

Parkings d'autocars masqués, parkings à l'accès incertain signalés.

### Ajouté

- Liste et fiche : « accès non précisé » pour un parking connu d'OpenStreetMap seul, sans nom, ni exploitant,
  ni tarif, ni hauteur, ni accès renseigné. La fiche ajoute : « Ce parking est peut-être privé, vérifie avant
  d'y aller. », avec un point d'interrogation gris foncé. Il reste sur la carte avec sa couleur, n'est jamais
  mis en avant comme le moins cher, et passe dans la Liste après les autres parkings à hauteur inconnue.

### Corrigé

- Un parking réservé aux autocars (toutes ses places, comme celui des allées de Bristol, ou la source le dit
  clairement) n'est plus proposé en vert : il est masqué pour tous les véhicules, sur la carte, dans la Liste,
  dans les compteurs et dans le « moins cher ». La recherche de la Liste le retrouve, avec l'étiquette
  « autocars », et la fiche le dit au-dessus du verdict (« Réservé aux autocars »). Mis en favori, il reste
  affiché. Un parking ordinaire avec quelques places de car n'est pas concerné. Quand le véhicule passe en
  hauteur, la fiche et la Liste disent « Hauteur suffisante, mais réservé aux autocars », en gris, au lieu
  du « Ça passe » vert. Son marqueur est alors blanc à contour gris, avec un petit bus, et sa pastille de
  hauteur a un contour gris (carte, Liste, fiche, Mes favoris) : jamais vert, et il ne compte pas dans
  « Où je passe », même en favori.

## [0.7.0] - 2026-12-24

Parkings réservés signalés par un cadenas, parkings fermés par des rayures de chantier.

### Ajouté

- Liste : une étiquette dit quand tout le monde ne peut pas entrer : « abonnés », « résidents », « clientèle »,
  « sur réservation » ou « fermé ». Ces parkings restent affichés. Dans le tri « moins cher (1 h) », ils passent
  après les autres parkings de leur groupe (où je passe, hauteur inconnue, trop bas), les fermés en dernier.
  L'étiquette « fermé » porte un petit rappel rayé noir et jaune, et remplace le « Fermé » du comptage en
  direct, qui faisait doublon.
- Fiche : qui peut entrer, avec ce que dit la source (« Réservé aux abonnés, selon Bordeaux Métropole :
  « Abonnés seulement » »), juste sous le verdict. Un parking fermé pour travaux montre la réouverture annoncée
  (« Fermé, réouverture annoncée fin 2026 ») dans un bloc à bande rayée placé en tête de fiche, au-dessus du
  verdict, et le signale si le comptage en direct le dit pourtant ouvert. Une date de réouverture passée depuis
  moins de 3 mois, sans confirmation, donne « Réouverture à vérifier » : un chantier prend souvent du retard.
- Carte : un cadenas au centre du marqueur signale un parking réservé (abonnés, résidents, clientèle, sur
  réservation) ; un parking fermé ou à la réouverture à vérifier a un contour rayé noir et jaune et un sens
  interdit au centre. La couleur de la hauteur ne change pas, et un parking trop bas garde sa voiture barrée.

### Corrigé

- Un parking où tout le monde ne peut pas entrer n'est plus mis en bleu comme le moins cher : réservé aux
  abonnés, aux résidents ou à la clientèle, sur réservation (Brazza Yespark), ou fermé (Front du Médoc, parc
  relais Arlac). Pareil quand l'accès est douteux et reste à vérifier sur place (le « Silo » près de
  l'aéroport, le parking des autocars des allées de Bristol).
- L'entrée « Arrêt minute 3 » de la gare Saint-Jean apparaît dans la fiche du P3 Belcier Arrêt Minute, et
  non plus dans celle du P4 Belcier : une entrée qui porte un nom va au parking que ce nom désigne. Les arrêts
  minute 1 et 2 de la gare et deux entrées de Bourse-Jaurès retrouvent aussi leur parking ; l'arrêt minute P2
  Sud connaît ainsi la hauteur de son entrée (1,80 m selon OpenStreetMap).
- Fiche : quand la hauteur du parking est inconnue mais que celle de l'entrée est connue, le bloc « Hauteur
  max » l'affiche en gros (« 1,80 m à l’entrée ») au lieu de « inconnue », comme la pastille et le verdict.
  Le verdict ne change pas : un véhicule plus bas que l'entrée reste en « hauteur inconnue ».
- Liste : un parking qui réunit deux fiches d'une même source (Mérignac Centre, Pessac Centre…) n'affiche
  plus « Bordeaux Métropole + Bordeaux Métropole + OpenStreetMap », chaque source n'y apparaît qu'une fois.
  Dans les Sources de la fiche, les deux lignes restent, distinguées par la référence de chaque fiche
  d'origine (« Bordeaux Métropole (CUBPK39) »).

### Technique

- Accès lu à la génération des données (`src/lib/restriction.ts`, règles prudentes et testées) : textes et type
  de tarif de Bordeaux Métropole, tags d'accès d'OpenStreetMap. Un texte ambigu ne donne pas d'étiquette et
  part dans la section « Accès » de `data/a-verifier-sur-le-terrain.md`, réécrite en local par
  `npm run data:parkings`. Une date de réouverture passée depuis moins de 3 mois, sans confirmation, donne
  « réouverture à vérifier », calculé chaque jour sur le téléphone comme à la génération.
- Champ `restriction` (et `accesAVerifier`) à la place de `clientele`, encore lu dans un ancien instantané.

## [0.6.0] - 2026-12-24

Tarif d'une heure sur la carte et dans la liste, le moins cher en bleu, parkings superposés réunis en un
marqueur.

### Ajouté

- Le tarif d'une heure s'affiche sur la carte, dans une pastille de la même taille que la hauteur, juste en
  dessous : « 2,40 €/h », « Gratuit », « 1 h gratuite » (ou « 2 h gratuites »), « 4,50 € forfait » pour les
  parcs relais. Tout en bleu, jamais aux couleurs du verdict : fond blanc pour un parking payant, bleu clair
  s'il est gratuit. La hauteur reste au-dessus et garde la priorité : quand la place manque, c'est la
  pastille du tarif qui disparaît d'abord, et jamais par-dessus le marqueur d'un parking voisin. Tarif
  inconnu : pas de pastille, jamais « Gratuit » par défaut.
- Vue de plus loin, quand les hauteurs apparaissent, pastilles, marqueurs et étoiles sont un peu plus petits
  (texte à 11 px), puis reprennent leur taille en zoomant. Un appui juste à côté d'un marqueur l'ouvre aussi.
- Le moins cher des parkings visibles à l'écran où ton véhicule passe a sa pastille en bleu plein, même s'il
  est gratuit, dès que les hauteurs s'affichent ; si la place manque sous sa hauteur (un voisin juste dessous,
  le bas de l'écran), elle passe à droite du marqueur. Les autres tarifs apparaissent en zoomant un cran de
  plus. Seule compte la partie de la carte qu'on voit vraiment, hors bandeau du véhicule et fiche du bas. En
  cas d'égalité, tous les ex æquo sont en bleu, au plus trois : les plus proches du centre. Un tarif inconnu
  ou à vérifier, ou un parking réservé à la clientèle, n'est jamais mis en avant. Sans véhicule choisi, tous
  les parkings visibles comptent.
- Liste : même pastille de tarif pour chaque parking, à droite sous la hauteur (payant ou gratuit), et un tri
  « moins cher (1 h) ». Avec un véhicule, d'abord les parkings où tu passes, puis ceux à hauteur inconnue,
  puis ceux où tu ne passes pas, chaque groupe du moins cher au plus cher, tarifs inconnus ou à vérifier en
  fin de groupe. Les favoris restent en tête.
- Fiche : « Tarif à vérifier » quand les prix publiés se contredisent (par exemple 2 h à 144 € mais 3 h à
  17,30 €), avec la ligne en cause signalée dans le tableau. Portik ne corrige rien : la pastille de tarif
  disparaît quand le tarif d'une heure est en cause.
- Fiche : la source des tarifs sous le tableau, avec la date de mise à jour de sa fiche (« Tarifs selon
  Bordeaux Métropole (fiche mise à jour en mars 2026), à titre indicatif »).
- Parkings au même endroit (par exemple P3 Belcier, P3 Belcier Arrêt Minute et P4 Belcier, à la gare
  Saint-Jean) : un seul marqueur avec leur nombre, qui ouvre le choix de son parking avec la hauteur et le
  tarif de chacun ; sa fiche garde un lien « ← 3 parkings ici » pour revenir au choix. Si leurs hauteurs
  diffèrent, le marqueur montre l'écart (« 1,85 à 1,88 m ») ; l'étoile y apparaît si l'un d'eux est en
  favori. Avec « Où je passe », seuls ceux où tu passes comptent : s'il n'en reste qu'un, il a son marqueur
  habituel. Depuis la Liste, les Favoris ou un lien, sa fiche s'ouvre directement.

### Technique

- Contrôle des tarifs à la génération des données (`src/lib/tarif.ts`, testé dans `tests/tarif.test.ts`) :
  un prix qui baisse quand la durée augmente (le tarif « Nuit » mis à part), « gratuit » contredit par les
  prix, « payant » avec tous les prix à 0 € sans que le texte de la source confirme la gratuité (« parc
  relais gratuit » : oui ; « 2 heures gratuites », « Abonnement gratuit pour les vélos » : non). Les cas
  trouvés sont écrits dans le journal de génération.
- Nouveaux champs des données : `tarifsAVerifier`, `sourceTarifs`, `clientele` (OSM `access=customers`).
- Carte : tailles selon le zoom (`selonZoom`, de 11/13 au zoom 14 à 1 au zoom 16) ; appui sur le parking le
  plus proche dans un carré de 22 px autour du doigt ; repli à droite du moins cher décidé une fois la carte
  dessinée (`majRepli`).
- La pastille de hauteur ne réserve plus sur la carte que la place de son texte et de sa bordure : la zone
  de l'image étirée débordait sur le marqueur. Les marqueurs réservent leur place (carré visible) avant les
  tarifs et les noms, qui les évitent.
- `data/a-verifier-sur-le-terrain.md` : écarts de hauteur et de tarif à vérifier sur place, sans toucher aux
  données.
- Captures d'écran dans le README (`docs/captures/`), refaites par `npm run captures` (`scripts/captures.ts`) avec
  un véhicule d'exemple et un profil vide.
- Parkings superposés regroupés à l'affichage seulement, à moins de 10 m les uns des autres
  (`src/lib/superposes.ts`, testé dans `tests/superposes.test.ts`) : ni déplacés ni fusionnés dans les données.

## [0.5.0] - 2026-12-23

Filtre « Où je passe » sur la carte, verdict entrée par entrée, sorties écartées et doublons réunis.

### Ajouté

- Bouton « Où je passe » sur la carte : il n'affiche que les parkings où ton véhicule passe (vert et orange),
  avec leur nombre, et se met à jour quand tu changes de véhicule. Les bulles de regroupement ne comptent
  que les parkings affichés. Les parkings à hauteur inconnue sont masqués aussi : une petite pastille donne
  leur nombre et permet de les réafficher en gris. Sans véhicule, le bouton propose d'en choisir un.
- Le bouton de la carte et la case « seulement où je passe » de la liste sont un seul et même réglage, que
  Portik retient d'une ouverture à l'autre. La liste indique elle aussi les parkings à hauteur inconnue
  masqués, avec « Afficher ».
- Un parking ouvert depuis la liste ou tes favoris reste visible sur la carte même si le filtre le masque,
  à part des bulles, jusqu'à ce que tu fermes sa fiche.
- Le verdict tient compte de l'entrée : la plus basse des hauteurs entre le parking et l'entrée l'emporte,
  sur la carte, dans la liste, le filtre et la fiche. Quand l'entrée est plus basse, la fiche affiche en
  gros cette vraie limite, puis le détail avec les sources (« Parking : 1,90 m selon Bordeaux Métropole »,
  « Entrée : 1,80 m selon OpenStreetMap ») ; quand elle est plus haute, la fiche l'explique (« 2,30 m à
  l'entrée selon OpenStreetMap, mais 1,80 m à l'intérieur »). Une entrée sans hauteur connue prend celle du
  parking, avec « vérifie le panneau ». Chaque entrée de la fiche porte la couleur de son verdict.
- Les hauteurs d'entrée et de sortie sont données « selon OpenStreetMap » : rien ne garantit qu'elles
  reprennent le panneau.
- L'entrée choisie dans la fiche est gardée, même trop basse : la fiche passe au rouge et propose une autre
  entrée où tu passes. Si elle n'existe plus, Portik en prend une où tu passes.
- Une sortie plus basse que le parking est signalée dans la fiche : il faut aussi pouvoir ressortir.

### Modifié

- Avec une marge de 0 à 2 cm, la fiche affiche « Très risqué » et te demande de vérifier la hauteur réelle de
  ta voiture.
- Ta correction de hauteur l'emporte sur tout, y compris sur la hauteur notée à une entrée ; la fiche montre
  les deux.

### Corrigé

- La hauteur du parking choisi reste lisible quand le point bleu de l'entrée choisie tombe dessus (Aeroport
  P0 Confort, « Entrée 2 »). Vue de loin, la carte n'affiche plus les points d'entrée, qui recouvraient le
  marqueur du parking.
- Sur ordinateur, un clic de souris sur la poignée de la fiche d'un parking l'agrandit ou la réduit bien.
- Les sorties de parking repérées sur OpenStreetMap ne sont plus proposées comme entrées (18 sorties dans
  15 parkings, dont « Entrée nord » aux Grands Hommes et « Entrée nord-ouest » à Salinières) : ni pastille,
  ni « Y aller ». Un point dont le sens est incertain reste proposé, marqué « à vérifier ».
- Les accès piétons de République et de Victoire ne sont plus proposés comme entrées pour les voitures.
- L'écran Mes favoris tient compte de tes corrections de hauteur.
- Les doublons sont réunis : Bourse-Jaurès n'apparaît plus deux fois (sa fiche gagne l'entrée repérée sur
  OpenStreetMap), et les parcs relais de Pessac Centre, Mérignac Centre et Floirac Arena rejoignent le
  parking Metpark qui les accueille, avec leur texte (« 80 places parc relais… ») mais sans doubler la
  capacité. Si deux fiches donnaient des hauteurs différentes, la plus basse est retenue et la fiche montre
  les deux. Tes favoris et corrections suivent le parking gardé.

### Technique

- Entrées et sorties sont triées à la génération des données, d'après les voies à sens unique, le contour
  du parking et la pente des rampes des souterrains. Si Overpass ne renvoie pas ces voies, les dernières
  bonnes données sont gardées plutôt que de publier des entrées non triées.
- Fusion des doublons à la génération des données : même nom aux mots génériques près (jamais un nom vide
  comme « Parking »), au moins une fiche officielle, à moins de 150 m (30 m entre deux fiches officielles),
  jamais deux fiches ayant chacune leur comptage en direct. Chaque fusion est écrite dans le journal de
  GitHub Actions.

## [0.4.0] - 2026-12-22

Étape 3 : favoris, sauvegarde de tes données et itinéraire jusqu'à l'entrée du parking.

### Ajouté

- Favoris : une étoile en haut de la fiche d'un parking l'ajoute ou le retire. Les favoris portent une petite
  étoile sur la carte (et sur les bulles qui en contiennent), passent en tête de la liste, qui gagne un filtre
  « Mes favoris ».
- Paramètres › Mes favoris : la liste des favoris avec « Voir sur la carte » et « Retirer ». Un favori masqué
  peut être réaffiché ; un favori disparu des données ouvertes reste listé et se montre sur la carte à sa
  dernière position connue.
- Paramètres › Sauvegarde : exporter ses véhicules, favoris et corrections dans un fichier (partagé vers
  Drive, un mail… ou enregistré sur l'appareil), et les importer : en complétant les données du téléphone,
  ou en les remplaçant. Si le navigateur refuse le partage, le fichier est enregistré dans les
  téléchargements. Un fichier abîmé ou d'une version plus récente de Portik est refusé sans rien modifier.
- « Y aller » dans la fiche d'un parking : itinéraire en voiture vers son entrée véhicules repérée sur
  OpenStreetMap (ou vers sa position si aucune entrée n'est connue). S'il y a plusieurs entrées, on choisit la
  sienne ; la plus proche est proposée en premier quand la localisation est activée sur la carte. Sur Android,
  le téléphone propose ses applis de navigation ; sur iPhone, Plans s'ouvre ; Google Maps et Waze restent
  proposés en petits boutons à côté de « Y aller ».
- Les entrées du parking choisi s'affichent sur la carte, avec leur nom et la hauteur affichée quand elle est
  connue. L'entrée choisie dans la fiche ressort en bleu, et la carte se centre dessus quand on en change.

### Modifié

- Favoris et corrections suivent un parking même s'il change d'identifiant dans les données ouvertes (par
  exemple quand OpenStreetMap le rattache à un parking de Bordeaux Métropole).
- À mi-hauteur, la fiche d'un parking s'ouvre assez haut pour montrer ses entrées et le bouton « Y aller ».
- À l'ouverture d'un parking, la carte montre le parking et l'entrée choisie ensemble, entre le bandeau du
  véhicule et la fiche.
- Une marge d'au moins 1 m s'affiche en mètres (« marge de 2,11 m » au lieu de « 211 cm »).
- Les horaires d'ouverture s'affichent en français (« Tous les jours, 4 h 30 – minuit ») ; s'ils sont trop
  complexes pour être traduits sans risque d'erreur, ils restent au format d'OpenStreetMap.

### Corrigé

- Dans la liste, sans véhicule choisi, le menu « Trier par » était vide : il affiche désormais « nom ».
- Une adresse web dans les remarques d'un parking débordait de l'écran et n'était pas cliquable : elle devient
  un lien court, comme « Plans du parking (fichiers AutoCAD) », vers la page publique de Bordeaux Métropole où
  les plans sont à télécharger.
- L'entrée choisie dans la fiche revenait à la première quand on fermait puis rouvrait la fiche du même
  parking : elle est maintenant gardée tant qu'on n'ouvre pas un autre parking.
- Un parking dont le comptage en direct est arrêté (le flux de Bordeaux Métropole en compte plusieurs, parfois
  depuis des mois) affichait son dernier chiffre comme s'il était à jour. Au-delà de 2 h, plus aucun chiffre :
  la fiche indique « Pas de comptage en direct » avec la date de la dernière donnée, et ces parkings passent en
  fin de liste dans le tri par places libres. Quand le comptage est à jour, la fiche donne son heure.
- Le marqueur du parking ouvert pouvait être caché par celui d'un voisin : il passe au-dessus, avec sa hauteur
  et son nom. Le point bleu de l'entrée choisie reste visible, même au pied du marqueur.

### Technique

- Empreinte des parkings (nom, position, références des sources) gardée avec chaque favori et chaque
  correction ; au chargement des données, ils sont rattachés au parking actuel (même identifiant, sinon même
  référence de source à moins de 300 m, sinon nom proche à moins de 100 m), réunis s'ils désignent
  désormais le même parking.
- Sauvegarde au format JSON `portik-sauvegarde` version 1, enregistrée en `.json` et partagée en `.txt`
  (`text/plain`), car Chrome Android refuse de partager un `.json` ; l'import accepte les deux. Import écrit
  en une seule transaction IndexedDB (tout ou rien). `src/lib/platform.ts` regroupe ce qui dépend de la
  plateforme (détection Android/iOS, partage et téléchargement de fichiers, liens d'itinéraire `geo:`, Plans,
  Google Maps, Waze).
  Seules les coordonnées de destination (et le nom du parking sur Android) partent dans ces liens.
- `src/lib/horaires.ts` traduit les cas simples du format `opening_hours` d'OpenStreetMap (jours, jours
  fériés, plages horaires, `24/7`, `off`) et renvoie `null` au-delà (mois, semaines, lever du soleil,
  commentaires…).
- `etatsFrais` (`src/lib/parkings.ts`) écarte une fois pour toutes, dans `App.svelte`, les comptages de plus de
  2 h ou non datés : liste, tri, en-tête et fiche ne reçoivent que des données en direct ; la fiche reçoit à
  part le dernier état connu, pour sa date.

## [0.3.0] - 2026-12-21

Étape 2 : « Mon garage » et le code couleur. Portik sait maintenant si ta voiture passe.

### Ajouté

- Menu « Paramètres », qui remplace l'onglet « À propos » (désormais dans ce menu).
- « Mon garage » : ajout de véhicules depuis une liste de plus de 13 000 modèles (Wikidata), ou saisie manuelle
  de la hauteur ; accessoires de toit (barres, coffre, vélos) ; choix du véhicule utilisé. Tout reste sur le
  téléphone.
- Le bouton retour du téléphone fonctionne dans les écrans de l'appli.
- Code couleur selon le véhicule choisi : vert (ça passe), orange (moins de 10 cm de marge), rouge avec voiture
  barrée (ça ne passe pas), gris (hauteur inconnue), avec une légende sur la carte.
- Hauteur de chaque parking dans une pastille bien lisible sous le marqueur, à partir d'un zoom suffisant.
- Quand on dézoome, les parkings proches se regroupent en bulles avec leur nombre, à la couleur du meilleur
  statut du groupe ; un appui sur une bulle zoome pour la séparer.
- Dans la fiche d'un parking : « Ça passe », « de justesse » ou « Ça ne passe pas », avec la marge ou ce qui
  manque, et la zone haute quand elle permet peut-être d'entrer.
- Dans la liste : les parkings où l'on passe en premier, et un filtre « seulement où je passe ».
- Le véhicule utilisé est affiché en haut de la carte ; un appui permet d'en changer.
- Dans la fiche d'un parking, une rangée d'icônes montre ses services : couvert, ouvert 24 h/24, places PMR,
  bornes de recharge, paiement par carte, vélos, deux-roues motorisés, covoiturage, autopartage, lavage,
  surveillance. Un appui sur une icône affiche son libellé (avec le nombre de places quand il est connu).
- En bas de la fiche d'un parking : corriger sa hauteur max pour soi (ou indiquer « pas de limite »), avec une
  note, ou masquer le parking. Les corrections restent sur le téléphone et se retrouvent dans Paramètres › Mes
  corrections, où l'on peut les annuler ou réafficher un parking masqué.
- La fiche d'un parking a trois crans : barre réduite (nom, hauteur, places libres), mi-hauteur et plein
  écran. Elle s'ouvre à mi-hauteur, se replie quand on déplace la carte, et se ferme en la glissant vers le bas
  depuis la barre réduite.
- Bandeau « Nouvelle version disponible » avec un bouton « Mettre à jour » ; les nouveautés s'affichent juste
  après.

### Modifié

- L'icône de l'appli est désormais le logo complet Portik, sans que le nom soit coupé par les icônes rondes
  d'Android.
- Démarrage plus fluide : l'écran de chargement prend le relais de l'écran de lancement sans écran blanc,
  avec le logo au même endroit, puis s'efface en fondu.
- La fiche d'un parking s'arrête au-dessus de la barre d'onglets, qui reste utilisable.
- L'appli ne se recharge plus d'elle-même en cours d'utilisation quand une nouvelle version arrive.
- Les mises à jour sont aussi cherchées quand on revient sur l'appli, et toutes les heures tant qu'elle reste
  ouverte.

### Corrigé

- Les parkings gris des hangars 16 à 19 (quai des Chartrons) sont désormais réunis avec Bord'Eau Village,
  dont ils font partie ; le doublon de Bourse - Jaurès disparaît.
- La capacité d'un parking et le total des places en direct pouvaient différer sans explication (Paludate -
  Saint Jean : 566 places, mais « 391 libres / 585 ») : la fiche indique maintenant sur combien de places porte
  le comptage en direct quand il diffère de la capacité publiée.

### Technique

- Fusion des sources : rapprochement exact quand OpenStreetMap reprend l'identifiant de Bordeaux Métropole
  (`ref:FR:CUB`), rattachement des éléments voisins de même exploitant, regroupement des éléments OSM
  accolés qui décrivent un même parking.
- Services des parkings : champs `np_vle`, `np_veltot`, `np_velec`, `np_2rmot`, `np_covoit`, `np_mobalt`,
  `np_stlav` de Bordeaux Métropole, complétés par les tags OSM `payment:*`, `capacity:charging` et
  `supervised`. Bordeaux Métropole publie deux totaux (`np_total` à l'inventaire, `total` du comptage en
  direct) qui diffèrent pour 50 de ses 55 parkings connectés.
- Base des modèles de voitures récupérée depuis Wikidata par `scripts/fetch-cars.ts` : requêtes par lots de
  marques, bascule entre query.wikidata.org, query-next et QLever, Pull Request mensuelle à relire.
- Fichier de compléments `data/voitures-complements.csv` (102 lignes : modèles courants sans hauteur sur
  Wikidata, une ligne par version pour les utilitaires), fusionné avec Wikidata à chaque déploiement.

## [0.2.0] - 2026-12-20

Les nouveautés de chaque version sont désormais présentées dans l'appli.

### Ajouté

- Écran « Nouveautés » dans « À propos », affiché aussi une fois après chaque mise à jour.

### Corrigé

- Dans la liste et dans « À propos », le contenu ne passe plus sous la barre « Portik » quand on fait défiler.

### Technique

- Numéros de version, Conventional Commits en français, journal des modifications et Release GitHub
  automatique à chaque tag `v*`.
- Actions GitHub de déploiement passées sous Node 24 (`configure-pages` v6, `upload-pages-artifact` v5,
  `deploy-pages` v5).

## [0.1.0] - 2026-12-20

Première version : carte et liste des parkings de Bordeaux Métropole.

### Ajouté

- Carte des parkings de Bordeaux Métropole, avec la hauteur limite affichée sous chaque parking.
- Fiche détaillée qui monte du bas de l'écran : on la glisse vers le haut pour l'agrandir, vers le bas pour la
  fermer.
- Hauteur standard et hauteur de la zone haute quand elle existe, avec un avertissement si les données sont
  incohérentes.
- Places libres en direct, rafraîchies chaque minute.
- Tarifs, abonnement, capacité, places PMR, durée maximale, exploitant, source et date de chaque donnée.
- Liste des parkings avec recherche et tri par nom, places libres ou hauteur.
- Localisation sur la carte.
- Application installable (Android et iOS) qui fonctionne en partie hors ligne.
- Écran « À propos » avec la version, les sources des données et leurs licences.

### Technique

- Svelte 5, Vite, TypeScript, MapLibre GL avec les tuiles OpenFreeMap.
- Données Bordeaux Métropole et OpenStreetMap (Overpass) récupérées en CI, rapprochées et servies en JSON
  statique ; l'instantané commité sert de secours si une source est indisponible.
- Déploiement GitHub Pages à chaque push et chaque lundi.

[Non publié]: https://github.com/J0j0b4rj0/portik/compare/v0.7.1...HEAD
[0.7.1]: https://github.com/J0j0b4rj0/portik/compare/v0.7.0...v0.7.1
[0.7.0]: https://github.com/J0j0b4rj0/portik/compare/v0.6.0...v0.7.0
[0.6.0]: https://github.com/J0j0b4rj0/portik/compare/v0.5.0...v0.6.0
[0.5.0]: https://github.com/J0j0b4rj0/portik/compare/v0.4.0...v0.5.0
[0.4.0]: https://github.com/J0j0b4rj0/portik/compare/v0.3.0...v0.4.0
[0.3.0]: https://github.com/J0j0b4rj0/portik/compare/v0.2.0...v0.3.0
[0.2.0]: https://github.com/J0j0b4rj0/portik/compare/v0.1.0...v0.2.0
[0.1.0]: https://github.com/J0j0b4rj0/portik/releases/tag/v0.1.0
