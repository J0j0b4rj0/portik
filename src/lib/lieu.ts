// Lieu choisi (une ville, une adresse, ou « autour de moi ») : les parkings autour, du plus proche au plus loin, tant que la
// carte n'est pas partie ailleurs. Il revient quand la carte y est ramenée. Fonctions pures ; état : lieu.svelte.ts.
import { parkingsAutour } from './carreaux.ts';
import { distance, type Point } from './geo.ts';
import type { Parking } from './model.ts';

export interface Lieu extends Point {
  /** Seule une ville est retenue sur le téléphone : jamais une adresse ni une position */
  type: 'ville' | 'moi' | 'adresse';
  /** « Poitiers », « 10 Rue Carnot », « Autour de moi » */
  nom: string;
  /** « Vienne (86) » : plusieurs communes ont le même nom ; « 86000 Poitiers » pour une adresse */
  detail?: string;
  /** Adresse : ville choisie quand elle a été cherchée, pour chercher la suivante au même endroit */
  ville?: Lieu;
}

/** Rayon autour du lieu (m), élargi tant qu'il y a trop peu de parkings */
export const RAYONS_LIEU = [5_000, 10_000, 20_000, 30_000];
/** Autour d'une adresse : on finit à pied */
export const RAYONS_ADRESSE = [1_000, 2_000, ...RAYONS_LIEU];
/** Nombre de parkings en dessous duquel on cherche plus loin */
export const MIN_PARKINGS = 5;
/** La carte est sur le lieu quand son centre est à moins de cette distance (m) */
export const PORTEE_NOM = 5_000;
const PORTEE_ADRESSE = 2_000;
type Endroit = Point & Partial<Pick<Lieu, 'type'>>;
const portee = (l: Endroit) => (l.type === 'adresse' ? PORTEE_ADRESSE : PORTEE_NOM);

export interface AutourDuLieu {
  parkings: Parking[];
  rayon: number;
}

/**
 * Parkings autour du lieu, le plus proche d'abord.
 * @param compte parkings qui comptent pour élargir le rayon (pas ceux masqués par défaut)
 */
export function autourDuLieu(parkings: Parking[], lieu: Endroit, compte: (p: Parking) => boolean = () => true): AutourDuLieu {
  let r: AutourDuLieu = { parkings: [], rayon: 0 };
  for (const rayon of lieu.type === 'adresse' ? RAYONS_ADRESSE : RAYONS_LIEU) {
    r = { parkings: parkingsAutour(parkings, lieu, rayon), rayon };
    if (r.parkings.filter(compte).length >= MIN_PARKINGS) break;
  }
  return r;
}

const ecart = (a: Point, b: Point) => distance(a.lat, a.lon, b.lat, b.lon);

/** Au-delà (m), la carte montre un autre endroit, même si les parkings du lieu ont été cherchés plus loin */
const PORTEE_MAX = 10_000;
/** La carte est partie loin du lieu : il ne vaut plus */
export const lieuQuitte = (lieu: Endroit, centre: Point, rayon: number) =>
  ecart(lieu, centre) > Math.min(PORTEE_MAX, Math.max(rayon, portee(lieu)));

/** Un parking de la Liste, au bord du rayon, n'est pas exactement au centre de la carte quand sa fiche est ouverte (m) */
const MARGE_FICHE = 2_000;

export interface VueDuLieu {
  centre: Point;
  /** Vue de loin : des bulles, sans les parkings */
  deLoin: boolean;
  /** Fiche d'un parking ouverte */
  fiche: boolean;
  /** Rayon des parkings montrés autour du lieu (m) */
  rayon: number;
}

/**
 * Lieu qui vaut pour la vue de la carte : c'est lui que montrent le bandeau et la Liste, toujours ensemble.
 * @param connus adresse ou position demandée en dernier, dernière ville choisie et villes enregistrées : ramener la
 *   carte sur l'un d'eux le reprend, l'adresse ou la position avant une ville, plus vaste
 * @param quitte endroit où l'utilisateur a demandé les parkings autour de la carte (✕) : rien n'y est repris
 */
export function lieuDeVue(actuel: Lieu | null, connus: Lieu[], v: VueDuLieu, quitte: Point | null = null): Lieu | null {
  if (v.deLoin) return null;
  if (actuel && ecart(actuel, v.centre) <= portee(actuel)) return actuel;
  // Fiche ouverte depuis la Liste : on y revient ensuite, la Liste ne change pas
  if (actuel && v.fiche && ecart(actuel, v.centre) <= v.rayon + MARGE_FICHE) return actuel;
  const proches = quitte
    ? []
    : connus
        .map((l) => ({ l, d: ecart(l, v.centre) }))
        .filter(({ l, d }) => d <= portee(l))
        .sort((a, b) => Number(a.l.type === 'ville') - Number(b.l.type === 'ville') || a.d - b.d);
  if (proches.length) return proches[0].l;
  return actuel && !lieuQuitte(actuel, v.centre, v.rayon) ? actuel : null;
}

/** L'endroit quitté par ✕ est loin : les villes connues peuvent de nouveau être reprises */
export const loinDe = (endroit: Point, centre: Point) => ecart(endroit, centre) > PORTEE_MAX;

/** « de Poitiers », « d'Angers », « du Havre », « des Sables-d'Olonne » */
export function deVille(nom: string): string {
  if (/^le /i.test(nom)) return `du ${nom.slice(3)}`;
  if (/^les /i.test(nom)) return `des ${nom.slice(4)}`;
  return /^[aeiouyàâäéèêëîïôöùûüœæ]/i.test(nom) ? `d’${nom}` : `de ${nom}`;
}

/** Nom dans le bandeau : « Poitiers » ; « autour de Poitiers » quand la carte est à côté, comme le titre de la Liste */
export function nomDuLieu(lieu: Lieu, centre: Point | null): string {
  if (lieu.type === 'moi' || !centre || ecart(lieu, centre) <= portee(lieu)) return lieu.nom;
  return lieu.type === 'adresse' ? 'près de l’adresse' : `autour ${deVille(lieu.nom)}`;
}

/** Lieu relu du téléphone ; null s'il est absent ou abîmé */
export function lireLieu(x: unknown): Lieu | null {
  const l = x as Lieu | null | undefined;
  if (l?.type !== 'ville' || typeof l.nom !== 'string' || !l.nom) return null;
  if (typeof l.lat !== 'number' || typeof l.lon !== 'number' || !(Math.abs(l.lat) <= 85) || !(Math.abs(l.lon) <= 180)) return null;
  return { type: 'ville', nom: l.nom, ...(typeof l.detail === 'string' ? { detail: l.detail } : {}), lat: l.lat, lon: l.lon };
}
