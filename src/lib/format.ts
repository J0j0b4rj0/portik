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
  inconnu: 'Parking',
};

export const LIBELLES_SOURCE: Record<string, string> = {
  'bordeaux-metropole': 'Bordeaux Métropole',
  osm: 'OpenStreetMap',
  'transport-data-gouv': 'transport.data.gouv.fr',
  bnls: 'BNLS',
  utilisateur: 'Ta correction',
};

/** Lien vers l'objet dans sa source, quand il existe */
export function lienSource(id: string, ref: string): string | null {
  if (id === 'osm') return `https://www.openstreetmap.org/${ref}`;
  if (id === 'bordeaux-metropole')
    return `https://opendata.bordeaux-metropole.fr/explore/dataset/st_park_p/table/?q=ident%3D${encodeURIComponent(ref)}`;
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

export type Segment = { texte: string; url?: undefined } | { texte: string; url: string };

const URL_DANS_TEXTE = /https?:\/\/[^\s<>"]+/g;
/** Lien du back-office de Bordeaux Métropole (page de connexion) → page publique des exports */
const BACKOFFICE_BM = /^https?:\/\/opendata\.bordeaux-metropole\.fr\/backoffice\/catalog\/datasets\/([\w-]+)\/?(#.*)?$/;
/** « PLANS PARKING SUR » juste avant le lien : remplacé par le libellé du lien */
const ANNONCE_PLANS = /plans?\s+(?:du\s+)?parking\s+sur\s*:?\s*$/i;

/**
 * Découpe une remarque des données en texte et liens courts : une URL brute déborde de
 * l'écran et n'est pas cliquable. Le lien des plans de Bordeaux Métropole, qui mène à leur
 * back-office, est remplacé par la page publique où les plans sont à télécharger.
 */
export function segmentsRemarque(texte: string): Segment[] {
  const segments: Segment[] = [];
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
    if (avant.trim()) segments.push({ texte: avant.trim() });
    segments.push({ texte: libelle, url });
    reste = reste.slice(m.index + brute.length).replace(/^[\s.,;:]+/, '');
  }
  if (reste) segments.push({ texte: reste });
  return segments;
}
