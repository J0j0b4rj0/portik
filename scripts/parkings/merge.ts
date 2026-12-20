// Fusion des sources : la donnée officielle (collectivité) prime,
// OSM complète (entrées, durée max, horaires, hauteur manquante) et ajoute
// les parkings couverts absents de la source officielle.
import { distance, distanceContour, similariteNoms, type Point } from '../../src/lib/geo.ts';
import type { Entree, Parking } from '../../src/lib/model.ts';
import { formatHauteur } from '../../src/lib/hauteur.ts';
import type { DonneesOSM } from './sources/osm.ts';

/** Distance max (m) entre une entrée et le contour de son parking */
export const RAYON_ENTREE = 30;
/** Rapprochement officiel ↔ OSM : distance max sans nom commun, et avec nom commun */
export const RAYON_SANS_NOM = 40;
export const RAYON_AVEC_NOM = 200;

type ParkingOSM = DonneesOSM['parkings'][number];

/** Rattache chaque entrée au parking OSM le plus proche (contour à moins de RAYON_ENTREE) */
export function rattacherEntrees(parkings: ParkingOSM[], entrees: Entree[]): void {
  for (const en of entrees) {
    let meilleur: ParkingOSM | null = null;
    let dMin = RAYON_ENTREE;
    for (const p of parkings) {
      if (Math.abs(p.lat - en.lat) > 0.01 || Math.abs(p.lon - en.lon) > 0.015) continue;
      const d = p.contour.length > 1 ? distanceContour(en, p.contour) : distance(en.lat, en.lon, p.lat, p.lon);
      if (d <= dMin) {
        dMin = d;
        meilleur = p;
      }
    }
    meilleur?.entrees.push(en);
  }
}

function score(off: Parking, osm: ParkingOSM): number | null {
  const pt: Point = { lat: off.lat, lon: off.lon };
  const d = osm.contour.length > 2 ? distanceContour(pt, osm.contour) : distance(off.lat, off.lon, osm.lat, osm.lon);
  const sim = similariteNoms(off.nom, osm.nom);
  if (d <= RAYON_SANS_NOM || (sim >= 0.5 && d <= RAYON_AVEC_NOM)) return d - sim * 100;
  return null;
}

function completer(off: Parking, osm: ParkingOSM): void {
  off.entrees = osm.entrees;
  off.dureeMax ??= osm.dureeMax;
  off.horaires ??= osm.horaires;
  off.capacite ??= osm.capacite;
  off.sources.push(...osm.sources);
  const hOsm = osm.hauteur;
  if (!hOsm) return;
  if (!off.hauteur) {
    off.hauteur = hOsm;
  } else if (hOsm.std != null && off.hauteur.std != null && Math.abs(hOsm.std - off.hauteur.std) > 0.05) {
    const note = `OpenStreetMap indique ${formatHauteur(hOsm.std)}.`;
    off.hauteur.remarque = off.hauteur.remarque ? `${off.hauteur.remarque} ${note}` : note;
  }
}

export function fusionner(officiels: Parking[], osm: DonneesOSM): Parking[] {
  rattacherEntrees(osm.parkings, osm.entrees);

  // Appariement glouton : meilleurs scores d'abord, chaque parking utilisé une fois
  const paires: { o: number; m: number; s: number }[] = [];
  officiels.forEach((off, o) =>
    osm.parkings.forEach((p, m) => {
      const s = score(off, p);
      if (s != null) paires.push({ o, m, s });
    }),
  );
  paires.sort((a, b) => a.s - b.s);
  const prisO = new Set<number>(), prisM = new Set<number>();
  for (const { o, m } of paires) {
    if (prisO.has(o) || prisM.has(m)) continue;
    prisO.add(o);
    prisM.add(m);
    completer(officiels[o], osm.parkings[m]);
  }

  const restants = osm.parkings
    .filter((_, m) => !prisM.has(m))
    .map(({ contour: _c, ...p }) => p as Parking);
  return [...officiels, ...restants].sort((a, b) => a.nom.localeCompare(b.nom, 'fr'));
}
