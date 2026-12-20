// Navigation par l'adresse (#/liste, #/parametres/garage…) : le bouton retour
// d'Android et l'historique du navigateur fonctionnent, sans serveur. Le même
// principe marchera tel quel dans un emballage Capacitor.

export type Onglet = 'carte' | 'liste' | 'parametres';

function lire(): string[] {
  return location.hash.replace(/^#\/?/, '').split('/').filter(Boolean).map(decodeURIComponent);
}

export const route = $state({ segments: lire() });

const majRoute = () => (route.segments = lire());
addEventListener('popstate', majRoute);
addEventListener('hashchange', majRoute);

/** Nombre d'écrans ouverts dans l'appli depuis l'arrivée (pour savoir si « retour » reste dans Portik) */
const profondeur = (): number => (history.state as { profondeur?: number } | null)?.profondeur ?? 0;

export function onglet(): Onglet {
  const s = route.segments[0];
  return s === 'liste' || s === 'parametres' ? s : 'carte';
}

/** Va vers une adresse (« parametres/garage ») en l'ajoutant à l'historique */
export function naviguer(chemin: string, remplacer = false): void {
  const cible = '#/' + chemin.replace(/^\/+/, '');
  if (location.hash === cible) return;
  if (remplacer) history.replaceState({ profondeur: profondeur() }, '', cible);
  else history.pushState({ profondeur: profondeur() + 1 }, '', cible);
  majRoute();
}

/**
 * Revient à l'écran précédent s'il fait partie de l'appli ; sinon (appli ouverte
 * directement sur cet écran) remplace par l'écran parent, sans quitter Portik.
 */
export function retour(parent: string): void {
  if (profondeur() > 0) history.back();
  else naviguer(parent, true);
}
