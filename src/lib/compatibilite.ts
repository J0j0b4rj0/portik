// Code couleur : le véhicule passe-t-il sous la hauteur limite du parking ?
// Calcul en millimètres entiers, pour éviter les erreurs d'arrondi.
import { hauteurReference } from './hauteur.ts';
import type { Hauteur } from './model.ts';

export type Statut = 'vert' | 'orange' | 'rouge' | 'gris';

/** En dessous de cette marge, le parking passe en orange */
export const MARGE_ORANGE_MM = 100;
/** Jusqu'à cette marge (2 cm), « de justesse » devient « très risqué » : toujours orange, message plus ferme */
export const MARGE_RISQUEE_MM = 20;

/**
 * Hauteur de référence (mm) quand la seule hauteur connue ne vaut peut-être que pour une partie du parking :
 * la plus courante des parkings couverts
 */
export const REFERENCE_PARTIELLE_MM = 1900;

/** Ça passe, mais de 0 à 2 cm près */
export const tresRisque = (v: { statut: Statut; margeMm: number | null }) =>
  v.statut === 'orange' && v.margeMm != null && v.margeMm <= MARGE_RISQUEE_MM;

export interface Verdict {
  statut: Statut;
  /** Hauteur limite retenue (mm), null si inconnue ou sans limite */
  limiteMm: number | null;
  /** Limite moins hauteur du véhicule (mm) ; négatif : il manque de la place */
  margeMm: number | null;
  /** Le véhicule dépasse la hauteur standard mais passe sous celle de la zone haute */
  zoneHaute: boolean;
  /** Orange au mieux : la hauteur connue ne vaut peut-être que pour une partie du parking */
  partielle?: true;
  /** Orange au mieux : hauteur connue à l'entrée seulement (src/lib/acces.ts) */
  interieurInconnu?: true;
  /** Une sortie est trop basse : « impossible » de ressortir (rouge), ou un « doute » (orange au mieux) */
  ressortir?: 'impossible' | 'doute';
}

/** Orange par prudence seulement : la marge sous la hauteur connue est large, ou il n'y a pas de limite */
export const passePeutEtre = (v: Pick<Verdict, 'statut' | 'partielle' | 'interieurInconnu' | 'ressortir' | 'margeMm'>) =>
  v.statut === 'orange' && (!!v.partielle || !!v.interieurInconnu || !!v.ressortir) && (v.margeMm == null || v.margeMm >= MARGE_ORANGE_MM);

const enMm = (m: number) => Math.round(m * 1000);

export function evaluer(hauteur: Hauteur | null | undefined, vehiculeMm: number | null): Verdict {
  const gris: Verdict = { statut: 'gris', limiteMm: null, margeMm: null, zoneHaute: false };
  if (hauteur?.sansLimite) return { ...gris, statut: vehiculeMm == null ? 'gris' : 'vert' };
  const ref = hauteurReference(hauteur ?? null);
  if (ref == null) return gris;
  const limiteMm = enMm(ref);
  if (vehiculeMm == null) return { ...gris, limiteMm };
  const margeMm = limiteMm - vehiculeMm;
  const statut: Statut = margeMm < 0 ? 'rouge' : margeMm < MARGE_ORANGE_MM ? 'orange' : 'vert';
  const zoneHaute = statut === 'rouge' && hauteur?.max != null && enMm(hauteur.max) >= vehiculeMm;
  // La règle des 10 cm s'applique aussi sous la hauteur de référence : vert jusqu'à 1,80 m seulement
  if (hauteur?.peutEtrePartielle && statut !== 'rouge' && limiteMm > REFERENCE_PARTIELLE_MM && REFERENCE_PARTIELLE_MM - vehiculeMm < MARGE_ORANGE_MM)
    return { statut: 'orange', limiteMm, margeMm, zoneHaute, partielle: true };
  return { statut, limiteMm, margeMm, zoneHaute };
}

/**
 * « 12 cm », puis en mètres à partir de 1 m (« 2,11 m »), arrondi du côté prudent : une
 * marge positive vers le bas (jamais plus de place qu'il n'y en a), un manque vers le
 * haut (jamais moins qu'il n'en faut).
 */
export function formatMarge(mm: number): string {
  const cm = mm >= 0 ? Math.floor(mm / 10) : Math.ceil(-mm / 10);
  if (cm < 100) return `${cm} cm`;
  return (cm / 100).toLocaleString('fr-FR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + ' m';
}

/** Ordre d'affichage : ce qui passe d'abord */
export const RANG_STATUT: Record<Statut, number> = { vert: 0, orange: 1, rouge: 2, gris: 3 };

/**
 * Apparence d'un parking (marqueur, pastille) : la couleur du verdict, sauf « autocars » quand le véhicule
 * passe en hauteur dans un parking réservé aux autocars (blanc à contour gris, petit bus). Calculée par
 * `apparence` (src/lib/restriction.ts).
 */
export type Apparence = Statut | 'autocars';

/**
 * Rang d'une apparence, pour la couleur des bulles de regroupement et des parkings superposés (le meilleur
 * l'emporte) et l'ordre de dessin : « autocars » après tous les autres, il ne compte jamais comme « ça passe »
 */
export const RANG_APPARENCE: Record<Apparence, number> = { ...RANG_STATUT, autocars: 4 };
