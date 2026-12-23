// Destinations d'un itinéraire vers un parking : ses entrées véhicules repérées sur
// OpenStreetMap, sinon sa position. Fonctions pures.
import { distance, type Point } from './geo.ts';
import type { Parking } from './model.ts';

export interface Destination {
  lat: number;
  lon: number;
  libelle: string;
  /** false : position du parking, faute d'entrée repérée */
  estEntree: boolean;
  /** Hauteur affichée à l'entrée (m), si connue */
  hauteur?: number | null;
  /** Sens incertain : peut-être une sortie */
  aVerifier?: boolean;
  /** Distance depuis la position de l'utilisateur (m), si elle est connue */
  distanceM?: number;
}

/** En dessous, l'entrée est au centre du parking : pas d'orientation à donner */
const DISTANCE_ORIENTATION = 20;
const DIRECTIONS = ['nord', 'nord-est', 'est', 'sud-est', 'sud', 'sud-ouest', 'ouest', 'nord-ouest'];

/** Orientation d'un point vu depuis un autre (« nord-est ») */
export function orientation(depuis: Point, vers: Point): string {
  const k = Math.cos((depuis.lat * Math.PI) / 180);
  const angle = (Math.atan2((vers.lon - depuis.lon) * k, vers.lat - depuis.lat) * 180) / Math.PI;
  return DIRECTIONS[Math.round(((angle + 360) % 360) / 45) % 8];
}

export function destinationsDe(p: Parking, position: Point | null = null): Destination[] {
  const avecDistance = (d: Destination): Destination =>
    position ? { ...d, distanceM: Math.round(distance(position.lat, position.lon, d.lat, d.lon)) } : d;

  if (!p.entrees.length) {
    return [avecDistance({ lat: p.lat, lon: p.lon, libelle: 'Position du parking', estEntree: false })];
  }
  const liste = p.entrees.map((e) => {
    const nom = e.nom?.trim();
    const libelle =
      nom && nom !== p.nom
        ? nom
        : distance(p.lat, p.lon, e.lat, e.lon) >= DISTANCE_ORIENTATION
          ? `Entrée ${orientation(p, e)}`
          : 'Entrée';
    return avecDistance({ lat: e.lat, lon: e.lon, libelle, estEntree: true, hauteur: e.hauteur ?? null, aVerifier: !!e.aVerifier });
  });
  // Libellés en double : numérotés (« Entrée nord 1 », « Entrée nord 2 »)
  const compte = new Map<string, number>();
  for (const d of liste) compte.set(d.libelle, (compte.get(d.libelle) ?? 0) + 1);
  const rang = new Map<string, number>();
  for (const d of liste) {
    if (compte.get(d.libelle)! > 1) {
      const n = (rang.get(d.libelle) ?? 0) + 1;
      rang.set(d.libelle, n);
      d.libelle = `${d.libelle} ${n}`;
    }
  }
  return position ? liste.sort((a, b) => a.distanceM! - b.distanceM!) : liste;
}

/** « à 120 m », « à 1,2 km » */
export function formatDistance(m: number): string {
  if (m < 1000) return `à ${Math.max(10, Math.round(m / 10) * 10)} m`;
  return `à ${(m / 1000).toLocaleString('fr-FR', { maximumFractionDigits: m < 10_000 ? 1 : 0 })} km`;
}

/**
 * Destination dans une phrase : le nom d'une entrée est gardé tel quel (« Vers Salinières »),
 * seul le mot « Entrée » des libellés est mis en minuscule (« Vers l’entrée nord »).
 */
export function phraseVers(libelle: string): string {
  return /^entrée\b/i.test(libelle) ? `Vers l’e${libelle.slice(1)}` : `Vers ${libelle}`;
}
