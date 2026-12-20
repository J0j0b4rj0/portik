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

export async function chargerZone(id: string): Promise<ParkingDataset> {
  const rep = await fetch(`./data/parkings-${id}.json`);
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

/** Une donnée « en direct » de plus de 2 h n'est plus vraiment en direct */
export const estPerime = (e: EtatDirect, maintenant = Date.now()) =>
  !e.date || maintenant - new Date(e.date).getTime() > 2 * 3600 * 1000;
