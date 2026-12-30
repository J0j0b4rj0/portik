// Liste des communes, téléchargée à la première recherche seulement (environ 430 Ko), puis gardée sur le
// téléphone : la recherche d'une ville marche ensuite hors ligne.
import url from '../../data/communes.json?url';
import { decoderCommunes, type CommuneCherchable, type FichierCommunes } from './communes.ts';

class Communes {
  /** null : pas encore téléchargée */
  liste = $state.raw<CommuneCherchable[] | null>(null);
  /** Dernier essai raté (hors ligne à la première recherche) */
  echec = $state(false);
}
export const communes = new Communes();

let enCours: Promise<void> | null = null;

/** Sans effet si la liste est déjà là ; après un échec, la recherche suivante réessaie */
export function chargerCommunes(): Promise<void> {
  if (communes.liste) return Promise.resolve();
  enCours ??= (async () => {
    try {
      const rep = await fetch(url);
      if (!rep.ok) throw new Error(String(rep.status));
      communes.liste = decoderCommunes((await rep.json()) as FichierCommunes);
      communes.echec = false;
    } catch {
      communes.echec = true;
    } finally {
      enCours = null;
    }
  })();
  return enCours;
}
