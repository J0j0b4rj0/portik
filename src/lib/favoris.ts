// Favoris : parkings étoilés par l'utilisateur, gardés sur le téléphone.
import type { Empreinte } from './empreinte.ts';
import type { Parking } from './model.ts';

export interface Favori {
  /** Identifiant du parking (mis à jour si le parking change d'identifiant) */
  id: string;
  type: 'parking';
  /** Nom du parking, gardé pour l'afficher même s'il quitte les données */
  nom: string;
  empreinte: Empreinte;
  ajouteLe: string;
}

/** Les favoris d'abord, chaque groupe gardant l'ordre de la liste */
export function favorisEnTete(liste: Parking[], favoris: Set<string>): Parking[] {
  return [...liste.filter((p) => favoris.has(p.id)), ...liste.filter((p) => !favoris.has(p.id))];
}

/** Deux favoris qui désignent désormais le même parking : on garde le plus ancien */
export const fusionnerFavoris = (a: Favori, b: Favori): Favori => (a.ajouteLe <= b.ajouteLe ? a : b);

export type StatutFavori = 'visible' | 'masque' | 'disparu';

export function statutFavori(f: Favori, connus: Set<string>, masques: Set<string>): StatutFavori {
  if (!connus.has(f.id)) return 'disparu';
  return masques.has(f.id) ? 'masque' : 'visible';
}
