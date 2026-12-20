// État des corrections de l'utilisateur, partagé par toute l'appli.
import * as stockage from './stockage.ts';
import { estVide, type Correction } from './corrections.ts';

export const corrections = $state({ liste: [] as Correction[], charge: false });

export async function chargerCorrections(): Promise<void> {
  try {
    corrections.liste = await stockage.listerCorrections();
  } finally {
    corrections.charge = true;
  }
}

export const correctionDe = (id: string) => corrections.liste.find((c) => c.id === id) ?? null;

/** Modifie (ou crée) la correction d'un parking ; supprimée si elle ne corrige plus rien */
async function modifier(id: string, nom: string, changement: Partial<Correction>): Promise<void> {
  const actuelle = correctionDe(id);
  const c: Correction = { ...(actuelle ?? { id, nom }), ...changement, nom, modifieLe: new Date().toISOString() };
  if (estVide(c)) return annuler(id);
  await stockage.enregistrerCorrection(c);
  corrections.liste = [...corrections.liste.filter((x) => x.id !== id), c];
}

export function corrigerHauteur(id: string, nom: string, hauteurMm: number | null, sansLimite: boolean, note?: string) {
  return modifier(id, nom, { hauteurMm: sansLimite ? null : hauteurMm, sansLimite, note: note?.trim() || undefined });
}

export function retirerHauteur(id: string, nom: string) {
  return modifier(id, nom, { hauteurMm: null, sansLimite: false });
}

export function masquer(id: string, nom: string, masque = true) {
  return modifier(id, nom, { masque });
}

/** Supprime toute correction du parking (hauteur et masquage) */
export async function annuler(id: string): Promise<void> {
  await stockage.supprimerCorrection(id);
  corrections.liste = corrections.liste.filter((c) => c.id !== id);
}
