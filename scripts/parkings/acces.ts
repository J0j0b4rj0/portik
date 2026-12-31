// Qui peut entrer dans chaque parking : règles de src/lib/restriction.ts appliquées à la génération,
// de la même façon pour Bordeaux et pour la France.
import type { Parking, Restriction } from '../../src/lib/model.ts';
import { accesNonPrecise, deciderAcces, raisonNonPrecise, type SignauxBordeaux, type SignauxOSM } from '../../src/lib/restriction.ts';
import type { DouteAcces } from './a-verifier.ts';

/**
 * Pose restriction, accès à vérifier et accès non précisé sur chaque parking ; rend les doutes et les notes du journal
 * @param parVille restriction dite par une ville, par identifiant de parking (rapprocher.ts) ; fermé et autocars l'emportent
 */
export function poserAcces(
  parkings: Parking[],
  signauxBM: Map<string, SignauxBordeaux>,
  signauxAcces: Map<string, SignauxOSM> | undefined,
  aujourdhui: string,
  parVille?: Map<string, Restriction>,
): { doutes: DouteAcces[]; notes: string[] } {
  const doutes: DouteAcces[] = [];
  const notes: string[] = [];
  for (const p of parkings) {
    // Publié par une ville ou un gérant comme ouvert à tous : « access=customers » y est posé à tort, comme à Bordeaux
    const parUneVille = p.sources.some((s) => s.id === 'paris' || s.id === 'saemes');
    const signauxOSM = p.sources
      .filter((s) => s.id === 'osm')
      .map((s) => signauxAcces?.get(s.ref))
      .filter((s): s is SignauxOSM => !!s)
      .map((s) => (parUneVille && s.access === 'customers' ? { ...s, access: undefined } : s));
    const bm = signauxBM.get(p.id) ?? null;
    const d = deciderAcces(bm, signauxOSM, aujourdhui);
    const ville = parVille?.get(p.id);
    if (ville && d.restriction?.type !== 'ferme' && d.restriction?.type !== 'autocars') Object.assign(d, { restriction: ville, accesAVerifier: null });
    if (d.restriction) p.restriction = d.restriction;
    if (d.accesAVerifier) p.accesAVerifier = d.accesAVerifier;
    for (const raison of d.doutes) doutes.push({ nom: p.nom, id: p.id, raison });
    // Rien ne dit qu'il est public : étiquette « accès non précisé », jamais le moins cher, à vérifier
    const entreeAvecHauteur = [...p.entrees, ...(p.sorties ?? [])].some((e) => e.hauteur != null);
    if (!parUneVille && !d.restriction && !d.accesAVerifier && accesNonPrecise(bm, signauxOSM, entreeAvecHauteur)) {
      p.accesNonPrecise = true;
      doutes.push({ nom: p.nom, id: p.id, raison: raisonNonPrecise(signauxOSM) });
    }
    for (const note of d.notes) notes.push(`« ${p.nom} » (${p.id}) : ${note}`);
  }
  return { doutes, notes };
}
