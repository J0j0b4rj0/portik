// Formatage pour l'affichage (français).

const euros = new Intl.NumberFormat('fr-FR', { style: 'currency', currency: 'EUR' });
export const formatPrix = (v: number) => (v === 0 ? 'gratuit' : euros.format(v));

export function formatDate(iso: string | null | undefined): string {
  if (!iso) return 'date inconnue';
  const d = new Date(iso);
  return isNaN(+d) ? 'date inconnue' : d.toLocaleDateString('fr-FR', { day: 'numeric', month: 'short', year: 'numeric' });
}

/** « à l'instant », « il y a 5 min », « il y a 2 h », sinon la date */
export function formatDepuis(iso: string | null | undefined, maintenant = Date.now()): string {
  if (!iso) return '';
  const s = (maintenant - new Date(iso).getTime()) / 1000;
  if (s < 60) return 'à l’instant';
  if (s < 3600) return `il y a ${Math.round(s / 60)} min`;
  if (s < 86400) return `il y a ${Math.round(s / 3600)} h`;
  return `le ${formatDate(iso)}`;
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
