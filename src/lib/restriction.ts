// Qui peut entrer dans un parking : réservé aux abonnés, aux résidents, à la clientèle, sur réservation,
// aux autocars, ou fermé. Lu à la génération des données dans les textes et les champs des sources, avec
// des règles prudentes : seules des formules explicites donnent une étiquette ; un texte ambigu n'en donne
// pas et part dans la liste à vérifier sur le terrain. Les dates de réouverture sont recalculées chaque jour sur
// le téléphone, avec les mêmes fonctions qu'à la génération.
import { remarqueLisible, selonSource } from './format.ts';
import type { Apparence, Statut } from './compatibilite.ts';
import type { Parking, Restriction, TypeRestriction } from './model.ts';

/**
 * Une date de réouverture est approximative (« fin 2026 ») et un chantier prend du retard : passée depuis
 * moins de ce nombre de mois, sans source qui confirme la réouverture, le parking est « réouverture à
 * vérifier » ; au-delà, plus d'étiquette.
 */
export const DELAI_REOUVERTURE_MOIS = 3;

/** active : l'étiquette s'affiche ; a-verifier : date de réouverture passée depuis peu ; passee : plus rien */
export type EtatRestriction = 'active' | 'a-verifier' | 'passee';

// ——— Dates (chaînes AAAA-MM-JJ, sans fuseau : on compare des jours) ———

const deux = (n: number) => String(n).padStart(2, '0');
const jourIso = (a: number, m: number, j: number) => `${a}-${deux(m)}-${deux(j)}`;
const finDuMois = (a: number, m: number) => new Date(Date.UTC(a, m, 0)).getUTCDate();

/** Date du jour sur le téléphone (heure locale), AAAA-MM-JJ */
export function aujourdhuiLocal(d = new Date()): string {
  return jourIso(d.getFullYear(), d.getMonth() + 1, d.getDate());
}

/** Ajoute des mois à une date, ramenée au dernier jour du mois si besoin (31/12 + 2 mois = 28 ou 29/02) */
export function ajouterMois(date: string, mois: number): string {
  const [a, m, j] = date.split('-').map(Number);
  const total = a * 12 + (m - 1) + mois;
  const na = Math.floor(total / 12), nm = (total % 12) + 1;
  return jourIso(na, nm, Math.min(j, finDuMois(na, nm)));
}

function veille(date: string): string {
  const d = new Date(`${date}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() - 1);
  return d.toISOString().slice(0, 10);
}

/**
 * État d'une restriction un jour donné. Seul « fermé » avec une date de fin change avec le temps :
 * actif jusqu'à cette date comprise, puis « à vérifier » pendant DELAI_REOUVERTURE_MOIS, puis passé.
 */
export function etatRestriction(r: Restriction, aujourdhui: string): EtatRestriction {
  if (r.type !== 'ferme' || !r.jusquau) return 'active';
  if (aujourdhui <= r.jusquau) return 'active';
  if (aujourdhui <= ajouterMois(r.jusquau, DELAI_REOUVERTURE_MOIS)) return 'a-verifier';
  return 'passee';
}

// ——— Affichage ———

/** Restriction à afficher aujourd'hui (l'ancien champ `clientele` compte encore), ou null */
export function restrictionAffichee(
  p: Pick<Parking, 'restriction' | 'clientele'>,
  aujourdhui: string = aujourdhuiLocal(),
): { r: Restriction; etat: 'active' | 'a-verifier' } | null {
  const r = p.restriction ?? (p.clientele ? { type: 'clientele' as const, source: 'osm' as const, texte: 'access=customers' } : null);
  if (!r) return null;
  const etat = etatRestriction(r, aujourdhui);
  return etat === 'passee' ? null : { r, etat };
}

const ETIQUETTES: Record<TypeRestriction, string> = {
  abonnes: 'abonnés',
  residents: 'résidents',
  clientele: 'clientèle',
  reservation: 'sur réservation',
  ferme: 'fermé',
  autocars: 'autocars',
};

/** Étiquette courte de la liste : « abonnés », « fermé », « réouverture à vérifier »… */
export function etiquetteRestriction(r: Restriction, etat: 'active' | 'a-verifier'): string {
  if (etat === 'a-verifier') return r.ouverture ? 'ouverture à vérifier' : 'réouverture à vérifier';
  return ETIQUETTES[r.type];
}

const PHRASES: Record<TypeRestriction, string> = {
  abonnes: 'Réservé aux abonnés',
  residents: 'Réservé aux résidents',
  clientele: 'Réservé à la clientèle',
  reservation: 'Sur réservation uniquement',
  ferme: 'Fermé',
  autocars: 'Réservé aux autocars',
};

/** Phrase principale de la fiche : « Fermé, réouverture annoncée fin 2026 », « Réservé aux abonnés »… */
export function phraseRestriction(r: Restriction, etat: 'active' | 'a-verifier'): string {
  if (etat === 'a-verifier')
    return r.ouverture
      ? `Ouverture à vérifier : annoncée ${r.annonce}, sans confirmation depuis`
      : `Réouverture à vérifier : annoncée ${r.annonce}, sans confirmation depuis`;
  if (r.type === 'ferme' && r.annonce) return r.ouverture ? `Pas encore ouvert : ouverture annoncée ${r.annonce}` : `Fermé, réouverture annoncée ${r.annonce}`;
  return PHRASES[r.type];
}

/**
 * Source de la fiche : « Selon Bordeaux Métropole : « Abonnés seulement » », ou, pour un champ ou un tag,
 * « Selon OpenStreetMap (access=customers) », « Selon la Ville de Paris (type d’usagers « abonnés ») »
 */
export function sourceRestriction(r: Restriction): string {
  const source = selonSource(r.source).replace('selon', 'Selon');
  return /^type d|=/.test(r.texte) ? `${source} (${r.texte})` : `${source} : « ${remarqueLisible(r.texte)} »`;
}

/**
 * Fermé, ou réouverture à vérifier : rayures de chantier (carte, fiche, liste) et sens interdit. Les
 * rayures sont décoratives, le texte dit toujours « fermé » ou « réouverture à vérifier ».
 */
export const estFermeOuAVerifier = (a: { r: Restriction; etat: 'active' | 'a-verifier' } | null): boolean =>
  a?.r.type === 'ferme';

/**
 * Réservé aux autocars : masqué par défaut sur la carte, dans la liste, dans les compteurs et dans le
 * « moins cher », pour tous les véhicules (même un camping-car n'y a pas droit). Retrouvé par la
 * recherche de la liste, et toujours visible en favori.
 */
export const reserveAuxAutocars = (p: Pick<Parking, 'restriction' | 'clientele'>, aujourdhui: string = aujourdhuiLocal()): boolean =>
  restrictionAffichee(p, aujourdhui)?.r.type === 'autocars';

/**
 * Verdict atténué : le véhicule passe en hauteur (vert ou orange), mais le parking est réservé aux autocars.
 * La fiche et la liste disent alors « Hauteur suffisante, mais réservé aux autocars », en gris, sans coche ;
 * trop bas ou hauteur inconnue : verdict habituel. Pastille et marqueur gardent la couleur de la hauteur.
 */
export const passeMaisAutocars = (
  p: Pick<Parking, 'restriction' | 'clientele'>,
  statut: 'vert' | 'orange' | 'rouge' | 'gris',
  aujourdhui: string = aujourdhuiLocal(),
): boolean => (statut === 'vert' || statut === 'orange') && reserveAuxAutocars(p, aujourdhui);

export const PHRASE_PASSE_MAIS_AUTOCARS = 'Hauteur suffisante, mais réservé aux autocars';

/**
 * Apparence du marqueur et de la pastille : « autocars » (blanc à contour gris, petit bus ; pastille à contour
 * gris) quand le véhicule passe en hauteur dans un parking réservé aux autocars, sinon la couleur du verdict
 * (trop bas : rouge et voiture barrée ; hauteur inconnue : gris)
 */
export const apparence = (p: Pick<Parking, 'restriction' | 'clientele'>, statut: Statut, aujourdhui: string = aujourdhuiLocal()): Apparence =>
  passeMaisAutocars(p, statut, aujourdhui) ? 'autocars' : statut;

/** En tête de fiche, au-dessus du verdict de hauteur : fermé, réouverture à vérifier, réservé aux autocars */
export const restrictionAvantVerdict = (a: { r: Restriction; etat: 'active' | 'a-verifier' } | null): boolean =>
  a?.r.type === 'ferme' || a?.r.type === 'autocars';

/**
 * Accès indiqué sur le marqueur de la carte : « ferme » (contour rayé, sens interdit) pour un parking fermé
 * ou dont la réouverture est à vérifier, cadenas pour un accès réservé ; rien sinon, ni pour un accès
 * douteux sans étiquette
 */
export function symboleAcces(p: Pick<Parking, 'restriction' | 'clientele'>, aujourdhui: string = aujourdhuiLocal()): 'cadenas' | 'ferme' | null {
  const a = restrictionAffichee(p, aujourdhui);
  if (!a) return null;
  return estFermeOuAVerifier(a) ? 'ferme' : 'cadenas';
}

/**
 * Jamais mis en avant comme le moins cher : accès réservé, fermé, réouverture à vérifier, accès
 * douteux (sans étiquette), ou accès non précisé
 */
export function exclusDuMoinsCher(
  p: Pick<Parking, 'restriction' | 'clientele' | 'accesAVerifier' | 'accesNonPrecise'>,
  aujourdhui: string = aujourdhuiLocal(),
): boolean {
  return !!p.accesAVerifier || !!p.accesNonPrecise || restrictionAffichee(p, aujourdhui) != null;
}

/**
 * Rang dans le tri « moins cher (1 h) », dans chaque groupe : 0 accès libre, 1 accès limité ou à vérifier,
 * 2 fermé, 3 accès non précisé (peut-être privé : après tous les autres)
 */
export function rangAcces(
  p: Pick<Parking, 'restriction' | 'clientele' | 'accesAVerifier' | 'accesNonPrecise'>,
  aujourdhui: string = aujourdhuiLocal(),
): 0 | 1 | 2 | 3 {
  const a = restrictionAffichee(p, aujourdhui);
  if (!a && p.accesNonPrecise) return 3;
  if (a?.r.type === 'ferme' && a.etat === 'active') return 2;
  return a || p.accesAVerifier ? 1 : 0;
}

/** Étiquette de la liste et titre du bloc de la fiche */
export const ETIQUETTE_NON_PRECISE = 'accès non précisé';
export const CONSEIL_NON_PRECISE = 'Ce parking est peut-être privé, vérifie avant d’y aller.';

/**
 * « Fermé » du comptage en direct en doublon de l'étiquette « fermé » : masqué dans la liste et en haut de
 * la fiche. Gardé pour un parking sans cette étiquette, et pour une réouverture à vérifier (il confirme
 * alors que le parking n'a pas rouvert).
 */
export function fermeDirectEnDoublon(
  affichee: { r: Restriction; etat: 'active' | 'a-verifier' } | null,
  etatDirect: 'ouvert' | 'ferme' | 'complet' | 'inconnu' | undefined,
): boolean {
  return affichee?.r.type === 'ferme' && affichee.etat === 'active' && etatDirect === 'ferme';
}

/**
 * Fermé, mais le comptage en direct (récent) dit le parking ouvert ou complet : la fiche garde « fermé »
 * et signale la contradiction
 */
export function contreditParLeDirect(
  affichee: { r: Restriction; etat: 'active' | 'a-verifier' } | null,
  etatDirect: 'ouvert' | 'ferme' | 'complet' | 'inconnu' | undefined,
): boolean {
  return affichee?.r.type === 'ferme' && affichee.etat === 'active' && (etatDirect === 'ouvert' || etatDirect === 'complet');
}

// ——— Lecture des textes (génération des données) ———

/**
 * Minuscules sans accents, caractère par caractère : même longueur que le texte d'origine, pour en citer
 * un extrait avec ses accents
 */
function normaliser(s: string): string {
  let r = '';
  for (const c of s) {
    const n = c.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
    const x = c === '’' ? "'" : n.length === c.length ? n : c;
    r += x;
  }
  return r;
}

const MOIS = ['janvier', 'fevrier', 'mars', 'avril', 'mai', 'juin', 'juillet', 'aout', 'septembre', 'octobre', 'novembre', 'decembre'];
const RE_MOIS = MOIS.join('|');

/** Date lue dans un texte : précise (un jour) ou approchée (un mois, la fin d'une année) */
interface DateLue {
  /** Jour précis, ou dernier jour du mois / de l'année pour une date approchée */
  date: string;
  precise: boolean;
  debut: number;
  fin: number;
}

const annee = (s: string) => (s.length === 2 ? 2000 + Number(s) : Number(s));

/** Première date du texte (normalisé) : « 02/07/2026 », « 1er mai 2026 », « janvier 2026 », « fin 2026 » */
function lireDate(n: string): DateLue | null {
  const formes: [RegExp, (m: RegExpExecArray) => { date: string; precise: boolean } | null][] = [
    [/\b(\d{1,2})(?:er)?\s*\/\s*(\d{1,2})\s*\/\s*(\d{4}|\d{2})\b/, (m) => {
      const a = annee(m[3]), mo = Number(m[2]), j = Number(m[1]);
      return mo >= 1 && mo <= 12 && j >= 1 && j <= finDuMois(a, mo) ? { date: jourIso(a, mo, j), precise: true } : null;
    }],
    [new RegExp(`\\b(\\d{1,2})(?:er)?\\s+(${RE_MOIS})\\s+(\\d{4})\\b`), (m) => {
      const a = Number(m[3]), mo = MOIS.indexOf(m[2]) + 1, j = Number(m[1]);
      return j >= 1 && j <= finDuMois(a, mo) ? { date: jourIso(a, mo, j), precise: true } : null;
    }],
    [new RegExp(`\\bfin\\s+(?:(${RE_MOIS})\\s+)?(\\d{4})\\b`), (m) => {
      const a = Number(m[2]), mo = m[1] ? MOIS.indexOf(m[1]) + 1 : 12;
      return { date: jourIso(a, mo, finDuMois(a, mo)), precise: false };
    }],
    [new RegExp(`(?<!\\d\\s)\\b(${RE_MOIS})\\s+(\\d{4})\\b`), (m) => {
      const a = Number(m[2]), mo = MOIS.indexOf(m[1]) + 1;
      return { date: jourIso(a, mo, finDuMois(a, mo)), precise: false };
    }],
  ];
  let meilleure: DateLue | null = null;
  for (const [re, lire] of formes) {
    const m = re.exec(n);
    if (!m) continue;
    const d = lire(m);
    if (d && (!meilleure || m.index < meilleure.debut)) meilleure = { ...d, debut: m.index, fin: m.index + m[0].length };
  }
  return meilleure;
}

/** Ce qu'un morceau de texte dit de l'accès */
export type Lecture =
  | { type: TypeRestriction; extrait: string; jusquau?: string; annonce?: string; ouverture?: boolean }
  | { doute: string; extrait: string }
  | { autocars: number; extrait: string };

/** Mots qui parlent d'accès : seuls, sans formule reconnue, ils font un texte ambigu */
const MOTS_ACCES = /\b(seulement|uniquement|reserve|reservee|reserves|reservees|prive|privee|prives|privees|travaux|ferme|fermee|fermes|fermees|residents?|abonnes)\b/;
/** Une partie des places seulement (« 150 places réservées au personnel ») : pas d'étiquette */
const PLACES_RESERVEES = /\b(\d+)\s+(?:places?|emplacements?)\b[^,;]*?\b(?:reserve|reservee|reserves|reservees|pour)\b(?:\s+(?:aux|au|a|les|des))*\s+(\S+)/g;
/** Parc mixte, places louées à l'année : une partie des places seulement */
const PARTIEL = /\bparc mixte\b|\bamodiations?\b/;
const RESERVE_A = '(?:reserve|reservee|reserves|reservees)\\s+aux?';

/**
 * Lit un texte de la source. Chaque morceau (séparé par « ; », « · » ou une fin de phrase) donne au plus
 * une lecture : une restriction, un doute (texte ambigu), ou des places réservées aux autocars.
 */
export function lireTexteAcces(texte: string | null | undefined): Lecture[] {
  if (!texte?.trim()) return [];
  const lectures: Lecture[] = [];
  // Morceaux, avec leur position pour citer le texte d'origine
  const morceaux: string[] = texte.split(/;|·|\.\s+/).map((m) => m.trim()).filter(Boolean);
  for (const extrait of morceaux) {
    const n0 = normaliser(extrait);
    // Places réservées à une partie des usagers : retirées du texte lu
    let autocars: number | null = null;
    const n = n0.replace(PLACES_RESERVEES, (tout, nb: string, qui: string) => {
      if (qui.startsWith('autocar')) autocars = Math.max(autocars ?? 0, Number(nb));
      return ' '.repeat(tout.length);
    });
    if (autocars != null) lectures.push({ autocars, extrait });
    if (PARTIEL.test(n)) continue;

    const ferme = /\b(?:ferme|fermee|fermes|fermees)\b/.exec(n);
    const jusqu = ferme && /\bjusqu'?\s*(?:au|en|a)?\b/.exec(n.slice(ferme.index));
    const reouverture = /\breouverture\b/.exec(n);
    const ouverture = /\bouverture\b|(?<!re)\bmise?\s+en\s+service\b/.exec(n);
    const avecDate = (depuis: number, mode: 'jusqu' | 'ouverture', estOuverture: boolean): Lecture => {
      const d = lireDate(n.slice(depuis));
      if (!d) return { doute: 'date de réouverture absente ou trop vague', extrait };
      // « jusqu'au 15/03 » : fermé ce jour-là ; « réouverture le 15/03 » : fermé jusqu'à la veille
      const jusquau = mode === 'ouverture' && d.precise ? veille(d.date) : d.date;
      const annonce = extrait.slice(depuis + d.debut, depuis + d.fin);
      return { type: 'ferme', extrait, jusquau, annonce, ...(estOuverture ? { ouverture: true } : {}) };
    };

    if (ferme && jusqu) {
      lectures.push(avecDate(ferme.index + jusqu.index + jusqu[0].length, 'jusqu', false));
    } else if (reouverture) {
      lectures.push(avecDate(reouverture.index + reouverture[0].length, 'ouverture', false));
    } else if (ferme) {
      lectures.push(/\b(pour travaux|depuis|definitivement)\b/.test(n) ? { type: 'ferme', extrait } : { doute: 'fermeture sans précision', extrait });
    } else if (ouverture && lireDate(n.slice(ouverture.index))) {
      lectures.push(avecDate(ouverture.index + ouverture[0].length, 'ouverture', true));
    } else if (new RegExp(`\\bresidents?\\s+(seulement|uniquement)\\b|\\b${RESERVE_A}\\s+residents?\\b`).test(n)) {
      lectures.push({ type: 'residents', extrait });
    } else if (new RegExp(`\\babonnes\\s+(seulement|uniquement|pour le moment)\\b|\\b${RESERVE_A}\\s+abonnes\\b`).test(n)) {
      lectures.push({ type: 'abonnes', extrait });
    } else if (/\breservation\s+obligatoire\b|\b(uniquement|seulement)\s+sur\s+reservation\b|\bsur\s+reservation\s+(uniquement|seulement)\b/.test(n)) {
      lectures.push({ type: 'reservation', extrait });
    } else if (new RegExp(`\\b${RESERVE_A}\\s+(?:auto)?cars\\b|\\b(?:auto)?cars\\s+(?:seulement|uniquement)\\b|\\b(?:seulement|uniquement)\\s+(?:aux|pour les)\\s+(?:auto)?cars\\b`).test(n)) {
      // « Réservé aux autocars », « autocars uniquement » ; « 9 places réservées aux autocars » est lu plus haut
      lectures.push({ type: 'autocars', extrait });
    } else if (MOTS_ACCES.test(n)) {
      lectures.push({ doute: 'texte ambigu sur l’accès', extrait });
    }
  }
  return lectures;
}

/** « 2025 May 26 » → 2025-05-26 */
const MOIS_OSM = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
function dateOSM(a: string, m: string, j: string): string | null {
  const mo = MOIS_OSM.indexOf(m.toLowerCase()) + 1;
  return mo ? jourIso(Number(a), mo, Number(j)) : null;
}

/** access:conditional « no @ (2025 May 26-2026 Jan 31) » : fermé entre deux dates ; autre forme : null */
export function lireFermetureOSM(valeur: string | undefined): { debut: string; fin: string } | 'illisible' | null {
  if (!valeur || !/^\s*no\s*@/i.test(valeur)) return null;
  const m = /^\s*no\s*@\s*\(\s*(\d{4})\s+([a-z]{3})\s+(\d{1,2})\s*-\s*(\d{4})\s+([a-z]{3})\s+(\d{1,2})\s*\)\s*$/i.exec(valeur);
  if (!m) return 'illisible';
  const debut = dateOSM(m[1], m[2], m[3]), fin = dateOSM(m[4], m[5], m[6]);
  return debut && fin ? { debut, fin } : 'illisible';
}

const fermeSelonHoraires = (h: string | undefined) => !!h && /^\s*(closed|off)\s*$/i.test(h);

// ——— Décision pour un parking (génération des données) ———

/**
 * Accès non précisé : un parking connu d'OSM seul dont aucun élément ne porte de nom, d'exploitant, de tarif
 * ou de gratuité (fee, charge), de hauteur (ni sur le parking ni sur une entrée), ni de tag access (access,
 * access:conditional). Rien ne dit qu'il est public : peut-être un parking de résidence.
 * @param bm signaux de la fiche Bordeaux Métropole (null : parking connu d'OSM seul)
 * @param entreeAvecHauteur une entrée (ou une sortie) rattachée au parking porte une hauteur
 */
export function accesNonPrecise(bm: SignauxBordeaux | null, osm: SignauxOSM[], entreeAvecHauteur: boolean): boolean {
  if (bm || !osm.length || entreeAvecHauteur) return false;
  return osm.every(
    (o) =>
      !o.access &&
      !o.conditionnel &&
      !!o.renseigne &&
      !o.renseigne.nom &&
      !o.renseigne.exploitant &&
      !o.renseigne.tarif &&
      !o.renseigne.hauteur,
  );
}

/** Raison écrite dans la liste à vérifier sur le terrain, avec le lien vers chaque élément OSM */
export function raisonNonPrecise(osm: SignauxOSM[]): string {
  const liens = osm.map((o) => `https://www.openstreetmap.org/${o.ref}`).join(', ');
  return `accès non précisé dans OpenStreetMap : ni nom, ni exploitant, ni tarif, ni hauteur, ni tag access ; peut-être privé (${liens})`;
}

/** Ce que Bordeaux Métropole publie sur un parking et qui touche à l'accès */
export interface SignauxBordeaux {
  texte: string | null;
  /** Champ ta_type (« PAYANT_RESERVE_ABONNES »…) */
  typeTarif: string | null;
  /** Au moins un prix publié (15 min à 24 h, nuit) */
  tarifHoraire: boolean;
  capacite: number | null;
  url: string | null;
}

/** Tags d'accès d'un élément OSM rattaché au parking */
export interface SignauxOSM {
  ref: string;
  access?: string;
  /** access:conditional */
  conditionnel?: string;
  /** opening_hours */
  horaires?: string;
  /** Dernière modification de l'élément (ISO) */
  date: string | null;
  /** Tags présents : name (ou name:fr), operator, fee (ou charge), maxheight (ou maxheight:physical) */
  renseigne?: { nom: boolean; exploitant: boolean; tarif: boolean; hauteur: boolean };
}

export interface DecisionAcces {
  restriction: Restriction | null;
  /** Accès douteux sans étiquette : jamais le moins cher */
  accesAVerifier: string | null;
  /** Pour la liste à vérifier sur le terrain (et le journal) */
  doutes: string[];
  /** Pour le journal seulement (date dépassée, réouverture confirmée…) */
  notes: string[];
}

const TYPE_ABONNES = 'PAYANT_RESERVE_ABONNES';

/**
 * Décide de la restriction d'un parking d'après ses sources.
 * @param bm signaux de la fiche Bordeaux Métropole (null : parking connu d'OSM seul)
 * @param osm tags des éléments OSM rattachés au parking
 * @param aujourdhui date de la génération (AAAA-MM-JJ)
 *
 * - Bordeaux Métropole : formules explicites du texte (« Abonnés seulement »…), et le type de tarif
 *   « réservé aux abonnés » quand aucun prix n'est publié (sinon c'est contradictoire : à vérifier).
 * - OSM : access=customers seulement sur un parking connu d'OSM seul (posé à tort sur des parkings publics
 *   de Bordeaux Métropole) ; access=permit et horaires « closed » seuls : à vérifier ; access:conditional
 *   « no @ (dates) » : fermé jusqu'à la date de fin.
 * - Réservé aux autocars : toutes les places (« 9 emplacements réservés aux autocars » sur 9), ou une
 *   formule explicite (« réservé aux autocars ») ; l'emporte sur tout, fermé compris.
 * - Fermé l'emporte sur le reste ; une date de fin dépassée de plus de DELAI_REOUVERTURE_MOIS, ou une
 *   réouverture confirmée par OSM (horaires d'ouverture saisis après la date), ne donne plus rien.
 */
export function deciderAcces(bm: SignauxBordeaux | null, osm: SignauxOSM[], aujourdhui: string): DecisionAcces {
  const doutes: string[] = [];
  const notes: string[] = [];
  let accesAVerifier: string | null = null;
  const douter = (raison: string, exclure = true) => {
    doutes.push(raison);
    if (exclure) accesAVerifier ??= raison;
  };
  const candidates: Restriction[] = [];

  if (bm) {
    for (const l of lireTexteAcces(bm.texte)) {
      if ('doute' in l) douter(`${l.doute} : « ${l.extrait} »`);
      else if ('autocars' in l) {
        // Toutes les places réservées aux autocars : un parking d'autocars. Une partie : rien (places de bus
        // d'un parking ordinaire). Capacité inconnue : à vérifier.
        if (bm.capacite == null) douter(`peut-être un parking d’autocars seulement : « ${l.extrait} » (capacité inconnue)`);
        else if (l.autocars >= bm.capacite) candidates.push({ type: 'autocars', source: 'bordeaux-metropole', texte: l.extrait });
      } else {
        const { extrait, ...r } = l;
        candidates.push({ ...r, source: 'bordeaux-metropole', texte: extrait });
      }
    }
    if (bm.typeTarif === TYPE_ABONNES) {
      const parTexte = candidates.some((c) => c.type === 'abonnes' || c.type === 'residents');
      if (bm.tarifHoraire) douter('type de tarif « réservé aux abonnés », mais des prix à l’heure sont publiés');
      else if (!parTexte) {
        candidates.push({ type: 'abonnes', source: 'bordeaux-metropole', texte: 'type de tarif « réservé aux abonnés »' });
        douter(`réservé aux abonnés d’après le seul type de tarif, sans texte qui le dise${bm.url ? ` ; la fiche renvoie vers ${bm.url}` : ''}`, false);
      }
    }
  }

  const fermeturesOSM: SignauxOSM[] = [];
  for (const o of osm) {
    if (o.access === 'customers' && !bm) candidates.push({ type: 'clientele', source: 'osm', texte: 'access=customers' });
    if (o.access === 'permit') douter(`accès sur autorisation selon OpenStreetMap (access=permit, ${o.ref})`);
    const c = lireFermetureOSM(o.conditionnel);
    if (c === 'illisible') douter(`fermeture conditionnelle illisible dans OpenStreetMap (access:conditional=${o.conditionnel}, ${o.ref})`);
    else if (c && aujourdhui >= c.debut)
      candidates.push({ type: 'ferme', source: 'osm', texte: `access:conditional=${o.conditionnel}`, jusquau: c.fin, annonce: `jusqu’au ${c.fin.split('-').reverse().join('/')}` });
    if (fermeSelonHoraires(o.horaires)) fermeturesOSM.push(o);
  }
  // Clientèle : tous les éléments OSM du parking doivent le dire
  const clientele = candidates.filter((c) => c.type === 'clientele');
  if (clientele.length && clientele.length < osm.length) {
    douter('une partie seulement des éléments OpenStreetMap du parking est réservée à la clientèle');
    for (const c of clientele) candidates.splice(candidates.indexOf(c), 1);
  }

  // Fermé : une fermeture sans date de fin l'emporte, sinon la date de fin la plus tardive
  let fermes = candidates.filter((c) => c.type === 'ferme');
  if (fermes.length) {
    const sansFin = fermes.find((f) => !f.jusquau);
    const retenue = sansFin ?? fermes.reduce((a, b) => (a.jusquau! >= b.jusquau! ? a : b));
    const confirmation = retenue.jusquau
      ? osm.find((o) => o.date && o.date.slice(0, 10) > retenue.jusquau! && o.horaires && !fermeSelonHoraires(o.horaires))
      : undefined;
    const etat = etatRestriction(retenue, aujourdhui);
    if (confirmation) {
      notes.push(`réouverture confirmée par OpenStreetMap (horaires saisis le ${confirmation.date!.slice(0, 10)}, ${confirmation.ref}) : « ${retenue.texte} » ignoré`);
      fermes = [];
    } else if (etat === 'passee') {
      notes.push(`date de fin dépassée depuis plus de ${DELAI_REOUVERTURE_MOIS} mois : « ${retenue.texte} » ignoré`);
      fermes = [];
    } else {
      if (etat === 'a-verifier') douter(`${retenue.ouverture ? 'ouverture' : 'réouverture'} annoncée ${retenue.annonce}, sans confirmation : « ${retenue.texte} »`, false);
      fermes = [retenue];
    }
  }
  if (fermeturesOSM.length && !fermes.length)
    douter(`fermé selon les horaires d’OpenStreetMap seulement (opening_hours=${fermeturesOSM[0].horaires}, ${fermeturesOSM[0].ref})`);

  // Réservé aux autocars l'emporte sur tout, fermé compris : une voiture n'y a jamais droit
  const autocars = candidates.find((c) => c.type === 'autocars');
  if (autocars && fermes.length) notes.push(`réservé aux autocars : « ${fermes[0].texte} » non affiché`);
  const autres = candidates.filter((c) => c.type !== 'ferme' && c.type !== 'autocars');
  const restriction = autocars ?? fermes[0] ?? autres[0] ?? null;
  const differentes = new Set(autres.map((c) => c.type));
  if (!autocars && !fermes.length && differentes.size > 1) douter(`restrictions différentes selon les sources : ${[...differentes].map((t) => ETIQUETTES[t]).join(', ')}`, false);
  return { restriction, accesAVerifier: restriction ? null : accesAVerifier, doutes, notes };
}
