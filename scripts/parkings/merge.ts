// Fusion des sources : la donnée officielle (collectivité) prime,
// OSM complète (entrées, durée max, horaires, hauteur manquante) et ajoute
// les parkings couverts absents de la source officielle.
import { distance, distanceContour, similariteNoms, type Point } from '../../src/lib/geo.ts';
import type { Entree, Hauteur, Parking, Services } from '../../src/lib/model.ts';
import { formatHauteur, hauteurReference } from '../../src/lib/hauteur.ts';
import { formatPrix, LIBELLES_SOURCE } from '../../src/lib/format.ts';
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
 * déduit le sens (entrée, sortie…) d'après les voies qui y passent et le contour de ce parking.
 * Rend les entrées restées sans parking.
 */
export function rattacherEntrees(parkings: ParkingOSM[], entrees: EntreeOSM[]): EntreeOSM[] {
  const libres: EntreeOSM[] = [];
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
    if (!meilleur) {
      libres.push(en);
      continue;
    }
    const noeud = Number(en.ref.split('/')[1]);
    const souterrain = !!en.souterrain || meilleur.type === 'souterrain';
    en.sens = sensEntree(noeud, en, en.voies ?? [], meilleur.contour, souterrain);
    meilleur.entrees.push(en);
  }
  return libres;
}

/** Distance max (m) entre une entrée nommée et le point du parking que son nom désigne */
export const RAYON_NOM_ENTREE = 150;
/**
 * Avance minimale (en mots du nom de l'entrée) du parking désigné sur chacun des autres : « P2 Gare
 * Saint-Jean », à 9 m du parking Gare Saint Jean, ne part pas au P2 Sud pour le seul mot « P2 »
 */
export const MOTS_NOM_ENTREE = 2;

export interface DeplacementEntree {
  entree: { ref: string; nom: string };
  /** null : l'entrée n'était rattachée à aucun parking */
  de: { id: string; nom: string } | null;
  vers: { id: string; nom: string };
  distanceM: number;
}

/**
 * Une entrée qui porte un nom va au parking que ce nom désigne. Le rattachement au contour le plus proche
 * se trompe quand une entrée est posée sur le bâtiment d'un voisin : « Arrêt minute 3 », sur le contour du
 * P4 Belcier, est l'entrée du P3 Belcier Arrêt Minute. Parmi les parkings à moins de RAYON_NOM_ENTREE (et
 * le parking actuel), on compte les mots distinctifs du nom de l'entrée présents dans le nom de chacun,
 * sans les mots communs à tous (« gare », « saint », « jean ») : l'entrée va au parking qui en a le plus,
 * avec au moins MOTS_NOM_ENTREE d'avance sur chacun des autres. Une entrée restée sans parking est
 * rattachée de la même façon.
 * @param deplacements reçoit chaque entrée déplacée, pour le journal de la génération
 * @param compatibles condition de plus entre l'entrée et le parking (France : « Sud » ne va pas à « Nord »)
 */
export function rattacherParNom(
  parkings: Parking[],
  libres: EntreeOSM[],
  deplacements: DeplacementEntree[] = [],
  compatibles?: (entree: { nom: string }, p: Parking) => boolean,
): void {
  const actuel = new Map<EntreeOSM, Parking>();
  for (const p of parkings) for (const e of p.entrees as EntreeOSM[]) if (e.nom?.trim()) actuel.set(e, p);
  const nommees = [...actuel.keys(), ...libres.filter((e) => e.nom?.trim())];
  for (const en of nommees) {
    const courant = actuel.get(en) ?? null;
    const voisins = parkings.filter(
      (p) =>
        p === courant ||
        (Math.abs(p.lat - en.lat) < 0.01 && Math.abs(p.lon - en.lon) < 0.015 && distance(en.lat, en.lon, p.lat, p.lon) <= RAYON_NOM_ENTREE),
    );
    if (!voisins.length) continue;
    const mots = motsDistinctifs(en.nom!);
    const motsVoisins = voisins.map((p) => motsDistinctifs(p.nom));
    const communs = new Set(voisins.length > 1 ? [...motsVoisins[0]].filter((m) => motsVoisins.every((v) => v.has(m))) : []);
    const scores = motsVoisins.map((v) => [...mots].filter((m) => v.has(m) && !communs.has(m)).length);
    const max = Math.max(...scores);
    const i = scores.indexOf(max);
    const deuxieme = Math.max(0, ...scores.filter((_, j) => j !== i));
    if (max - deuxieme < MOTS_NOM_ENTREE) continue;
    const cible = voisins[i];
    if (cible === courant || (compatibles && !compatibles({ nom: en.nom! }, cible))) continue;
    if (courant) courant.entrees = courant.entrees.filter((e) => e !== en);
    else {
      // Sans contour connu, le sens ne se déduit que de la pente (souterrain) : souvent « inconnu »
      const souterrain = !!en.souterrain || cible.type === 'souterrain';
      en.sens = sensEntree(Number(en.ref.split('/')[1]), en, en.voies ?? [], [], souterrain);
    }
    cible.entrees = [...cible.entrees, en];
    deplacements.push({
      entree: { ref: en.ref, nom: en.nom! },
      de: courant ? { id: courant.id, nom: courant.nom } : null,
      vers: { id: cible.id, nom: cible.nom },
      distanceM: Math.round(distance(en.lat, en.lon, cible.lat, cible.lon)),
    });
  }
}

/** Ce qui est publié d'une entrée (sans les voies ni les indices de tri) */
const publiee = ({ voies: _v, souterrain: _s, sens: _sens, sortieTaguee: _t, ...e }: EntreeOSM): Entree => e;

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
  // Pour savoir si l'on peut ressortir (src/lib/acces.ts) : inutile si aucune sortie n'a de hauteur
  const sortieConnue = sorties.some((e) => e.hauteur != null);
  return {
    ...reste,
    entrees: autres.map((e) => (e.sens === 'doute' ? { ...publiee(e), aVerifier: true } : e.sens === 'entree' && sortieConnue ? { ...publiee(e), sensUnique: true } : publiee(e))),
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

/**
 * @param fusions reçoit les doublons fusionnés, pour le journal de la génération
 * @param deplacements reçoit les entrées rattachées d'après leur nom, pour le journal
 */
export function fusionner(officiels: Parking[], osm: DonneesOSM, fusions: Fusion[] = [], deplacements: DeplacementEntree[] = []): Parking[] {
  const libres = rattacherEntrees(osm.parkings, osm.entrees);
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

  // 5. Doublons : deux fiches du même parking, dont au moins une officielle
  const tous = fusionnerDoublons([...officiels, ...restants], fusions);
  // 6. Entrées nommées : au parking que leur nom désigne
  rattacherParNom(tous, libres, deplacements);
  return tous.map(repartirEntrees).sort((a, b) => a.nom.localeCompare(b.nom, 'fr'));
}

/** Doublons : distance max (m) entre une fiche officielle et un élément OSM seul, et entre deux fiches officielles */
export const RAYON_DOUBLON = 150;
export const RAYON_DOUBLON_OFFICIELS = 30;

/** Mots qui ne distinguent pas deux parkings : « Parc Relais Pessac Centre, Mixte » = « Pessac Centre » */
const MOTS_GENERIQUES = new Set(['parking', 'parc', 'relais', 'mixte', 'de', 'du', 'des', 'la', 'le', 'les', 'et']);

/**
 * Mots qui distinguent un parking : sans accents ni casse, sans les mots génériques ni les lettres
 * seules, mais avec les numéros (« P3 » et « P4 » restent deux parkings). Vide pour « Parking ».
 */
export function motsDistinctifs(nom: string): Set<string> {
  return new Set(
    nom
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .split(/[^a-z0-9]+/)
      .filter((m) => (m.length > 1 || /\d/.test(m)) && !MOTS_GENERIQUES.has(m)),
  );
}

/** Même nom à l'ordre et aux mots génériques près ; jamais pour un nom vide (« Parking ») */
export function memeNom(a: string, b: string): boolean {
  const A = motsDistinctifs(a), B = motsDistinctifs(b);
  return A.size > 0 && A.size === B.size && [...A].every((m) => B.has(m));
}

export interface Fusion {
  garde: { id: string; nom: string };
  absorbe: { id: string; nom: string };
  distanceM: number;
}

const estOfficiel = (p: Parking) => p.sources.some((s) => s.id === 'bordeaux-metropole');

/** Fiche gardée : comptage en direct, puis officielle, puis avec hauteur, puis la plus grande */
function rangPrincipal(p: Parking): number[] {
  return [p.tempsReel ? 0 : 1, estOfficiel(p) ? 0 : 1, p.hauteur ? 0 : 1, -(p.capacite ?? 0)];
}
const avant = (a: Parking, b: Parking) => {
  const ra = rangPrincipal(a), rb = rangPrincipal(b);
  for (let i = 0; i < ra.length; i++) if (ra[i] !== rb[i]) return ra[i] < rb[i];
  return true;
};

/** Hauteur de référence (m), Infinity sans limite */
const refHauteur = (h: Hauteur) => (h.sansLimite ? Infinity : hauteurReference(h));

/**
 * Hauteurs de deux fiches du même parking : la plus basse l'emporte, et la remarque donne
 * les deux, chacune avec sa source.
 */
function hauteurDoublon(garde: Parking, absorbe: Parking): Hauteur | null {
  const a = garde.hauteur, b = absorbe.hauteur;
  if (!a || !b) return a ?? b;
  const ra = refHauteur(a), rb = refHauteur(b);
  if (ra == null || rb == null) return ra == null ? b : a;
  if (Math.abs(ra - rb) < 0.005) return a;
  const val = (r: number) => (r === Infinity ? 'sans limite' : formatHauteur(r));
  const ligne = (p: Parking, h: Hauteur, r: number) => `${val(r)} selon ${LIBELLES_SOURCE[h.source]} (« ${p.nom} »)`;
  const note = `Deux fiches pour ce parking : ${ligne(garde, a, ra)}, ${ligne(absorbe, b, rb)}. La plus basse est retenue.`;
  const basse = rb < ra ? b : a;
  return { ...basse, remarque: basse.remarque ? `${basse.remarque} ${note}` : note };
}

/** Infos et tarifs d'une fiche officielle absorbée (parc relais), en texte : sa capacité ne s'ajoute pas */
function infosDoublon(garde: Parking, absorbe: Parking): string | null {
  const ajouts: string[] = [];
  if (absorbe.infos?.trim()) ajouts.push(`${absorbe.nom} : ${absorbe.infos.trim()}`);
  const tarifs = absorbe.tarifs ?? [];
  if (tarifs.length && JSON.stringify(tarifs) !== JSON.stringify(garde.tarifs ?? []))
    ajouts.push(`Tarifs ${absorbe.nom} : ${tarifs.map((t) => `${t.libelle} ${formatPrix(t.prix)}`).join(', ')}`);
  return [garde.infos?.trim(), ...ajouts].filter(Boolean).join(' · ') || null;
}

/** Réunit deux fiches d'un même parking : la plus basse des hauteurs du parking, les entrées gardent la leur */
export function absorber(garde: Parking, absorbe: Parking): void {
  const refs = new Set(garde.entrees.map((e) => e.ref));
  garde.entrees = [...garde.entrees, ...absorbe.entrees.filter((e) => !refs.has(e.ref))];
  garde.hauteur = hauteurDoublon(garde, absorbe);
  // Infos d'une fiche officielle seulement, comme pour les autres rapprochements avec OSM
  if (estOfficiel(absorbe)) garde.infos = infosDoublon(garde, absorbe);
  if (garde.type === 'inconnu') garde.type = absorbe.type;
  garde.capacite ??= absorbe.capacite;
  garde.placesPmr ??= absorbe.placesPmr;
  garde.dureeMax ??= absorbe.dureeMax;
  garde.horaires ??= absorbe.horaires;
  garde.adresse ??= absorbe.adresse;
  garde.exploitant ??= absorbe.exploitant;
  garde.tempsReel ??= absorbe.tempsReel;
  garde.services = fusionnerServices(absorbe.services, garde.services);
  // Ses références suivent : favoris et corrections du téléphone retrouvent ainsi le parking gardé
  garde.sources.push(...absorbe.sources);
}

/**
 * Réunit deux fiches d'un même parking : même nom (aux mots génériques près), dont au moins une
 * officielle, à moins de RAYON_DOUBLON (RAYON_DOUBLON_OFFICIELS entre deux fiches officielles).
 * Jamais deux fiches qui ont chacune leur comptage en direct : ce sont deux parkings.
 * Ex. Bourse-Jaurès saisi deux fois sur OSM, parc relais « Mixte » dans un parking Metpark.
 */
export function fusionnerDoublons(parkings: Parking[], fusions: Fusion[] = []): Parking[] {
  const paires: { a: Parking; b: Parking; d: number }[] = [];
  for (let i = 0; i < parkings.length; i++)
    for (let j = i + 1; j < parkings.length; j++) {
      const a = parkings[i], b = parkings[j];
      if (!estOfficiel(a) && !estOfficiel(b)) continue;
      if (a.tempsReel && b.tempsReel) continue;
      const d = distance(a.lat, a.lon, b.lat, b.lon);
      const rayon = estOfficiel(a) && estOfficiel(b) ? RAYON_DOUBLON_OFFICIELS : RAYON_DOUBLON;
      if (d <= rayon && memeNom(a.nom, b.nom)) paires.push({ a, b, d });
    }
  paires.sort((x, y) => x.d - y.d);
  const absorbes = new Set<Parking>();
  for (const { a, b, d } of paires) {
    if (absorbes.has(a) || absorbes.has(b)) continue;
    const [garde, absorbe] = avant(a, b) ? [a, b] : [b, a];
    absorber(garde, absorbe);
    absorbes.add(absorbe);
    fusions.push({ garde: { id: garde.id, nom: garde.nom }, absorbe: { id: absorbe.id, nom: absorbe.nom }, distanceM: Math.round(d) });
  }
  return parkings.filter((p) => !absorbes.has(p));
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
 * @param compatibles condition de plus, vérifiée entre tous les éléments d'un groupe (France : deux
 *   parkings accolés du même exploitant, aux noms différents, restent deux parkings)
 */
export function regrouperVoisins(parkings: ParkingOSM[], compatibles?: (a: ParkingOSM, b: ParkingOSM) => boolean): Parking[] {
  // Union-find sur les paires « même parking »
  const parent = parkings.map((_, i) => i);
  const racine = (i: number): number => (parent[i] === i ? i : (parent[i] = racine(parent[i])));
  const groupesCompatibles = (i: number, j: number) => {
    if (!compatibles) return true;
    const membres = (r: number) => parkings.filter((_, k) => racine(k) === r);
    const a = membres(racine(i)), b = membres(racine(j));
    return a.every((x) => b.every((y) => compatibles(x, y)));
  };
  for (let i = 0; i < parkings.length; i++)
    for (let j = i + 1; j < parkings.length; j++)
      if (memeParking(parkings[i], parkings[j]) && groupesCompatibles(i, j)) parent[racine(j)] = racine(i);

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
