<p align="center">
  <img src="assets/Portik.png" alt="Portik" width="200">
</p>

# Portik

Trouve un parking où ta voiture passe : hauteur, tarifs, places dispo. Open data, open source.

<table>
  <tr>
    <td align="center" valign="top" width="25%">
      <img src="docs/captures/carte.webp" width="180" alt="Carte du centre de Bordeaux : sous chaque parking, sa hauteur maximale dans une pastille verte, orange ou rouge selon le véhicule, et son tarif d'une heure dans une pastille bleue, le moins cher en bleu plein."><br>
      <sub>Carte : hauteur et tarif</sub>
    </td>
    <td align="center" valign="top" width="25%">
      <img src="docs/captures/fiche.webp" width="180" alt="Fiche du parking Camille Jullian, 1,90 m : « Ça passe de justesse » pour un Renault Kangoo de 1,83 m, avec le bouton « Y aller » vers l'entrée."><br>
      <sub>Une fiche, avec « Y aller »</sub>
    </td>
    <td align="center" valign="top" width="25%">
      <img src="docs/captures/liste.webp" width="180" alt="Liste des parkings triée du moins cher au plus cher pour une heure, avec à droite de chacun sa hauteur et son tarif."><br>
      <sub>La Liste, du moins cher (1 h)</sub>
    </td>
    <td align="center" valign="top" width="25%">
      <img src="docs/captures/garage.webp" width="180" alt="Écran « Mon garage » avec un Renault Kangoo de 1,83 m et le bouton « Ajouter un véhicule »."><br>
      <sub>Le garage</sub>
    </td>
  </tr>
</table>

<sub>Véhicule d'exemple : Renault Kangoo, 1,83 m. Fond de carte : OpenFreeMap, © OpenMapTiles, © contributeurs
OpenStreetMap.</sub>

Portik est une application web installable (PWA) pour Android et iOS. Tu choisis ta voiture, Portik connaît sa
hauteur (accessoires de toit compris) et colore les parkings :

| Couleur | Signification |
|---|---|
| 🟢 vert | ça passe |
| 🟠 orange | ça passe, mais avec moins de 10 cm de marge, ou hauteur à vérifier |
| 🔴 rouge (voiture barrée) | ça ne passe pas |
| ⚪ gris | hauteur maximale inconnue |

> ⚠️ **Information indicative.** Les hauteurs proviennent de données ouvertes, qui peuvent être fausses ou
> périmées. Seule la signalisation à l'entrée du parking fait foi.

Pas de compte, pas de serveur : ton garage et tes favoris restent sur ton téléphone, et tu peux les exporter
dans un fichier pour les garder ou les passer sur un autre appareil.

## Avancement

- [x] **Étape 1** : carte et liste des parkings de Bordeaux Métropole, places en direct
- [x] **Étape 2** : « Mon garage » et code couleur
- [x] **Étape 3** : itinéraire vers l'entrée, favoris, export / import
- [x] **0.5.0** : filtre « Où je passe » et verdict par entrée
- [x] **0.6.0** : tarif d'une heure sur la carte et parkings superposés
- [x] **0.7.0** : parkings réservés ou fermés signalés sur la carte, la liste et la fiche
- [ ] **Étape 4** : extension à la France, autres flux temps réel

## Sources des données et licences

| Donnée | Source | Licence |
|---|---|---|
| Parkings de Bordeaux Métropole (hauteur, tarifs, capacité, services) et places libres en direct | [Bordeaux Métropole — Parkings hors voirie](https://opendata.bordeaux-metropole.fr/explore/dataset/st_park_p/) | [Licence Ouverte / Etalab](https://www.etalab.gouv.fr/licence-ouverte-open-licence/) |
| Parkings couverts, hauteurs (`maxheight`), entrées (`amenity=parking_entrance`), durée max (`maxstay`), horaires, paiement par carte, bornes de recharge | [OpenStreetMap](https://www.openstreetmap.org) via [Overpass API](https://overpass-api.de) | [ODbL](https://opendatacommons.org/licenses/odbl/) — © contributeurs OpenStreetMap |
| Hauteurs de parkings publics de Paris | [Ville de Paris — Parcs de stationnement concédés](https://opendata.paris.fr/explore/dataset/stationnement-en-ouvrage/) | [ODbL](https://opendatacommons.org/licenses/odbl/) |
| Hauteurs des parkings Saemes (Paris et banlieue) | [Saemes — Référentiel des parkings](https://opendata.saemes.fr/explore/dataset/referentiel-parkings-saemes/) | [Licence Ouverte / Etalab](https://www.etalab.gouv.fr/licence-ouverte-open-licence/) |
| Hauteurs de 2 m ou moins des parkings Indigo, non datées | [Indigo Group — Parkings, sur transport.data.gouv.fr](https://transport.data.gouv.fr/datasets/indigo-open-data-parkings) | [ODbL](https://opendatacommons.org/licenses/odbl/), [conditions particulières](https://doc.transport.data.gouv.fr/presentation-et-mode-demploi-du-pan/conditions-dutilisation-des-donnees/licence-odbl) |
| Recherche d'une adresse, sur demande | [Géoplateforme (IGN)](https://cartes.gouv.fr/aide/fr/guides-utilisateur/utiliser-les-services-de-la-geoplateforme/geocodage/), Base Adresse Nationale | [Licence Ouverte 2.0](https://www.etalab.gouv.fr/licence-ouverte-open-licence/) |
| Fond de carte | [OpenFreeMap](https://openfreemap.org), [OpenMapTiles](https://openmaptiles.org) | © OpenMapTiles, données © contributeurs OpenStreetMap |
| Hauteurs des véhicules | [Wikidata](https://www.wikidata.org) | [CC0](https://creativecommons.org/publicdomain/zero/1.0/) |
| Lieux de stationnement France *(étape 4)* | [transport.data.gouv.fr](https://transport.data.gouv.fr) (schéma « lieux de stationnement ») | selon chaque jeu de données |

La Base nationale des lieux de stationnement (BNLS) n'étant plus mise à jour, elle ne sera utilisée qu'en complément.

**Licence des données dérivées.** Les fichiers de `public/data/` combinent des données OpenStreetMap et des
données sous Licence Ouverte : ce sont des bases de données dérivées d'OpenStreetMap, diffusées sous
**ODbL** (© contributeurs OpenStreetMap). Le **code** de Portik est sous licence **MIT** (voir [LICENSE](LICENSE)).

Une hauteur fausse ? Corrige-la directement sur [OpenStreetMap](https://www.openstreetmap.org) (tag `maxheight`),
ou ouvre une *issue*.

## Développement

Prérequis : Node.js 24 ou plus récent.

```sh
npm install
npm run dev            # serveur de développement
npm test               # tests unitaires (Vitest)
npm run check          # vérification des types (svelte-check)
npm run build          # build de production dans dist/
```

> Sous Windows, lance les tests depuis un terminal dont le chemin commence par `C:\` en majuscule : si le
> lecteur est en minuscule (`c:\`, fréquent dans VS Code), Vitest se charge deux fois et échoue avec
> « failed to find the current suite ».

### Données

```sh
npm run data:parkings  # régénère public/data/parkings-bordeaux.json
npm run data:france    # régénère public/data/france/ (France hors Bordeaux) et .cache/france/rapport.md
npm run data:voitures  # modèles et hauteurs depuis Wikidata (~10 min)
```

Le script interroge Bordeaux Métropole et Overpass, rapproche les deux sources (la donnée de la collectivité
prime, OSM complète) et écrit un JSON statique. Le téléphone n'interroge jamais Overpass : seul le flux des places
libres est appelé en direct. Si une source est indisponible, l'instantané existant est conservé.

La France, hors du rectangle de Bordeaux Métropole, vient d'OpenStreetMap (France métropolitaine), complété par la Ville
de Paris, Saemes et Indigo pour les hauteurs (la plus basse l'emporte), et est découpée
en carreaux de 1° : `public/data/france/index.json` les décrit, `46_0.json` va de 46 à 47° N et de 0 à 1° E. Ces
fichiers ne sont pas dans `main` : GitHub Actions les régénère le lundi ou à la main, et les garde dans la
branche `donnees-france`, réduite à un seul commit. Une réponse vide ou incomplète ne remplace jamais les
dernières données valides.

Les voitures viennent de Wikidata, interrogé par lots de marques (bascule entre query.wikidata.org,
query-next et QLever en cas d'erreur). Un workflow mensuel ouvre une Pull Request à relire. Environ 28 % des
modèles ont une hauteur sur Wikidata : les autres restent proposés, avec une saisie manuelle de la hauteur.
Une hauteur manque ? Ajoute-la sur Wikidata (propriété P2048).

#### Compléments de hauteurs

`data/voitures-complements.csv` liste les modèles courants sans hauteur sur Wikidata (une ligne par version
pour les utilitaires : H1, H2…). Il s'ouvre dans un tableur (UTF-8, séparateur point-virgule). Pour chaque
ligne, renseigner :

- `hauteur_mm` : hauteur hors tout à vide, en millimètres, sans barres de toit ajoutées ;
- `source` : lien vers la page consultée (fiche constructeur de préférence, ou site de fiches techniques) ;
- `date_consultation` : date de consultation (AAAA-MM-JJ ou JJ/MM/AAAA).

À chaque déploiement, les lignes remplies sont fusionnées avec Wikidata (la hauteur la plus grande l'emporte,
par prudence) ; un modèle décrit par plusieurs lignes apparaît dans le garage avec une entrée par version. Une
hauteur sans source fait échouer le déploiement. Pour vérifier en local : `npm run data:voitures -- --hors-ligne`.

### Icônes

```sh
npm run icons          # génère public/icons/* et public/favicon.ico
node scripts/logo-transparent.mjs   # rend transparent le cadre noir de assets/Portik.png
```

Les icônes du manifeste et l'écran de chargement utilisent le logo complet (`assets/Portik.png`) ; le favicon
et l'icône iOS gardent le « P » simple (`assets/Portik_icone.png`), plus lisible en petit. La version
« maskable » pose le logo à 69 % sur un dégradé qui le prolonge : c'est le maximum pour que le texte
« Portik » et son soulignement restent dans la zone sûre (cercle de 80 %) respectée par toutes les découpes.

L'écran de chargement est écrit directement dans `index.html`, pour s'afficher avant le JavaScript et
prendre le relais de l'écran de lancement d'Android (même fond, logo centré), puis disparaître en fondu.
Les couleurs (`theme_color`, `background_color`) sont définies une seule fois dans `vite.config.ts`.

### Captures d'écran

```sh
npm run captures       # refait docs/captures/*.webp (Chrome ou Chromium requis, variable CHROME pour son chemin)
```

Le script (`scripts/captures.ts`) lance l'appli sur un serveur de développement, dans un Chrome sans interface
au format téléphone et avec un profil vide : un véhicule d'exemple, ni favori ni position. Les images restent
dans `docs/`, hors de l'appli : ni embarquées dans le build, ni téléchargées par les utilisateurs.

### Structure

```
.github/workflows/   déploiement GitHub Pages (à chaque push + rafraîchissement hebdomadaire des données)
assets/              logos sources
data/                export Wikidata des véhicules
docs/captures/       captures d'écran du README (npm run captures)
public/              fichiers servis tels quels (icônes, données générées)
scripts/             génération des icônes, des données (exécutés en CI) et des captures
src/lib/             logique sans interface (modèle, hauteurs, sources en direct)
src/components/      composants Svelte (carte, bottom sheet, liste…)
tests/               tests unitaires
```

### Stack

[Svelte 5](https://svelte.dev) + [Vite](https://vite.dev) + TypeScript, [MapLibre GL JS](https://maplibre.org)
avec les tuiles [OpenFreeMap](https://openfreemap.org) (sans clé),
[vite-plugin-pwa](https://vite-pwa-org.netlify.app) pour le mode hors ligne.

### Secrets

Portik n'utilise **aucune clé ni aucun secret**. Si cela changeait, les valeurs iraient dans un fichier `.env`
(ignoré par git), documenté dans [.env.example](.env.example).

### Futur emballage Android (Capacitor)

Le projet est prêt pour [Capacitor](https://capacitorjs.com), sans l'utiliser pour l'instant :

- le build produit un site statique autonome dans `dist/`, avec des chemins relatifs (`base: './'`), qui
  fonctionne aussi bien sous `/portik/` sur GitHub Pages que dans une WebView ;
- aucune dépendance à un serveur ;
- ce qui dépend de la plateforme (détection Android/iOS, partage et téléchargement de fichiers, puis liens
  d'itinéraire) est regroupé dans `src/lib/platform.ts`, seul endroit à adapter.

Le moment venu : `npm i @capacitor/core @capacitor/cli @capacitor/android`, `npx cap init Portik <id> --web-dir dist`,
puis `npx cap add android`.

## Contribuer

Les conventions (Conventional Commits en français, journal des modifications, publication des versions) sont
décrites dans [CONTRIBUTING.md](CONTRIBUTING.md). L’historique des versions est dans [CHANGELOG.md](CHANGELOG.md).

## Licence

Code sous licence [MIT](LICENSE). Données : voir [Sources des données et licences](#sources-des-données-et-licences).
