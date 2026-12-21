// Dernière position connue de l'utilisateur, quand il a activé la localisation sur la
// carte. Portik ne la demande jamais de lui-même ; elle reste sur le téléphone.
import type { Point } from './geo.ts';

export const position = $state({ derniere: null as (Point & { date: number }) | null });

/** Au-delà, une position est trop ancienne pour choisir l'entrée la plus proche */
const DUREE_VALIDITE_MS = 10 * 60_000;

export function positionRecente(maintenant = Date.now()): Point | null {
  const d = position.derniere;
  return d && maintenant - d.date < DUREE_VALIDITE_MS ? { lat: d.lat, lon: d.lon } : null;
}
