// France hors de Bordeaux : fichiers en carreaux de 1°, chargés selon l'endroit regardé. Fonctions pures :
// quels carreaux charger, ce qu'on sait d'un endroit, et préparation des parkings lus. État : france.svelte.ts.
import { REFERENCE_PARTIELLE_MM } from './compatibilite.ts';
import { distance, type Point } from './geo.ts';
import type { DatasetSource, Parking, TypeParking } from './model.ts';

/** Côté d'un carreau, en degrés (environ 111 km sur 75 km) */
export const PAS = 1;

/** Rectangle : sud, ouest, nord, est */
export type Boite = [sud: number, ouest: number, nord: number, est: number];

/** Emprise des 28 communes de Bordeaux Métropole (avec une petite marge) : elle a son propre fichier */
export const BBOX_BORDEAUX: Boite = [44.7, -0.82, 45.0, -0.39];

export interface ResumeCarreau {
  /** Coin sud-ouest « latitude_longitude » : « 46_0 » va de 46 à 47° N et de 0 à 1° E */
  id: string;
  nb: number;
  nbHauteur: number;
  /** Centre des parkings du carreau, pour une bulle sur la carte vue de loin */
  centre: [lon: number, lat: number];
  /** Change seulement quand le contenu change : le téléphone ne recharge que ce qui a bougé */
  empreinte: string;
}

export interface IndexFrance {
  version: 1;
  genere: string;
  pas: number;
  sources: DatasetSource[];
  /** Rectangles couverts par un autre fichier (Bordeaux) */
  exclus: { fichier: string; bbox: Boite }[];
  nb: number;
  nbHauteur: number;
  carreaux: ResumeCarreau[];
}

export const idCarreau = (lat: number, lon: number) => `${Math.floor(lat / PAS)}_${Math.floor(lon / PAS)}`;

// ---------------------------------------------------------------------------------------------
// Quels carreaux charger

/** Partie de la carte affichée */
export interface Vue {
  boite: Boite;
  lat: number;
  lon: number;
  zoom: number;
}

/** À partir de ce zoom, les parkings des carreaux affichés sont chargés ; de plus loin, une bulle par carreau */
export const ZOOM_CARREAUX = 8;
/** La Liste montre les parkings autour du centre de la carte, dans ce rayon (m)… */
export const RAYON_LISTE = 30_000;
/** … et pas plus que ce nombre : elle dessine toutes ses lignes */
export const MAX_LISTE = 300;

/** Rectangle qui contient tout ce qui est à moins de `rayon` mètres d'un point */
export function boiteAutour({ lat, lon }: Point, rayon: number): Boite {
  const dLat = rayon / 111_000;
  const dLon = dLat / Math.cos((lat * Math.PI) / 180);
  return [lat - dLat, lon - dLon, lat + dLat, lon + dLon];
}

const dansBoite = ({ lat, lon }: Point, [sud, ouest, nord, est]: Boite) => lat >= sud && lat <= nord && lon >= ouest && lon <= est;

/** Carreaux publiés qui touchent un rectangle */
function carreauxDe(index: IndexFrance, [sud, ouest, nord, est]: Boite): string[] {
  return index.carreaux
    .map((c) => c.id)
    .filter((id) => {
      const [y, x] = id.split('_').map((n) => Number(n) * PAS);
      return y <= nord && y + PAS >= sud && x <= est && x + PAS >= ouest;
    });
}

/** Carreaux à charger pour une vue : ceux qu'on voit et ceux de la Liste, le plus proche du centre d'abord */
export function carreauxDeVue(index: IndexFrance, vue: Vue): string[] {
  if (vue.zoom < ZOOM_CARREAUX) return [];
  const ids = new Set([...carreauxDe(index, vue.boite), ...carreauxDe(index, boiteAutour(vue, RAYON_LISTE))]);
  const ecart = (id: string) => {
    const [y, x] = id.split('_').map((n) => (Number(n) + 0.5) * PAS);
    return Math.hypot(y - vue.lat, (x - vue.lon) * Math.cos((vue.lat * Math.PI) / 180));
  };
  return [...ids].sort((a, b) => ecart(a) - ecart(b));
}

/** Carreaux des parkings autour d'un lieu choisi, même si la carte n'y est pas encore */
export const carreauxDuLieu = (index: IndexFrance, lieu: Point): string[] => carreauxDe(index, boiteAutour(lieu, RAYON_LISTE));

/** Distance (m) à laquelle un favori ou une correction peut retrouver son parking (RAYON_REF d'empreinte.ts) */
const RAYON_SUIVI = 300;

/** L'endroit est-il dans le rectangle de Bordeaux, qui a son propre fichier ? */
export const aBordeaux = (p: Point) => dansBoite(p, BBOX_BORDEAUX);

/** Carreaux autour d'un favori ou d'une correction ; aucun loin des bords du rectangle de Bordeaux */
function carreauxSuivi(index: IndexFrance, p: Point): string[] {
  const boite = boiteAutour(p, RAYON_SUIVI);
  const [sud, ouest, nord, est] = boite;
  return aBordeaux({ lat: sud, lon: ouest }) && aBordeaux({ lat: nord, lon: est }) ? [] : carreauxDe(index, boite);
}

/** Carreaux où chercher des favoris et des corrections : toujours chargés */
export const carreauxSuivis = (index: IndexFrance, points: Point[]): string[] =>
  [...new Set(points.flatMap((p) => carreauxSuivi(index, p)))].sort();

/**
 * Sait-on tout des parkings autour de ce point ? Sinon, un favori ou une correction introuvable n'est pas
 * « disparu » : son carreau n'est simplement pas chargé (hors ligne), et on n'y touche pas.
 * @param index null : index de la France illisible ; on ne sait rien en dehors de Bordeaux
 */
export function endroitCharge(p: Point, index: IndexFrance | null, charges: ReadonlySet<string>): boolean {
  if (!index) return aBordeaux(p);
  return carreauxSuivi(index, p).every((id) => charges.has(id));
}

// ---------------------------------------------------------------------------------------------
// Parkings lus

const COUVERTS: ReadonlySet<TypeParking> = new Set(['souterrain', 'silo', 'mixte', 'couvert']);

/**
 * Parking couvert avec une seule hauteur, au-dessus de 2 m : elle ne vaut peut-être que pour une partie du
 * parking (Hôtel de Ville de Poitiers : 2,90 m dans OSM, 1,90 m dans les étages). Le verdict en tient compte
 * (voir `evaluer`).
 */
export function hauteurPeutEtrePartielle(p: Pick<Parking, 'type' | 'hauteur'>): boolean {
  const h = p.hauteur;
  return COUVERTS.has(p.type) && !!h && !h.sansLimite && h.max == null && h.std != null && h.std > 2;
}

/**
 * Parkings d'un carreau, prêts pour l'appli. Bordeaux est régénéré plus souvent que la France : si un parking
 * à la limite passe d'un fichier à l'autre entre-temps, celui de Bordeaux l'emporte.
 */
export function preparerCarreau(parkings: Parking[], refsBordeaux: ReadonlySet<string>): Parking[] {
  return parkings
    .filter((p) => !p.sources.some((s) => s.id === 'osm' && refsBordeaux.has(s.ref)))
    .map((p) => (hauteurPeutEtrePartielle(p) ? { ...p, hauteur: { ...p.hauteur!, peutEtrePartielle: true as const } } : p));
}

/** Parkings autour du centre de la carte ou du lieu choisi, le plus proche d'abord, MAX_LISTE au plus */
export function parkingsAutour(parkings: Parking[], centre: Point, rayon = RAYON_LISTE): Parking[] {
  const [sud, ouest, nord, est] = boiteAutour(centre, rayon);
  return parkings
    .filter((p) => dansBoite(p, [sud, ouest, nord, est]))
    .map((p) => ({ p, d: distance(p.lat, p.lon, centre.lat, centre.lon) }))
    .filter(({ d }) => d <= rayon)
    .sort((a, b) => a.d - b.d)
    .slice(0, MAX_LISTE)
    .map(({ p }) => p);
}

// ---------------------------------------------------------------------------------------------
// Dernière zone vue

export interface Depart {
  centre: [lon: number, lat: number];
  zoom: number;
}

/** Une adresse cherchée ou une position ne doit pas se lire dans la dernière zone vue */
const RAYON_DISCRET = 2_000;

/**
 * Dernière zone vue, à retenir sur le téléphone. Près d'une adresse cherchée ou de la position de l'utilisateur, elle
 * est arrondie à environ 1 km : le bon quartier, jamais l'endroit exact.
 */
export function departARetenir(v: Pick<Vue, 'lat' | 'lon' | 'zoom'>, discrets: Point[]): Depart {
  if (!discrets.some((p) => distance(p.lat, p.lon, v.lat, v.lon) <= RAYON_DISCRET)) return { centre: [v.lon, v.lat], zoom: v.zoom };
  const flou = (n: number) => Math.round(n * 100) / 100;
  return { centre: [flou(v.lon), flou(v.lat)], zoom: Math.min(v.zoom, 13) };
}

/** Dernière zone vue, relue du téléphone ; null si elle est absente ou abîmée */
export function lireDepart(x: unknown): Depart | null {
  const d = x as Depart | null | undefined;
  const [lon, lat] = Array.isArray(d?.centre) ? d.centre : [];
  const valide = (n: unknown, max: number) => typeof n === 'number' && Math.abs(n) <= max;
  if (!valide(lon, 180) || !valide(lat, 85) || !valide(d?.zoom, 24)) return null;
  return { centre: [lon!, lat!], zoom: d!.zoom };
}
