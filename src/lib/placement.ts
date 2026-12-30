/**
 * Ordre de placement des pastilles de hauteur quand la place manque sur la carte.
 *
 * À verdict égal, MapLibre départageait deux voisines d'après l'ordre interne de sa source, qui change
 * dès que d'autres parkings sont chargés, même très loin. Ici, l'ordre ne dépend que des voisines :
 * d'abord la pastille qui en a le moins, pour en montrer le plus possible, puis l'ordre des données.
 */
export interface APlacer {
  lat: number;
  lon: number;
  /** Rang du verdict : passe avant tout le reste */
  rang: number;
}

/** Deux pastilles plus proches que cela se gênent au zoom 14, le plus serré (m, est-ouest et nord-sud) */
const GENE_EO = 120;
const GENE_NS = 60;
const METRES_PAR_DEGRE = 111_320;

/** Clé de chaque pastille : la plus petite est placée en premier. Moins de 10 000 pastilles à la fois. */
export function ordrePlacement(liste: APlacer[]): number[] {
  const dLat = GENE_NS / METRES_PAR_DEGRE;
  // Du sud au nord : seules les suivantes, à moins de 60 m, sont à comparer
  const parLat = liste.map((_, i) => i).sort((a, b) => liste[a].lat - liste[b].lat);
  const voisines = new Array<number>(liste.length).fill(0);
  for (let a = 0; a < parLat.length; a++) {
    const p = liste[parLat[a]];
    const dLon = GENE_EO / (METRES_PAR_DEGRE * Math.cos((p.lat * Math.PI) / 180));
    for (let b = a + 1; b < parLat.length && liste[parLat[b]].lat - p.lat < dLat; b++) {
      if (Math.abs(liste[parLat[b]].lon - p.lon) >= dLon) continue;
      voisines[parLat[a]]++;
      voisines[parLat[b]]++;
    }
  }
  // Le rang, puis les voisines (9 au plus), puis la place dans les données : tient dans un flottant 32 bits
  return liste.map(({ rang }, i) => rang + Math.min(voisines[i], 9) / 10 + Math.min(i, 9999) / 100_000);
}
