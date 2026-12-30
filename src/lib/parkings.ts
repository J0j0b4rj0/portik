// Chargement des parkings (JSON statique généré en CI) et des états en direct.
import type { EtatDirect, Parking, ParkingDataset } from './model.ts';
import { etatsBordeaux } from './realtime/bordeaux.ts';

export interface Zone {
  id: string;
  nom: string;
  centre: [lon: number, lat: number];
  zoom: number;
}

export const ZONES: Zone[] = [{ id: 'bordeaux', nom: 'Bordeaux Métropole', centre: [-0.5792, 44.8378], zoom: 12.5 }];

export const fichierZone = (id: string) => `./data/parkings-${id}.json`;

export async function chargerZone(id: string): Promise<ParkingDataset> {
  const rep = await fetch(fichierZone(id));
  if (!rep.ok) throw new Error(`Impossible de charger les parkings (HTTP ${rep.status})`);
  return rep.json();
}

/** États en direct, indexés par id Portik (« bm:245 ») */
export async function chargerEtats(parkings: Parking[], signal?: AbortSignal): Promise<Record<string, EtatDirect>> {
  const res: Record<string, EtatDirect> = {};
  if (!parkings.some((p) => p.tempsReel?.fournisseur === 'bordeaux-metropole')) return res;
  const bm = await etatsBordeaux(signal);
  for (const p of parkings) {
    const e = p.tempsReel && bm[p.tempsReel.ref];
    if (e) res[p.id] = e;
  }
  return res;
}

/**
 * Une donnée « en direct » de plus de 2 h n'est plus vraiment en direct : le comptage de
 * ce parking est arrêté (certains le sont depuis des mois dans le flux de Bordeaux Métropole).
 */
export const estPerime = (e: EtatDirect, maintenant = Date.now()) => {
  const date = e.date ? new Date(e.date).getTime() : NaN;
  return isNaN(date) || maintenant - date > 2 * 3600 * 1000;
};

/**
 * États encore en direct, sans ceux dont le comptage est arrêté : ces parkings comptent
 * comme sans donnée partout (affichage, tri par places libres, total du comptage).
 */
export function etatsFrais(etats: Record<string, EtatDirect>, maintenant = Date.now()): Record<string, EtatDirect> {
  return Object.fromEntries(Object.entries(etats).filter(([, e]) => !estPerime(e, maintenant)));
}
