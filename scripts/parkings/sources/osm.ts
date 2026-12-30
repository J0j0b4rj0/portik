// Source : OpenStreetMap via Overpass — © contributeurs OpenStreetMap, ODbL.
// On ne garde que les parkings où la hauteur compte : couverts (souterrain,
// silo, toit) ou portant un tag maxheight, plus les entrées (parking_entrance).
import { fetchJson } from '../../lib/http.ts';
import { parseMaxheight } from '../../../src/lib/hauteur.ts';
import type { Point } from '../../../src/lib/geo.ts';
import type { Entree, Parking, Services, TypeParking } from '../../../src/lib/model.ts';
import type { Sens, VoieOSM } from '../sens.ts';
import type { SignauxOSM } from '../../../src/lib/restriction.ts';

export const MIROIRS_OVERPASS = [
  'https://overpass-api.de/api/interpreter',
  'https://overpass.private.coffee/api/interpreter',
  'https://maps.mail.ru/osm/tools/overpass/api/interpreter',
];

export type Bbox = [sud: number, ouest: number, nord: number, est: number];

/** Emprise des 28 communes de Bordeaux Métropole (avec une petite marge) : ce fichier et la France se partagent ici */
export const BBOX_BORDEAUX: Bbox = [44.7, -0.82, 45.0, -0.39];

/** Zone à télécharger : un rectangle, ou une aire Overpass (3600000000 + numéro de la relation OSM) */
export type ZoneOSM = Bbox | { aire: number };

/** France métropolitaine, Corse comprise (relation 1403916) */
export const AIRE_FRANCE: ZoneOSM = { aire: 3601403916 };

export interface ElementOSM {
  type: 'node' | 'way' | 'relation';
  id: number;
  lat?: number;
  lon?: number;
  bounds?: { minlat: number; minlon: number; maxlat: number; maxlon: number };
  geometry?: { lat: number; lon: number }[];
  /** Identifiants des nœuds d'une voie (out geom) */
  nodes?: number[];
  members?: { role: string; geometry?: { lat: number; lon: number }[] }[];
  timestamp?: string;
  tags?: Record<string, string>;
}

/** Entrée telle que lue dans OSM : voies et indices servent au tri entrée/sortie, ils ne sont pas publiés */
export type EntreeOSM = Entree & {
  /** Voies qui passent par le nœud */
  voies?: VoieOSM[];
  /** Le nœud se dit lui-même souterrain (parking=underground) */
  souterrain?: boolean;
  /** Sens déduit au rattachement au parking */
  sens?: Sens;
  /** Sortie d'après son tag entrance=exit (France seulement : aucun à Bordeaux) */
  sortieTaguee?: true;
};

export interface DonneesOSM {
  /** contour et refCub ne servent qu'à la fusion, ils ne sont pas publiés */
  parkings: (Parking & { contour: Point[]; refCub?: string; entrees: EntreeOSM[] })[];
  entrees: EntreeOSM[];
  /** Voies lues autour des entrées : aucune alors qu'il y a des entrées, la réponse est incomplète */
  nbVoies?: number;
  /** Tags d'accès de chaque parking OSM, par référence (« way/123 ») : décidés après la fusion */
  signauxAcces?: Map<string, SignauxOSM>;
}

export async function telechargerOSM(zone: ZoneOSM): Promise<ElementOSM[]> {
  const b = Array.isArray(zone) ? zone.join(',') : 'area.zone';
  const requete = `[out:json][timeout:180];${Array.isArray(zone) ? '' : `\narea(${zone.aire})->.zone;`}
(
  nwr["amenity"="parking"]["parking"~"^(underground|multi-storey|rooftop)$"](${b});
  nwr["amenity"="parking"]["maxheight"](${b});
  nwr["amenity"="parking"]["maxheight:physical"](${b});
)->.p;
.p out meta geom;
node["amenity"="parking_entrance"](${b})->.e;
.e out meta;
way(bn.e)["highway"];
out geom;`;
  const rep = await fetchJson<{ elements: ElementOSM[]; remark?: string }>(MIROIRS_OVERPASS, {
    init: {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({ data: requete }).toString(),
    },
    essais: 7,
    delaiMs: 5000,
    timeoutMs: 200_000,
  });
  // Overpass peut répondre 200 avec une erreur dans « remark » (timeout serveur)
  if (rep.remark && /error|timed out/i.test(rep.remark)) throw new Error(`Overpass : ${rep.remark}`);
  return rep.elements;
}

const TYPES: Record<string, TypeParking> = {
  underground: 'souterrain',
  'multi-storey': 'silo',
  rooftop: 'toit',
  surface: 'surface',
};

const entier = (v?: string) => (v && /^\d+$/.test(v.trim()) ? Number(v) : null);

const CARTES = ['payment:credit_cards', 'payment:debit_cards', 'payment:cards', 'payment:visa', 'payment:mastercard', 'payment:cb'];

/** Services d'après les tags OSM (paiement par carte, bornes de recharge, surveillance) */
export function servicesOSM(t: Record<string, string>): Services | null {
  const s: Services = {};
  if (CARTES.some((k) => t[k] === 'yes')) s.carteBancaire = true;
  const bornes = t['capacity:charging'];
  const nb = entier(bornes);
  if (nb) s.recharge = nb;
  else if (bornes === 'yes') s.recharge = true;
  if (t.supervised === 'yes') s.surveille = true;
  return Object.keys(s).length ? s : null;
}

function contourDe(e: ElementOSM): Point[] {
  if (e.geometry) return e.geometry;
  if (e.members) return e.members.filter((m) => m.role !== 'inner').flatMap((m) => m.geometry ?? []);
  return e.lat != null ? [{ lat: e.lat, lon: e.lon! }] : [];
}

export function convertirOSM(elements: ElementOSM[]): DonneesOSM {
  const parkings: DonneesOSM['parkings'] = [];
  const entrees: EntreeOSM[] = [];
  const signauxAcces = new Map<string, SignauxOSM>();
  // Voies qui passent par les entrées, par nœud : pour savoir dans quel sens on les franchit
  const voiesParNoeud = new Map<number, VoieOSM[]>();
  let nbVoies = 0;
  for (const e of elements) {
    if (e.type !== 'way' || !e.tags?.highway || !e.nodes || !e.geometry) continue;
    nbVoies++;
    const voie: VoieOSM = { tags: e.tags, noeuds: e.nodes, geometrie: e.geometry };
    for (const n of e.nodes) (voiesParNoeud.get(n) ?? voiesParNoeud.set(n, []).get(n)!).push(voie);
  }
  for (const e of elements) {
    const t = e.tags ?? {};
    if (e.type === 'way' && t.highway) continue;
    if (t.amenity === 'parking_entrance') {
      if (e.lat == null || ['private', 'no'].includes(t.access)) continue;
      // Accès piéton (République, Victoire) : on n'y envoie pas une voiture
      if (['no', 'private'].includes(t.motor_vehicle) || t.motorcar === 'no' || t.vehicle === 'no') continue;
      const h = parseMaxheight(t.maxheight ?? t['maxheight:physical']);
      entrees.push({
        lat: e.lat,
        lon: e.lon!,
        nom: t.name,
        hauteur: h === Infinity ? null : h,
        ref: `node/${e.id}`,
        voies: voiesParNoeud.get(e.id) ?? [],
        souterrain: t.parking === 'underground',
        ...(t.entrance === 'exit' ? { sortieTaguee: true as const } : {}),
      });
      continue;
    }
    if (t.amenity !== 'parking' || ['private', 'no'].includes(t.access)) continue;
    // Accès piétons parfois tagués à tort comme parkings (« Accès piéton au parking… »)
    if (/pi[ée]ton|pedestrian/i.test(t.name ?? '')) continue;
    let contour = contourDe(e);
    const lat = e.lat ?? (e.bounds ? (e.bounds.minlat + e.bounds.maxlat) / 2 : undefined);
    const lon = e.lon ?? (e.bounds ? (e.bounds.minlon + e.bounds.maxlon) / 2 : undefined);
    if (lat == null || lon == null) continue;
    // Relation « site » faite seulement de nœuds (entrées, sorties) : pas de contour, son centre en tient lieu
    if (!contour.length) contour = [{ lat, lon }];

    const h = parseMaxheight(t.maxheight) ?? parseMaxheight(t['maxheight:physical']);
    const adresse = [[t['addr:housenumber'], t['addr:street']].filter(Boolean).join(' '), t['addr:city']]
      .filter(Boolean)
      .join(', ');
    const ref = `${e.type}/${e.id}`;
    signauxAcces.set(ref, {
      ref,
      date: e.timestamp ?? null,
      ...(t.access ? { access: t.access } : {}),
      ...(t['access:conditional'] ? { conditionnel: t['access:conditional'] } : {}),
      ...(t.opening_hours ? { horaires: t.opening_hours } : {}),
      // Pour repérer un parking dont rien ne dit qu'il est public (accesNonPrecise)
      renseigne: {
        nom: !!(t.name ?? t['name:fr']),
        exploitant: !!t.operator,
        tarif: !!(t.fee ?? t.charge),
        hauteur: !!(t.maxheight ?? t['maxheight:physical']),
      },
    });
    parkings.push({
      id: `osm:${ref}`,
      nom: t.name ?? t['name:fr'] ?? (t.operator ? `Parking ${t.operator}` : 'Parking'),
      lat,
      lon,
      adresse: adresse || null,
      type: TYPES[t.parking ?? ''] ?? 'inconnu',
      hauteur:
        h == null
          ? null
          : { std: h === Infinity ? null : h, max: null, sansLimite: h === Infinity, source: 'osm' },
      capacite: entier(t.capacity),
      placesPmr: entier(t['capacity:disabled']),
      gratuit: t.fee === 'no' ? true : t.fee === 'yes' ? false : null,
      tarifs: [],
      sourceTarifs: t.fee === 'no' || t.fee === 'yes' ? 'osm' : null,
      dureeMax: t.maxstay ?? null,
      horaires: t.opening_hours ?? null,
      exploitant: t.operator ?? null,
      url: t.website ?? t['contact:website'] ?? null,
      infos: null,
      services: servicesOSM(t),
      entrees: [],
      tempsReel: null,
      sources: [{ id: 'osm', ref, date: e.timestamp ?? null }],
      contour,
      // Identifiant Bordeaux Métropole repris dans OSM : rapprochement exact
      refCub: t['ref:FR:CUB'],
    });
  }
  return { parkings, entrees, nbVoies, signauxAcces };
}
