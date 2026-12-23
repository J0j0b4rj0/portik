// Entrée ou sortie ? Un nœud amenity=parking_entrance d'OSM ne dit pas dans quel sens on le
// franchit (aucun tag « sortie » à Bordeaux). On le déduit des voies à sens unique qui y passent,
// avec deux indices seulement :
//  - le contour OSM du parking : le trafic va-t-il vers l'intérieur ou vers l'extérieur ?
//  - la pente, pour un parking souterrain : on y entre en descendant, on en sort en montant.
// La distance au centre du parking n'est PAS un indice : le point officiel est parfois loin
// des entrées (Gambetta, Pey Berland se retrouvaient « sorties » à tort).
import type { Point } from '../../src/lib/geo.ts';

export type Sens = 'entree' | 'sortie' | 'doute' | 'inconnu';

/** Voie OSM qui passe par le nœud, telle que renvoyée par Overpass (out geom) */
export interface VoieOSM {
  tags: Record<string, string>;
  /** Identifiants des nœuds, dans l'ordre du tracé */
  noeuds: number[];
  /** Coordonnées des nœuds, même ordre */
  geometrie: Point[];
}

/** Voies où roulent les voitures (les allées piétonnes et cyclables ne disent rien du sens) */
const VOITURES = /^(service|residential|unclassified|tertiary|secondary|primary|living_street|road|trunk|motorway|[a-z]+_link)$/;

function dedans(p: Point, contour: Point[]): boolean {
  let c = false;
  for (let i = 0, j = contour.length - 1; i < contour.length; j = i++) {
    const a = contour[i], b = contour[j];
    if (a.lat > p.lat !== b.lat > p.lat && p.lon < ((b.lon - a.lon) * (p.lat - a.lat)) / (b.lat - a.lat) + a.lon) c = !c;
  }
  return c;
}

/** Sens de circulation sur la voie : 1 dans l'ordre du tracé, -1 à l'envers, 0 double sens */
function sensUnique(tags: Record<string, string>): number {
  if (['yes', '1', 'true'].includes(tags.oneway)) return 1;
  if (tags.oneway === '-1' || tags.oneway === 'reverse') return -1;
  return 0;
}

/** Pente dans l'ordre du tracé : 1 monte, -1 descend, 0 inconnue */
function pente(tags: Record<string, string>): number {
  const i = (tags.incline ?? '').trim();
  if (i === 'up' || /^\d/.test(i)) return 1;
  if (i === 'down' || /^-\d/.test(i)) return -1;
  return 0;
}

/**
 * Sens d'un point d'entrée de parking.
 * @param contour contour OSM du parking (vide s'il n'est connu que par un point)
 * @param souterrain parking souterrain : la pente devient un indice
 */
export function sensEntree(noeud: number, position: Point, voies: VoieOSM[], contour: Point[], souterrain: boolean): Sens {
  const indices: ('entre' | 'sort')[] = [];
  for (const v of voies) {
    if (!VOITURES.test(v.tags.highway ?? '')) continue;
    const sens = sensUnique(v.tags);
    if (!sens) continue;
    const i = v.noeuds.indexOf(noeud);
    if (i < 0) continue;
    // Points dans l'ordre où roulent les voitures
    const pts = sens === 1 ? v.geometrie : [...v.geometrie].reverse();
    const k = sens === 1 ? i : pts.length - 1 - i;
    const montee = pente(v.tags) * sens; // > 0 : le trafic monte
    for (const cote of ['amont', 'aval'] as const) {
      const voisin = cote === 'amont' ? pts[k - 1] : pts[k + 1];
      if (!voisin) continue;
      if (contour.length > 2) {
        // Milieu du tronçon voisin : à l'intérieur en aval, ou à l'extérieur en amont, on entre
        const milieu = { lat: (position.lat + voisin.lat) / 2, lon: (position.lon + voisin.lon) / 2 };
        indices.push(dedans(milieu, contour) === (cote === 'aval') ? 'entre' : 'sort');
      }
      if (souterrain && montee) indices.push(montee < 0 ? 'entre' : 'sort');
    }
  }
  if (!indices.length) return 'inconnu';
  const differents = new Set(indices);
  if (differents.size > 1) return 'doute';
  return differents.has('sort') ? 'sortie' : 'entree';
}
