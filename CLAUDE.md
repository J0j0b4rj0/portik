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
npm run data:parkings          # parkings Bordeaux (Bordeaux Métropole + Overpass)
npm run data:voitures -- --hors-ligne   # refusionne le CSV de compléments, sans réseau
```

Sous Windows, lancer Vitest depuis un chemin qui commence par `C:\` en **majuscule** (`cd /C/Users/...`) :
avec `c:\`, Vitest se charge deux fois et échoue (« failed to find the current suite »).

## Où sont les données

- `public/data/parkings-bordeaux.json` : instantané généré par `scripts/parkings/` (fusion Bordeaux Métropole
  + OpenStreetMap), régénéré en CI ; l'instantané commité sert de secours si une source tombe.
- `data/voitures-wikidata.json` : export brut Wikidata (`scripts/fetch-cars.ts`, PR mensuelle par
  `.github/workflows/voitures.yml`).
- `data/voitures-complements.csv` : hauteurs ajoutées à la main pour les modèles sans hauteur sur Wikidata.
  **Fichier tenu par l'utilisateur** dans un tableur (UTF-8, séparateur `;`, colonnes `hauteur_mm`, `source`,
  `date_consultation`). Ne pas le réécrire ni le reformater ; s'il apparaît modifié dans `git status`, ce
  sont ses saisies : demander avant de le commiter. Une hauteur sans source fait échouer le déploiement.
- `public/data/voitures.json` : catalogue servi à l'appli = Wikidata + compléments (la hauteur la plus grande
  l'emporte), produit par `scripts/voitures/` à chaque déploiement.
- `assets/` : logos sources (`Portik.png` logo complet, `Portik_icone.png` « P » simple).

## Règles du verdict et des données

Validées par l'utilisateur ; tests dans `tests/acces.test.ts`, `tests/sens.test.ts` et `tests/merge.test.ts`.

- **La plus basse l'emporte** (`src/lib/acces.ts`) : le verdict se fait entrée par entrée, sur la plus basse des
  hauteurs du parking et de l'entrée. La fiche montre alors cette vraie limite en gros, puis le parking et l'entrée
  avec leurs sources. Une entrée sans hauteur suit simplement celle du parking, et peut donc être verte ; elle n'est
  ramenée à orange au mieux que si une autre entrée du même parking a une hauteur connue plus basse que le
  parking. Un parking sans hauteur reste gris, sauf si le véhicule dépasse toutes ses entrées, toutes connues
  (rouge). Marge de 0 à 2 cm : orange « Très risqué ».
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
  « Où je passe », verdict par entrée) s'est intercalée : l'étape 4 du README reste à faire, version à convenir.
- Le dépôt est public : ne rien pousser que l'utilisateur n'a pas vu passer (récapitulatif à chaque push).

## Conventions de code

- Logique sans interface dans `src/lib/` (testée dans `tests/`), composants dans `src/components/`.
- Aucune clé ni secret. Le téléphone n'appelle jamais Overpass : seul le flux des places libres est en direct.
- Couleurs du manifeste et de `index.html` définies une seule fois dans `vite.config.ts` (`BLEU`, `FOND`).
