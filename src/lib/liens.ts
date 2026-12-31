// Lien vers le site d'un parking (« Voir les tarifs », « Site du parking ») ou, sans prix ni lien, recherche web des
// tarifs. Fonctions pures. Les liens sont vérifiés chaque lundi à la génération des données (scripts/liens/).
import type { Parking } from './model.ts';
import { resumeTarif } from './tarif.ts';

/** Adresse utilisable dans un lien : http ou https seulement (la valeur vient d'une source ouverte à tous), sinon null */
export function urlSure(url: string | null | undefined): string | null {
  const brute = url?.trim();
  if (!brute) return null;
  try {
    const u = new URL(/^www\./i.test(brute) ? `https://${brute}` : brute);
    return u.protocol === 'https:' || u.protocol === 'http:' ? u.href : null;
  } catch {
    return null;
  }
}

const mots = (s: string) =>
  s
    .toLowerCase()
    .replace(/œ/g, 'oe')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .split(/[^a-z0-9]+/)
    .filter(Boolean);

/** Mots qui ne désignent pas un parking précis : genre, usage, position, liaison, et les exploitants de parkings */
const SANS_NOM = new Set(
  mots(`parking parkings parc parcs relais park pr stationnement garage silo ouvrage public publics publique prive privee municipal
    souterrain souterraine couvert aerien exterieur interieur surface toit etage niveau sous sol gratuit payant voiture voitures auto
    vehicule vehicules moto motos velo velos visiteur visiteurs client clients clientele personnel resident residents abonne
    abonnes reserve pmr minute arret depose courte longue duree zone entree sortie nord sud est ouest haut bas
    de du des la le les l d et a au aux en pour the
    indigo effia q qpark interparking saemes urbis zenpark yespark onepark vinci efficient`),
);

/**
 * Le nom désigne-t-il ce parking ? Pas « Parking », « P2 », « Parking public », ni le nom d'un exploitant (« Parking
 * Indigo », ou le nom que Portik compose quand OSM ne donne que l'exploitant).
 */
export function aUnVraiNom(p: Pick<Parking, 'nom' | 'exploitant'>): boolean {
  if (p.exploitant && p.nom === `Parking ${p.exploitant}`) return false;
  // « P2 », « 3 », « C4 », « P4b » : un numéro ne se cherche pas
  return mots(p.nom).some((m) => m.length > 1 && !SANS_NOM.has(m) && !/^[a-z]{0,2}\d+[a-z]?$/.test(m));
}

/** Moteur de recherche ouvert par « Chercher les tarifs » (nommé dans « À propos ») ; kl : région France, résultats en français */
export const MOTEUR = { nom: 'DuckDuckGo', recherche: (texte: string) => `https://duckduckgo.com/?q=${encodeURIComponent(texte)}&kl=fr-fr` };

/** « tarif parking Hôtel de Ville Poitiers » : le nom et la ville seulement ; null sans vrai nom ou sans ville connue */
export function texteRecherche(p: Pick<Parking, 'nom' | 'exploitant' | 'ville'>): string | null {
  if (!p.ville || !aUnVraiNom(p)) return null;
  // Un tiret ou des guillemets seraient compris comme des consignes (« Niveau -2 » : sans le mot « 2 »)
  const nom = p.nom.trim().replace(/["«»“”]/g, ' ').replace(/(^|\s)[-–—]+/g, ' ').replace(/\s+/g, ' ').trim().replace(/^parking\b/i, 'parking');
  const duNom = mots(nom);
  const avecVille = mots(p.ville).every((m) => duNom.includes(m));
  return ['tarif', ...(/\bparkings?\b|parc[- ]relais|\bp\+r\b/i.test(nom) ? [] : ['parking']), nom, ...(avecVille ? [] : [p.ville])].join(' ');
}

export interface ActionTarifs {
  type: 'tarifs' | 'site' | 'recherche';
  libelle: string;
  url: string;
}

/**
 * Bouton de la fiche, sous les tarifs : le lien du parking s'il n'est pas mort ; sinon, sans prix sûr et si le
 * parking n'est pas gratuit, une recherche web. Un prix noté par l'utilisateur ne change rien : il peut vouloir revoir le
 * prix de 2 h, ou vérifier s'il a changé. Null : pas de bouton.
 */
export function actionTarifs(p: Parking): ActionTarifs | null {
  const url = p.lien === 'mort' ? null : urlSure(p.url);
  if (url) return p.lien === 'tarifs' && p.gratuit !== true ? { type: 'tarifs', libelle: 'Voir les tarifs', url } : { type: 'site', libelle: 'Site du parking', url };
  const sansPrix = !p.tarifs?.length || !!p.tarifsAVerifier?.heure;
  if (!sansPrix || p.gratuit === true || resumeTarif({ ...p, prixNote: undefined })) return null;
  const texte = texteRecherche(p);
  return texte ? { type: 'recherche', libelle: 'Chercher les tarifs', url: MOTEUR.recherche(texte) } : null;
}
