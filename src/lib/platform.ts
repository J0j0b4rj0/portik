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

/**
 * Ouvre la feuille de partage ; « annule » si l'utilisateur la referme, « refuse » si le
 * navigateur refuse le partage malgré canShare() : Chrome Android, par exemple, accepte un
 * .json dans canShare() puis le rejette dans share() (NotAllowedError « Permission denied »).
 */
export async function partagerFichier(fichier: File, titre: string): Promise<'partage' | 'annule' | 'refuse'> {
  try {
    await navigator.share({ files: [fichier], title: titre });
    return 'partage';
  } catch (e) {
    const nom = (e as DOMException).name;
    if (nom === 'AbortError') return 'annule';
    if (nom === 'NotAllowedError' || nom === 'TypeError' || nom === 'DataError') return 'refuse';
    throw e;
  }
}

export interface LienItineraire {
  libelle: string;
  url: string;
  /** Lien web : à ouvrir dans un nouvel onglet ; sinon lien d'appli (geo:, Plans) */
  web: boolean;
}

/**
 * Liens d'itinéraire en voiture vers un point. Seules les coordonnées de destination
 * (et le nom du parking, pour Android) partent dans le lien.
 * Android : « geo: » laisse choisir l'appli (Google Maps, Waze, OsmAnd…) ; iOS : Plans ;
 * ailleurs : Google Maps dans le navigateur. Les autres applis sont proposées en secours.
 */
export function liensItineraire(lat: number, lon: number, nom: string, p: Plateforme = plateforme()): { principal: LienItineraire; autres: LienItineraire[] } {
  const ll = `${lat.toFixed(6)},${lon.toFixed(6)}`;
  const google: LienItineraire = { libelle: 'Google Maps', url: `https://www.google.com/maps/dir/?api=1&destination=${ll}&travelmode=driving`, web: true };
  const waze: LienItineraire = { libelle: 'Waze', url: `https://waze.com/ul?ll=${ll}&navigate=yes`, web: true };
  if (p === 'android') {
    // Les parenthèses délimitent le libellé dans « geo: » : on les retire du nom
    const libelle = encodeURIComponent(nom.replace(/[()]/g, ' ').trim());
    return { principal: { libelle: 'Appli de navigation', url: `geo:${ll}?q=${ll}(${libelle})`, web: false }, autres: [google, waze] };
  }
  if (p === 'ios') {
    return { principal: { libelle: 'Plans', url: `https://maps.apple.com/?daddr=${ll}&dirflg=d`, web: false }, autres: [google, waze] };
  }
  return { principal: google, autres: [waze] };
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
