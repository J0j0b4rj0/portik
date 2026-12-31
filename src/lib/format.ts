// Formatage pour l'affichage (français).

const euros = new Intl.NumberFormat('fr-FR', { style: 'currency', currency: 'EUR' });
export const formatPrix = (v: number) => (v === 0 ? 'gratuit' : euros.format(v));
/** Montant toujours en euros, même nul : « 0,00 € » */
export const formatEuros = (v: number) => euros.format(v);

export function formatDate(iso: string | null | undefined): string {
  if (!iso) return 'date inconnue';
  const d = new Date(iso);
  return isNaN(+d) ? 'date inconnue' : d.toLocaleDateString('fr-FR', { day: 'numeric', month: 'short', year: 'numeric' });
}

/** Heure d'une donnée : « à 22 h 21 », « hier à 23 h 50 », sinon la date */
export function formatHeure(iso: string | null | undefined, maintenant = Date.now()): string {
  const d = new Date(iso ?? '');
  if (isNaN(+d)) return '';
  const heure = `${d.getHours()} h ${String(d.getMinutes()).padStart(2, '0')}`;
  const jour = (t: Date) => t.toDateString();
  const auj = new Date(maintenant);
  if (jour(d) === jour(auj)) return `à ${heure}`;
  const hier = new Date(auj.getFullYear(), auj.getMonth(), auj.getDate() - 1);
  if (jour(d) === jour(hier)) return `hier à ${heure}`;
  return `le ${formatDate(iso)} à ${heure}`;
}

export const LIBELLES_TYPE: Record<string, string> = {
  souterrain: 'Souterrain',
  silo: 'Silo / étages',
  surface: 'En surface',
  mixte: 'Mixte',
  enclos: 'Enclos',
  toit: 'Sur le toit',
  couvert: 'Couvert',
  inconnu: 'Parking',
};

export const LIBELLES_SOURCE: Record<string, string> = {
  'bordeaux-metropole': 'Bordeaux Métropole',
  osm: 'OpenStreetMap',
  paris: 'Ville de Paris',
  saemes: 'Saemes',
  indigo: 'Indigo',
  'transport-data-gouv': 'transport.data.gouv.fr',
  bnls: 'BNLS',
  utilisateur: 'Ta correction',
};

/** « selon OpenStreetMap », « selon la Ville de Paris » */
export const selonSource = (id: string) => `selon ${id === 'paris' ? 'la ' : ''}${LIBELLES_SOURCE[id] ?? id}`;

/** Source d'une hauteur : « selon Indigo, hauteur non datée » (une donnée d'Indigo peut être ancienne, rien ne le dit) */
export const selonHauteur = (id: string) => `${selonSource(id)}${id === 'indigo' ? ', hauteur non datée' : ''}`;

/** Lien vers l'objet dans sa source, quand il existe ; Indigo n'a qu'une page pour tous ses parkings */
export function lienSource(id: string, ref: string): string | null {
  if (id === 'osm') return `https://www.openstreetmap.org/${ref}`;
  if (id === 'bordeaux-metropole')
    return `https://opendata.bordeaux-metropole.fr/explore/dataset/st_park_p/table/?q=ident%3D${encodeURIComponent(ref)}`;
  if (id === 'paris') return `https://opendata.paris.fr/explore/dataset/stationnement-en-ouvrage/table/?q=id%3D${encodeURIComponent(ref)}`;
  if (id === 'saemes') return `https://opendata.saemes.fr/explore/dataset/referentiel-parkings-saemes/table/?q=code_parking%3D${encodeURIComponent(ref)}`;
  if (id === 'indigo') return 'https://transport.data.gouv.fr/datasets/indigo-open-data-parkings';
  return null;
}

/**
 * Sources d'un parking, chacune une seule fois, dans l'ordre (« Bordeaux Métropole + OpenStreetMap ») :
 * un parking issu de la fusion de deux fiches d'une même source ne la répète pas.
 */
export function resumeSources(sources: { id: string }[]): string {
  return [...new Set(sources.map((s) => s.id))].map((id) => LIBELLES_SOURCE[id] ?? id).join(' + ');
}

/**
 * Une fiche d'origine dans les Sources de la fiche : avec sa référence quand le parking en réunit plusieurs
 * de la même source (« Bordeaux Métropole (CUBPK39) »), le nom de la source seul sinon.
 */
export function libelleFicheSource(s: { id: string; ref: string }, sources: { id: string }[]): string {
  const nom = LIBELLES_SOURCE[s.id] ?? s.id;
  return sources.filter((o) => o.id === s.id).length > 1 ? `${nom} (${s.ref})` : nom;
}

/** Sigles gardés en majuscules, en plus des mots avec un chiffre (P3) et des mots sans voyelle (CRC, PMR) */
const SIGLES = new Set(['CHU', 'IRVE', 'UFR', 'GPL', 'GNV', 'VL', 'PL', 'TER', 'SNCF', 'TBM', 'CUB', 'RPA', 'IDDAC', 'NHOOD', 'EDF', 'UGC', 'CCI', 'INSEE']);
const MOIS = 'janvier|février|fevrier|mars|avril|mai|juin|juillet|août|aout|septembre|octobre|novembre|décembre|decembre';
const NOM_DE_MOIS = new RegExp(`(?<!\\p{L})(?:${MOIS})(?!\\p{L})`, 'giu');
/** « LE _ décembre 2023 » : jour laissé en blanc par la source */
const JOUR_EN_BLANC = new RegExp(`(?<!\\p{L})le\\s+_+\\s*(?=(?:${MOIS})(?!\\p{L}))`, 'giu');
/** Part de majuscules (sans compter les mois) à partir de laquelle une remarque est réécrite */
const PART_MAJUSCULES = 0.8;

/**
 * Remarque presque toute en majuscules, en écriture normale : « FERMé POUR TRAVAUX DEPUIS LE _ décembre 2023 »
 * devient « Fermé pour travaux depuis décembre 2023 ». Sigles et accents gardés ; une remarque déjà bien écrite,
 * même avec un nom en majuscules, ne change pas. Pour l'affichage seulement : la donnée reste telle quelle.
 */
export function remarqueLisible(texte: string): string {
  const compte = texte.replace(NOM_DE_MOIS, '');
  const lettres = compte.match(/\p{L}/gu)?.length ?? 0;
  const majuscules = compte.match(/\p{Lu}/gu)?.length ?? 0;
  // Un seul mot : sans doute un nom ou un sigle
  if (!/\p{L}\P{L}+\p{L}/u.test(compte) || majuscules < lettres * PART_MAJUSCULES) return texte;
  const garder = (mot: string) =>
    SIGLES.has(mot) || /\d/.test(mot) || (/^[A-Z]{3,}$/.test(mot) && !/[AEIOUY]/.test(mot)) || mot === 'P+R';
  return texte
    .replace(JOUR_EN_BLANC, '')
    .replace(/_+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/P\+R|[\p{L}\d]+/gu, (mot) => (garder(mot) ? mot : mot.toLocaleLowerCase('fr')))
    .replace(/(^|[.!?]\s+)(\p{Ll})/gu, (_, debut: string, lettre: string) => debut + lettre.toLocaleUpperCase('fr'));
}

export type Segment = { texte: string; url?: undefined } | { texte: string; url: string };

const URL_DANS_TEXTE = /https?:\/\/[^\s<>"]+/g;
/** Lien du back-office de Bordeaux Métropole (page de connexion) → page publique des exports */
const BACKOFFICE_BM = /^https?:\/\/opendata\.bordeaux-metropole\.fr\/backoffice\/catalog\/datasets\/([\w-]+)\/?(#.*)?$/;
/** « PLANS PARKING SUR » juste avant le lien : remplacé par le libellé du lien */
const ANNONCE_PLANS = /plans?\s+(?:du\s+)?parking\s+sur\s*:?\s*$/i;

/**
 * Découpe une remarque des données en texte et liens courts : une URL brute déborde de
 * l'écran et n'est pas cliquable. Le lien des plans de Bordeaux Métropole, qui mène à leur
 * back-office, est remplacé par la page publique où les plans sont à télécharger. Le texte tout en
 * majuscules passe en écriture normale (`remarqueLisible`), fiche par fiche quand deux ont été réunies.
 */
export function segmentsRemarque(texte: string): Segment[] {
  const segments: Segment[] = [];
  const lisible = (t: string) => t.trim().split(' · ').map(remarqueLisible).join(' · ');
  let reste = texte.replace(/\s+/g, ' ').trim();
  for (;;) {
    URL_DANS_TEXTE.lastIndex = 0;
    const m = URL_DANS_TEXTE.exec(reste);
    if (!m) break;
    // Ponctuation collée à la fin : hors du lien
    const brute = m[0].replace(/[.,;:!?)\]]+$/, '');
    let avant = reste.slice(0, m.index);
    let url = brute;
    let libelle: string;
    const bm = BACKOFFICE_BM.exec(brute);
    if (bm) url = `https://opendata.bordeaux-metropole.fr/explore/dataset/${bm[1]}/export/`;
    if (ANNONCE_PLANS.test(avant)) {
      avant = avant.replace(ANNONCE_PLANS, '');
      libelle = bm ? 'Plans du parking (fichiers AutoCAD)' : 'Plans du parking';
    } else {
      libelle = new URL(url).hostname.replace(/^www\./, '');
    }
    if (avant.trim()) segments.push({ texte: lisible(avant) });
    segments.push({ texte: libelle, url });
    reste = reste.slice(m.index + brute.length).replace(/^[\s.,;:]+/, '');
  }
  if (reste) segments.push({ texte: lisible(reste) });
  return segments;
}
