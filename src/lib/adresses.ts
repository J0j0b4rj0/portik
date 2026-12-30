// Recherche d'une adresse par le service public de géocodage (IGN, Géoplateforme ; Base Adresse Nationale). Le
// texte ne part que sur appui de « Chercher cette adresse » ou de la touche Entrée (recherche.ts), jamais pendant la
// frappe, et rien n'est enregistré.
import { normaliserVille } from './communes.ts';
import type { Lieu } from './lieu.ts';

/** Licence Ouverte 2.0, sans clé ; 50 requêtes par seconde et par adresse IP au plus (429 au-delà, pendant 5 s) */
const SERVICE = 'https://data.geopf.fr/geocodage/search';
const MAX_RESULTATS = 6;
/** Au-delà, le service est considéré comme en panne (ms) */
const DELAI = 8_000;
/** En dessous, un résultat seul est proposé au choix plutôt que pris d'office : ce n'est peut-être pas la bonne adresse */
const SCORE_SUR = 0.7;

export interface Adresse {
  /** « 10 Rue Carnot » */
  nom: string;
  /** « 86000 Poitiers » */
  detail: string;
  lat: number;
  lon: number;
  /** Numéro demandé mais absent de la base : c'est la rue seule */
  sansNumero: boolean;
  score: number;
}

export type ResultatAdresses =
  | { ok: true; adresses: Adresse[] }
  /** reseau : pas de connexion ; service : il ne répond pas, ou mal */
  | { ok: false; raison: 'reseau' | 'service' };

/** Texte accepté par le service : de 3 à 200 caractères, en commençant par une lettre ou un chiffre ; null sinon */
export function texteCherchable(texte: string): string | null {
  const q = texte.trim().replace(/^[^\p{L}\p{N}]+/u, '').replace(/\s+/g, ' ').slice(0, 200);
  return q.length >= 3 ? q : null;
}

/** @param ville ville choisie : ses adresses d'abord. Jamais la position de l'utilisateur. */
export function urlRecherche(q: string, ville: Lieu | null): string {
  const p = new URLSearchParams({ q, limit: String(MAX_RESULTATS) });
  if (ville) {
    p.set('lat', String(ville.lat));
    p.set('lon', String(ville.lon));
  }
  return `${SERVICE}?${p}`;
}

interface Reponse {
  features?: {
    geometry?: { coordinates?: unknown };
    properties?: { name?: string; postcode?: string; city?: string; oldcity?: string; depcode?: string; type?: string; score?: number };
  }[];
}

/**
 * Adresses de la réponse, celles de la ville choisie d'abord, puis dans l'ordre du service. Sans les communes
 * seules (proposées à part, sans réseau) ni l'outre-mer, où Portik n'a pas de parkings.
 */
export function lireAdresses(reponse: unknown, q: string, ville: Lieu | null): Adresse[] {
  const features = (reponse as Reponse | null)?.features;
  if (!Array.isArray(features)) throw new Error('réponse inattendue');
  const vues = new Set<string>();
  const adresses: (Adresse & { ici: boolean })[] = [];
  for (const { geometry, properties: p } of features) {
    const [lon, lat] = Array.isArray(geometry?.coordinates) ? geometry.coordinates : [];
    if (typeof lat !== 'number' || typeof lon !== 'number' || !p?.name || p.type === 'municipality' || /^9[78]/.test(p.depcode ?? '')) continue;
    const detail = [p.postcode, p.city].filter(Boolean).join(' ');
    const cle = `${p.name}, ${detail}`;
    if (vues.has(cle)) continue;
    vues.add(cle);
    const memeNom = (v?: string) => !!v && !!ville && normaliserVille(v) === normaliserVille(ville.nom);
    adresses.push({
      nom: p.name,
      detail,
      lat,
      lon,
      sansNumero: p.type !== 'housenumber' && /^\d/.test(q),
      score: p.score ?? 0,
      ici: (memeNom(p.city) || memeNom(p.oldcity)) && (!p.depcode || !!ville?.detail?.includes(`(${p.depcode})`)),
    });
  }
  return adresses.sort((a, b) => Number(b.ici) - Number(a.ici)).map(({ ici: _, ...a }) => a);
}

/** Une seule réponse, et sûre : inutile de faire choisir */
export const adresseEvidente = (l: Adresse[]): Adresse | null => (l.length === 1 && !l[0].sansNumero && l[0].score >= SCORE_SUR ? l[0] : null);

export async function chercherAdresses(
  q: string,
  ville: Lieu | null,
  { envoyer = fetch as typeof fetch, enLigne = navigator.onLine, delai = DELAI } = {},
): Promise<ResultatAdresses> {
  if (!enLigne) return { ok: false, raison: 'reseau' };
  try {
    // « no-store » : ni la question ni la réponse ne restent dans le cache du navigateur
    const rep = await envoyer(urlRecherche(q, ville), { cache: 'no-store', credentials: 'omit', referrerPolicy: 'no-referrer', signal: AbortSignal.timeout(delai) });
    if (!rep.ok) return { ok: false, raison: 'service' };
    return { ok: true, adresses: lireAdresses(await rep.json(), q, ville) };
  } catch {
    return { ok: false, raison: 'service' };
  }
}

export const lieuDAdresse = (a: Adresse, ville: Lieu | null): Lieu => ({ type: 'adresse', nom: a.nom, detail: a.detail, lat: a.lat, lon: a.lon, ...(ville ? { ville } : {}) });
