// Complète les parkings publiés (Bordeaux et France) : commune de chacun, et ce que vaut le lien vers son site.
// Lancé après les données de France, le lundi ou à la main : npm run data:liens
//
// Options :
//   --hors-ligne         applique seulement ce qu'on sait déjà (déploiement à chaque push)
//   --rapport <fichier>  où ajouter le rapport ; par défaut .cache/liens/rapport.md
//
// La mémoire d'une semaine à l'autre est dans public/data/france/suivi.json, avec les données de France (branche
// donnees-france). Elle n'est pas publiée avec l'appli.
import { existsSync } from 'node:fs';
import { appendFile, mkdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import type { IndexFrance } from '../../src/lib/carreaux.ts';
import { urlSure } from '../../src/lib/liens.ts';
import type { Parking, ParkingDataset } from '../../src/lib/model.ts';
import { decouper } from '../parkings/france.ts';
import { genrePublie, plusMontre, recent, suivre, visiteAnormale, type SuiviLien } from './regles.ts';
import { chercherVilles } from './villes.ts';
import { visiterTous } from './visite.ts';

const FRANCE = 'public/data/france';
const BORDEAUX = 'public/data/parkings-bordeaux.json';
const SUIVI = join(FRANCE, 'suivi.json');

interface Suivi {
  version: 1;
  liens: Record<string, SuiviLien>;
  /** Commune par parking, avec l'endroit où elle a été cherchée : un parking déplacé est cherché de nouveau */
  villes: Record<string, [lat: number, lon: number, ville: string]>;
}

const ci = !!process.env.GITHUB_ACTIONS;
const avertir = (m: string) => console.warn(ci ? `::warning::${m}` : `⚠ ${m}`);
const option = (nom: string) => {
  const i = process.argv.indexOf(nom);
  return i > 0 ? process.argv[i + 1] : undefined;
};
const lireJson = async <T>(f: string) => JSON.parse(await readFile(f, 'utf8')) as T;

async function main() {
  const horsLigne = process.argv.includes('--hors-ligne');
  const jour = new Date().toISOString().slice(0, 10);
  const suivi: Suivi = existsSync(SUIVI) ? await lireJson<Suivi>(SUIVI) : { version: 1, liens: {}, villes: {} };
  const bordeaux = await lireJson<ParkingDataset>(BORDEAUX);
  const fichierIndex = join(FRANCE, 'index.json');
  const index = existsSync(fichierIndex) ? await lireJson<IndexFrance>(fichierIndex) : null;
  const france: Parking[] = [];
  for (const c of index?.carreaux ?? []) france.push(...(await lireJson<{ parkings: Parking[] }>(join(FRANCE, `${c.id}.json`))).parkings);
  const tous = [...bordeaux.parkings, ...france];

  // Communes
  const connue = (p: Parking) => {
    const v = suivi.villes[p.id];
    return v && Math.abs(v[0] - p.lat) < 1e-3 && Math.abs(v[1] - p.lon) < 1e-3 ? v[2] : undefined;
  };
  if (!horsLigne) {
    const aChercher = tous.filter((p) => !connue(p));
    try {
      const villes = await chercherVilles(aChercher);
      for (const p of aChercher) if (villes.has(p.id)) suivi.villes[p.id] = [p.lat, p.lon, villes.get(p.id)!];
      console.log(`Communes : ${aChercher.length} cherchées, ${villes.size} trouvées`);
    } catch (e) {
      avertir(`Communes : service indisponible (${(e as Error).message}). On garde celles qu'on connaît.`);
    }
  }

  // Liens
  const parUrl = new Map<string, Parking[]>();
  for (const p of tous) {
    const u = urlSure(p.url);
    if (u) (parUrl.get(u) ?? parUrl.set(u, []).get(u)!).push(p);
  }
  if (!horsLigne) {
    const aVisiter = [...parUrl.keys()].filter((u) => !recent(suivi.liens[u], jour));
    console.log(`Liens : ${parUrl.size} différents, ${aVisiter.length} à visiter…`);
    const vus = await visiterTous(aVisiter);
    if (visiteAnormale([...vus.values()])) avertir('Liens : trop de sites sans réponse, visite ignorée.');
    else for (const [u, o] of vus) suivi.liens[u] = suivre(suivi.liens[u], o, jour);
    // Liens et parkings disparus des données : oubliés
    for (const u of Object.keys(suivi.liens)) if (!parUrl.has(u)) delete suivi.liens[u];
    const ids = new Set(tous.map((p) => p.id));
    for (const id of Object.keys(suivi.villes)) if (!ids.has(id)) delete suivi.villes[id];
  }

  for (const p of tous) {
    const ville = connue(p);
    if (ville) p.ville = ville;
    const u = urlSure(p.url);
    // Jamais visité : rien n'est dit (un lien déjà classé dans l'instantané de secours le reste)
    if (u && suivi.liens[u]) p.lien = genrePublie(suivi.liens[u]);
    // Mort deux semaines de suite : retiré des données publiées. La source le redonne à la génération suivante, où il
    // est visité de nouveau
    if (u && suivi.liens[u]?.confirme) p.url = null;
  }
  await writeFile(BORDEAUX, JSON.stringify(bordeaux));
  if (index) {
    const carreaux = decouper(france);
    for (const c of carreaux) await writeFile(join(FRANCE, `${c.resume.id}.json`), c.contenu);
    await writeFile(fichierIndex, JSON.stringify({ ...index, carreaux: carreaux.map((c) => c.resume) }));
    if (!horsLigne) await writeFile(SUIVI, JSON.stringify(suivi));
  }

  const nb = (f: (p: Parking) => unknown) => tous.filter(f).length;
  console.log(
    `→ ${nb((p) => p.ville)} parkings sur ${tous.length} avec leur commune ; liens : ${nb((p) => p.lien === 'tarifs')} vers des tarifs, ${nb((p) => p.lien === 'site')} vers un site, ${nb((p) => p.lien === 'mort')} introuvables`,
  );
  if (horsLigne) return;
  const rapport = rapportLiens(parUrl, suivi.liens);
  const fichier = option('--rapport');
  if (fichier) return appendFile(fichier, rapport);
  await mkdir('.cache/liens', { recursive: true });
  await writeFile('.cache/liens/rapport.md', rapport);
  console.log('  rapport : .cache/liens/rapport.md');
}

function rapportLiens(parUrl: Map<string, Parking[]>, liens: Record<string, SuiviLien>): string {
  const cellule = (s: string) => s.replace(/\|/g, '\\|').replace(/\s+/g, ' ').trim();
  const groupes: [string, (s: SuiviLien) => boolean][] = [
    ['Retirés : morts deux semaines de suite', (s) => !!s.confirme],
    ['Introuvables : plus de bouton, lien gardé dans les données', (s) => plusMontre(s) && !s.confirme],
    ['Le site refuse les robots, bouton gardé', (s) => s.etat === 'bloque'],
    ['Sans réponse, bouton gardé', (s) => s.etat === 'indecis' && !plusMontre(s)],
    ['« Voir les tarifs »', (s) => s.etat === 'vivant' && s.genre === 'tarifs'],
    ['« Site du parking »', (s) => s.etat === 'vivant' && s.genre === 'site'],
  ];
  const l = ['', '# Liens vers les sites des parkings', ''];
  for (const [titre, f] of groupes) {
    const urls = [...parUrl].filter(([u]) => liens[u] && f(liens[u]));
    l.push(`## ${titre} (${urls.length})`, '', ...(urls.length ? ['| Lien | Réponse | Parkings |', '|---|---|---|'] : []));
    for (const [u, ps] of urls) l.push(`| ${cellule(u)} | ${liens[u].detail ?? ''} | ${ps.slice(0, 3).map((p) => cellule(`${p.nom}${p.ville ? ` (${p.ville})` : ''}`)).join(', ')}${ps.length > 3 ? ` et ${ps.length - 3} autres` : ''} |`);
    l.push('');
  }
  return l.join('\n') + '\n';
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
