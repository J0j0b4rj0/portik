// Parkings superposés : plusieurs fiches au même endroit (P3 Belcier, P3 Belcier Arrêt Minute et
// P4 Belcier partagent l'entrée du Pont du Guit), réunies sur la carte en un seul marqueur qui ouvre
// un choix. Règle générale, calculée sur les données : jamais d'exception en dur.
import { distance } from './geo.ts';
import { formatHauteur } from './hauteur.ts';

/** Distance max (m) entre deux parkings superposés, de proche en proche */
export const RAYON_SUPERPOSES = 10;

interface Situe {
  id: string;
  lat: number;
  lon: number;
}

/**
 * Groupes de parkings à moins de `rayon` l'un de l'autre, de proche en proche (A près de B, B près de
 * C : un seul groupe). Seuls les groupes d'au moins deux parkings, chacun trié par identifiant.
 */
export function grouperSuperposes<T extends Situe>(parkings: T[], rayon = RAYON_SUPERPOSES): T[][] {
  // Grille d'environ 2 rayons de côté : seuls les voisins de case sont comparés (toute la France)
  const pas = (rayon * 2) / 111_000;
  const cle = (i: number, j: number) => `${i}:${j}`;
  const cases = new Map<string, number[]>();
  parkings.forEach((p, k) => {
    const c = cle(Math.floor(p.lat / pas), Math.floor(p.lon / pas));
    (cases.get(c) ?? cases.set(c, []).get(c)!).push(k);
  });
  const parent = parkings.map((_, k) => k);
  const racine = (k: number): number => (parent[k] === k ? k : (parent[k] = racine(parent[k])));
  parkings.forEach((p, k) => {
    const i = Math.floor(p.lat / pas), j = Math.floor(p.lon / pas);
    for (let di = -1; di <= 1; di++)
      for (let dj = -1; dj <= 1; dj++)
        for (const l of cases.get(cle(i + di, j + dj)) ?? []) {
          if (l <= k) continue;
          const q = parkings[l];
          if (distance(p.lat, p.lon, q.lat, q.lon) < rayon) parent[racine(l)] = racine(k);
        }
  });
  const groupes = new Map<number, T[]>();
  parkings.forEach((p, k) => (groupes.get(racine(k)) ?? groupes.set(racine(k), []).get(racine(k))!).push(p));
  return [...groupes.values()].filter((g) => g.length > 1).map((g) => g.sort((a, b) => a.id.localeCompare(b.id)));
}

/**
 * Hauteur affichée sous le marqueur d'un groupe : « 1,88 m » si toutes les hauteurs connues sont
 * égales, « 1,85 à 1,88 m » sinon (après une correction, par exemple). Vide si aucune n'est connue.
 */
export function hauteurGroupe(limitesMm: (number | null)[]): string {
  const connues = limitesMm.filter((h): h is number => h != null);
  if (!connues.length) return '';
  const min = Math.min(...connues), max = Math.max(...connues);
  if (min === max) return formatHauteur(min / 1000);
  return `${formatHauteur(min / 1000).replace(/\s*m$/, '')} à ${formatHauteur(max / 1000)}`;
}

/** Identifiants des membres d'un groupe, dans la propriété « membres » de la carte : « |a|b|c| » */
export const membresTexte = (ids: string[]) => `|${ids.join('|')}|`;
export const lireMembres = (texte: string) => texte.split('|').filter(Boolean);
