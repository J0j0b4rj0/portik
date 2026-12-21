// Corrections de l'utilisateur, gardées sur le téléphone : hauteur max saisie
// à la main, ou parking masqué. Elles priment sur les données ouvertes.
import { formatHauteur, hauteurReference } from './hauteur.ts';
import { formatDate, LIBELLES_SOURCE } from './format.ts';
import type { Parking } from './model.ts';
import type { Empreinte } from './empreinte.ts';

export interface Correction {
  /** Identifiant du parking corrigé */
  id: string;
  /** Nom du parking au moment de la correction (affiché même si le parking quitte les données) */
  nom: string;
  /** Hauteur max saisie (mm) ; absente : pas de correction de hauteur */
  hauteurMm?: number | null;
  /** « Pas de limite de hauteur » */
  sansLimite?: boolean;
  masque?: boolean;
  note?: string;
  modifieLe: string;
  /** Pour retrouver le parking s'il change d'identifiant (absente des corrections d'avant la 0.4.0) */
  empreinte?: Empreinte;
}

/** Deux corrections qui désignent désormais le même parking : la plus récente l'emporte */
export const fusionnerCorrections = (a: Correction, b: Correction): Correction => (a.modifieLe >= b.modifieLe ? a : b);

export const corrigeHauteur = (c: Correction) => c.hauteurMm != null || !!c.sansLimite;

/** Une correction qui ne corrige plus rien peut être supprimée */
export const estVide = (c: Correction) => !corrigeHauteur(c) && !c.masque && !c.note?.trim();

function libelleOrigine(p: Parking): string {
  const h = p.hauteur;
  if (!h) return 'aucune hauteur dans les données ouvertes';
  const valeur = h.sansLimite ? 'sans limite' : formatHauteur(hauteurReference(h));
  return `donnée d’origine : ${valeur} (${LIBELLES_SOURCE[h.source]})`;
}

/** Applique les corrections : hauteurs remplacées, parkings masqués mis à part */
export function appliquerCorrections(
  parkings: Parking[],
  corrections: Correction[],
): { visibles: Parking[]; masques: Parking[] } {
  const parId = new Map(corrections.map((c) => [c.id, c]));
  const visibles: Parking[] = [];
  const masques: Parking[] = [];
  for (const p of parkings) {
    const c = parId.get(p.id);
    if (!c) {
      visibles.push(p);
      continue;
    }
    const corrige: Parking = corrigeHauteur(c)
      ? {
          ...p,
          hauteur: {
            std: c.sansLimite ? null : c.hauteurMm! / 1000,
            max: null,
            sansLimite: !!c.sansLimite,
            source: 'utilisateur',
            remarque: `Ta correction du ${formatDate(c.modifieLe)}, ${libelleOrigine(p)}.`,
          },
        }
      : p;
    (c.masque ? masques : visibles).push(corrige);
  }
  return { visibles, masques };
}

/** Résumé d'une correction pour la liste « Mes corrections » */
export function resumeCorrection(c: Correction): string {
  const morceaux: string[] = [];
  if (c.sansLimite) morceaux.push('hauteur : sans limite');
  else if (c.hauteurMm != null) morceaux.push(`hauteur : ${formatHauteur(c.hauteurMm / 1000)}`);
  if (c.masque) morceaux.push('masqué');
  return morceaux.join(' · ') || 'note';
}
