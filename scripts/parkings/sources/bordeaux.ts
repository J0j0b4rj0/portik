// Source : Bordeaux Métropole — « Parking hors voirie » (st_park_p), Licence Ouverte.
// https://opendata.bordeaux-metropole.fr/explore/dataset/st_park_p/
import { fetchJson } from '../../lib/http.ts';
import { formatHauteur } from '../../../src/lib/hauteur.ts';
import type { Hauteur, Parking, Services, Tarif, TypeParking } from '../../../src/lib/model.ts';
import type { SignauxBordeaux } from '../../../src/lib/restriction.ts';

export const API_BORDEAUX = 'https://opendata.bordeaux-metropole.fr/api/explore/v2.1/catalog/datasets/st_park_p';

export interface EnregistrementBM {
  /** Clé technique unique (« ident » ne l’est pas : deux parkings partagent CUBPK117) */
  gid: string;
  ident: string;
  nom: string;
  geo_point_2d: { lat: number; lon: number };
  adresse: string | null;
  exploit: string | null;
  infor: string | null;
  url: string | null;
  type: string | null;
  ta_type: string | null;
  gabari_std: number | null;
  gabari_max: number | null;
  np_total: number | null;
  np_global: number | null;
  np_pmr: number | null;
  np_vle: number | null;
  np_covoit: number | null;
  np_mobalt: number | null;
  np_stlav: number | null;
  np_2rmot: number | null;
  np_veltot: number | null;
  np_velec: number | null;
  ta_resmoi: number | null;
  connecte: number | null;
  libres: number | null;
  mdate: string | null;
  [tarif: string]: unknown;
}

export async function telechargerBordeaux(): Promise<EnregistrementBM[]> {
  const tous: EnregistrementBM[] = [];
  for (let offset = 0; ; offset += 100) {
    const page = await fetchJson<{ total_count: number; results: EnregistrementBM[] }>(
      `${API_BORDEAUX}/records?limit=100&offset=${offset}&order_by=gid`,
      { essais: 4 },
    );
    tous.push(...page.results);
    if (tous.length >= page.total_count || !page.results.length) break;
  }
  return tous;
}

const TYPES: Record<string, TypeParking> = {
  SILO: 'silo',
  ENTERRE: 'souterrain',
  SURFACE: 'surface',
  MIXTE: 'mixte',
  ENCLOS: 'enclos',
};

const TARIFS: [string, string][] = [
  ['th_quar', '15 min'],
  ['th_demi', '30 min'],
  ['th_heur', '1 h'],
  ['th_2', '2 h'],
  ['th_3', '3 h'],
  ['th_4', '4 h'],
  ['th_10', '10 h'],
  ['th_24', '24 h'],
  ['th_nuit', 'Nuit'],
];

const positif = (v: number | null | undefined) => (typeof v === 'number' && v > 0 ? v : null);

export function hauteurBordeaux(std: number | null, max: number | null): Hauteur | null {
  const s = positif(std), m = positif(max);
  if (s == null && m == null) return null;
  const h: Hauteur = { std: s, max: m, source: 'bordeaux-metropole' };
  if (s != null && m != null && m < s) {
    h.remarque = `Données incohérentes (standard ${formatHauteur(s)}, max ${formatHauteur(m)}) : la plus petite est retenue.`;
  } else if (s == null) {
    h.remarque = 'Seule la hauteur maximale est publiée.';
  }
  if (s != null && m != null && m === s) h.max = null;
  return h;
}

const exploitant = (v: string | null) =>
  v ? v.replace(/_/g, ' ').toLowerCase().replace(/(^|[\s-])\p{L}/gu, (c) => c.toUpperCase()) : null;

/** Services : seuls les nombres de places strictement positifs sont gardés */
export function servicesBordeaux(e: Partial<EnregistrementBM>): Services | null {
  const s: Services = {};
  const champs: [keyof Services, keyof EnregistrementBM][] = [
    ['recharge', 'np_vle'],
    ['velos', 'np_veltot'],
    ['velosElectriques', 'np_velec'],
    ['motos', 'np_2rmot'],
    ['covoiturage', 'np_covoit'],
    ['autopartage', 'np_mobalt'],
    ['lavage', 'np_stlav'],
  ];
  for (const [cle, champ] of champs) {
    const n = positif(e[champ] as number | null | undefined);
    if (n != null) (s as Record<string, number>)[cle] = n;
  }
  return Object.keys(s).length ? s : null;
}

export function versParking(e: EnregistrementBM): Parking {
  const tarifs: Tarif[] = TARIFS.flatMap(([champ, libelle]) =>
    typeof e[champ] === 'number' ? [{ libelle, prix: e[champ] as number }] : [],
  );
  return {
    id: `bm:${e.gid}`,
    nom: e.nom.trim(),
    lat: e.geo_point_2d.lat,
    lon: e.geo_point_2d.lon,
    adresse: e.adresse,
    type: TYPES[e.type ?? ''] ?? 'inconnu',
    hauteur: hauteurBordeaux(e.gabari_std, e.gabari_max),
    capacite: positif(e.np_total) ?? positif(e.np_global),
    placesPmr: e.np_pmr ?? null,
    gratuit: e.ta_type === 'GRATUIT' ? true : e.ta_type ? false : null,
    tarifs,
    sourceTarifs: tarifs.length || e.ta_type ? 'bordeaux-metropole' : null,
    abonnementMois: positif(e.ta_resmoi),
    dureeMax: null,
    exploitant: exploitant(e.exploit),
    url: e.url,
    infos: e.infor,
    services: servicesBordeaux(e),
    entrees: [],
    tempsReel: e.connecte || e.libres != null ? { fournisseur: 'bordeaux-metropole', ref: e.gid } : null,
    sources: [{ id: 'bordeaux-metropole', ref: e.ident, date: e.mdate }],
  };
}

/** Ce qui touche à l'accès dans une fiche Bordeaux Métropole : décidé après la fusion (deciderAcces) */
export function signauxBordeaux(e: EnregistrementBM): SignauxBordeaux {
  return {
    texte: e.infor,
    typeTarif: e.ta_type,
    tarifHoraire: TARIFS.some(([champ]) => typeof e[champ] === 'number'),
    capacite: positif(e.np_total) ?? positif(e.np_global),
    url: e.url,
  };
}
