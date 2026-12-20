// Catalogue des modèles de voitures (Wikidata, CC0), chargé à la demande
// depuis public/data/voitures.json, et recherche tolérante.
import type { VoituresCompact } from '../../scripts/voitures/traitement.ts';

export interface ModeleCatalogue {
  /** Qid Wikidata, éventuellement suivi de « :version » (compléments) */
  id: string;
  nom: string;
  marque: string | null;
  hauteurMm: number | null;
  /** Hauteur issue d'une fiche constructeur (fichier de compléments) plutôt que de Wikidata */
  complement: boolean;
  /** Texte normalisé pour la recherche */
  cle: string;
}

export const normaliser = (s: string) =>
  s
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();

/** Le nom contient en général déjà la marque (« Renault Clio IV ») : on ne la répète pas */
function cleRecherche(marque: string | null, nom: string): string {
  const n = normaliser(nom);
  const m = marque ? normaliser(marque) : '';
  return m && !n.startsWith(m) ? `${m} ${n}` : n;
}

export function decompacter(c: VoituresCompact): ModeleCatalogue[] {
  return c.modeles.map(([i, nom, h, id, complement]) => {
    const marque = i >= 0 ? c.marques[i] : null;
    return { id, nom, marque, hauteurMm: h, complement: complement === 1, cle: cleRecherche(marque, nom) };
  });
}

/** Élément Wikidata d'une entrée du catalogue (sans le suffixe de version) */
export const qidWikidata = (id: string) => (/^Q\d+/.exec(id)?.[0] ?? null);

let promesse: Promise<ModeleCatalogue[]> | null = null;

export function chargerCatalogue(): Promise<ModeleCatalogue[]> {
  promesse ??= fetch('./data/voitures.json')
    .then((r) => {
      if (!r.ok) throw new Error(`Liste des voitures indisponible (HTTP ${r.status})`);
      return r.json() as Promise<VoituresCompact>;
    })
    .then(decompacter)
    .catch((e) => {
      promesse = null; // pour pouvoir réessayer
      throw e;
    });
  return promesse;
}

// « kangoo 2 » doit trouver « Kangoo II » (générations en chiffres romains)
const ROMAINS: Record<string, string> = {
  '1': 'i', '2': 'ii', '3': 'iii', '4': 'iv', '5': 'v', '6': 'vi', '7': 'vii', '8': 'viii', '9': 'ix', '10': 'x',
};

/**
 * Formes acceptées pour un mot saisi : le mot lui-même (début de mot accepté,
 * « 20 » trouve « 208 ») et son équivalent chiffre ↔ romain (mot entier seulement,
 * sinon « 2 » → « ii » trouverait aussi « iii »).
 */
function variantes(mot: string): { debut: string; entiers: string[] } {
  const entiers = [mot];
  if (ROMAINS[mot]) entiers.push(ROMAINS[mot]);
  const arabe = Object.entries(ROMAINS).find(([, r]) => r === mot)?.[0];
  if (arabe) entiers.push(arabe);
  return { debut: mot, entiers };
}

/**
 * Recherche : chaque mot saisi doit commencer un mot du modèle (ou de sa marque).
 * Les chiffres et les nombres romains sont équivalents. Les résultats où la saisie
 * correspond au début du nom passent en premier.
 */
export function rechercher(catalogue: ModeleCatalogue[], saisie: string, limite = 40): ModeleCatalogue[] {
  const mots = normaliser(saisie).split(' ').filter(Boolean);
  if (!mots.length) return [];
  const options = mots.map(variantes);
  const resultats: { m: ModeleCatalogue; score: number }[] = [];
  for (const m of catalogue) {
    const motsModele = m.cle.split(' ');
    let score = 0;
    let ok = true;
    for (const opts of options) {
      // Mot entier (« ii ») préféré à un début de mot (« iii » commence par « ii »)
      const exact = motsModele.findIndex((w) => opts.entiers.includes(w));
      const debut = exact >= 0 ? exact : motsModele.findIndex((w) => w.startsWith(opts.debut));
      if (debut < 0) {
        ok = false;
        break;
      }
      score += (exact >= 0 ? 0 : 1) + debut * 0.1;
    }
    if (ok) resultats.push({ m, score: score + motsModele.length * 0.01 });
  }
  return resultats
    .sort((a, b) => a.score - b.score || a.m.nom.localeCompare(b.m.nom, 'fr'))
    .slice(0, limite)
    .map((r) => r.m);
}
