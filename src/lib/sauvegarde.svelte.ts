// Export et import des données personnelles (Paramètres › Sauvegarde).
import * as stockage from './stockage.ts';
import { creerSauvegarde, importer, nomFichier, type Bilan, type Extension, type ModeImport, type Sauvegarde } from './sauvegarde.ts';
import { chargerGarage } from './garage.svelte.ts';
import { chargerFavoris, reconcilierFavoris } from './favoris.svelte.ts';
import { chargerVilles } from './villes.svelte.ts';
import { chargerCorrections, reconcilierCorrections } from './corrections.svelte.ts';
import { VERSION } from './version.ts';
import type { Empreinte } from './empreinte.ts';
import type { Parking } from './model.ts';

const CLE_DERNIER_EXPORT = 'dernierExport';

export const sauvegarde = $state({ dernierExport: null as string | null });

export async function chargerDernierExport(): Promise<void> {
  sauvegarde.dernierExport = (await stockage.lireReglage<string>(CLE_DERNIER_EXPORT)) ?? null;
}

/** Fichier de sauvegarde de toutes les données du téléphone : .json, ou .txt pour le partage */
export async function fichierSauvegarde(extension: Extension = 'json'): Promise<File> {
  const maintenant = new Date();
  const s = creerSauvegarde(await stockage.lireTout(), maintenant, VERSION);
  const type = extension === 'txt' ? 'text/plain' : 'application/json';
  return new File([JSON.stringify(s, null, 2)], nomFichier(maintenant, extension), { type });
}

export async function noterExport(): Promise<void> {
  const quand = new Date().toISOString();
  await stockage.ecrireReglage(CLE_DERNIER_EXPORT, quand);
  sauvegarde.dernierExport = quand;
}

/** Importe une sauvegarde lue, puis rattache favoris et corrections aux parkings actuels */
export async function importerSauvegarde(s: Sauvegarde, mode: ModeImport, parkings: Parking[], charge?: (e: Empreinte) => boolean): Promise<Bilan> {
  const { donnees, bilan } = importer(await stockage.lireTout(), s, mode);
  await stockage.ecrireTout(donnees);
  await Promise.all([chargerGarage(), chargerFavoris(), chargerCorrections(), chargerVilles()]);
  if (parkings.length) await Promise.all([reconcilierFavoris(parkings, charge), reconcilierCorrections(parkings, charge)]);
  return bilan;
}
