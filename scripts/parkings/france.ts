// France entière, hors du rectangle de Bordeaux : règles de regroupement propres aux données OSM seules,
// limite avec Bordeaux et découpage en carreaux. Aucune lecture ni écriture ici : voir index-france.ts.
import { createHash } from 'node:crypto';
import { distance, distanceContour, type Point } from '../../src/lib/geo.ts';
import { formatHauteur } from '../../src/lib/hauteur.ts';
import type { Parking } from '../../src/lib/model.ts';
import { absorber, memeNom, motsDistinctifs, RAYON_DOUBLON, rattacherEntrees, rattacherParNom, regrouperVoisins, repartirEntrees, type DeplacementEntree } from './merge.ts';
import { sensEntree } from './sens.ts';
import type { Bbox, DonneesOSM, EntreeOSM } from './sources/osm.ts';

type ParkingOSM = DonneesOSM['parkings'][number];

// ---------------------------------------------------------------------------------------------
// Noms

const NIVEAU = /niveau\s*-?\s*\d+/gi;
/** Mots qui décrivent un parking sans le nommer */
const MOTS_DESCRIPTIFS = new Set(['souterrain', 'couvert', 'public', 'aerien', 'park']);

/** Mots du nom, exploitant compris : vide pour « Parking » ou « Parking souterrain », pas pour « Parking Indigo » */
const motsDuNom = (nom: string) =>
  new Set([...motsDistinctifs(nom.replace(NIVEAU, ''))].filter((m) => m === 'park' || !MOTS_DESCRIPTIFS.has(m)));

/** Mots propres au nom : sans l'exploitant (« Parking Indigo »), le niveau (« Niveau -2 ») ni les mots descriptifs */
export function motsPropres(nom: string, exploitants: (string | null | undefined)[]): Set<string> {
  const deTrop = new Set(exploitants.flatMap((e) => [...motsDistinctifs(e ?? '')]));
  return new Set([...motsDistinctifs(nom.replace(NIVEAU, ''))].filter((m) => !deTrop.has(m) && !MOTS_DESCRIPTIFS.has(m)));
}

const COURTE_DUREE = /minute|kiss\s*(&|and)\s*(fly|ride)|courte dur[ée]e/i;
/** Lettres seules d'un nom (« Parking A - Parly 2 ») : ignorées par motsDistinctifs, elles séparent pourtant deux parkings */
const lettres = (nom: string) => (nom.match(/(?<![\p{L}\d'’.&+-])[A-Z](?![\p{L}\d'’.&+-])/gu) ?? []).sort().join('');

type Nomme = { nom: string; exploitant?: string | null };

/**
 * Deux noms peuvent-ils désigner le même parking ? Non si chacun a des mots que l'autre n'a pas
 * (« Cheval Noir », « Cheval Blanc »), ou si un seul est un arrêt minute. Un nom vide va avec tous, mais
 * un nom d'exploitant n'est pas vide : « Parking Tisséo » va avec « Tisséo Arènes », pas avec « Métro Arènes ».
 */
export function nomsCompatibles(a: Nomme, b: Nomme): boolean {
  const exploitants = [a.exploitant, b.exploitant];
  const A = motsPropres(a.nom, exploitants), B = motsPropres(b.nom, exploitants);
  if (!A.size || !B.size) {
    const a1 = motsDuNom(a.nom), b1 = motsDuNom(b.nom);
    return [...a1].every((m) => b1.has(m)) || [...b1].every((m) => a1.has(m));
  }
  if (COURTE_DUREE.test(a.nom) !== COURTE_DUREE.test(b.nom)) return false;
  if (lettres(a.nom) !== lettres(b.nom)) return false;
  return [...A].every((m) => B.has(m)) || [...B].every((m) => A.has(m));
}

// ---------------------------------------------------------------------------------------------
// Doublons entre deux éléments OSM

export type MotifFusion = 'accolés' | 'même nom' | 'même endroit';

export interface FusionFrance {
  motif: MotifFusion;
  garde: { id: string; nom: string; hauteur: string };
  absorbes: { id: string; nom: string; hauteur: string }[];
  distanceM: number;
  /** Nom du parking après la fusion */
  nom: string;
  /** Hauteur du parking après la fusion */
  hauteur: string;
}

const COUVERTS = new Set(['souterrain', 'silo', 'toit', 'mixte']);
const texteHauteur = (p: Pick<Parking, 'hauteur'>) => (p.hauteur ? (p.hauteur.sansLimite ? 'sans limite' : formatHauteur(p.hauteur.std)) : 'inconnue');
const etiquette = (p: Parking) => ({ id: p.id, nom: p.nom, hauteur: texteHauteur(p) });

/** Capacités compatibles : une inconnue, ou moins de 10 % d'écart */
const capacitesCompatibles = (a: Parking, b: Parking) =>
  a.capacite == null || b.capacite == null || Math.abs(a.capacite - b.capacite) <= 0.1 * Math.max(a.capacite, b.capacite);

/** Hauteur connue et identique */
const memeHauteur = (a: Parking, b: Parking) => a.hauteur?.std != null && a.hauteur.std === b.hauteur?.std;

/**
 * Motif pour lequel deux fiches d'OSM décrivent le même parking, ou null. Plus strict que pour Bordeaux,
 * où l'une des deux est une fiche officielle :
 * - même nom : à moins de 150 m, capacités compatibles, tous deux couverts (un parking de plein air à côté
 *   d'un couvert : seulement à capacité égale, ou à hauteur égale si une capacité manque) ;
 * - même endroit : le point de l'un est dans le contour de l'autre, l'un des deux n'a pas de nom, et ils
 *   sont du même type sans rien qui les oppose, ou de même capacité.
 */
export function motifDoublon(a: Parking, b: Parking, contour: (p: Parking) => Point[]): MotifFusion | null {
  const d = distance(a.lat, a.lon, b.lat, b.lon);
  if (d > RAYON_DOUBLON || !nomsCompatibles(a, b)) return null;
  const memeCapacite = a.capacite != null && a.capacite === b.capacite;
  const exploitants = [a.exploitant, b.exploitant];
  const A = motsPropres(a.nom, exploitants), B = motsPropres(b.nom, exploitants);
  if (A.size && B.size) {
    if (!memeNom(a.nom, b.nom) || !capacitesCompatibles(a, b)) return null;
    const couverts = [a, b].filter((p) => COUVERTS.has(p.type)).length;
    if (couverts === 2) return 'même nom';
    const uneInconnue = a.capacite == null || b.capacite == null;
    return couverts === 1 && (memeCapacite || (uneInconnue && memeHauteur(a, b))) ? 'même nom' : null;
  }
  const dans = (p: Parking, q: Parking) => contour(q).length > 2 && distanceContour(p, contour(q)) === 0;
  if (!dans(a, b) && !dans(b, a)) return null;
  if (memeCapacite) return 'même endroit';
  const opposes = a.hauteur && b.hauteur && !memeHauteur(a, b);
  return a.type === b.type && COUVERTS.has(a.type) && capacitesCompatibles(a, b) && !opposes ? 'même endroit' : null;
}

/** Le nom le plus précis : « Gare-Charles De Gaulle » plutôt que « Parking Indigo », lui-même plutôt que « Parking » */
function nomPrecis(ps: Nomme[]): string {
  const precision = (p: Nomme) => motsPropres(p.nom, [p.exploitant]).size * 10 + (motsDistinctifs(p.nom).size ? 1 : 0);
  return ps.reduce((a, b) => (precision(b) > precision(a) ? b : a)).nom;
}

/** Fiche gardée : celle qui a un contour (sa position est la bonne), puis un nom, une hauteur, la plus grande */
function rang(p: Parking, contour: (p: Parking) => Point[]): number[] {
  return [contour(p).length > 2 ? 0 : 1, motsPropres(p.nom, [p.exploitant]).size ? 0 : 1, p.hauteur ? 0 : 1, -(p.capacite ?? 0)];
}

/** Réunit les doublons d'OSM, les plus proches d'abord ; chaque fusion est ajoutée à `fusions` pour le rapport */
export function fusionnerDoublonsOSM(parkings: Parking[], contour: (p: Parking) => Point[], fusions: FusionFrance[] = []): Parking[] {
  const paires: { a: Parking; b: Parking; d: number }[] = [];
  const tries = [...parkings].sort((a, b) => a.lat - b.lat);
  for (let i = 0; i < tries.length; i++)
    for (let j = i + 1; j < tries.length && tries[j].lat - tries[i].lat < 0.0014; j++)
      if (motifDoublon(tries[i], tries[j], contour))
        paires.push({ a: tries[i], b: tries[j], d: distance(tries[i].lat, tries[i].lon, tries[j].lat, tries[j].lon) });
  paires.sort((x, y) => x.d - y.d);
  const absorbes = new Set<Parking>();
  for (const { a, b, d } of paires) {
    if (absorbes.has(a) || absorbes.has(b)) continue;
    // Revérifié : la fiche a pu changer avec une fusion précédente
    const motif = motifDoublon(a, b, contour);
    if (!motif) continue;
    const ra = rang(a, contour), rb = rang(b, contour);
    const k = ra.findIndex((v, i) => v !== rb[i]);
    const [garde, absorbe] = k < 0 || ra[k] < rb[k] ? [a, b] : [b, a];
    const avant = { garde: etiquette(garde), absorbes: [etiquette(absorbe)] };
    // Un nom précis est gardé tel quel : l'autre ne sert que si celui de la fiche gardée ne dit rien
    const nom = motsPropres(garde.nom, [garde.exploitant]).size ? garde.nom : nomPrecis([garde, absorbe]);
    absorber(garde, absorbe);
    garde.nom = nom;
    garde.gratuit ??= absorbe.gratuit;
    garde.sourceTarifs ??= absorbe.sourceTarifs;
    garde.url ??= absorbe.url;
    absorbes.add(absorbe);
    fusions.push({ motif, ...avant, distanceM: Math.round(d), nom: garde.nom, hauteur: texteHauteur(garde) });
  }
  return parkings.filter((p) => !absorbes.has(p));
}

/** Entrée restée sans parking, du même nom qu'un parking à moins de 150 m (« Parking Blossac » → « Blossac ») */
export function rattacherMemeNom(parkings: Parking[], libres: EntreeOSM[], deplacements: DeplacementEntree[] = []): EntreeOSM[] {
  return libres.filter((en) => {
    if (!en.nom?.trim()) return true;
    let cible: Parking | null = null, dMin = RAYON_DOUBLON;
    for (const p of parkings) {
      if (Math.abs(p.lat - en.lat) > 0.01 || !memeNom(p.nom, en.nom) || lettres(p.nom) !== lettres(en.nom)) continue;
      const d = distance(p.lat, p.lon, en.lat, en.lon);
      if (d <= dMin) [cible, dMin] = [p, d];
    }
    if (!cible) return true;
    // Comme rattacherParNom : sans contour, le sens ne se déduit que de la pente d'un souterrain
    en.sens = sensEntree(Number(en.ref.split('/')[1]), en, en.voies ?? [], [], !!en.souterrain || cible.type === 'souterrain');
    cible.entrees = [...cible.entrees, en];
    deplacements.push({ entree: { ref: en.ref, nom: en.nom }, de: null, vers: { id: cible.id, nom: cible.nom }, distanceM: Math.round(dMin) });
    return false;
  });
}

// ---------------------------------------------------------------------------------------------
// Limite avec Bordeaux

/** Le segment [p, q] touche-t-il le rectangle ? (Liang-Barsky) */
function segmentTouche(p: Point, q: Point, [sud, ouest, nord, est]: Bbox): boolean {
  let t0 = 0, t1 = 1;
  const dx = q.lon - p.lon, dy = q.lat - p.lat;
  for (const [d, e] of [[-dx, p.lon - ouest], [dx, est - p.lon], [-dy, p.lat - sud], [dy, nord - p.lat]]) {
    if (d === 0) {
      if (e < 0) return false;
      continue;
    }
    const t = e / d;
    if (d < 0) t0 = Math.max(t0, t);
    else t1 = Math.min(t1, t);
    if (t0 > t1) return false;
  }
  return true;
}

/**
 * Un contour touche-t-il le rectangle ? Même règle qu'Overpass pour le fichier de Bordeaux : ce qui touche
 * le rectangle est à Bordeaux, tout le reste à la France. Ni doublon, ni trou.
 */
export function toucheRectangle(contour: Point[], bbox: Bbox): boolean {
  if (contour.length === 1) return segmentTouche(contour[0], contour[0], bbox);
  return contour.some((p, i) => i > 0 && segmentTouche(contour[i - 1], p, bbox));
}

// ---------------------------------------------------------------------------------------------
// Fusion

/** Accès piéton saisi comme une entrée de voiture */
const PIETON = /pi[ée]ton|pedestrian/i;
const SORTIE_NOMMEE = /\bsortie\b/i;

export interface ResultatFrance {
  parkings: Parking[];
  fusions: FusionFrance[];
  deplacements: DeplacementEntree[];
  /** Références OSM laissées au fichier de Bordeaux */
  refsBordeaux: string[];
  /** Entrées dont le parking n'est pas dans les données */
  entreesLibres: EntreeOSM[];
}

/**
 * Parkings de France d'après OSM, sans ceux de Bordeaux. Tout est calculé sur la France entière, Bordeaux
 * compris, et le rectangle n'est retiré qu'à la fin : une entrée ou un doublon à cheval sur la limite est
 * bien rattaché à son parking.
 */
export function construireFrance(osm: DonneesOSM, rectangleBordeaux: Bbox): ResultatFrance {
  const contours = new Map(osm.parkings.map((p) => [p.sources[0].ref, p.contour]));
  const parRef = new Map(osm.parkings.map((p) => [p.sources[0].ref, p as ParkingOSM]));
  const contour = (p: Parking) => contours.get(p.sources[0].ref) ?? [];
  const fusions: FusionFrance[] = [];
  const deplacements: DeplacementEntree[] = [];

  let libres = rattacherEntrees(osm.parkings, osm.entrees.filter((e) => !PIETON.test(e.nom ?? '')));

  const groupes = regrouperVoisins(osm.parkings, nomsCompatibles);
  for (const g of groupes) {
    if (g.sources.length < 2) continue;
    const membres = g.sources.map((s) => parRef.get(s.ref)!);
    g.nom = nomPrecis(membres);
    const hauteurs = [...new Set(membres.map((m) => m.hauteur?.std).filter((h): h is number => h != null))].sort((a, b) => a - b);
    if (hauteurs.length > 1 && g.hauteur)
      g.hauteur = { ...g.hauteur, remarque: `Plusieurs hauteurs pour ce parking dans OpenStreetMap : ${hauteurs.map(formatHauteur).join(', ')}. La plus basse est retenue.` };
    const [premier, ...autres] = membres;
    fusions.push({
      motif: 'accolés',
      garde: etiquette(premier),
      absorbes: autres.map(etiquette),
      distanceM: Math.round(Math.max(...autres.map((m) => distance(premier.lat, premier.lon, m.lat, m.lon)))),
      nom: g.nom,
      hauteur: texteHauteur(g),
    });
  }

  const tous = fusionnerDoublonsOSM(groupes, contour, fusions);
  libres = rattacherMemeNom(tous, libres, deplacements);
  rattacherParNom(tous, libres, deplacements, nomsCompatibles);
  // Un point nommé « Sortie » ou tagué entrance=exit en est une, quel que soit le sens déduit des voies
  for (const p of tous)
    for (const e of p.entrees as EntreeOSM[]) if (e.sortieTaguee || (SORTIE_NOMMEE.test(e.nom ?? '') && !/entr[ée]e/i.test(e.nom!))) e.sens = 'sortie';
  const rattachees = new Set(tous.flatMap((p) => p.entrees.map((e) => e.ref)));

  const aBordeaux = (p: Parking) => p.sources.some((s) => toucheRectangle(contours.get(s.ref) ?? [p], rectangleBordeaux));
  const bordeaux = new Set(tous.filter(aBordeaux));
  const idsBordeaux = new Set([...bordeaux].flatMap((p) => p.sources.map((s) => `osm:${s.ref}`)));
  return {
    parkings: tous.filter((p) => !bordeaux.has(p)).map(repartirEntrees),
    fusions: fusions.filter((f) => !idsBordeaux.has(f.garde.id)),
    deplacements: deplacements.filter((d) => !idsBordeaux.has(d.vers.id)),
    refsBordeaux: [...bordeaux].flatMap((p) => p.sources.map((s) => s.ref)),
    entreesLibres: libres.filter((e) => !rattachees.has(e.ref)),
  };
}

// ---------------------------------------------------------------------------------------------
// Carreaux

/** Côté d'un carreau, en degrés (environ 111 km sur 75 km) */
export const PAS = 1;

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

export const idCarreau = (lat: number, lon: number) => `${Math.floor(lat / PAS)}_${Math.floor(lon / PAS)}`;

/** Hauteur connue, du parking ou d'au moins une entrée */
export const hauteurConnue = (p: Parking) => !!p.hauteur || p.entrees.some((e) => e.hauteur != null);

const arrondi = (n: number) => Math.round(n * 1e6) / 1e6;

/** Parking publié : sans les champs facultatifs vides, positions à 10 cm près */
export function alleger(p: Parking): Parking {
  const point = <T extends Point>(e: T): T => ({ ...e, lat: arrondi(e.lat), lon: arrondi(e.lon) });
  const net = <T extends object>(o: T): T => Object.fromEntries(Object.entries(o).filter(([, v]) => v != null && !(Array.isArray(v) && !v.length))) as T;
  return {
    ...net(point(p)),
    hauteur: p.hauteur,
    entrees: p.entrees.map((e) => net(point(e))),
    ...(p.sorties?.length ? { sorties: p.sorties.map((e) => net(point(e))) } : {}),
  };
}

/** Range chaque parking dans un carreau et un seul, d'après son point */
export function decouper(parkings: Parking[]): { resume: ResumeCarreau; contenu: string }[] {
  const carreaux = new Map<string, Parking[]>();
  for (const p of parkings) {
    const id = idCarreau(p.lat, p.lon);
    (carreaux.get(id) ?? carreaux.set(id, []).get(id)!).push(p);
  }
  return [...carreaux]
    .sort(([a], [b]) => a.localeCompare(b, 'fr', { numeric: true }))
    .map(([id, liste]) => {
      // Ordre stable : deux générations des mêmes données donnent le même fichier
      const tries = [...liste].sort((a, b) => (a.id < b.id ? -1 : 1));
      const contenu = JSON.stringify({ id, parkings: tries.map(alleger) });
      const moyenne = (f: (p: Parking) => number) => Math.round((tries.reduce((s, p) => s + f(p), 0) / tries.length) * 1e3) / 1e3;
      return {
        contenu,
        resume: {
          id,
          nb: tries.length,
          nbHauteur: tries.filter(hauteurConnue).length,
          centre: [moyenne((p) => p.lon), moyenne((p) => p.lat)],
          empreinte: createHash('sha256').update(contenu).digest('hex').slice(0, 10),
        },
      };
    });
}

/**
 * Raison de refuser de nouvelles données (réponse incomplète d'une source), ou null. On garde alors les
 * dernières valides.
 */
export function refus(nouveau: { nb: number; nbHauteur: number }, ancien: { nb: number; nbHauteur: number } | null): string | null {
  if (nouveau.nb < 4000) return `${nouveau.nb} parkings seulement (au moins 4 000 attendus)`;
  if (nouveau.nbHauteur < 1500) return `${nouveau.nbHauteur} hauteurs seulement (au moins 1 500 attendues)`;
  if (ancien && nouveau.nb < 0.9 * ancien.nb) return `${nouveau.nb} parkings au lieu de ${ancien.nb}`;
  if (ancien && nouveau.nbHauteur < 0.9 * ancien.nbHauteur) return `${nouveau.nbHauteur} hauteurs au lieu de ${ancien.nbHauteur}`;
  return null;
}
