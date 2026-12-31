// Règles du partage d'une hauteur sur OpenStreetMap, sans réseau ni interface (testées dans
// tests/osm-partage.test.ts) :
// - une seule étiquette ajoutée, `maxheight`, et jamais si l'objet a déjà une hauteur ;
// - parking avec des entrées : sur l'entrée choisie (jamais une sortie, jamais le parking lui-même) ;
//   sans entrée : sur l'objet parking ; aucun objet n'est jamais créé ;
// - les autres hauteurs du même parking sont montrées, avec un avertissement si elles diffèrent ;
// - « pas de limite » n'est jamais partagée : seule une hauteur en chiffres peut l'être.
import type { Parking, SourceId } from '../model.ts';
import { formatHauteur, hauteurReference } from '../hauteur.ts';
import { lireNombre } from '../vehicule.ts';
import type { ObjetOsm } from './api.ts';

/** Hauteurs qu'un panneau de parking peut raisonnablement indiquer (cm) */
export const SAISIE_MIN_CM = 120;
export const SAISIE_MAX_CM = 600;
/** Longueur maximale d'une valeur d'étiquette OSM */
export const LONGUEUR_MAX_ETIQUETTE = 255;

/** Étiquettes de hauteur d'un objet : `maxheight` et toutes ses variantes (`maxheight:physical`…) */
export const etiquettesHauteur = (tags: Record<string, string>): [string, string][] =>
  Object.entries(tags).filter(([k]) => k === 'maxheight' || k.startsWith('maxheight:'));

/** L'objet a déjà une hauteur dans OSM, quelle qu'en soit la valeur (« default », « none » compris) */
export const aUneHauteur = (tags: Record<string, string>) => etiquettesHauteur(tags).length > 0;

/** Objet OSM sur lequel la hauteur peut aller */
export interface Cible {
  ref: string;
  genre: 'entree' | 'parking';
  /** « Entrée rue Judaïque », « Entrée 2 », « Parking » */
  libelle: string;
  lat: number;
  lon: number;
  /** Entrée dont le sens est douteux (peut-être une sortie) */
  aVerifier?: boolean;
}

/**
 * Objets possibles pour un parking (données ouvertes, sans les corrections) : ses entrées s'il en a, sinon ses
 * objets parking d'OSM. Liste vide : le parking n'est pas dans OSM (connu de Bordeaux Métropole seul).
 */
export function ciblesPartage(p: Parking): Cible[] {
  if (p.entrees.length) {
    return p.entrees.map((e, i) => ({
      ref: e.ref,
      genre: 'entree',
      libelle: e.nom ? `Entrée « ${e.nom} »` : p.entrees.length > 1 ? `Entrée ${i + 1}` : 'Entrée',
      lat: e.lat,
      lon: e.lon,
      ...(e.aVerifier ? { aVerifier: true } : {}),
    }));
  }
  return p.sources
    .filter((s) => s.id === 'osm' && /^(node|way|relation)\/\d+$/.test(s.ref))
    .map((s) => ({ ref: s.ref, genre: 'parking', libelle: 'Parking', lat: p.lat, lon: p.lon }));
}

export interface AutreHauteur {
  libelle: string;
  /** Mètres */
  hauteur: number;
  source: SourceId;
}

/**
 * Hauteurs déjà connues ailleurs sur le même parking (données ouvertes, jamais les corrections de
 * l'utilisateur) : le parking, ses autres entrées, ses sorties.
 */
export function autresHauteurs(p: Parking, cible: Cible): AutreHauteur[] {
  const liste: AutreHauteur[] = [];
  const h = hauteurReference(p.hauteur);
  if (p.hauteur && h != null && p.hauteur.source !== 'utilisateur') liste.push({ libelle: 'Parking', hauteur: h, source: p.hauteur.source });
  p.entrees.forEach((e, i) => {
    if (e.ref === cible.ref || e.hauteur == null) return;
    const libelle = e.nom ? `Entrée « ${e.nom} »` : p.entrees.length > 1 ? `Entrée ${i + 1}` : 'Entrée';
    liste.push({ libelle, hauteur: e.hauteur, source: 'osm' });
  });
  (p.sorties ?? []).forEach((s, i, tout) => {
    if (s.hauteur == null) return;
    const libelle = s.nom ? `Sortie « ${s.nom} »` : tout.length > 1 ? `Sortie ${i + 1}` : 'Sortie';
    liste.push({ libelle, hauteur: s.hauteur, source: 'osm' });
  });
  return liste;
}

/** Une hauteur connue diffère de celle saisie (au centimètre) */
export const differe = (hauteurM: number, saisieCm: number) => Math.abs(hauteurM * 100 - saisieCm) >= 0.5;

/** Hauteur saisie en cm (« 190 », « 190,5 ») ; « 1,90 » (moins de 10) est compris comme des mètres */
export function lireSaisie(texte: string): number | null {
  const n = lireNombre(texte);
  if (n == null || n <= 0) return null;
  return n < 10 ? Math.round(n * 1000) / 10 : n;
}

export function erreurSaisie(cm: number | null): string | null {
  if (cm == null) return 'Indique la hauteur lue sur le panneau.';
  if (cm < SAISIE_MIN_CM || cm > SAISIE_MAX_CM) return `La hauteur doit être comprise entre ${SAISIE_MIN_CM} et ${SAISIE_MAX_CM} cm.`;
  return null;
}

/** Valeur de l'étiquette : mètres au centimètre près, avec un point (« 1.9 », « 2.05 », « 2 ») */
export function valeurMaxheight(cm: number): string {
  if (erreurSaisie(cm)) throw new Error(`Hauteur hors limites : ${cm} cm`);
  return String(Math.round(cm) / 100);
}

export function erreurCommentaire(commentaire: string): string | null {
  const c = commentaire.trim();
  if (!c) return 'Écris un commentaire : il sera public sur OpenStreetMap.';
  if (c.length > LONGUEUR_MAX_ETIQUETTE) return `Le commentaire dépasse ${LONGUEUR_MAX_ETIQUETTE} caractères.`;
  return null;
}

/** Phrase proposée sous le champ du commentaire (jamais remplie d'office) */
export function phraseProposee(cible: Cible, nomParking: string, cm: number): string {
  const ou = cible.genre === 'entree' ? 'à l’entrée du parking' : 'au parking';
  const nom = nomParking.trim() && !/^parking$/i.test(nomParking.trim()) ? ` ${nomParking.trim()}` : '';
  const phrase = `Ajout de la hauteur maximale (${formatHauteur(Math.round(cm) / 100)}) lue sur place, sur le panneau ${ou}${nom}`;
  return phrase.length > LONGUEUR_MAX_ETIQUETTE ? phrase.slice(0, LONGUEUR_MAX_ETIQUETTE - 1) + '…' : phrase;
}

/** Étiquettes du groupe de modifications : commentaire de l'utilisateur, relevé sur place, nom de l'appli */
export function etiquettesGroupe(commentaire: string, versionAppli: string): Record<string, string> {
  const erreur = erreurCommentaire(commentaire);
  if (erreur) throw new Error(erreur);
  return { comment: commentaire.trim(), created_by: `Portik ${versionAppli}`, source: 'survey' };
}

/** Pourquoi l'envoi s'arrête à la relecture, sans rien envoyer */
export type Arret =
  | { raison: 'supprime' }
  /** Une hauteur est apparue entre-temps : on n'écrase rien */
  | { raison: 'deja'; valeurs: [string, string][] }
  /** L'objet n'est plus une entrée de parking ou un parking */
  | { raison: 'type' }
  /** Modifié par quelqu'un depuis l'affichage : à relire avant de confirmer à nouveau */
  | { raison: 'modifie' };

/** Contrôle de la relecture faite juste avant l'envoi */
export function verifierRelecture(affiche: ObjetOsm, relu: ObjetOsm, genre: Cible['genre']): Arret | null {
  const valeurs = etiquettesHauteur(relu.tags);
  if (valeurs.length) return { raison: 'deja', valeurs };
  const attendu = genre === 'entree' ? 'parking_entrance' : 'parking';
  if (relu.tags.amenity !== attendu) return { raison: 'type' };
  if (relu.version !== affiche.version) return { raison: 'modifie' };
  return null;
}

/** L'objet relu, avec `maxheight` en plus : rien d'autre ne change */
export function objetAvecHauteur(relu: ObjetOsm, valeur: string): ObjetOsm {
  if (aUneHauteur(relu.tags)) throw new Error('L’objet a déjà une hauteur : rien n’est écrasé.');
  return { ...relu, tags: { ...relu.tags, maxheight: valeur } };
}
