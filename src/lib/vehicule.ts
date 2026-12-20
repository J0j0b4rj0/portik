// Véhicules du garage : modèle de données et règles (fonctions pures).

export interface Vehicule {
  id: string;
  /** Nom affiché (« Renault Kangoo II », « Le van de Léa »…) */
  nom: string;
  /** Hauteur à vide du véhicule, en mm */
  hauteurMm: number;
  /** D'où vient la hauteur */
  source: 'wikidata' | 'complement' | 'manuel';
  /** Identifiant du modèle choisi dans la liste (Qid Wikidata, éventuellement « :version »), s'il y en a un */
  wikidata?: string | null;
  /** Hauteur ajoutée par les accessoires de toit, en cm */
  accessoiresCm: number;
  ajouteLe: string;
}

export const LIBELLES_SOURCE_HAUTEUR: Record<Vehicule['source'], string> = {
  wikidata: 'Hauteur Wikidata',
  complement: 'Hauteur fiche constructeur',
  manuel: 'Hauteur saisie',
};

/** Valeurs indicatives proposées pour les accessoires de toit (modifiables) */
export const ACCESSOIRES = [
  { libelle: 'Aucun', cm: 0 },
  { libelle: 'Barres de toit', cm: 8 },
  { libelle: 'Coffre de toit', cm: 45 },
  { libelle: 'Vélos sur le toit', cm: 110 },
] as const;

export const HAUTEUR_MIN_CM = 80;
export const HAUTEUR_MAX_CM = 450;
export const ACCESSOIRES_MAX_CM = 200;

export const hauteurTotaleMm = (v: Pick<Vehicule, 'hauteurMm' | 'accessoiresCm'>) =>
  v.hauteurMm + Math.round(v.accessoiresCm * 10);

/** Lit un nombre saisi en français (« 182 », « 182,5 ») ; null si invalide */
export function lireNombre(saisie: string | number | null | undefined): number | null {
  if (saisie == null || saisie === '') return null;
  const n = typeof saisie === 'number' ? saisie : Number(String(saisie).trim().replace(',', '.'));
  return Number.isFinite(n) ? n : null;
}

/** Message d'erreur pour une hauteur de véhicule saisie en cm, ou null si elle est valide */
export function erreurHauteur(cm: number | null): string | null {
  if (cm == null) return 'Indique la hauteur du véhicule.';
  if (cm < HAUTEUR_MIN_CM || cm > HAUTEUR_MAX_CM)
    return `La hauteur doit être comprise entre ${HAUTEUR_MIN_CM} et ${HAUTEUR_MAX_CM} cm.`;
  return null;
}

export function erreurAccessoires(cm: number | null): string | null {
  if (cm == null || cm < 0) return 'Indique 0 si tu n’as rien sur le toit.';
  if (cm > ACCESSOIRES_MAX_CM) return `Au-delà de ${ACCESSOIRES_MAX_CM} cm, vérifie ta saisie.`;
  return null;
}

/** « 1,82 m » */
export const formatMetres = (mm: number) =>
  (mm / 1000).toLocaleString('fr-FR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + ' m';

export function nouvelId(): string {
  return typeof crypto !== 'undefined' && 'randomUUID' in crypto
    ? crypto.randomUUID()
    : `v-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}
