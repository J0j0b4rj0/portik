// Lieu choisi, partagé par le menu, la Liste et la carte. Une ville est retenue d'une ouverture à l'autre ; une
// position, jamais (« autour de moi » n'aurait plus de sens).
import type { Commune } from './communes.ts';
import { lireLieu, type Lieu } from './lieu.ts';
import * as stockage from './stockage.ts';

const CLE = 'lieu';

export const lieu = $state<{ actuel: Lieu | null }>({ actuel: null });

export async function chargerLieu(): Promise<void> {
  const lu = lireLieu(await stockage.lireReglage(CLE).catch(() => null));
  lieu.actuel ??= lu;
}

export function changerLieu(l: Lieu | null): void {
  lieu.actuel = l;
  stockage.ecrireReglage(CLE, l?.type === 'ville' ? { ...l } : null).catch(() => {
    // Non retenu pour la prochaine ouverture, mais appliqué tout de suite
  });
}

export const lieuDeCommune = (c: Commune): Lieu => ({
  type: 'ville',
  nom: c.nom,
  detail: `${c.departement} (${c.dep})`,
  lat: c.lat,
  lon: c.lon,
});
