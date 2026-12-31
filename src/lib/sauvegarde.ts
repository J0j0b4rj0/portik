// Sauvegarde des données personnelles dans un fichier JSON : véhicules, véhicule
// actif, favoris, corrections et villes enregistrées. Lecture tolérante (éléments abîmés ignorés),
// fusion ou remplacement à l'import. Fonctions pures.
import { aPrix, estVide, fusionnerCorrections, prixSeul, type Correction } from './corrections.ts';
import type { Empreinte } from './empreinte.ts';
import { fusionnerFavoris, type Favori } from './favoris.ts';
import { prixValide } from './prix.ts';
import { fusionnerVilles, lireVille, type Ville } from './villes.ts';
import { ACCESSOIRES_MAX_CM, HAUTEUR_MAX_CM, HAUTEUR_MIN_CM, type Vehicule } from './vehicule.ts';

export const FORMAT = 'portik-sauvegarde';
export const VERSION_FORMAT = 1;
/** Taille maximale d'un fichier de sauvegarde accepté à l'import */
export const TAILLE_MAX = 5 * 1024 * 1024;

export interface Donnees {
  vehicules: Vehicule[];
  vehiculeActif: string | null;
  favoris: Favori[];
  corrections: Correction[];
  villes: Ville[];
}

export interface Sauvegarde extends Omit<Donnees, 'villes'> {
  /** Absent d'une sauvegarde faite avant les villes enregistrées */
  villes?: Ville[];
  /** Les prix notés sont dans les corrections. Absent d'une sauvegarde faite avant eux : elle n'en dit rien */
  avecPrix?: true;
  format: typeof FORMAT;
  version: number;
  exporteLe: string;
  /** Version de Portik qui a créé le fichier */
  appli: string;
}

export function creerSauvegarde(d: Donnees, maintenant: Date, versionAppli: string): Sauvegarde {
  return { format: FORMAT, version: VERSION_FORMAT, exporteLe: maintenant.toISOString(), appli: versionAppli, avecPrix: true, ...d };
}

/**
 * Extension du fichier : .json pour l'enregistrer, .txt pour le partager (Chrome Android
 * refuse de partager un .json ; le contenu est le même JSON, relu à l'import dans les deux cas).
 */
export type Extension = 'json' | 'txt';

/** « portik-sauvegarde-2026-12-21.json » (date locale) */
export function nomFichier(d: Date, extension: Extension = 'json'): string {
  const deux = (n: number) => String(n).padStart(2, '0');
  return `${FORMAT}-${d.getFullYear()}-${deux(d.getMonth() + 1)}-${deux(d.getDate())}.${extension}`;
}

// ——— Lecture ———

type Brut = Record<string, unknown>;
const estObjet = (v: unknown): v is Brut => typeof v === 'object' && v !== null && !Array.isArray(v);
const texte = (v: unknown): v is string => typeof v === 'string' && v.trim() !== '';
const nombre = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
const date = (v: unknown) => texte(v) && !isNaN(Date.parse(v));

function lireEmpreinte(v: unknown): Empreinte | undefined {
  if (!estObjet(v) || !texte(v.nom) || !nombre(v.lat) || !nombre(v.lon) || !Array.isArray(v.refs)) return undefined;
  return { nom: v.nom, lat: v.lat, lon: v.lon, refs: v.refs.filter(texte) };
}

function lireVehicule(v: unknown): Vehicule | null {
  if (!estObjet(v) || !texte(v.id) || !texte(v.nom) || !nombre(v.hauteurMm)) return null;
  if (v.hauteurMm < HAUTEUR_MIN_CM * 10 || v.hauteurMm > HAUTEUR_MAX_CM * 10) return null;
  const accessoires = nombre(v.accessoiresCm) ? v.accessoiresCm : 0;
  if (accessoires < 0 || accessoires > ACCESSOIRES_MAX_CM) return null;
  return {
    id: v.id,
    nom: v.nom,
    hauteurMm: v.hauteurMm,
    source: v.source === 'wikidata' || v.source === 'complement' ? v.source : 'manuel',
    wikidata: texte(v.wikidata) ? v.wikidata : null,
    accessoiresCm: accessoires,
    ajouteLe: date(v.ajouteLe) ? (v.ajouteLe as string) : new Date(0).toISOString(),
  };
}

function lireFavori(v: unknown): Favori | null {
  if (!estObjet(v) || !texte(v.id) || !texte(v.nom)) return null;
  const empreinte = lireEmpreinte(v.empreinte);
  if (!empreinte) return null;
  return { id: v.id, type: 'parking', nom: v.nom, empreinte, ajouteLe: date(v.ajouteLe) ? (v.ajouteLe as string) : new Date(0).toISOString() };
}

function lireCorrection(v: unknown): Correction | null {
  if (!estObjet(v) || !texte(v.id) || !texte(v.nom) || !date(v.modifieLe)) return null;
  if (v.hauteurMm != null && !(nombre(v.hauteurMm) && v.hauteurMm > 0)) return null;
  const c: Correction = { id: v.id, nom: v.nom, modifieLe: v.modifieLe as string };
  if (nombre(v.hauteurMm)) c.hauteurMm = v.hauteurMm;
  if (v.sansLimite === true) c.sansLimite = true;
  if (v.masque === true) c.masque = true;
  if (texte(v.note)) c.note = v.note;
  if (prixValide(v.prixHeure) && date(v.prixLe)) Object.assign(c, { prixHeure: v.prixHeure, prixLe: v.prixLe });
  const e = lireEmpreinte(v.empreinte);
  if (e) c.empreinte = e;
  return estVide(c) ? null : c;
}

function lireListe<T>(v: unknown, lire: (x: unknown) => T | null): { elements: T[]; ignores: number } {
  if (!Array.isArray(v)) return { elements: [], ignores: v == null ? 0 : 1 };
  const elements = v.map(lire).filter((x): x is T => x !== null);
  return { elements, ignores: v.length - elements.length };
}

export type Lecture = { ok: true; sauvegarde: Sauvegarde; ignores: number } | { ok: false; erreur: string };

export function lireSauvegarde(contenu: string): Lecture {
  let brut: unknown;
  try {
    brut = JSON.parse(contenu);
  } catch {
    return { ok: false, erreur: 'Ce fichier n’est pas une sauvegarde Portik (contenu illisible).' };
  }
  if (!estObjet(brut) || brut.format !== FORMAT) return { ok: false, erreur: 'Ce fichier n’est pas une sauvegarde Portik.' };
  if (!nombre(brut.version) || brut.version < 1) return { ok: false, erreur: 'Cette sauvegarde Portik est abîmée (version inconnue).' };
  if (brut.version > VERSION_FORMAT)
    return { ok: false, erreur: 'Cette sauvegarde vient d’une version plus récente de Portik : mets l’appli à jour, puis réessaie.' };
  const vehicules = lireListe(brut.vehicules, lireVehicule);
  const favoris = lireListe(brut.favoris, lireFavori);
  const corrections = lireListe(brut.corrections, lireCorrection);
  const villes = lireListe(brut.villes, lireVille);
  const actif = texte(brut.vehiculeActif) && vehicules.elements.some((v) => v.id === brut.vehiculeActif) ? brut.vehiculeActif : null;
  return {
    ok: true,
    sauvegarde: {
      format: FORMAT,
      version: brut.version,
      exporteLe: date(brut.exporteLe) ? (brut.exporteLe as string) : '',
      appli: texte(brut.appli) ? brut.appli : '',
      vehicules: vehicules.elements,
      vehiculeActif: actif,
      favoris: favoris.elements,
      corrections: corrections.elements,
      ...(brut.villes == null ? {} : { villes: villes.elements }),
      ...(brut.avecPrix === true ? { avecPrix: true as const } : {}),
    },
    ignores: vehicules.ignores + favoris.ignores + corrections.ignores + villes.ignores,
  };
}

// ——— Import ———

export type ModeImport = 'fusion' | 'remplacement';

export interface Bilan {
  vehiculesAjoutes: number;
  vehiculesGardes: number;
  favorisAjoutes: number;
  favorisDeja: number;
  correctionsAjoutees: number;
  correctionsRemplacees: number;
  correctionsGardees: number;
  villesAjoutees: number;
  villesDeja: number;
}

/** Réunit deux listes par identifiant ; `choisir` départage (ou réunit) un élément présent des deux côtés */
function reunir<T extends { id: string }>(actuels: T[], importes: T[], choisir: (actuel: T, importe: T) => T) {
  const parId = new Map(actuels.map((x) => [x.id, x]));
  let ajoutes = 0, remplaces = 0, gardes = 0;
  for (const x of importes) {
    const a = parId.get(x.id);
    if (!a) {
      parId.set(x.id, x);
      ajoutes++;
      continue;
    }
    const choix = choisir(a, x);
    if (choix !== a && JSON.stringify(a) !== JSON.stringify(choix)) {
      parId.set(x.id, choix);
      remplaces++;
    } else gardes++;
  }
  return { elements: [...parId.values()], ajoutes, remplaces, gardes };
}

/**
 * Fusion : ajoute ce qui manque ; un véhicule déjà présent est gardé tel quel, un favori
 * déjà présent garde sa date d'ajout la plus ancienne, la correction la plus récente l'emporte
 * (le prix noté à part).
 * Remplacement : les données importées remplacent tout, sauf les villes et les prix notés si la sauvegarde date
 * d'avant eux : elle n'en dit rien, les effacer serait une perte.
 */
export function importer(actuel: Donnees, s: Sauvegarde, mode: ModeImport): { donnees: Donnees; bilan: Bilan } {
  if (mode === 'remplacement') {
    const prixGardes = s.avecPrix ? [] : actuel.corrections.filter(aPrix).map(prixSeul);
    return {
      donnees: { vehicules: s.vehicules, vehiculeActif: s.vehiculeActif ?? s.vehicules[0]?.id ?? null, favoris: s.favoris, corrections: reunir(s.corrections, prixGardes, fusionnerCorrections).elements, villes: s.villes ?? actuel.villes },
      bilan: {
        vehiculesAjoutes: s.vehicules.length,
        vehiculesGardes: 0,
        favorisAjoutes: s.favoris.length,
        favorisDeja: 0,
        correctionsAjoutees: s.corrections.length,
        correctionsRemplacees: 0,
        correctionsGardees: 0,
        villesAjoutees: s.villes?.length ?? 0,
        villesDeja: 0,
      },
    };
  }
  const v = reunir(actuel.vehicules, s.vehicules, (a) => a);
  const f = reunir(actuel.favoris, s.favoris, fusionnerFavoris);
  const c = reunir(actuel.corrections, s.corrections, fusionnerCorrections);
  const w = reunir(actuel.villes, s.villes ?? [], fusionnerVilles);
  const actifValide = (id: string | null) => (id && v.elements.some((x) => x.id === id) ? id : null);
  return {
    donnees: {
      vehicules: v.elements,
      vehiculeActif: actifValide(actuel.vehiculeActif) ?? actifValide(s.vehiculeActif) ?? v.elements[0]?.id ?? null,
      favoris: f.elements,
      corrections: c.elements,
      villes: w.elements,
    },
    bilan: {
      vehiculesAjoutes: v.ajoutes,
      vehiculesGardes: v.remplaces + v.gardes,
      // Un favori déjà présent reste un favori, même si sa date d'ajout change
      favorisAjoutes: f.ajoutes,
      favorisDeja: f.remplaces + f.gardes,
      correctionsAjoutees: c.ajoutes,
      correctionsRemplacees: c.remplaces,
      correctionsGardees: c.gardes,
      villesAjoutees: w.ajoutes,
      villesDeja: w.remplaces + w.gardes,
    },
  };
}

// ——— Textes ———

const compter = (n: number, un: string, plusieurs: string, aucun: string) => (n === 0 ? aucun : `${n} ${n > 1 ? plusieurs : un}`);

/** « 2 véhicules, 12 favoris, aucune correction, 3 villes » (les villes seulement s'il y en a) */
export function resumeContenu(d: Pick<Sauvegarde, 'vehicules' | 'favoris' | 'corrections' | 'villes'>): string {
  return [
    compter(d.vehicules.length, 'véhicule', 'véhicules', 'aucun véhicule'),
    compter(d.favoris.length, 'favori', 'favoris', 'aucun favori'),
    compter(d.corrections.length, 'correction', 'corrections', 'aucune correction'),
    ...(d.villes?.length ? [compter(d.villes.length, 'ville', 'villes', '')] : []),
  ].join(', ');
}

/** Phrases du bilan d'un import, sans les catégories vides */
export function resumeBilan(b: Bilan): string[] {
  const l: string[] = [];
  const ajout = (n: number, un: string, plusieurs: string) => n && l.push(`${n} ${n > 1 ? plusieurs : un}`);
  ajout(b.vehiculesAjoutes, 'véhicule ajouté', 'véhicules ajoutés');
  ajout(b.vehiculesGardes, 'véhicule déjà présent, gardé tel quel', 'véhicules déjà présents, gardés tels quels');
  ajout(b.favorisAjoutes, 'favori ajouté', 'favoris ajoutés');
  ajout(b.favorisDeja, 'favori déjà présent', 'favoris déjà présents');
  ajout(b.correctionsAjoutees, 'correction ajoutée', 'corrections ajoutées');
  ajout(b.correctionsRemplacees, 'correction complétée ou remplacée par une plus récente', 'corrections complétées ou remplacées par des plus récentes');
  ajout(b.correctionsGardees, 'correction gardée (celle du téléphone est plus récente ou identique)', 'corrections gardées (celles du téléphone sont plus récentes ou identiques)');
  ajout(b.villesAjoutees, 'ville ajoutée', 'villes ajoutées');
  ajout(b.villesDeja, 'ville déjà présente', 'villes déjà présentes');
  return l.length ? l : ['Rien à importer : la sauvegarde est vide.'];
}
