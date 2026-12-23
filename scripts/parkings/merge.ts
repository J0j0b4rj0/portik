// Fusion des sources : la donnée officielle (collectivité) prime,
// OSM complète (entrées, durée max, horaires, hauteur manquante) et ajoute
// les parkings couverts absents de la source officielle.
import { distance, distanceContour, similariteNoms, type Point } from '../../src/lib/geo.ts';
import type { Entree, Parking, Services } from '../../src/lib/model.ts';
import { formatHauteur } from '../../src/lib/hauteur.ts';
import type { DonneesOSM, EntreeOSM } from './sources/osm.ts';
import { sensEntree } from './sens.ts';

/** Distance max (m) entre une entrée et le contour de son parking */
export const RAYON_ENTREE = 30;
/** Rapprochement officiel ↔ OSM : distance max sans nom commun, et avec nom commun */
export const RAYON_SANS_NOM = 40;
export const RAYON_AVEC_NOM = 200;

type ParkingOSM = DonneesOSM['parkings'][number];

/**
 * Rattache chaque entrée au parking OSM le plus proche (contour à moins de RAYON_ENTREE), et en
 * déduit le sens (entrée, sortie…) d'après les voies qui y passent et le contour de ce parking
 */
export function rattacherEntrees(parkings: ParkingOSM[], entrees: EntreeOSM[]): void {
  for (const en of entrees) {
    let meilleur: ParkingOSM | null = null;
    let dMin = RAYON_ENTREE;
    for (const p of parkings) {
      if (Math.abs(p.lat - en.lat) > 0.01 || Math.abs(p.lon - en.lon) > 0.015) continue;
      const d = p.contour.length > 1 ? distanceContour(en, p.contour) : distance(en.lat, en.lon, p.lat, p.lon);
      if (d <= dMin) {
        dMin = d;
        meilleur = p;
      }
    }
    if (!meilleur) continue;
    const noeud = Number(en.ref.split('/')[1]);
    const souterrain = !!en.souterrain || meilleur.type === 'souterrain';
    en.sens = sensEntree(noeud, en, en.voies ?? [], meilleur.contour, souterrain);
    meilleur.entrees.push(en);
  }
}

/** Ce qui est publié d'une entrée (sans les voies ni les indices de tri) */
const publiee = ({ voies: _v, souterrain: _s, sens: _sens, ...e }: EntreeOSM): Entree => e;

/**
 * Sépare entrées et sorties d'un parking. Les sorties reconnues ne sont plus des entrées (ni
 * pastille, ni verdict, ni « Y aller ») mais restent connues pour signaler leur hauteur ; un sens
 * douteux reste une entrée « à vérifier ». Si tous les points semblent des sorties, c'est le tri
 * qui est suspect : on les garde tous comme entrées à vérifier.
 */
export function repartirEntrees(p: Parking): Parking {
  const points = p.entrees as EntreeOSM[];
  const sorties = points.filter((e) => e.sens === 'sortie');
  const autres = points.filter((e) => e.sens !== 'sortie');
  const { sorties: _anciennes, ...reste } = p;
  if (!autres.length) return { ...reste, entrees: sorties.map((e) => ({ ...publiee(e), aVerifier: true })) };
  return {
    ...reste,
    entrees: autres.map((e) => (e.sens === 'doute' ? { ...publiee(e), aVerifier: true } : publiee(e))),
    ...(sorties.length ? { sorties: sorties.map(publiee) } : {}),
  };
}

function score(off: Parking, osm: ParkingOSM): number | null {
  const pt: Point = { lat: off.lat, lon: off.lon };
  const d = osm.contour.length > 2 ? distanceContour(pt, osm.contour) : distance(off.lat, off.lon, osm.lat, osm.lon);
  const sim = similariteNoms(off.nom, osm.nom);
  if (d <= RAYON_SANS_NOM || (sim >= 0.5 && d <= RAYON_AVEC_NOM)) return d - sim * 100;
  return null;
}

/** Réunit des services ; à clé égale, le dernier l'emporte (on passe la source qui prime en dernier) */
export function fusionnerServices(...liste: (Services | null | undefined)[]): Services | null {
  const s: Services = Object.assign({}, ...liste.filter(Boolean));
  return Object.keys(s).length ? s : null;
}

function completer(off: Parking, osm: ParkingOSM): void {
  off.entrees = [...off.entrees, ...osm.entrees];
  off.dureeMax ??= osm.dureeMax;
  off.horaires ??= osm.horaires;
  off.capacite ??= osm.capacite;
  off.services = fusionnerServices(osm.services, off.services);
  off.sources.push(...osm.sources);
  const hOsm = osm.hauteur;
  if (!hOsm) return;
  if (!off.hauteur) {
    off.hauteur = hOsm;
  } else if (hOsm.std != null && off.hauteur.std != null && Math.abs(hOsm.std - off.hauteur.std) > 0.05) {
    const note = `OpenStreetMap indique ${formatHauteur(hOsm.std)}.`;
    off.hauteur.remarque = off.hauteur.remarque ? `${off.hauteur.remarque} ${note}` : note;
  }
}

/** Distance max (m) pour rattacher un élément OSM voisin de même exploitant à un parking déjà apparié */
export const RAYON_MEME_EXPLOITANT = 50;

const normaliserExploitant = (s: string | null | undefined) =>
  (s ?? '').toLowerCase().normalize('NFD').replace(/[^a-z0-9]/g, '');

const identBordeaux = (p: Parking) => p.sources.find((s) => s.id === 'bordeaux-metropole')?.ref;

export function fusionner(officiels: Parking[], osm: DonneesOSM): Parking[] {
  rattacherEntrees(osm.parkings, osm.entrees);
  const prisO = new Set<number>(), prisM = new Set<number>();
  /** Éléments OSM rattachés à chaque parking officiel (indice) */
  const rattaches = new Map<number, ParkingOSM[]>();
  const rattacher = (o: number, m: number) => {
    prisO.add(o);
    prisM.add(m);
    completer(officiels[o], osm.parkings[m]);
    (rattaches.get(o) ?? rattaches.set(o, []).get(o)!).push(osm.parkings[m]);
  };

  // 1. OSM reprend l'identifiant de Bordeaux Métropole (ref:FR:CUB) : rapprochement
  //    exact, éventuellement de plusieurs éléments (un parking sur plusieurs bâtiments)
  const parIdent = new Map(officiels.map((off, o) => [identBordeaux(off), o]));
  osm.parkings.forEach((p, m) => {
    const o = p.refCub ? parIdent.get(p.refCub) : undefined;
    if (o != null) rattacher(o, m);
  });

  // 2. Appariement par distance et nom, glouton : meilleurs scores d'abord
  const paires: { o: number; m: number; s: number }[] = [];
  officiels.forEach((off, o) =>
    osm.parkings.forEach((p, m) => {
      if (prisO.has(o) || prisM.has(m)) return;
      const s = score(off, p);
      if (s != null) paires.push({ o, m, s });
    }),
  );
  paires.sort((a, b) => a.s - b.s);
  for (const { o, m } of paires) if (!prisO.has(o) && !prisM.has(m)) rattacher(o, m);

  // 3. Élément OSM voisin d'un élément déjà rattaché, de même exploitant : même parking
  //    (ex. hangar 18, à 39 m des hangars 16 et 17 rattachés à Bord'Eau Village)
  let ajout = true;
  while (ajout) {
    ajout = false;
    osm.parkings.forEach((p, m) => {
      if (prisM.has(m) || !normaliserExploitant(p.exploitant)) return;
      for (const [o, liste] of rattaches) {
        const memeExploitant = liste.some(
          (r) => normaliserExploitant(r.exploitant) === normaliserExploitant(p.exploitant),
        );
        if (memeExploitant && liste.some((r) => distanceContours(r.contour, p.contour) <= RAYON_MEME_EXPLOITANT)) {
          rattacher(o, m);
          ajout = true;
          return;
        }
      }
    });
  }

  // 4. Éléments OSM restants : regroupement de ceux qui décrivent un même parking
  const restants = regrouperVoisins(osm.parkings.filter((_, m) => !prisM.has(m)));
  return [...officiels, ...restants].map(repartirEntrees).sort((a, b) => a.nom.localeCompare(b.nom, 'fr'));
}

/** Distance max (m) entre les contours de deux éléments OSM d'un même parking */
export const RAYON_VOISINS = 15;

/** Distance entre deux contours (0 s'ils se chevauchent) */
function distanceContours(a: Point[], b: Point[]): number {
  let min = Infinity;
  for (const p of a) min = Math.min(min, b.length > 1 ? distanceContour(p, b) : distance(p.lat, p.lon, b[0].lat, b[0].lon));
  for (const p of b) if (a.length > 1) min = Math.min(min, distanceContour(p, a));
  return min;
}

/** Deux éléments OSM voisins décrivent-ils le même parking ? */
function memeParking(a: ParkingOSM, b: ParkingOSM): boolean {
  if (a.type !== b.type) return false;
  if (Math.abs(a.lat - b.lat) > 0.01 || Math.abs(a.lon - b.lon) > 0.015) return false;
  const ressemblance =
    (a.capacite != null && a.capacite === b.capacite) ||
    (!!a.exploitant && a.exploitant === b.exploitant) ||
    similariteNoms(a.nom, b.nom) >= 0.5;
  return ressemblance && distanceContours(a.contour, b.contour) <= RAYON_VOISINS;
}

/** « Hangar 16 », « Hangar 17 », « Hangar 18 » → « Hangars 16–18 » */
export function nomCommun(noms: string[]): string {
  const uniques = [...new Set(noms)];
  if (uniques.length === 1) return uniques[0];
  const num = uniques.map((n) => n.match(/^(.*\S)\s+(\d+)$/));
  if (num.every(Boolean) && new Set(num.map((m) => m![1])).size === 1) {
    const valeurs = num.map((m) => Number(m![2])).sort((x, y) => x - y);
    const prefixe = num[0]![1];
    return `${prefixe.endsWith('s') ? prefixe : prefixe + 's'} ${valeurs[0]}–${valeurs.at(-1)}`;
  }
  return uniques.filter((n) => n !== 'Parking')[0] ?? uniques[0];
}

/**
 * Regroupe les éléments OSM qui décrivent un même parking (ex. un parking sur les
 * toits des hangars 16 à 18 du quai des Chartrons, saisi bâtiment par bâtiment).
 */
export function regrouperVoisins(parkings: ParkingOSM[]): Parking[] {
  // Union-find sur les paires « même parking »
  const parent = parkings.map((_, i) => i);
  const racine = (i: number): number => (parent[i] === i ? i : (parent[i] = racine(parent[i])));
  for (let i = 0; i < parkings.length; i++)
    for (let j = i + 1; j < parkings.length; j++)
      if (memeParking(parkings[i], parkings[j])) parent[racine(j)] = racine(i);

  const groupes = new Map<number, ParkingOSM[]>();
  parkings.forEach((p, i) => (groupes.get(racine(i)) ?? groupes.set(racine(i), []).get(racine(i))!).push(p));

  return [...groupes.values()].map((g) => {
    const sansContour = g.map(({ contour: _c, refCub: _r, ...p }) => p as Parking);
    if (g.length === 1) return sansContour[0];
    const [premier] = sansContour;
    const hauteurs = g.map((p) => p.hauteur).filter((h): h is NonNullable<typeof h> => !!h && h.std != null);
    const capacites = [...new Set(g.map((p) => p.capacite).filter((c): c is number => c != null))];
    return {
      ...premier,
      id: premier.id, // identifiant stable : celui du premier élément
      nom: nomCommun(g.map((p) => p.nom)),
      lat: g.reduce((s, p) => s + p.lat, 0) / g.length,
      lon: g.reduce((s, p) => s + p.lon, 0) / g.length,
      // Par prudence, la plus petite hauteur connue
      hauteur: hauteurs.length ? hauteurs.reduce((a, b) => (a.std! <= b.std! ? a : b)) : premier.hauteur,
      // Même capacité recopiée sur chaque élément : un seul parking ; sinon on ne devine pas
      capacite: capacites.length === 1 ? capacites[0] : null,
      dureeMax: g.find((p) => p.dureeMax)?.dureeMax ?? null,
      horaires: g.find((p) => p.horaires)?.horaires ?? null,
      exploitant: g.find((p) => p.exploitant)?.exploitant ?? null,
      url: g.find((p) => p.url)?.url ?? null,
      services: fusionnerServices(...g.map((p) => p.services)),
      entrees: g.flatMap((p) => p.entrees),
      sources: g.flatMap((p) => p.sources),
    };
  });
}
