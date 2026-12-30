// Tris de la Liste : « ça passe d'abord » et « les plus proches ». Le tri par prix est dans tarif.ts.
import { RANG_APPARENCE, type Apparence } from './compatibilite.ts';

export interface ElementTri {
  nom: string;
  /** Verdict pour le véhicule actif, ou « autocars » (voir `apparence`) */
  statut: Apparence;
  margeMm: number | null;
  /**
   * 0 accès libre, 1 limité, 2 fermé, 3 non précisé (rangAcces) ; un accès seulement « à vérifier », sans
   * étiquette dans la Liste, compte comme libre : sa place en bas ne s'expliquerait pas
   */
  acces: 0 | 1 | 2 | 3;
  /** Distance au lieu choisi (m), null sans lieu */
  distance: number | null;
}

const parNom = (a: ElementTri, b: ElementTri) => a.nom.localeCompare(b.nom, 'fr');

/**
 * « Ça passe d'abord » : par verdict, puis les accès limités, fermés et non précisés en bas de leur groupe ;
 * dans chacun, le plus proche du lieu choisi d'abord, ou sans lieu la plus grande marge.
 */
export function comparerPassage(a: ElementTri, b: ElementTri): number {
  return (
    RANG_APPARENCE[a.statut] - RANG_APPARENCE[b.statut] ||
    a.acces - b.acces ||
    (a.distance ?? 0) - (b.distance ?? 0) ||
    (b.margeMm ?? 0) - (a.margeMm ?? 0) ||
    parNom(a, b)
  );
}

/** « Les plus proches » : par distance seulement, sauf les accès limités, fermés et non précisés, en bas */
export const comparerProches = (a: ElementTri, b: ElementTri): number =>
  a.acces - b.acces || (a.distance ?? Infinity) - (b.distance ?? Infinity) || parNom(a, b);
