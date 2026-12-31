// Commune de chaque parking, pour la recherche web des tarifs : géocodage inverse de la Géoplateforme (IGN, Base
// Adresse Nationale, Licence Ouverte 2.0), un seul envoi pour tous les parkings dont on ne la connaît pas encore.
import type { Point } from '../../src/lib/geo.ts';

const SERVICE = 'https://data.geopf.fr/geocodage/reverse/csv';

/** Réponse du service : « id,lat,lon,result_city », la commune entre guillemets si elle contient une virgule */
export function lireVilles(csv: string): Map<string, string> {
  const villes = new Map<string, string>();
  for (const ligne of csv.split(/\r?\n/).slice(1)) {
    const m = /^([^,]+),[^,]*,[^,]*,(.*)$/.exec(ligne);
    const ville = m?.[2].replace(/^"(.*)"$/, '$1').replace(/""/g, '"').trim();
    if (m && ville) villes.set(m[1], ville);
  }
  return villes;
}

export async function chercherVilles(points: (Point & { id: string })[]): Promise<Map<string, string>> {
  if (!points.length) return new Map();
  const corps = new FormData();
  const lignes = points.map((p) => `${p.id},${p.lat},${p.lon}`);
  corps.set('data', new Blob([['id,lat,lon', ...lignes].join('\n')], { type: 'text/csv' }), 'points.csv');
  corps.set('result_columns', 'result_city');
  const rep = await fetch(SERVICE, { method: 'POST', body: corps, signal: AbortSignal.timeout(180_000) });
  if (!rep.ok) throw new Error(`HTTP ${rep.status}`);
  return lireVilles(await rep.text());
}
