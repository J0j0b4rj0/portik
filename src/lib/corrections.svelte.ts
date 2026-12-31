// État des corrections de l'utilisateur, partagé par toute l'appli.
import * as stockage from './stockage.ts';
import { avecPrix, estVide, fusionnerCorrections, sansHauteur, sansPrix, type Correction } from './corrections.ts';
import { reconcilier, type Empreinte } from './empreinte.ts';
import type { Parking } from './model.ts';
import type { SaisiePrix } from './prix.ts';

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
async function modifier(id: string, nom: string, changement: Partial<Correction>, empreinte?: Empreinte): Promise<void> {
  const actuelle = correctionDe(id);
  await poser({ ...(actuelle ?? { id, nom }), ...changement, nom, modifieLe: new Date().toISOString(), ...(empreinte ? { empreinte } : {}) });
}

/** Enregistre une correction, ou la supprime si elle ne corrige plus rien */
async function poser(c: Correction): Promise<void> {
  if (estVide(c)) return supprimer(c.id);
  await stockage.enregistrerCorrection(c);
  corrections.liste = [...corrections.liste.filter((x) => x.id !== c.id), c];
}

/** Prix notés par l'utilisateur, à la date du jour, à la place des précédents */
export function noterPrix(id: string, nom: string, saisie: SaisiePrix, empreinte: Empreinte): Promise<void> {
  const le = new Date().toISOString();
  return poser({ ...avecPrix(correctionDe(id) ?? { id, nom, modifieLe: le }, saisie, le), nom, empreinte });
}

export async function retirerPrix(id: string): Promise<void> {
  const c = correctionDe(id);
  if (c) await poser(sansPrix(c));
}

export function corrigerHauteur(
  id: string,
  nom: string,
  hauteurMm: number | null,
  sansLimite: boolean,
  note?: string,
  empreinte?: Empreinte,
) {
  return modifier(id, nom, { hauteurMm: sansLimite ? null : hauteurMm, sansLimite, note: note?.trim() || undefined }, empreinte);
}

export function retirerHauteur(id: string, nom: string) {
  return modifier(id, nom, { hauteurMm: null, sansLimite: false });
}

export function masquer(id: string, nom: string, masque = true, empreinte?: Empreinte) {
  return modifier(id, nom, { masque }, empreinte);
}

/** Efface la hauteur corrigée et sa note ; le masquage et le prix noté restent */
export async function effacerHauteur(id: string): Promise<void> {
  const c = correctionDe(id);
  if (c) await poser(sansHauteur(c));
}

async function supprimer(id: string): Promise<void> {
  await stockage.supprimerCorrection(id);
  corrections.liste = corrections.liste.filter((c) => c.id !== id);
}

/**
 * Rattache les corrections aux données actuelles (parking qui a changé d'identifiant).
 * Les corrections d'avant la 0.4.0, sans empreinte, la reçoivent tant que leur identifiant
 * existe encore.
 */
export async function reconcilierCorrections(parkings: Parking[], charge?: (e: Empreinte) => boolean): Promise<void> {
  const r = reconcilier(corrections.liste, parkings, fusionnerCorrections, charge);
  // Affiché avant d'être enregistré : un ajout fait pendant l'enregistrement n'est pas écrasé
  if (r.aSupprimer.length || r.aEnregistrer.length) corrections.liste = r.elements;
  for (const id of r.aSupprimer) await stockage.supprimerCorrection(id);
  for (const c of r.aEnregistrer) await stockage.enregistrerCorrection(c);
}
