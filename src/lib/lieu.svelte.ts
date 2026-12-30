// Lieu choisi, partagé par le menu, la Liste et la carte. Une ville est retenue d'une ouverture à l'autre ; une
// position, jamais (« autour de moi » n'aurait plus de sens).
import type { Commune } from './communes.ts';
import { lireLieu, type Lieu } from './lieu.ts';
import * as stockage from './stockage.ts';

const CLE = 'lieu';
const CLE_DERNIERE = 'derniereVille';

export const lieu = $state<{ actuel: Lieu | null; derniereVille: Lieu | null }>({ actuel: null, derniereVille: null });

export async function chargerLieu(): Promise<void> {
  const lu = lireLieu(await stockage.lireReglage(CLE).catch(() => null));
  lieu.actuel ??= lu;
  lieu.derniereVille ??= lireLieu(await stockage.lireReglage(CLE_DERNIERE).catch(() => null)) ?? lu;
}

export function changerLieu(l: Lieu | null): void {
  lieu.actuel = l;
  stockage.ecrireReglage(CLE, l?.type === 'ville' ? { ...l } : null).catch(() => {
    // Non retenu pour la prochaine ouverture, mais appliqué tout de suite
  });
}

/** Ville choisie par l'utilisateur (recherche, menu, Mes villes) : retenue pour la reprendre en revenant dessus */
export function choisirVilleActuelle(l: Lieu): void {
  changerLieu(l);
  lieu.derniereVille = l;
  stockage.ecrireReglage(CLE_DERNIERE, { ...l }).catch(() => {});
}

export const lieuDeCommune = (c: Commune): Lieu => ({
  type: 'ville',
  nom: c.nom,
  detail: `${c.departement} (${c.dep})`,
  lat: c.lat,
  lon: c.lon,
});
