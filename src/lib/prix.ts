// Prix d'une heure noté par l'utilisateur (« Noter un prix ») : saisie et âge. Fonctions pures.
import type { PrixNote } from './model.ts';
import { ajouterMois, aujourdhuiLocal } from './restriction.ts';

/** Au-delà de cet âge, un prix n'a plus de pastille, et la fiche propose de le vérifier */
export const MOIS_PRIX = 18;
/** Prix d'une heure maximal accepté (€) : « 240 » pour « 2,40 » est une faute de frappe */
export const PRIX_MAX = 50;

/** Lit un prix saisi (« 2,40 », « 2.4 », « 2,40 € », « 2€40 »), arrondi au centime ; null si illisible */
export function lirePrix(saisie: string): number | null {
  const s = saisie.replace(/\s/g, '').replace(/^(\d+)€(\d{2})$/, '$1,$2').replace(/€$/, '').replace(',', '.');
  return /^(\d+\.?\d*|\.\d+)$/.test(s) ? Math.round(Number(s) * 100) / 100 : null;
}

/** Message d'erreur pour un prix d'une heure saisi, ou null s'il est valide */
export function erreurPrix(prix: number | null): string | null {
  if (prix == null) return 'Indique le prix en euros, par exemple 2,40.';
  if (prix === 0) return 'Si le parking est gratuit, coche « Gratuit ».';
  if (prix > PRIX_MAX) return `Au-delà de ${PRIX_MAX} € l’heure, vérifie ta saisie.`;
  return null;
}

/** Prix enregistré utilisable : 0 (gratuit) à PRIX_MAX */
export const prixValide = (v: unknown): v is number => typeof v === 'number' && v >= 0 && v <= PRIX_MAX;

/** Prix noté il y a plus de 18 mois, jour pour jour, à la date du téléphone */
export const prixAncien = (le: string, aujourdhui: string = aujourdhuiLocal()): boolean => aujourdhui > ajouterMois(aujourdhuiLocal(new Date(le)), MOIS_PRIX);

export const prixNote = (heure: number, le: string, aujourdhui?: string): PrixNote => ({ heure, le, ...(prixAncien(le, aujourdhui) ? { ancien: true as const } : {}) });
