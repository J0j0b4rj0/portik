# À vérifier sur le terrain

Écarts repérés entre les données de Portik et d'autres sources (panneau, exploitant), à confirmer sur place.
Rien n'est corrigé dans les données à partir de cette liste : une vérification confirmée passe par
OpenStreetMap (corrigé sur place), par un signalement à la source officielle, ou par la correction de
l'utilisateur sur son téléphone. Jamais par une exception en dur dans le code.

Une ligne vérifiée est retirée de la liste, avec ce qui a été fait (correction OSM, signalement…) dans le
message de commit.

## Hauteurs

| Parking | Chez nous | Autre source | À vérifier |
|---|---|---|---|
| Grands Hommes | 1,90 m pour le parking (Bordeaux Métropole), 1,80 m à l'entrée selon OpenStreetMap | Le panneau semble indiquer 2 m | Hauteur du panneau à l'entrée, et à l'intérieur |
| P3 Belcier, P3 Belcier Arrêt Minute et P4 Belcier (gare Saint-Jean, entrée commune au Pont du Guit) | 1,88 m (Bordeaux Métropole) | 1,85 m selon Indigo | Hauteur du panneau à l'entrée commune |
| Gare Saint Jean Arrêt Minute P2 Sud | Inconnue : le parking reste gris | Peut-être 1,80 m selon Metpark | Hauteur du panneau ; à ajouter dans OpenStreetMap si elle est confirmée |

## Tarifs

Incohérences de la source Bordeaux Métropole. Portik les signale (« Tarif à vérifier » dans la fiche) et ne
les corrige pas : un prix « sans doute » juste reste une supposition.

| Parking | Selon la source | Sans doute | À vérifier |
|---|---|---|---|
| P3 Belcier Arrêt Minute | 1 h à 0,20 € (mais 30 min à 4,10 €) | 8,20 € | Grille affichée à l'entrée ou chez Indigo, puis signalement à Bordeaux Métropole |
| P4 Belcier | 2 h à 144,00 € (mais 3 h à 17,30 €) | 14,40 € | Idem |

## Accès, repéré à la main

Cas que les règles de la génération ne repèrent pas. Cette partie n'est pas réécrite par le script.

| Parking | Selon les sources | À vérifier |
|---|---|---|
| « Parking » (osm:way/727774732), au parc relais Villenave Pyrénées | Réservé à la clientèle selon OpenStreetMap (access=customers), avec des entrées « main » et « abonnements » à 1 à 6 m du parc relais Villenave Pyrénées (bm:451, lui aussi access=customers dans OpenStreetMap, tag ignoré sur un parking officiel) ; les deux points sont à 32 m l'un de l'autre, donc pas réunis en un marqueur | Un parking à part, ou une partie du parc relais ? Qui peut entrer ? |

<!-- début de la section Accès : écrite par npm run data:parkings, ne pas modifier à la main -->
## Accès

Écrite par `npm run data:parkings` (en local) d’après les règles de `src/lib/restriction.ts` : elle suit les
sources, une ligne disparaît quand la source ne dit plus la même chose. Un accès douteux ne donne pas
d’étiquette (sauf « abonnés » d’après le seul type de tarif de Bordeaux Métropole), et le parking n’est
jamais mis en avant comme le moins cher. Un parking connu d’OpenStreetMap seul, sans nom, exploitant, tarif,
hauteur ni tag access, porte l’étiquette « accès non précisé » (peut-être privé).

| Parking | Selon les sources | À vérifier |
|---|---|---|
| Alsace Lorraine (bm:243) | réservé aux abonnés d’après le seul type de tarif, sans texte qui le dise ; la fiche renvoie vers https://www.mtpk.fr/ | Qui peut entrer : panneau à l’entrée, site de l’exploitant |
| Leroy (bm:251) | réservé aux abonnés d’après le seul type de tarif, sans texte qui le dise ; la fiche renvoie vers https://www.resaplace.com/fr/parking/bordeaux-gare-sncf-le-roy-179 | Qui peut entrer : panneau à l’entrée, site de l’exploitant |
| Parking (osm:way/1098802031) | accès non précisé dans OpenStreetMap : ni nom, ni exploitant, ni tarif, ni hauteur, ni tag access ; peut-être privé (https://www.openstreetmap.org/way/1098802031) | Public ou privé ? Si privé : access=private dans OpenStreetMap |
| Parking (osm:way/119253765) | accès non précisé dans OpenStreetMap : ni nom, ni exploitant, ni tarif, ni hauteur, ni tag access ; peut-être privé (https://www.openstreetmap.org/way/119253765) | Public ou privé ? Si privé : access=private dans OpenStreetMap |
| Parking (osm:way/1257379418) | accès non précisé dans OpenStreetMap : ni nom, ni exploitant, ni tarif, ni hauteur, ni tag access ; peut-être privé (https://www.openstreetmap.org/way/1257379418) | Public ou privé ? Si privé : access=private dans OpenStreetMap |
| Parking (osm:way/1465569673) | accès non précisé dans OpenStreetMap : ni nom, ni exploitant, ni tarif, ni hauteur, ni tag access ; peut-être privé (https://www.openstreetmap.org/way/1465569673) | Public ou privé ? Si privé : access=private dans OpenStreetMap |
| Parking (osm:way/155843920) | accès non précisé dans OpenStreetMap : ni nom, ni exploitant, ni tarif, ni hauteur, ni tag access ; peut-être privé (https://www.openstreetmap.org/way/155843920) | Public ou privé ? Si privé : access=private dans OpenStreetMap |
| Parking (osm:way/163477655) | accès non précisé dans OpenStreetMap : ni nom, ni exploitant, ni tarif, ni hauteur, ni tag access ; peut-être privé (https://www.openstreetmap.org/way/163477655) | Public ou privé ? Si privé : access=private dans OpenStreetMap |
| Parking (osm:way/354248925) | accès non précisé dans OpenStreetMap : ni nom, ni exploitant, ni tarif, ni hauteur, ni tag access ; peut-être privé (https://www.openstreetmap.org/way/354248925) | Public ou privé ? Si privé : access=private dans OpenStreetMap |
| Silo (osm:way/1143853792) | accès sur autorisation selon OpenStreetMap (access=permit, way/1143853792) | Qui peut entrer : panneau à l’entrée, site de l’exploitant |
<!-- fin de la section Accès -->
