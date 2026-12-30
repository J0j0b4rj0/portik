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

/** « non-charge » : le carreau du parking n'est pas chargé (hors ligne), il n'a pas disparu pour autant */
export type StatutFavori = 'visible' | 'masque' | 'disparu' | 'non-charge';

/** @param charge les parkings autour du favori sont chargés */
export function statutFavori(f: Favori, connus: Set<string>, masques: Set<string>, charge = true): StatutFavori {
  if (!connus.has(f.id)) return charge ? 'disparu' : 'non-charge';
  return masques.has(f.id) ? 'masque' : 'visible';
}
