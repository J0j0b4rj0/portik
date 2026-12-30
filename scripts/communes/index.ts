// Construit data/communes.json : les communes de métropole, pour la recherche d'une ville. À relancer une fois
// par an, après la mise à jour du code officiel géographique : npm run data:communes
//
// Noms et populations : INSEE ; positions : mairies d'ADMIN EXPRESS (IGN) ; le tout servi par l'API Découpage
// administratif (geo.api.gouv.fr). Licence Ouverte 2.0. La mairie, pas le centre géométrique : à Arles, il
// tombe à 15 km de la ville.
import { writeFile } from 'node:fs/promises';
import { gzipSync } from 'node:zlib';
import type { FichierCommunes } from '../../src/lib/communes.ts';

const API = 'https://geo.api.gouv.fr';
const SORTIE = 'data/communes.json';

interface CommuneApi {
  nom: string;
  codeDepartement: string;
  population?: number;
  mairie?: { coordinates: [lon: number, lat: number] };
}

async function lire<T>(chemin: string): Promise<T> {
  const rep = await fetch(`${API}/${chemin}`, { signal: AbortSignal.timeout(60_000) });
  if (!rep.ok) throw new Error(`${API}/${chemin} : ${rep.status}`);
  return (await rep.json()) as T;
}

const [communes, departements] = await Promise.all([
  lire<CommuneApi[]>('communes?fields=nom,mairie,codeDepartement,population&format=json'),
  lire<{ code: string; nom: string }[]>('departements?fields=nom,code'),
]);
// Codes à trois chiffres (971…) : outre-mer, sans parkings dans Portik
const metropole = communes.filter((c) => c.codeDepartement?.length === 2 && c.mairie);
if (metropole.length < 34_000) throw new Error(`Réponse incomplète : ${metropole.length} communes. ${SORTIE} n’est pas modifié.`);

// La plus peuplée d'abord : c'est l'ordre des propositions. Trois décimales : une centaine de mètres
const lignes = metropole
  .sort((a, b) => (b.population ?? 0) - (a.population ?? 0) || a.nom.localeCompare(b.nom, 'fr'))
  .map((c) => [c.nom, c.codeDepartement, +c.mairie!.coordinates[1].toFixed(3), +c.mairie!.coordinates[0].toFixed(3)].join(';'));
const fichier: FichierCommunes = {
  version: 1,
  recupere: new Date().toISOString().slice(0, 10),
  departements: Object.fromEntries(departements.filter((d) => d.code.length === 2).map((d) => [d.code, d.nom])),
  communes: lignes.join('\n'),
};
const texte = JSON.stringify(fichier);
await writeFile(SORTIE, texte + '\n');
console.log(`→ ${SORTIE} : ${lignes.length} communes, ${Math.round(gzipSync(texte).length / 1024)} Ko compressés`);
