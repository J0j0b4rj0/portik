// Construit public/data/parkings-bordeaux.json à partir des sources open data.
// Lancé en CI (GitHub Actions) et à la main : npm run data:parkings
//
// Si une source est indisponible, l'instantané existant est conservé
// (le site se déploie quand même avec les dernières données valides).
import { existsSync } from 'node:fs';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname } from 'node:path';
import type { DatasetSource, ParkingDataset } from '../../src/lib/model.ts';
import { fusionner, type DeplacementEntree, type Fusion } from './merge.ts';
import { verifierTarifs } from '../../src/lib/tarif.ts';
import { accesNonPrecise, deciderAcces, raisonNonPrecise, type SignauxBordeaux, type SignauxOSM } from '../../src/lib/restriction.ts';
import { remplacerSectionAcces, type DouteAcces } from './a-verifier.ts';
import { signauxBordeaux, telechargerBordeaux, versParking } from './sources/bordeaux.ts';
import { convertirOSM, telechargerOSM, type Bbox } from './sources/osm.ts';

const SORTIE = 'public/data/parkings-bordeaux.json';
const A_VERIFIER = 'data/a-verifier-sur-le-terrain.md';
// Emprise des 28 communes de Bordeaux Métropole (avec une petite marge)
const BBOX_BORDEAUX: Bbox = [44.7, -0.82, 45.0, -0.39];

const ci = !!process.env.GITHUB_ACTIONS;
const avertir = (m: string) => console.warn(ci ? `::warning::${m}` : `⚠ ${m}`);

async function main() {
  const maintenant = new Date().toISOString();
  let officiels, osm;
  const signauxBM = new Map<string, SignauxBordeaux>();
  try {
    console.log('Bordeaux Métropole…');
    const bruts = await telechargerBordeaux();
    officiels = bruts.map(versParking);
    for (const e of bruts) signauxBM.set(`bm:${e.gid}`, signauxBordeaux(e));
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
  const deplacements: DeplacementEntree[] = [];
  const parkings = fusionner(officiels, osm, fusions, deplacements);
  // Tarifs incohérents dans la source : signalés dans la fiche (« Tarif à vérifier »), jamais corrigés
  for (const p of parkings) {
    const v = verifierTarifs(p);
    if (v) p.tarifsAVerifier = v;
  }
  // Qui peut entrer : abonnés, résidents, clientèle, sur réservation, fermé (règles prudentes, testées).
  // Le doute ne donne pas d'étiquette : il part dans la liste à vérifier sur le terrain.
  const aujourdhui = maintenant.slice(0, 10);
  const doutesAcces: DouteAcces[] = [];
  const notesAcces: string[] = [];
  for (const p of parkings) {
    const signauxOSM = p.sources
      .filter((s) => s.id === 'osm')
      .map((s) => osm.signauxAcces?.get(s.ref))
      .filter((s): s is SignauxOSM => !!s);
    const bm = signauxBM.get(p.id) ?? null;
    const d = deciderAcces(bm, signauxOSM, aujourdhui);
    if (d.restriction) p.restriction = d.restriction;
    if (d.accesAVerifier) p.accesAVerifier = d.accesAVerifier;
    for (const raison of d.doutes) doutesAcces.push({ nom: p.nom, id: p.id, raison });
    // Rien ne dit qu'il est public : étiquette « accès non précisé », jamais le moins cher, à vérifier
    const entreeAvecHauteur = [...p.entrees, ...(p.sorties ?? [])].some((e) => e.hauteur != null);
    if (!d.restriction && !d.accesAVerifier && accesNonPrecise(bm, signauxOSM, entreeAvecHauteur)) {
      p.accesNonPrecise = true;
      doutesAcces.push({ nom: p.nom, id: p.id, raison: raisonNonPrecise(signauxOSM) });
    }
    for (const note of d.notes) notesAcces.push(`« ${p.nom} » (${p.id}) : ${note}`);
  }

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
  // Chaque entrée rattachée d'après son nom, pour repérer un rattachement bizarre dans le journal
  console.log(`  ${deplacements.length} entrée${deplacements.length > 1 ? 's' : ''} rattachée${deplacements.length > 1 ? 's' : ''} d’après ${deplacements.length > 1 ? 'leur' : 'son'} nom${deplacements.length ? ' :' : ''}`);
  for (const d of deplacements)
    console.log(`    « ${d.entree.nom} » (${d.entree.ref}) : ${d.de ? `« ${d.de.nom} » (${d.de.id})` : 'sans parking'} → « ${d.vers.nom} » (${d.vers.id}), à ${d.distanceM} m`);
  // Chaque restriction d'accès, chaque doute et chaque date dépassée
  const restreints = parkings.filter((p) => p.restriction);
  console.log(`  ${restreints.length} accès restreint${restreints.length > 1 ? 's' : ''}${restreints.length ? ' :' : ''}`);
  for (const p of restreints) {
    const r = p.restriction!;
    console.log(`    « ${p.nom} » (${p.id}) : ${r.type}${r.jusquau ? ` jusqu’au ${r.jusquau}` : ''}, selon ${r.source} : « ${r.texte} »`);
  }
  const nonPrecis = parkings.filter((p) => p.accesNonPrecise).length;
  console.log(`  ${nonPrecis} accès non précisé${nonPrecis > 1 ? 's' : ''} (OSM seul, rien ne dit qu’il est public)`);
  console.log(`  ${doutesAcces.length} accès à vérifier${doutesAcces.length ? ' :' : ''}`);
  for (const d of doutesAcces) console.log(`    « ${d.nom} » (${d.id}) : ${d.raison}`);
  for (const n of notesAcces) console.log(`    ${n}`);
  // En local seulement : la CI ne commite rien, la liste serait perdue
  if (!ci && existsSync(A_VERIFIER)) {
    const avant = await readFile(A_VERIFIER, 'utf8');
    const apres = remplacerSectionAcces(avant, doutesAcces);
    if (apres !== avant) {
      await writeFile(A_VERIFIER, apres);
      console.log(`  → ${A_VERIFIER} : section « Accès » mise à jour`);
    }
  }
  // Chaque tarif à vérifier, pour repérer une détection bizarre dans le journal
  const aVerifier = parkings.filter((p) => p.tarifsAVerifier);
  console.log(`  ${aVerifier.length} tarif${aVerifier.length > 1 ? 's' : ''} à vérifier${aVerifier.length ? ' :' : ''}`);
  for (const p of aVerifier) {
    const v = p.tarifsAVerifier!;
    const lignes = v.lignes.length ? `, ligne${v.lignes.length > 1 ? 's' : ''} ${v.lignes.join(', ')}` : '';
    console.log(`    « ${p.nom} » (${p.id}) : ${v.raison}${lignes}${v.heure ? ', sans bulle de tarif' : ''}`);
  }
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
