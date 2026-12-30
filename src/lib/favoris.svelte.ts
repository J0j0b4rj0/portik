// État des favoris, partagé par toute l'appli.
import * as stockage from './stockage.ts';
import { empreinteDe, reconcilier, type Empreinte } from './empreinte.ts';
import { fusionnerFavoris, type Favori } from './favoris.ts';
import type { Parking } from './model.ts';

export const favoris = $state({ liste: [] as Favori[], charge: false });

export async function chargerFavoris(): Promise<void> {
  try {
    favoris.liste = await stockage.listerFavoris();
  } finally {
    favoris.charge = true;
  }
}

export const estFavori = (id: string) => favoris.liste.some((f) => f.id === id);

export async function ajouterFavori(p: Parking): Promise<void> {
  if (estFavori(p.id)) return;
  const f: Favori = { id: p.id, type: 'parking', nom: p.nom, empreinte: empreinteDe(p), ajouteLe: new Date().toISOString() };
  await stockage.enregistrerFavori(f);
  favoris.liste = [...favoris.liste, f];
}

export async function retirerFavori(id: string): Promise<void> {
  await stockage.supprimerFavori(id);
  favoris.liste = favoris.liste.filter((f) => f.id !== id);
}

export const basculerFavori = (p: Parking) => (estFavori(p.id) ? retirerFavori(p.id) : ajouterFavori(p));

/** Rattache les favoris aux données actuelles (parking qui a changé d'identifiant) */
export async function reconcilierFavoris(parkings: Parking[], charge?: (e: Empreinte) => boolean): Promise<void> {
  const r = reconcilier(favoris.liste, parkings, fusionnerFavoris, charge);
  // Affiché avant d'être enregistré : un ajout fait pendant l'enregistrement n'est pas écrasé
  if (r.aSupprimer.length || r.aEnregistrer.length) favoris.liste = r.elements;
  for (const id of r.aSupprimer) await stockage.supprimerFavori(id);
  for (const f of r.aEnregistrer) await stockage.enregistrerFavori(f);
}
