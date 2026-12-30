// Construit public/data/france/ (index.json et un fichier par carreau) d'après OpenStreetMap.
// Lancé le lundi ou à la main par GitHub Actions, et en local : npm run data:france
//
// Options :
//   --osm <fichier>      réponse d'Overpass déjà téléchargée (sans réseau)
//   --rapport <fichier>  où ajouter le rapport (fusions, chiffres, tailles) ; par défaut .cache/france/rapport.md
//
// Si la source est indisponible ou incomplète, les fichiers existants ne sont pas touchés.
import { existsSync } from 'node:fs';
import { appendFile, mkdir, readdir, readFile, rm, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { gzipSync } from 'node:zlib';
import type { DatasetSource, ParkingDataset } from '../../src/lib/model.ts';
import { poserAcces } from './acces.ts';
import { construireFrance, decouper, hauteurConnue, PAS, refus, type ResumeCarreau } from './france.ts';
import { rapportFrance } from './rapport-france.ts';
import { AIRE_FRANCE, BBOX_BORDEAUX, convertirOSM, telechargerOSM, type Bbox, type ElementOSM } from './sources/osm.ts';

const SORTIE = 'public/data/france';
const BORDEAUX = 'public/data/parkings-bordeaux.json';

export interface IndexFrance {
  version: 1;
  genere: string;
  pas: number;
  sources: DatasetSource[];
  /** Rectangles couverts par un autre fichier */
  exclus: { fichier: string; bbox: Bbox }[];
  nb: number;
  nbHauteur: number;
  carreaux: ResumeCarreau[];
}

const ci = !!process.env.GITHUB_ACTIONS;
const option = (nom: string) => {
  const i = process.argv.indexOf(nom);
  return i > 0 ? process.argv[i + 1] : undefined;
};
const lireJson = async <T>(f: string) => JSON.parse(await readFile(f, 'utf8')) as T;

async function main() {
  const maintenant = new Date().toISOString();
  const fichierIndex = join(SORTIE, 'index.json');
  const ancien = existsSync(fichierIndex) ? await lireJson<IndexFrance>(fichierIndex) : null;
  /** Source en panne ou réponse incomplète : rien n'est écrit, les dernières données valides restent */
  const garder = (raison: string) => {
    const m = `France : ${raison}. ${ancien ? `On garde les données du ${ancien.genere.slice(0, 10)}.` : 'Aucune donnée précédente.'}`;
    console.warn(ci ? `::warning::${m}` : `⚠ ${m}`);
    if (!ancien) process.exitCode = 1;
  };

  let osm;
  try {
    const local = option('--osm');
    console.log(local ? `OpenStreetMap (${local})…` : 'OpenStreetMap (Overpass), France…');
    osm = convertirOSM(local ? (await lireJson<{ elements: ElementOSM[] }>(local)).elements : await telechargerOSM(AIRE_FRANCE));
  } catch (e) {
    return garder(`source indisponible (${(e as Error).message})`);
  }
  // Sans les voies, entrées et sorties ne peuvent pas être triées
  if (!osm.nbVoies) return garder('réponse Overpass sans les voies des entrées');

  const resultat = construireFrance(osm, BBOX_BORDEAUX);
  const { parkings } = resultat;
  poserAcces(parkings, new Map(), osm.signauxAcces, maintenant.slice(0, 10));
  const totaux = { nb: parkings.length, nbHauteur: parkings.filter(hauteurConnue).length };
  const raison = refus(totaux, ancien);
  if (raison) return garder(raison);

  const carreaux = decouper(parkings);
  const index: IndexFrance = {
    version: 1,
    genere: maintenant,
    pas: PAS,
    sources: [
      {
        id: 'osm',
        nom: 'OpenStreetMap (via Overpass)',
        licence: 'ODbL — © contributeurs OpenStreetMap',
        url: 'https://www.openstreetmap.org/copyright',
        recupere: maintenant,
      },
    ],
    exclus: [{ fichier: 'parkings-bordeaux.json', bbox: BBOX_BORDEAUX }],
    ...totaux,
    carreaux: carreaux.map((c) => c.resume),
  };

  await mkdir(SORTIE, { recursive: true });
  const fichiers = new Map(carreaux.map((c) => [`${c.resume.id}.json`, c.contenu]));
  for (const [nom, contenu] of fichiers) await writeFile(join(SORTIE, nom), contenu);
  // Carreau devenu vide : seulement les fichiers que ce script a pu écrire
  for (const nom of await readdir(SORTIE)) if (/^-?\d+_-?\d+\.json$/.test(nom) && !fichiers.has(nom)) await rm(join(SORTIE, nom));
  // L'index en dernier : il ne désigne que des fichiers déjà écrits
  const texteIndex = JSON.stringify(index);
  await writeFile(fichierIndex, texteIndex);

  const bordeaux = existsSync(BORDEAUX) ? await lireJson<ParkingDataset>(BORDEAUX) : null;
  const poids = [...fichiers, ['index.json', texteIndex] as const].map(([nom, c]) => ({ nom, brut: Buffer.byteLength(c), gzip: gzipSync(c).length }));
  const rapport = rapportFrance(resultat, carreaux.map((c) => c.resume), poids, bordeaux, ancien);
  const fichierRapport = option('--rapport');
  if (fichierRapport) await appendFile(fichierRapport, rapport);
  else {
    const f = '.cache/france/rapport.md';
    await mkdir(dirname(f), { recursive: true });
    await writeFile(f, rapport);
    console.log(`  rapport : ${f}`);
  }
  const total = poids.reduce((s, p) => s + p.gzip, 0);
  console.log(`→ ${SORTIE} : ${totaux.nb} parkings, ${totaux.nbHauteur} avec hauteur, ${carreaux.length} carreaux, ${Math.round(total / 1024)} Ko compressés`);
  console.log(`  ${resultat.fusions.length} fusions, ${resultat.deplacements.length} entrées rattachées d’après leur nom`);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
