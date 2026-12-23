// Réglage du filtre « Où je passe », partagé par la carte et la liste, et retenu sur le
// téléphone d'une ouverture à l'autre.
import * as stockage from './stockage.ts';
import type { ReglageFiltre } from './filtre.ts';

const CLES: Record<keyof ReglageFiltre, string> = {
  seulementPasse: 'filtreSeulementPasse',
  afficherInconnus: 'filtreAfficherInconnus',
};

export const filtre = $state<ReglageFiltre>({ seulementPasse: false, afficherInconnus: false });

export async function chargerFiltre(): Promise<void> {
  try {
    for (const cle of Object.keys(CLES) as (keyof ReglageFiltre)[]) {
      filtre[cle] = (await stockage.lireReglage<boolean>(CLES[cle])) === true;
    }
  } catch {
    // Réglage illisible : le filtre reste désactivé
  }
}

export async function changerFiltre(cle: keyof ReglageFiltre, valeur: boolean): Promise<void> {
  filtre[cle] = valeur;
  try {
    // Rien d'enregistré quand c'est désactivé : la valeur par défaut
    await stockage.ecrireReglage(CLES[cle], valeur || null);
  } catch {
    // Non retenu pour la prochaine ouverture, mais appliqué tout de suite
  }
}
