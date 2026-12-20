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
// Les hauteurs de data/voitures-complements.csv (fiches constructeur) sont
// fusionnées dans la version compacte.
//
// Usage : npm run data:voitures [-- --resume fichier.md]
//         npm run data:voitures -- --hors-ligne
//   --resume     écrit un résumé Markdown (utilisé pour la Pull Request mensuelle)
//   --hors-ligne reconstruit seulement la version compacte (export brut + compléments),
//                sans interroger Wikidata : lancé à chaque déploiement
import { existsSync, readFileSync } from 'node:fs';
import { writeFile } from 'node:fs/promises';
import { appliquerComplements, lireComplements, verifierComplements } from './voitures/complements.ts';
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
  type Modele,
} from './voitures/traitement.ts';

const BRUT = 'data/voitures-wikidata.json';
const COMPACT = 'public/data/voitures.json';
const COMPLEMENTS = 'data/voitures-complements.csv';
const TAILLE_LOT = 60;

const arg = (nom: string) => {
  const i = process.argv.indexOf(nom);
  return i > 0 ? process.argv[i + 1] : undefined;
};

/** Fusionne les compléments et écrit la version compacte servie à l'appli */
async function construireCompact(modeles: Modele[], genere: string) {
  const complements = existsSync(COMPLEMENTS) ? lireComplements(readFileSync(COMPLEMENTS, 'utf8')) : [];
  const erreurs = verifierComplements(complements);
  if (erreurs.length) throw new Error(`${COMPLEMENTS} :\n  - ${erreurs.join('\n  - ')}`);
  const fusion = appliquerComplements(modeles, complements);
  const remplies = complements.filter((l) => l.hauteurMm != null).length;
  console.log(`Compléments : ${remplies} hauteurs sur ${complements.length} lignes`);
  const compact = compacter(fusion, genere);
  await writeFile(COMPACT, JSON.stringify(compact));
  return { compact, avecHauteur: fusion.filter((m) => m.hauteurMm != null).length, total: fusion.length };
}

async function horsLigne() {
  const modeles = depuisBrut(JSON.parse(readFileSync(BRUT, 'utf8')) as LigneBrute[]);
  // On garde la date de la dernière extraction Wikidata
  const genere = existsSync(COMPACT) ? JSON.parse(readFileSync(COMPACT, 'utf8')).genere : new Date().toISOString();
  const { total, avecHauteur } = await construireCompact(modeles, genere);
  console.log(`→ ${COMPACT} : ${total} modèles, dont ${avecHauteur} avec une hauteur`);
}

async function main() {
  if (process.argv.includes('--hors-ligne')) return horsLigne();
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

  const avant = existsSync(BRUT) ? depuisBrut(JSON.parse(readFileSync(BRUT, 'utf8')) as LigneBrute[]) : [];
  const ecarts = comparer(avant, modeles);

  await writeFile(BRUT, serialiserBrut(versBrut(modeles)));
  const { compact, avecHauteur, total } = await construireCompact(modeles, new Date().toISOString());

  const pct = Math.round((100 * avecHauteur) / total);
  const bilan = [
    `- **${total}** modèles (compléments compris), dont **${avecHauteur}** avec une hauteur (${pct} %)`,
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
