// Construit public/data/france/ (index.json et un fichier par carreau) d'après OpenStreetMap, complété par les données
// ouvertes de villes et de gérants (sources/villes.ts).
// Lancé le lundi ou à la main par GitHub Actions, et en local : npm run data:france
//
// Options :
//   --osm <fichier>      réponse d'Overpass déjà téléchargée (sans réseau)
//   --villes <dossier>   exports déjà téléchargés des villes : paris.json, saemes.json (sans réseau)
//                        et indigo.zip
//   --rapport <fichier>  où ajouter le rapport (fusions, chiffres, tailles) ; par défaut .cache/france/rapport.md
//
// Si OpenStreetMap est indisponible ou incomplet, les fichiers existants ne sont pas touchés. Si c'est une ville, ses
// dernières fiches valides servent : elles sont gardées dans villes.json, à côté des données (branche donnees-france),
// qui n'est pas publié avec l'appli.
import { existsSync } from 'node:fs';
import { appendFile, mkdir, readdir, readFile, rm, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { gzipSync } from 'node:zlib';
import { PAS, type IndexFrance } from '../../src/lib/carreaux.ts';
import type { Parking, ParkingDataset } from '../../src/lib/model.ts';
import { poserAcces } from './acces.ts';
import { construireFrance, decouper, hauteurConnue, refus } from './france.ts';
import { rapportFrance } from './rapport-france.ts';
import { rapprocherVilles } from './rapprocher.ts';
import { rapprocherIndigo } from './rapprocher-indigo.ts';
import { lireArchive, refusIndigo, SOURCE_INDIGO, telechargerIndigo, type FicheIndigo } from './sources/indigo.ts';
import { lireVille, refusVille, SOURCES_VILLES, telechargerVille, type FicheVille, type SourceVille } from './sources/villes.ts';
import { AIRE_FRANCE, BBOX_BORDEAUX, convertirOSM, telechargerOSM, type ElementOSM } from './sources/osm.ts';

const SORTIE = 'public/data/france';
/** Dernières fiches valides de chaque ville */
const VILLES = join(SORTIE, 'villes.json');
const BORDEAUX = 'public/data/parkings-bordeaux.json';

const ci = !!process.env.GITHUB_ACTIONS;
const option = (nom: string) => {
  const i = process.argv.indexOf(nom);
  return i > 0 ? process.argv[i + 1] : undefined;
};
const lireJson = async <T>(f: string) => JSON.parse(await readFile(f, 'utf8')) as T;
const avertir = (m: string) => console.warn(ci ? `::warning::${m}` : `⚠ ${m}`);

type Fiches<F> = { recupere: string; fiches: F[] };
type MemoireVilles = Partial<Record<SourceVille, Fiches<FicheVille>>> & { indigo?: Fiches<FicheIndigo> };

/** Fiches de chaque ville et d'Indigo, fraîches ou, à défaut, les dernières valides avec leur date */
async function chargerVilles(maintenant: string): Promise<MemoireVilles> {
  const memoire: MemoireVilles = existsSync(VILLES) ? await lireJson<MemoireVilles>(VILLES) : {};
  const dossier = option('--villes');
  const charger = async <F>(nom: string, ancien: Fiches<F> | undefined, lire: () => Promise<F[]>, refuser: (fiches: F[], anciennes: F[] | null) => string | null) => {
    try {
      const fiches = await lire();
      const raison = refuser(fiches, ancien?.fiches ?? null);
      if (raison) throw new Error(raison);
      return { recupere: maintenant, fiches };
    } catch (e) {
      avertir(`${nom} : ${(e as Error).message}. ${ancien ? `On garde les fiches du ${ancien.recupere.slice(0, 10)}.` : 'Aucune fiche précédente, génération sans cette source.'}`);
      return ancien;
    }
  };
  await Promise.all([
    ...(Object.keys(SOURCES_VILLES) as SourceVille[]).map(async (id) => {
      memoire[id] = await charger(SOURCES_VILLES[id].source.nom, memoire[id], async () => (dossier ? lireVille(id, await lireJson(join(dossier, `${id}.json`))) : telechargerVille(id)), refusVille);
    }),
    (async () => {
      memoire.indigo = await charger(SOURCE_INDIGO.nom, memoire.indigo, async () => (dossier ? lireArchive(await readFile(join(dossier, 'indigo.zip'))) : telechargerIndigo()), refusIndigo);
    })(),
  ]);
  return memoire;
}

async function main() {
  const maintenant = new Date().toISOString();
  const fichierIndex = join(SORTIE, 'index.json');
  const ancien = existsSync(fichierIndex) ? await lireJson<IndexFrance>(fichierIndex) : null;
  /** Source en panne ou réponse incomplète : rien n'est écrit, les dernières données valides restent */
  const garder = (raison: string) => {
    avertir(`France : ${raison}. ${ancien ? `On garde les données du ${ancien.genere.slice(0, 10)}.` : 'Aucune donnée précédente.'}`);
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
  const villes = await chargerVilles(maintenant);
  const contoursDe = (p: Parking) => p.sources.map((s) => resultat.contours.get(s.ref) ?? []);
  const complement = rapprocherVilles(
    resultat.parkings,
    (Object.keys(SOURCES_VILLES) as SourceVille[]).flatMap((id) => villes[id]?.fiches ?? []),
    contoursDe,
    resultat.entreesLibres,
  );
  // Indigo en dernier : sa hauteur n'est pas datée, elle ne sert que si elle manque ou si elle est plus basse
  const indigo = rapprocherIndigo(complement.parkings, villes.indigo?.fiches ?? [], contoursDe, complement.abonnes.map((a) => a.fiche), new Set(complement.restrictions.keys()));
  const { parkings } = indigo;
  poserAcces(parkings, new Map(), osm.signauxAcces, maintenant.slice(0, 10), complement.restrictions);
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
      ...(Object.keys(SOURCES_VILLES) as SourceVille[]).flatMap((id) => (villes[id] ? [{ ...SOURCES_VILLES[id].source, recupere: villes[id].recupere }] : [])),
      ...(villes.indigo ? [{ ...SOURCE_INDIGO, recupere: villes.indigo.recupere }] : []),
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
  await writeFile(VILLES, JSON.stringify(villes));
  // L'index en dernier : il ne désigne que des fichiers déjà écrits
  const texteIndex = JSON.stringify(index);
  await writeFile(fichierIndex, texteIndex);

  const bordeaux = existsSync(BORDEAUX) ? await lireJson<ParkingDataset>(BORDEAUX) : null;
  const poids = [...fichiers, ['index.json', texteIndex] as const].map(([nom, c]) => ({ nom, brut: Buffer.byteLength(c), gzip: gzipSync(c).length }));
  const rapport = rapportFrance(resultat, complement, indigo, carreaux.map((c) => c.resume), poids, bordeaux, ancien);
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
  console.log(`  villes : ${complement.rapprochements.length} parkings rapprochés, ${complement.nouveaux.length} ajoutés, ${complement.douteux.length} douteux`);
  console.log(`  Indigo : ${indigo.completes.length} hauteurs ajoutées, ${indigo.abaisses.length} abaissées, ${indigo.douteux.length} douteux, ${indigo.absents.length} absents de Portik (pas encore ajoutés)`);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
