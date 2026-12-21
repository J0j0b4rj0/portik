// Tout ce qui dépend de la plateforme est regroupé ici : c'est le seul fichier à
// adapter pour un futur emballage Capacitor (partage natif, fichiers, liens d'itinéraire).

export type Plateforme = 'android' | 'ios' | 'autre';

interface NavigateurMinimal {
  userAgent: string;
  maxTouchPoints?: number;
}

export function plateforme(nav: NavigateurMinimal = navigator): Plateforme {
  const ua = nav.userAgent;
  if (/android/i.test(ua)) return 'android';
  if (/iphone|ipad|ipod/i.test(ua)) return 'ios';
  // iPadOS se présente comme un Mac, mais tactile
  if (/macintosh/i.test(ua) && (nav.maxTouchPoints ?? 0) > 1) return 'ios';
  return 'autre';
}

export const estMobile = () => plateforme() !== 'autre';

/** Partage de fichier possible (feuille de partage du téléphone : Drive, mail…) */
export function peutPartagerFichier(fichier: File): boolean {
  try {
    return estMobile() && !!navigator.canShare?.({ files: [fichier] });
  } catch {
    return false;
  }
}

/** Ouvre la feuille de partage ; « annule » si l'utilisateur la referme */
export async function partagerFichier(fichier: File, titre: string): Promise<'partage' | 'annule'> {
  try {
    await navigator.share({ files: [fichier], title: titre });
    return 'partage';
  } catch (e) {
    if ((e as DOMException).name === 'AbortError') return 'annule';
    throw e;
  }
}

/** Enregistre le fichier dans les téléchargements de l'appareil */
export function telechargerFichier(fichier: File): void {
  const url = URL.createObjectURL(fichier);
  const a = document.createElement('a');
  a.href = url;
  a.download = fichier.name;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}
