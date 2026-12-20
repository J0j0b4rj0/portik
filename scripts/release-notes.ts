// Extrait de CHANGELOG.md la note d'une version, pour la Release GitHub.
//
// Usage : node scripts/release-notes.ts 0.2.0 [--verifier]
//   --verifier : échoue si package.json ne porte pas cette version
//                (utilisé par le workflow de Release sur un tag v*).
import { readFileSync } from 'node:fs';
import { lireChangelog } from '../src/lib/changelog.ts';

const [version, option] = process.argv.slice(2);
if (!version || !/^\d+\.\d+\.\d+$/.test(version)) {
  console.error('Usage : node scripts/release-notes.ts <x.y.z> [--verifier]');
  process.exit(2);
}

if (option === '--verifier') {
  const pkg = JSON.parse(readFileSync('package.json', 'utf8'));
  if (pkg.version !== version) {
    console.error(`package.json est en ${pkg.version}, le tag annonce ${version}.`);
    process.exit(1);
  }
}

const versions = lireChangelog(readFileSync('CHANGELOG.md', 'utf8'));
const bloc = versions.find((v) => v.version === version);
if (!bloc || !bloc.sections.length) {
  console.error(`Aucune entrée pour ${version} dans CHANGELOG.md.`);
  process.exit(1);
}

// Version précédente : la suivante dans le fichier (ordre antéchronologique)
const precedente = versions
  .filter((v) => /^\d+\.\d+\.\d+$/.test(v.version))
  .map((v) => v.version)
  .find((v, i, l) => l[i - 1] === version);

const pied = precedente
  ? `\n\n---\n\nModifications : https://github.com/J0j0b4rj0/portik/compare/v${precedente}...v${version}`
  : '';
// GitHub affiche chaque retour à la ligne d'une Release : on recolle les lignes de liste coupées
const corps = bloc.brut.replace(/\n {2,}(?=\S)/g, ' ');
process.stdout.write(corps + pied + '\n');
