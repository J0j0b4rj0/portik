// Construit public/data/parkings-bordeaux.json à partir des sources open data.
// Lancé en CI (GitHub Actions) et à la main : npm run data:parkings
//
// Si une source est indisponible, l'instantané existant est conservé
// (le site se déploie quand même avec les dernières données valides).
import { existsSync } from 'node:fs';
import { mkdir, writeFile } from 'node:fs/promises';
import { dirname } from 'node:path';
import type { DatasetSource, ParkingDataset } from '../../src/lib/model.ts';
import { fusionner } from './merge.ts';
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
    console.log(`  ${osm.parkings.length} parkings couverts ou limités en hauteur, ${osm.entrees.length} entrées`);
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
  const parkings = fusionner(officiels, osm);
  const dataset: ParkingDataset = { zone: 'Bordeaux Métropole', genere: maintenant, sources, parkings };

  await mkdir(dirname(SORTIE), { recursive: true });
  await writeFile(SORTIE, JSON.stringify(dataset));
  const avecHauteur = parkings.filter((p) => p.hauteur).length;
  const avecEntree = parkings.filter((p) => p.entrees.length).length;
  console.log(`→ ${SORTIE} : ${parkings.length} parkings, ${avecHauteur} avec hauteur, ${avecEntree} avec entrée OSM`);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
