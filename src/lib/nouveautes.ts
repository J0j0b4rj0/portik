// Écran « Nouveautés » : notes tirées de CHANGELOG.md (intégré au build),
// affichées une fois après une mise à jour.
import changelog from '../../CHANGELOG.md?raw';
import { lireChangelog, nouveautesDepuis, pourUtilisateurs, versionsPubliees, type Version } from './changelog.ts';
import { VERSION } from './version.ts';

const CLE = 'portik:derniere-version-vue';
const versions = lireChangelog(changelog);

/** Toutes les versions publiées jusqu'à la version courante, sections utilisateurs seulement */
export const historique: Version[] = versionsPubliees(versions, VERSION).map(pourUtilisateurs);

/**
 * Nouveautés à montrer au démarrage. Première ouverture : rien (on ne montre
 * pas l'historique à un nouvel utilisateur), on retient juste la version.
 */
export function nouveautesAuDemarrage(): Version[] {
  let derniere: string | null = null;
  try {
    derniere = localStorage.getItem(CLE);
  } catch {
    return []; // stockage indisponible (navigation privée…) : on n'affiche rien
  }
  if (!derniere) {
    marquerVu();
    return [];
  }
  return nouveautesDepuis(versions, derniere, VERSION)
    .map(pourUtilisateurs)
    .filter((v) => v.sections.length);
}

export function marquerVu(): void {
  try {
    localStorage.setItem(CLE, VERSION);
  } catch {
    /* rien à faire */
  }
}
