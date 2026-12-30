// Qui peut entrer dans chaque parking : règles de src/lib/restriction.ts appliquées à la génération,
// de la même façon pour Bordeaux et pour la France.
import type { Parking } from '../../src/lib/model.ts';
import { accesNonPrecise, deciderAcces, raisonNonPrecise, type SignauxBordeaux, type SignauxOSM } from '../../src/lib/restriction.ts';
import type { DouteAcces } from './a-verifier.ts';

/** Pose restriction, accès à vérifier et accès non précisé sur chaque parking ; rend les doutes et les notes du journal */
export function poserAcces(
  parkings: Parking[],
  signauxBM: Map<string, SignauxBordeaux>,
  signauxAcces: Map<string, SignauxOSM> | undefined,
  aujourdhui: string,
): { doutes: DouteAcces[]; notes: string[] } {
  const doutes: DouteAcces[] = [];
  const notes: string[] = [];
  for (const p of parkings) {
    const signauxOSM = p.sources
      .filter((s) => s.id === 'osm')
      .map((s) => signauxAcces?.get(s.ref))
      .filter((s): s is SignauxOSM => !!s);
    const bm = signauxBM.get(p.id) ?? null;
    const d = deciderAcces(bm, signauxOSM, aujourdhui);
    if (d.restriction) p.restriction = d.restriction;
    if (d.accesAVerifier) p.accesAVerifier = d.accesAVerifier;
    for (const raison of d.doutes) doutes.push({ nom: p.nom, id: p.id, raison });
    // Rien ne dit qu'il est public : étiquette « accès non précisé », jamais le moins cher, à vérifier
    const entreeAvecHauteur = [...p.entrees, ...(p.sorties ?? [])].some((e) => e.hauteur != null);
    if (!d.restriction && !d.accesAVerifier && accesNonPrecise(bm, signauxOSM, entreeAvecHauteur)) {
      p.accesNonPrecise = true;
      doutes.push({ nom: p.nom, id: p.id, raison: raisonNonPrecise(signauxOSM) });
    }
    for (const note of d.notes) notes.push(`« ${p.nom} » (${p.id}) : ${note}`);
  }
  return { doutes, notes };
}
