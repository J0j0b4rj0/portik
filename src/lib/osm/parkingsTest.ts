// Parkings de test du mode test : dessinés par l'utilisateur sur le serveur de test d'OSM (les objets des
// données de Bordeaux n'y existent pas), lus au démarrage du mode test et ajoutés à la carte. Leur
// identifiant commence par « osm-test: » ; ils ne viennent jamais des vraies données.
import type { Entree, Hauteur, Parking, TypeParking } from '../model.ts';
import { parseMaxheight } from '../hauteur.ts';
import { lireObjetComplet, lireRef, refObjet, type ObjetOsm } from './api.ts';
import type { ServeurOsm } from './config.ts';

export const PREFIXE_TEST = 'osm-test:';

export const estParkingTest = (id: string) => id.startsWith(PREFIXE_TEST);

const TYPES: Record<string, TypeParking> = {
  underground: 'souterrain',
  'multi-storey': 'silo',
  rooftop: 'toit',
  surface: 'surface',
};

function hauteurDe(tags: Record<string, string>): number | null {
  const h = parseMaxheight(tags.maxheight) ?? parseMaxheight(tags['maxheight:physical']);
  return h === Infinity ? null : h;
}

/**
 * Parking de test à partir d'un objet et de ses nœuds (réponse « full » de l'API) : centre = moyenne des nœuds
 * d'un chemin, entrées = ses nœuds `amenity=parking_entrance`. Null si l'objet n'est pas un parking.
 */
export function parkingDeTest(ref: string, elements: ObjetOsm[]): Parking | null {
  const r = lireRef(ref);
  if (!r) return null;
  const objet = elements.find((e) => e.type === r.type && e.id === r.id);
  if (!objet || objet.tags.amenity !== 'parking') return null;
  const noeuds = new Map(elements.filter((e) => e.type === 'node').map((n) => [n.id, n]));
  let lat: number, lon: number;
  let entrees: Entree[] = [];
  if (objet.type === 'node') {
    if (objet.lat == null || objet.lon == null) return null;
    ({ lat, lon } = objet as { lat: number; lon: number });
  } else if (objet.type === 'way') {
    const ids = [...new Set(objet.nodes ?? [])];
    const points = ids.map((id) => noeuds.get(id)).filter((n): n is ObjetOsm => n?.lat != null && n.lon != null);
    if (!points.length) return null;
    lat = points.reduce((s, n) => s + n.lat!, 0) / points.length;
    lon = points.reduce((s, n) => s + n.lon!, 0) / points.length;
    entrees = points
      .filter((n) => n.tags.amenity === 'parking_entrance')
      .map((n) => ({ lat: n.lat!, lon: n.lon!, hauteur: hauteurDe(n.tags), ref: refObjet(n), ...(n.tags.name ? { nom: n.tags.name } : {}) }));
  } else {
    return null;
  }
  const h = parseMaxheight(objet.tags.maxheight) ?? parseMaxheight(objet.tags['maxheight:physical']);
  const hauteur: Hauteur | null =
    h == null ? null : { std: h === Infinity ? null : h, max: null, sansLimite: h === Infinity, source: 'osm' };
  return {
    id: `${PREFIXE_TEST}${ref}`,
    nom: `TEST · ${objet.tags.name ?? 'Parking sans nom'}`,
    lat,
    lon,
    type: TYPES[objet.tags.parking ?? ''] ?? 'inconnu',
    hauteur,
    entrees,
    sorties: [],
    infos: 'Parking du serveur de test d’OpenStreetMap (mode test).',
    sources: [{ id: 'osm', ref, date: objet.timestamp ?? null }],
  };
}

/** Lit les parkings de test sur le serveur de test ; un objet introuvable est simplement ignoré */
export async function chargerParkingsTest(serveur: ServeurOsm, refs: string[], requete: typeof fetch = fetch): Promise<Parking[]> {
  const parkings = await Promise.all(
    refs.map((ref) =>
      lireObjetComplet(serveur, ref, requete).then(
        (elements) => parkingDeTest(ref, elements),
        () => null,
      ),
    ),
  );
  return parkings.filter((p): p is Parking => !!p);
}
