// Touche Entrée (loupe du clavier) dans la recherche : ce qu'elle choisit, ou ce qu'elle lance. Fonction pure.
import { texteCherchable } from './adresses.ts';
import { communesExactes, MIN_LETTRES, normaliserVille, type Commune, type CommuneCherchable } from './communes.ts';

export type ActionEntree =
  | { type: 'parking'; id: string }
  | { type: 'ville'; commune: Commune }
  /** Plusieurs villes ou parkings de ce nom : ils sont proposés, à l'utilisateur de choisir */
  | { type: 'a-choisir' }
  /** C'est peut-être une ville, mais la liste des communes n'est pas encore là : ne rien envoyer sans savoir */
  | { type: 'communes-inconnues' }
  | { type: 'adresse' }
  | { type: 'rien' };

/**
 * @param parkings ceux affichés sous la recherche
 * @param communes null : liste pas encore téléchargée
 */
export function actionEntree(texte: string, parkings: { id: string; nom: string }[], communes: CommuneCherchable[] | null): ActionEntree {
  const q = normaliserVille(texte);
  if (q.length < MIN_LETTRES) return { type: 'rien' };
  const exacts = parkings.filter((p) => normaliserVille(p.nom) === q);
  // Aucune commune n'a de chiffre dans son nom, mais « saint denis 93 » en désigne une
  const villes = communes ? communesExactes(communes, texte) : [];
  if (exacts.length + villes.length > 1) return { type: 'a-choisir' };
  if (exacts.length) return { type: 'parking', id: exacts[0].id };
  if (villes.length) return { type: 'ville', commune: villes[0] };
  // « 10 rue Carnot » commence par un numéro : ce n'est pas une ville, inutile d'attendre la liste
  if (!communes && !/^\s*\d/.test(texte)) return { type: 'communes-inconnues' };
  return texteCherchable(texte) ? { type: 'adresse' } : { type: 'rien' };
}
