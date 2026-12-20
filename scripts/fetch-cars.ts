// Récupère les modèles de voitures et leur hauteur depuis Wikidata (CC0).
//
// Les services SPARQL supportent mal une seule grosse requête : on liste d'abord
// les marques, puis on interroge les modèles par lots de marques, avec relances
// et bascule entre query.wikidata.org, query-next.wikidata.org et QLever.
//
// Écrit :
//   data/voitures-wikidata.json  export brut, une ligne par modèle (diffs lisibles)
//   public/data/voitures.json    version compacte chargée par l'appli
//
// Usage : npm run data:voitures [-- --resume fichier.md]
//   --resume : écrit un résumé Markdown (utilisé pour la Pull Request mensuelle)
import { existsSync, readFileSync } from 'node:fs';
import { writeFile } from 'node:fs/promises';
import { libellesSecours, listerMarques, modelesDesMarques, modelesSansMarque } from './voitures/sparql.ts';
import {
  comparer,
  compacter,
  consolider,
  dedoublonner,
  depuisBrut,
  qidsSansLibelle,
  serialiserBrut,
  versBrut,
  type LigneBrute,
  type LigneSparql,
} from './voitures/traitement.ts';

const BRUT = 'data/voitures-wikidata.json';
const COMPACT = 'public/data/voitures.json';
const TAILLE_LOT = 60;

const arg = (nom: string) => {
  const i = process.argv.indexOf(nom);
  return i > 0 ? process.argv[i + 1] : undefined;
};

async function main() {
  const debut = Date.now();
  console.log('Liste des marques…');
  const marques = await listerMarques();
  console.log(`  ${marques.length} marques et fabricants`);

  const lignes: LigneSparql[] = [];
  for (let i = 0; i < marques.length; i += TAILLE_LOT) {
    const lot = marques.slice(i, i + TAILLE_LOT);
    const res = await modelesDesMarques(lot);
    lignes.push(...res);
    console.log(`  lot ${i / TAILLE_LOT + 1}/${Math.ceil(marques.length / TAILLE_LOT)} : ${res.length} lignes`);
  }
  console.log('Modèles sans marque…');
  const sansMarque = await modelesSansMarque();
  lignes.push(...sansMarque);
  console.log(`  ${sansMarque.length} lignes`);

  const aNommer = qidsSansLibelle(lignes);
  console.log(`Libellés dans d'autres langues pour ${aNommer.length} éléments…`);
  const secours = await libellesSecours(aNommer);
  console.log(`  ${secours.size} trouvés`);

  const modeles = dedoublonner(consolider(lignes, secours));
  const avecHauteur = modeles.filter((m) => m.hauteurMm != null).length;

  const avant = existsSync(BRUT) ? depuisBrut(JSON.parse(readFileSync(BRUT, 'utf8')) as LigneBrute[]) : [];
  const ecarts = comparer(avant, modeles);

  await writeFile(BRUT, serialiserBrut(versBrut(modeles)));
  const compact = compacter(modeles, new Date().toISOString());
  await writeFile(COMPACT, JSON.stringify(compact));

  const pct = Math.round((100 * avecHauteur) / modeles.length);
  const bilan = [
    `- **${modeles.length}** modèles, dont **${avecHauteur}** avec une hauteur (${pct} %)`,
    `- ${compact.marques.length} marques`,
    `- Par rapport à la version précédente : ${ecarts.ajoutes} modèles ajoutés, ${ecarts.retires} retirés, ` +
      `${ecarts.hauteursAjoutees} hauteurs ajoutées, ${ecarts.hauteursModifiees} hauteurs modifiées`,
  ].join('\n');
  console.log(`\n${bilan}\n(${Math.round((Date.now() - debut) / 1000)} s)`);

  const resume = arg('--resume');
  if (resume) {
    await writeFile(
      resume,
      `Mise à jour mensuelle des modèles de voitures depuis [Wikidata](https://www.wikidata.org) (CC0).\n\n${bilan}\n\n` +
        `Une hauteur manque ? On peut l'ajouter sur Wikidata (propriété P2048) : elle arrivera dans Portik le mois suivant.\n`,
    );
  }
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
