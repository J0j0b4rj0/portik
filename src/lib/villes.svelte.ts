// Villes enregistrées, partagées par le menu, la Liste et les Paramètres.
import type { Lieu } from './lieu.ts';
import * as stockage from './stockage.ts';
import { idVille, villeDeLieu, type Ville } from './villes.ts';

class Villes {
  /** Dans l'ordre d'ajout */
  liste = $state.raw<Ville[]>([]);
}
export const villes = new Villes();

export async function chargerVilles(): Promise<void> {
  villes.liste = await stockage.listerVilles().catch(() => []);
}

export const estEnregistree = (l: Pick<Lieu, 'nom' | 'detail'>) => villes.liste.some((v) => v.id === idVille(l));

/** L'étoile : enregistre la ville, ou la retire */
export async function basculerVille(l: Lieu): Promise<void> {
  const avant = villes.liste;
  const id = idVille(l);
  villes.liste = estEnregistree(l) ? avant.filter((v) => v.id !== id) : [...avant, villeDeLieu(l, new Date())];
  try {
    await stockage.enregistrerVilles(villes.liste);
    stockage.demanderPersistance();
  } catch {
    // Non enregistrée : l'étoile revient à son état, plutôt que de faire croire le contraire
    villes.liste = avant;
  }
}
