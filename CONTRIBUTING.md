# Contribuer à Portik

Merci de ton intérêt ! Voici les quelques conventions du projet.

## Messages de commit

Portik suit les [Conventional Commits](https://www.conventionalcommits.org/fr/v1.0.0/), avec le **texte en
français** :

```
<type>(<portée facultative>): <description à l'infinitif ou au présent, sans majuscule ni point final>

<corps facultatif : le pourquoi, sur plusieurs lignes>

<pied facultatif : BREAKING CHANGE, Co-Authored-By…>
```

| Type | Usage | Effet sur la version |
|---|---|---|
| `feat` | nouvelle fonctionnalité | mineure (0.**2**.0) |
| `fix` | correction de bug | correctif (0.1.**1**) |
| `docs` | documentation seule | aucun |
| `style` | mise en forme du code, sans changement de comportement | aucun |
| `refactor` | réorganisation du code, sans changement de comportement | aucun |
| `perf` | amélioration des performances | correctif |
| `test` | ajout ou correction de tests | aucun |
| `build` | dépendances, configuration de build | aucun |
| `ci` | workflows GitHub Actions | aucun |
| `data` | scripts ou instantanés de données open data | aucun |
| `chore` | maintenance diverse, publication d'une version | aucun |

Portées courantes : `carte`, `fiche`, `liste`, `garage`, `donnees`, `pwa`.

Exemples :

```
feat(garage): ajouter la saisie manuelle de la hauteur
fix(fiche): afficher l'espace avant le nombre total de places
ci: passer les actions de déploiement sous Node 24
```

Un changement incompatible s'annonce par `!` après le type (`feat!: …`) et une ligne `BREAKING CHANGE:` dans le
pied du message.

## Journal des modifications

Chaque changement visible par les utilisateurs s'ajoute dans [CHANGELOG.md](CHANGELOG.md), section
**« Non publié »**, sous le bon intitulé :

- **Ajouté**, **Modifié**, **Corrigé**, **Supprimé** : écrits pour les utilisateurs, ils apparaissent dans
  l'écran « Nouveautés » de l'appli ;
- **Technique** : pour les contributeurs, visible seulement sur GitHub.

## Publier une version

Le projet suit le [versionnage sémantique](https://semver.org/lang/fr/). Avant la 1.0, chaque nouvelle fonctionnalité
donne une version mineure, chaque correction seule une version corrective.

1. Dans `CHANGELOG.md`, renommer `## [Non publié]` en `## [x.y.z] - AAAA-MM-JJ`, ajouter une nouvelle section
   `## [Non publié]` vide au-dessus et mettre à jour les liens de comparaison en bas du fichier.
2. Mettre la même version dans `package.json` : `npm version x.y.z --no-git-tag-version`.
3. Refaire les captures du README si l'interface a changé : `npm run captures`, puis les regarder.
4. Commiter : `chore(release): x.y.z`.
5. Créer le tag annoté et pousser :
   ```sh
   git tag -a vx.y.z -m "Portik x.y.z"
   git push origin main vx.y.z
   ```

Le workflow [release.yml](.github/workflows/release.yml) crée alors la Release GitHub avec la note tirée du
CHANGELOG ; il échoue si la version de `package.json` ne correspond pas au tag. Pour prévisualiser la note :
`npm run release:notes -- x.y.z`.

Après la mise à jour, l'appli affiche une fois l'écran « Nouveautés » aux utilisateurs existants.

## Vérifications avant d'envoyer

```sh
npm run check   # types
npm test        # tests unitaires
npm run build
```
