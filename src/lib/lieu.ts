// Lieu choisi (une ville, ou « autour de moi ») : les parkings autour, du plus proche au plus loin, tant que la
// carte n'est pas partie ailleurs. Fonctions pures ; état : lieu.svelte.ts.
import { parkingsAutour } from './carreaux.ts';
import { distance, type Point } from './geo.ts';
import type { Parking } from './model.ts';

export interface Lieu extends Point {
  type: 'ville' | 'moi';
  /** « Poitiers », « Autour de moi » */
  nom: string;
  /** « Vienne (86) » : plusieurs communes ont le même nom */
  detail?: string;
}

/** Rayon autour du lieu (m), élargi tant qu'il y a trop peu de parkings */
export const RAYONS_LIEU = [5_000, 10_000, 20_000, 30_000];
/** Nombre de parkings en dessous duquel on cherche plus loin */
export const MIN_PARKINGS = 5;
/** Le nom du lieu reste dans le bandeau tant que le centre de la carte est à moins de cette distance (m) */
export const PORTEE_NOM = 5_000;

export interface AutourDuLieu {
  parkings: Parking[];
  rayon: number;
}

/**
 * Parkings autour du lieu, le plus proche d'abord.
 * @param compte parkings qui comptent pour élargir le rayon (pas ceux masqués par défaut)
 */
export function autourDuLieu(parkings: Parking[], lieu: Point, compte: (p: Parking) => boolean = () => true): AutourDuLieu {
  let r: AutourDuLieu = { parkings: [], rayon: 0 };
  for (const rayon of RAYONS_LIEU) {
    r = { parkings: parkingsAutour(parkings, lieu, rayon), rayon };
    if (r.parkings.filter(compte).length >= MIN_PARKINGS) break;
  }
  return r;
}

const ecart = (a: Point, b: Point) => distance(a.lat, a.lon, b.lat, b.lon);

/** Au-delà (m), la carte montre un autre endroit, même si les parkings du lieu ont été cherchés plus loin */
const PORTEE_MAX = 10_000;
/** La carte est partie loin du lieu : il ne vaut plus */
export const lieuQuitte = (lieu: Point, centre: Point, rayon: number) =>
  ecart(lieu, centre) > Math.min(PORTEE_MAX, Math.max(rayon, PORTEE_NOM));

/** Nom à montrer dans le bandeau : null dès que la carte montre un autre endroit que le lieu */
export const nomDuLieu = (lieu: Lieu | null, centre: Point | null) =>
  lieu && (!centre || ecart(lieu, centre) <= PORTEE_NOM) ? lieu.nom : null;

/** Lieu relu du téléphone ; null s'il est absent ou abîmé */
export function lireLieu(x: unknown): Lieu | null {
  const l = x as Lieu | null | undefined;
  if (l?.type !== 'ville' || typeof l.nom !== 'string' || !l.nom) return null;
  if (typeof l.lat !== 'number' || typeof l.lon !== 'number' || !(Math.abs(l.lat) <= 85) || !(Math.abs(l.lon) <= 180)) return null;
  return { type: 'ville', nom: l.nom, ...(typeof l.detail === 'string' ? { detail: l.detail } : {}), lat: l.lat, lon: l.lon };
}
