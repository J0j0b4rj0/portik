// Sources ouvertes des villes et des gérants, hors du rectangle de Bordeaux : hauteurs de parkings qu'OpenStreetMap
// ne donne pas, ou parkings qu'il ne connaît pas.
// - Ville de Paris, « Parcs de stationnement concédés » (ODbL) : opendata.paris.fr, stationnement-en-ouvrage
// - Saemes, référentiel de ses parkings, Paris et banlieue (Licence Ouverte) : opendata.saemes.fr
// Les prix ne sont pas lus ici : ils viendront avec leur date (docs/etape-4d.md).
import { fetchJson } from '../../lib/http.ts';
import type { DatasetSource, Hauteur, Parking, SourceId } from '../../../src/lib/model.ts';

export type SourceVille = Extract<SourceId, 'paris' | 'saemes'>;

/** Fiche d'une ville ou d'un gérant, avant d'être rapprochée des parkings d'OpenStreetMap */
export type FicheVille = Parking & {
  /** Réservé aux abonnés d'après la source : jamais ajouté, ne complète rien (dans le rapport seulement) */
  abonnes: boolean;
  /** Hauteurs de chaque source, quand plusieurs fiches ont été réunies (rapprocher.ts) */
  hauteurs?: Hauteur[];
};

export interface EnregistrementParis {
  id: string;
  /** En majuscules, sans accents ni apostrophes (« PORTE D ORLEANS ») */
  nom: string;
  /** « 8 avenue de la porte d orleans, 75014, Paris » */
  adresse: string | null;
  url: string | null;
  type_usagers: string[] | string | null;
  nb_places: number | null;
  nb_pmr: number | null;
  /** Centimètres ; 0 ou absent : inconnue */
  hauteur_max: number | string | null;
  deleg: string | null;
  xlong: number | string;
  ylat: number | string;
}

export interface EnregistrementSaemes {
  code_parking: string;
  nom_parking: string;
  /** « public », « relais », ou « résidentiel » : réservé aux abonnés */
  type_de_parc: string | null;
  geo: { lat: number; lon: number } | null;
  adresse_principale_d_acces_vehicules: string | null;
  code_postal: string | null;
  ville: string | null;
  lien_web_parking: string | null;
  nombre_de_places: number | null;
  /** Mètres ; 0 : inconnue */
  hauteur_maximum: number | string | null;
}

// ---------------------------------------------------------------------------------------------
// Noms

/** Accents perdus par les noms en majuscules de la Ville de Paris : mots courants seulement, le reste est gardé tel quel */
const ACCENTS: Record<string, string> = {
  andre: 'André', ampere: 'Ampère', asnieres: 'Asnières', bibliotheque: 'Bibliothèque', cevennes: 'Cévennes', charlety: 'Charléty',
  cite: 'Cité', citroen: 'Citroën', college: 'Collège', elysees: 'Élysées', etoile: 'Étoile', eylau: 'Eylau', francois: 'François',
  general: 'Général', hopital: 'Hôpital', hotel: 'Hôtel', ile: 'Île', lariboisiere: 'Lariboisière', legers: 'Légers', marche: 'Marché',
  mediterranee: 'Méditerranée', odeon: 'Odéon', opera: 'Opéra', orleans: 'Orléans', pere: 'Père', peres: 'Pères', pres: 'Prés', recollets: 'Récollets',
  sebastopol: 'Sébastopol', sevres: 'Sèvres', st: 'Saint', universite: 'Université', vehicules: 'Véhicules', vendome: 'Vendôme',
};
const LIAISONS = new Set(['de', 'du', 'des', 'la', 'le', 'les', 'et', 'en', 'sur']);

const ordinaux = (nom: string) => nom.replace(/\b(\d+)\s*[eè]me\b/gi, '$1e');

/** « MAIRIE DU 15 EME LECOURBE » → « Mairie du 15e Lecourbe », « PORTE D ORLEANS » → « Porte d’Orléans » */
export function nomLisible(nom: string): string {
  return ordinaux(nom.trim().replace(/\s+/g, ' ').toLowerCase())
    .replace(/\b([dl]) (?=[a-z])/g, '$1’')
    .replace(/[a-z]+/g, (mot, i: number, tout: string) => {
      if (/\d/.test(tout[i - 1] ?? '')) return mot; // 15e, 1er
      if (i > 0 && (LIAISONS.has(mot) || (/^[dl]$/.test(mot) && tout[i + 1] === '’'))) return mot;
      return ACCENTS[mot] ?? mot[0].toUpperCase() + mot.slice(1);
    });
}

const MOTS_RUE = /\b(Bis|Ter|Quater|M|A|Rue|Avenue|Boulevard|Place|Quai|Square|Passage|Cours)\b/g;
/** « 8 avenue de la porte d orleans » → « 8 avenue de la Porte d’Orléans » ; « 3 m rue mayran » → « 3 rue Mayran » */
const rueLisible = (rue: string) => nomLisible(rue.replace(/^(\d+) m /i, '$1 ')).replace(MOTS_RUE, (m) => m.toLowerCase());

/** « Parking de la Gare de Chatou » → « Gare de Chatou », comme les autres noms sans « Parking » ; « 17ème » → « 17e » */
export const nomSaemes = (nom: string) => {
  const n = ordinaux(nom.trim().replace(/\s+/g, ' ')).replace(/^parking\s+(de la\s+|du\s+|des\s+)?/i, '').replace(/\bSt\b/g, 'Saint');
  return n[0].toUpperCase() + n.slice(1);
};

// ---------------------------------------------------------------------------------------------
// Conversion

const nombre = (v: number | string | null | undefined) => {
  const n = typeof v === 'string' ? Number(v.replace(',', '.')) : v;
  return typeof n === 'number' && Number.isFinite(n) ? n : null;
};
const positif = (v: number | string | null | undefined) => {
  const n = nombre(v);
  return n != null && n > 0 ? n : null;
};
/** Hauteur plausible en mètres, sinon inconnue : 0, « N/A » ou une unité inattendue */
const metres = (m: number | null) => (m != null && m >= 1.4 && m <= 6 ? Math.round(m * 100) / 100 : null);
const lien = (u: string | null) => (u && /^https?:\/\/[^/]+\/.+/i.test(u.trim()) ? u.trim() : null);

function fiche(source: SourceVille, ref: string, o: Pick<FicheVille, 'nom' | 'lat' | 'lon' | 'adresse' | 'capacite' | 'placesPmr' | 'exploitant' | 'url' | 'abonnes'>, std: number | null): FicheVille {
  return {
    id: `${source}:${ref}`,
    ...o,
    // Un ouvrage, sans dire s'il est souterrain ou en étages
    type: 'couvert',
    hauteur: std == null ? null : { std, max: null, source },
    entrees: [],
    // Ni l'une ni l'autre ne date ses hauteurs
    sources: [{ id: source, ref, date: null }],
  };
}

export function convertirParis(e: EnregistrementParis): FicheVille | null {
  const lat = nombre(e.ylat), lon = nombre(e.xlong), cm = positif(e.hauteur_max);
  if (!e.id || !e.nom || lat == null || lon == null) return null;
  const usagers = Array.isArray(e.type_usagers) ? e.type_usagers.join(' ') : (e.type_usagers ?? '');
  const [rue, cp] = (e.adresse ?? '').split(/\s*,\s*/);
  return fiche(
    'paris',
    e.id,
    {
      nom: nomLisible(e.nom),
      lat,
      lon,
      // « 94300, Paris » pour le parking de Vincennes : la commune n'est reprise que si le code postal est parisien
      adresse: rue ? [rueLisible(rue), cp && (/^75/.test(cp) ? `${cp} Paris` : cp)].filter(Boolean).join(', ') : null,
      capacite: positif(e.nb_places),
      placesPmr: positif(e.nb_pmr),
      exploitant: e.deleg ? e.deleg.toLowerCase().replace(/(^|\s)\p{L}/gu, (c) => c.toUpperCase()).replace(/^Q Park$/, 'Q-Park').replace(/^(Sags|Sim)$/, (s) => s.toUpperCase()).replace(/S\.a\.$/, 'S.A.') : null,
      url: lien(e.url),
      abonnes: /abonn/i.test(usagers),
    },
    metres(cm == null ? null : cm / 100),
  );
}

export function convertirSaemes(e: EnregistrementSaemes): FicheVille | null {
  if (!e.code_parking || !e.nom_parking || !e.geo) return null;
  const ville = e.ville ? e.ville.toLowerCase().replace(/(^|[\s-])\p{L}/gu, (c) => c.toUpperCase()) : null;
  return fiche(
    'saemes',
    e.code_parking,
    {
      nom: nomSaemes(e.nom_parking),
      lat: e.geo.lat,
      lon: e.geo.lon,
      adresse: [e.adresse_principale_d_acces_vehicules, [e.code_postal, ville].filter(Boolean).join(' ')].filter(Boolean).join(', ') || null,
      capacite: positif(e.nombre_de_places),
      placesPmr: null,
      exploitant: 'Saemes',
      url: lien(e.lien_web_parking),
      abonnes: /r[ée]sidentiel/i.test(e.type_de_parc ?? ''),
    },
    metres(positif(e.hauteur_maximum)),
  );
}

// ---------------------------------------------------------------------------------------------
// Téléchargement

export interface DescriptionSource {
  source: Omit<DatasetSource, 'recupere'>;
  export: string;
  convertir: (e: never) => FicheVille | null;
}

export const SOURCES_VILLES: Record<SourceVille, DescriptionSource> = {
  paris: {
    source: {
      id: 'paris',
      nom: 'Ville de Paris, parcs de stationnement concédés',
      licence: 'ODbL — Direction de la Voirie et des Déplacements, Ville de Paris',
      url: 'https://opendata.paris.fr/explore/dataset/stationnement-en-ouvrage/',
    },
    export: 'https://opendata.paris.fr/api/explore/v2.1/catalog/datasets/stationnement-en-ouvrage/exports/json',
    convertir: convertirParis,
  },
  saemes: {
    source: {
      id: 'saemes',
      nom: 'Saemes, référentiel des parkings',
      licence: 'Licence Ouverte — Saemes',
      url: 'https://opendata.saemes.fr/explore/dataset/referentiel-parkings-saemes/',
    },
    export: 'https://opendata.saemes.fr/api/explore/v2.1/catalog/datasets/referentiel-parkings-saemes/exports/json',
    convertir: convertirSaemes,
  },
};

/** Fiches d'une source, dans un ordre stable (celui de l'export change d'une fois à l'autre) */
export async function telechargerVille(id: SourceVille): Promise<FicheVille[]> {
  const s = SOURCES_VILLES[id];
  const brut = await fetchJson<never[]>(s.export, { essais: 4 });
  return lireVille(id, brut);
}

export function lireVille(id: SourceVille, brut: never[]): FicheVille[] {
  if (!Array.isArray(brut)) throw new Error('réponse inattendue');
  return brut
    .map((e) => SOURCES_VILLES[id].convertir(e))
    .filter((f): f is FicheVille => !!f)
    .sort((a, b) => (a.id < b.id ? -1 : 1));
}

/** Raison de garder les fiches précédentes d'une ville (export vide, champ renommé, forte baisse), ou null */
export function refusVille(fiches: FicheVille[], anciennes: FicheVille[] | null): string | null {
  const utiles = (l: FicheVille[]) => l.filter((f) => f.hauteur && !f.abonnes).length;
  if (utiles(fiches) < 10) return `${utiles(fiches)} hauteurs seulement`;
  if (anciennes && utiles(fiches) < 0.8 * utiles(anciennes)) return `${utiles(fiches)} hauteurs au lieu de ${utiles(anciennes)}`;
  // Plus aucun parking réservé aux abonnés : le champ a sans doute changé, et on les ajouterait à tort
  if (!fiches.some((f) => f.abonnes)) return 'plus aucun parking réservé aux abonnés, champ sans doute changé';
  return null;
}
