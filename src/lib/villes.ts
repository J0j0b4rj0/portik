// Villes enregistrées (étoile), retrouvées dans le menu du haut. Fonctions pures ; état : villes.svelte.ts.
import type { Lieu } from './lieu.ts';

export interface Ville {
  /** « Poitiers, Vienne (86) » : aucun département n'a deux communes du même nom */
  id: string;
  nom: string;
  /** « Vienne (86) » */
  detail: string;
  lat: number;
  lon: number;
  ajouteLe: string;
}

export const idVille = (l: Pick<Lieu, 'nom' | 'detail'>) => `${l.nom}, ${l.detail ?? ''}`;

export const villeDeLieu = (l: Lieu, maintenant: Date): Ville => ({
  id: idVille(l),
  nom: l.nom,
  detail: l.detail ?? '',
  lat: l.lat,
  lon: l.lon,
  ajouteLe: maintenant.toISOString(),
});

export const lieuDeVille = ({ nom, detail, lat, lon }: Ville): Lieu => ({ type: 'ville', nom, detail, lat, lon });

/** Ville relue (téléphone, sauvegarde) ; null si elle est abîmée */
export function lireVille(x: unknown): Ville | null {
  const v = x as Partial<Ville> | null | undefined;
  if (typeof v?.nom !== 'string' || !v.nom.trim() || typeof v.detail !== 'string') return null;
  if (typeof v.lat !== 'number' || typeof v.lon !== 'number' || !(Math.abs(v.lat) <= 85) || !(Math.abs(v.lon) <= 180)) return null;
  const date = typeof v.ajouteLe === 'string' && !isNaN(Date.parse(v.ajouteLe)) ? v.ajouteLe : new Date(0).toISOString();
  return { id: idVille({ nom: v.nom, detail: v.detail }), nom: v.nom, detail: v.detail, lat: v.lat, lon: v.lon, ajouteLe: date };
}

/** La même ville des deux côtés : celle ajoutée le plus tôt */
export const fusionnerVilles = (a: Ville, b: Ville): Ville => (b.ajouteLe < a.ajouteLe ? b : a);

/** Les `max` premiers éléments, en gardant toujours l'actif parmi eux : le menu doit rester court */
export function premiers<T>(liste: T[], actif: T | null | undefined, max: number): T[] {
  if (liste.length <= max) return liste;
  const l = liste.slice(0, max);
  return actif == null || l.includes(actif) || !liste.includes(actif) ? l : [...l.slice(0, -1), actif];
}
