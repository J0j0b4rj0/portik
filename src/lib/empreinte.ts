// Empreinte d'un parking : de quoi le retrouver même si son identifiant change
// (élément OSM rattaché plus tard à un parking de Bordeaux Métropole, regroupement
// qui change d'élément de tête, élément supprimé puis recréé…).
// Sert aux favoris et aux corrections, gardés sur le téléphone.
import { distance, similariteNoms } from './geo.ts';
import type { Parking } from './model.ts';

export interface Empreinte {
  nom: string;
  lat: number;
  lon: number;
  /** Références dans les sources : « osm:way/123 », « bordeaux-metropole:CUBPK78 » */
  refs: string[];
}

/** Rayon (m) pour retrouver un parking qui partage une référence de source */
export const RAYON_REF = 300;
/** Rayon (m) pour retrouver un parking au nom proche */
export const RAYON_NOM = 100;

export function empreinteDe(p: Parking): Empreinte {
  return {
    nom: p.nom,
    lat: p.lat,
    lon: p.lon,
    refs: p.sources.filter((s) => s.id !== 'utilisateur').map((s) => `${s.id}:${s.ref}`),
  };
}

export interface Index {
  parId: Map<string, Parking>;
  parRef: Map<string, Parking[]>;
  tous: Parking[];
}

export function indexer(parkings: Parking[]): Index {
  const parRef = new Map<string, Parking[]>();
  for (const p of parkings)
    for (const r of empreinteDe(p).refs) (parRef.get(r) ?? parRef.set(r, []).get(r)!).push(p);
  return { parId: new Map(parkings.map((p) => [p.id, p])), parRef, tous: parkings };
}

const plusProche = (e: Empreinte, candidats: Parking[], rayon: number): Parking | null => {
  let meilleur: Parking | null = null;
  let dMin = rayon;
  for (const p of candidats) {
    const d = distance(e.lat, e.lon, p.lat, p.lon);
    if (d <= dMin) {
      dMin = d;
      meilleur = p;
    }
  }
  return meilleur;
};

/**
 * Retrouve un parking : même identifiant ; sinon un parking qui partage une référence de
 * source, à moins de RAYON_REF (l'identifiant de Bordeaux Métropole n'est pas toujours
 * unique) ; sinon un nom proche à moins de RAYON_NOM. Null : disparu des données.
 */
export function retrouver(index: Index, id: string, e: Empreinte | undefined): Parking | null {
  const direct = index.parId.get(id);
  if (direct) return direct;
  if (!e) return null;
  const parRef = [...new Set(e.refs.flatMap((r) => index.parRef.get(r) ?? []))];
  return (
    plusProche(e, parRef, RAYON_REF) ??
    plusProche(e, index.tous.filter((p) => similariteNoms(p.nom, e.nom) >= 0.5), RAYON_NOM)
  );
}

/** Élément suivi (favori, correction) : rattaché à un parking par son identifiant et son empreinte */
export interface Suivi {
  id: string;
  nom: string;
  empreinte?: Empreinte;
}

export interface Reconciliation<T> {
  /** Éléments à jour (identifiant, nom et empreinte du parking retrouvé) */
  elements: T[];
  /** Identifiants à effacer du stockage (ancien identifiant, ou doublon fusionné) */
  aSupprimer: string[];
  /** Éléments à réécrire dans le stockage */
  aEnregistrer: T[];
  /** Identifiants des éléments dont le parking a disparu des données */
  introuvables: Set<string>;
}

/**
 * Rattache chaque élément au parking qu'il désigne, dans les données actuelles.
 * Deux éléments qui désignent désormais le même parking sont réunis par `fusion`.
 * @param charge les parkings autour de ce point sont chargés : ailleurs, l'élément n'est pas touché (il
 *   pourrait être rattaché à tort à un voisin, faute de voir son vrai parking)
 */
export function reconcilier<T extends Suivi>(elements: T[], parkings: Parking[], fusion: (a: T, b: T) => T, charge: (e: Empreinte) => boolean = () => true): Reconciliation<T> {
  const index = indexer(parkings);
  const introuvables = new Set<string>();
  const parId = new Map<string, T>();
  for (const e of elements) {
    const verifiable = !e.empreinte || charge(e.empreinte);
    const p = verifiable ? retrouver(index, e.id, e.empreinte) : null;
    let nouvel = e;
    if (p) nouvel = { ...e, id: p.id, nom: p.nom, empreinte: empreinteDe(p) };
    else if (verifiable) introuvables.add(e.id);
    const deja = parId.get(nouvel.id);
    parId.set(nouvel.id, deja ? fusion(deja, nouvel) : nouvel);
  }
  const resultat = [...parId.values()];
  const avant = new Map(elements.map((e) => [e.id, JSON.stringify(e)]));
  return {
    elements: resultat,
    aSupprimer: elements.map((e) => e.id).filter((id) => !parId.has(id)),
    aEnregistrer: resultat.filter((e) => avant.get(e.id) !== JSON.stringify(e)),
    introuvables,
  };
}
