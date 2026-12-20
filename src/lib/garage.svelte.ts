// État du garage partagé par toute l'appli (véhicules et véhicule actif).
import * as stockage from './stockage.ts';
import { hauteurTotaleMm, type Vehicule } from './vehicule.ts';

const CLE_ACTIF = 'vehiculeActif';

export const garage = $state({
  vehicules: [] as Vehicule[],
  actifId: null as string | null,
  charge: false,
  erreur: null as string | null,
});

export function vehiculeActif(): Vehicule | null {
  return garage.vehicules.find((v) => v.id === garage.actifId) ?? null;
}

/** Hauteur totale du véhicule actif (accessoires compris), en mm */
export function hauteurActiveMm(): number | null {
  const v = vehiculeActif();
  return v ? hauteurTotaleMm(v) : null;
}

export async function chargerGarage(): Promise<void> {
  try {
    garage.vehicules = await stockage.listerVehicules();
    const actif = await stockage.lireReglage<string>(CLE_ACTIF);
    garage.actifId = garage.vehicules.some((v) => v.id === actif) ? actif! : (garage.vehicules[0]?.id ?? null);
  } catch (e) {
    garage.erreur = `Impossible de lire le garage enregistré (${(e as Error).message}).`;
  } finally {
    garage.charge = true;
  }
}

export async function enregistrer(v: Vehicule, rendreActif: boolean): Promise<void> {
  const premier = garage.vehicules.length === 0;
  await stockage.enregistrerVehicule(v);
  const i = garage.vehicules.findIndex((x) => x.id === v.id);
  if (i >= 0) garage.vehicules[i] = v;
  else garage.vehicules.push(v);
  if (rendreActif || premier) await choisirActif(v.id);
  // Au premier véhicule, on demande au navigateur de protéger nos données
  if (premier) await stockage.demanderPersistance();
}

export async function supprimer(id: string): Promise<void> {
  await stockage.supprimerVehicule(id);
  garage.vehicules = garage.vehicules.filter((v) => v.id !== id);
  if (garage.actifId === id) await choisirActif(garage.vehicules[0]?.id ?? null);
}

export async function choisirActif(id: string | null): Promise<void> {
  garage.actifId = id;
  await stockage.ecrireReglage(CLE_ACTIF, id);
}
