// Filtre « Où je passe », commun à la carte et à la liste : seulement les parkings où le
// véhicule actif passe (vert et orange), ceux à hauteur inconnue pouvant être réaffichés.
import { evaluerAcces } from './acces.ts';
import type { Parking } from './model.ts';
import { aujourdhuiLocal, reserveAuxAutocars } from './restriction.ts';

/**
 * Parking masqué par défaut, pour tous les véhicules : réservé aux autocars. Absent de la carte, de la
 * liste, des compteurs et du « moins cher » ; toujours affiché en favori, et retrouvé par la recherche de
 * la liste (`recherche` : le parking correspond au texte cherché).
 */
export function masqueParDefaut(
  p: Pick<Parking, 'id' | 'restriction' | 'clientele'>,
  favoris: Set<string>,
  recherche = false,
  aujourdhui: string = aujourdhuiLocal(),
): boolean {
  return !recherche && !favoris.has(p.id) && reserveAuxAutocars(p, aujourdhui);
}

export interface ReglageFiltre {
  /** N'afficher que les parkings où le véhicule passe */
  seulementPasse: boolean;
  /** Avec le filtre, réafficher les parkings à hauteur inconnue (en gris) */
  afficherInconnus: boolean;
}

export interface ResultatFiltre {
  /** Le filtre s'applique (réglage activé et véhicule choisi) */
  actif: boolean;
  /** Parkings à afficher, dans l'ordre reçu */
  affiches: Parking[];
  /** Parkings où le véhicule passe (vert ou orange), inconnus réaffichés ou non */
  nbPasse: number;
  /** Parkings à hauteur inconnue (masqués, sauf s'ils sont réaffichés) */
  nbInconnus: number;
}

/**
 * Un parking réservé aux autocars ne compte jamais comme « ça passe », même en favori ou trouvé par la
 * recherche : écarté par le filtre, comme un parking trop bas.
 */
export function filtrerOuJePasse(
  parkings: Parking[],
  vehiculeMm: number | null,
  reglage: ReglageFiltre,
  aujourdhui: string = aujourdhuiLocal(),
): ResultatFiltre {
  if (!reglage.seulementPasse || vehiculeMm == null) return { actif: false, affiches: parkings, nbPasse: 0, nbInconnus: 0 };
  const affiches: Parking[] = [];
  let nbPasse = 0;
  let nbInconnus = 0;
  for (const p of parkings) {
    // Meilleure entrée : le parking reste si l'on passe par au moins une
    const { statut } = evaluerAcces(p, vehiculeMm);
    if ((statut === 'vert' || statut === 'orange') && !reserveAuxAutocars(p, aujourdhui)) {
      nbPasse++;
      affiches.push(p);
    } else if (statut === 'gris') {
      nbInconnus++;
      if (reglage.afficherInconnus) affiches.push(p);
    }
  }
  return { actif: true, affiches, nbPasse, nbInconnus };
}

/** « 38 parkings à hauteur inconnue masqués », pour la liste et les lecteurs d'écran */
export function phraseInconnus(n: number): string {
  return n > 1 ? `${n} parkings à hauteur inconnue masqués` : `${n} parking à hauteur inconnue masqué`;
}
