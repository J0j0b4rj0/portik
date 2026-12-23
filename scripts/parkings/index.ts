// Construit public/data/parkings-bordeaux.json à partir des sources open data.
// Lancé en CI (GitHub Actions) et à la main : npm run data:parkings
//
// Si une source est indisponible, l'instantané existant est conservé
// (le site se déploie quand même avec les dernières données valides).
import { existsSync } from 'node:fs';
import { mkdir, writeFile } from 'node:fs/promises';
import { dirname } from 'node:path';
import type { DatasetSource, ParkingDataset } from '../../src/lib/model.ts';
import { fusionner, type Fusion } from './merge.ts';
import { telechargerBordeaux, versParking } from './sources/bordeaux.ts';
import { convertirOSM, telechargerOSM, type Bbox } from './sources/osm.ts';

const SORTIE = 'public/data/parkings-bordeaux.json';
// Emprise des 28 communes de Bordeaux Métropole (avec une petite marge)
const BBOX_BORDEAUX: Bbox = [44.7, -0.82, 45.0, -0.39];

const ci = !!process.env.GITHUB_ACTIONS;
const avertir = (m: string) => console.warn(ci ? `::warning::${m}` : `⚠ ${m}`);

async function main() {
  const maintenant = new Date().toISOString();
  let officiels, osm;
  try {
    console.log('Bordeaux Métropole…');
    officiels = (await telechargerBordeaux()).map(versParking);
    console.log(`  ${officiels.length} parkings`);
    console.log('OpenStreetMap (Overpass)…');
    osm = convertirOSM(await telechargerOSM(BBOX_BORDEAUX));
    console.log(`  ${osm.parkings.length} parkings couverts ou limités en hauteur, ${osm.entrees.length} entrées, ${osm.nbVoies} voies`);
    // Sans les voies, entrées et sorties ne peuvent pas être triées : on ne publie pas des
    // entrées non triées, on garde les dernières bonnes données
    if (osm.entrees.length && !osm.nbVoies) throw new Error('réponse Overpass sans les voies des entrées');
  } catch (e) {
    const msg = `Source indisponible (${(e as Error).message}).`;
    if (existsSync(SORTIE)) {
      avertir(`${msg} On garde l'instantané existant ${SORTIE}.`);
      return;
    }
    throw e;
  }

  const sources: DatasetSource[] = [
    {
      id: 'bordeaux-metropole',
      nom: 'Bordeaux Métropole — Parkings hors voirie',
      licence: 'Licence Ouverte (Etalab)',
      url: 'https://opendata.bordeaux-metropole.fr/explore/dataset/st_park_p/',
      recupere: maintenant,
    },
    {
      id: 'osm',
      nom: 'OpenStreetMap (via Overpass)',
      licence: 'ODbL — © contributeurs OpenStreetMap',
      url: 'https://www.openstreetmap.org/copyright',
      recupere: maintenant,
    },
  ];
  const fusions: Fusion[] = [];
  const parkings = fusionner(officiels, osm, fusions);
  const dataset: ParkingDataset = { zone: 'Bordeaux Métropole', genere: maintenant, sources, parkings };

  await mkdir(dirname(SORTIE), { recursive: true });
  await writeFile(SORTIE, JSON.stringify(dataset));
  const avecHauteur = parkings.filter((p) => p.hauteur).length;
  const avecEntree = parkings.filter((p) => p.entrees.length).length;
  const nbSorties = parkings.reduce((n, p) => n + (p.sorties?.length ?? 0), 0);
  const nbAVerifier = parkings.reduce((n, p) => n + p.entrees.filter((e) => e.aVerifier).length, 0);
  console.log(`→ ${SORTIE} : ${parkings.length} parkings, ${avecHauteur} avec hauteur, ${avecEntree} avec entrée OSM`);
  console.log(`  ${nbSorties} sorties reconnues (retirées des entrées), ${nbAVerifier} entrées à vérifier`);
  // Chaque fusion de doublons, pour repérer une fusion bizarre dans le journal de GitHub Actions
  console.log(`  ${fusions.length} doublon${fusions.length > 1 ? 's' : ''} fusionné${fusions.length > 1 ? 's' : ''}${fusions.length ? ' :' : ''}`);
  for (const f of fusions)
    console.log(`    « ${f.absorbe.nom} » (${f.absorbe.id}) → « ${f.garde.nom} » (${f.garde.id}), à ${f.distanceM} m`);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
