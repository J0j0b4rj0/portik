// Règles de la vérification des liens vers les sites des parkings, sans réseau (tests/liens-verification.test.ts).
// Page introuvable ou site disparu : plus de bouton dès la première visite, mais le lien reste dans les données, et le
// bouton revient si le site répond. Mort deux semaines de suite, le lien est retiré des données. Un site qui bloque
// les robots ou répond mal garde son bouton.
import type { GenreLien } from '../../src/lib/model.ts';

/** Ce qu'une visite apprend d'un lien */
export type Observation = { detail?: string } & (
  | { etat: 'vivant'; genre: 'tarifs' | 'site' }
  /** Le site refuse les robots : il existe */
  | { etat: 'bloque' }
  /** Page introuvable (404, 410) ou nom de site qui n'existe plus */
  | { etat: 'mort' }
  /** Délai dépassé, panne, certificat refusé : on ne sait pas */
  | { etat: 'indecis' }
);

/** Ce qu'on retient d'un lien d'une semaine à l'autre */
export interface SuiviLien {
  etat: Observation['etat'];
  /** Date de la dernière visite (AAAA-MM-JJ) */
  vu: string;
  /** Raison, pour le rapport (« HTTP 404 », « ETIMEDOUT ») */
  detail?: string;
  /** Dernier contenu connu : des tarifs, ou seulement le site */
  genre?: 'tarifs' | 'site';
  /** Première visite où il était mort, sans autre réponse depuis */
  mortDepuis?: string;
  /** Mort deux semaines de suite : retiré des données, jusqu'à ce que le site réponde de nouveau */
  confirme?: true;
  /** Sans réponse claire cette fois, mais mort avant : une panne ne ramène pas le bouton */
  introuvable?: true;
}

/** Écart minimal (jours) entre deux visites pour compter deux semaines : GitHub ne lance pas toujours à l'heure */
const ECART_SEMAINE = 6;
const jours = (de: string, a: string) => Math.round((Date.parse(a) - Date.parse(de)) / 86_400_000);

/** Statuts HTTP d'une page qui n'existe plus ; 401, 403, 429… : le site est là, il refuse les robots */
export function observerStatut(statut: number): 'vivant' | 'bloque' | 'mort' | 'indecis' {
  if (statut >= 200 && statut < 300) return 'vivant';
  if (statut === 404 || statut === 410) return 'mort';
  if (statut >= 400 && statut < 500) return 'bloque';
  return 'indecis';
}

/** Erreur réseau : seul un nom de site qui n'existe pas est une mort ; EAI_AGAIN est une panne passagère */
export const observerErreur = (code: string | undefined): 'mort' | 'indecis' => (code === 'ENOTFOUND' ? 'mort' : 'indecis');

/** Page d'accueil : aucun chemin, ou seulement une langue (« /fr/ ») ou « index » */
export function estAccueil(url: string): boolean {
  const { pathname, search } = new URL(url);
  return !search && /^\/?([a-z]{2}([-_][a-z]{2})?\/?)?((index|accueil|home)(\.\w+)?\/?)?$/i.test(pathname);
}

/** Texte lisible d'une page, sans son code */
export const texteDePage = (html: string) =>
  html
    .replace(/<(script|style|noscript|svg)\b[\s\S]*?<\/\1\s*>/gi, ' ')
    .replace(/<!--[\s\S]*?-->/g, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&euro;|&#8364;|&#x20ac;/gi, '€')
    .replace(/&nbsp;|&#160;|&#xa0;/gi, ' ')
    .replace(/\s+/g, ' ');

const MONTANT = /\d\s*(€|euros?\b)|€\s*\d/i;

/**
 * La page montre des tarifs de stationnement : des montants, et les mots qui vont avec. Jamais une page d'accueil
 * (un montant y est souvent une promotion), même quand une page de parking y renvoie.
 */
export function genreDePage(urlFinale: string, html: string): 'tarifs' | 'site' {
  if (estAccueil(urlFinale)) return 'site';
  const t = texteDePage(html);
  return MONTANT.test(t) && /\b(tarif|prix)/i.test(t) && /parking|stationnement|parc[- ]relais/i.test(t) ? 'tarifs' : 'site';
}

export function suivre(avant: SuiviLien | undefined, o: Observation, jour: string): SuiviLien {
  const suite = suiteDe(avant, o, jour);
  const { detail: _, ...reste } = suite;
  return o.detail ? { ...reste, detail: o.detail } : reste;
}

function suiteDe(avant: SuiviLien | undefined, o: Observation, jour: string): SuiviLien {
  if (o.etat === 'vivant') return { etat: 'vivant', vu: jour, genre: o.genre };
  const genre = avant?.genre ? { genre: avant.genre } : {};
  if (o.etat === 'bloque') return { etat: 'bloque', vu: jour, ...genre };
  if (o.etat === 'indecis') {
    if (!avant || !plusMontre(avant)) return { etat: 'indecis', vu: jour, ...genre };
    // Retiré : il le reste. Mort une seule fois : la série de deux semaines est rompue, mais le bouton ne revient pas
    return avant.confirme ? { ...avant, etat: 'indecis', vu: jour, introuvable: true } : { etat: 'indecis', vu: jour, ...genre, introuvable: true };
  }
  const mortDepuis = avant?.mortDepuis ?? jour;
  const confirme = avant?.confirme || jours(mortDepuis, jour) >= ECART_SEMAINE;
  return { etat: 'mort', vu: jour, ...genre, mortDepuis, ...(confirme ? { confirme: true as const } : {}) };
}

/** Déjà visité ces derniers jours : inutile de redemander (génération lancée à la main plusieurs fois) */
export const recent = (s: SuiviLien | undefined, jour: string) => !!s && jours(s.vu, jour) < ECART_SEMAINE;

/** Mort à la dernière réponse claire : pas de bouton vers ce lien */
export const plusMontre = (s: SuiviLien) => s.etat === 'mort' || !!s.introuvable;

/** Ce qui est publié avec le parking ; contenu inconnu (robots refusés, site muet) : « site », on ne promet pas de tarifs */
export const genrePublie = (s: SuiviLien): GenreLien => (plusMontre(s) ? 'mort' : (s.genre ?? 'site'));

/**
 * Trop de liens morts ou sans réponse d'un coup (un sur cinq est mort d'habitude) : c'est notre réseau qui est en
 * panne, la visite entière est ignorée
 */
export function visiteAnormale(observations: Observation[]): boolean {
  const sansReponse = observations.filter((o) => o.etat === 'mort' || o.etat === 'indecis').length;
  return observations.length >= 10 && sansReponse > observations.length / 2;
}
