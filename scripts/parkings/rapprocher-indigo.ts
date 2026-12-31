// Hauteurs d'Indigo (sources/indigo.ts) données aux parkings de Portik. Elles ne sont pas datées : 2 m ou moins
// seulement, sur un parking qui est sûrement le même, et jamais si un autre exploitant y est connu.
// Une hauteur d'Indigo n'est prise que si elle manque chez nous (hors de Bordeaux) ou si elle est plus basse.
import { aBordeaux } from '../../src/lib/carreaux.ts';
import { distance, type Point } from '../../src/lib/geo.ts';
import type { Hauteur, Parking } from '../../src/lib/model.ts';
import { hauteurConnue, nomsCompatibles } from './france.ts';
import { apparier, completer, memeNomVille, plusBasse, RAYON_DOUTE, RAYON_FICHES, RAYON_NOM_VILLE, valeur, type MotifRapprochement, type Paire } from './rapprocher.ts';
import type { FicheIndigo } from './sources/indigo.ts';

export interface CompletIndigo {
  fiche: FicheIndigo;
  /** Le parking avant */
  parking: Parking;
  apres: Hauteur;
  motif: MotifRapprochement;
  distanceM: number;
  /** Avant, une hauteur était connue à une entrée au moins */
  entreeConnue: boolean;
}
type Voisin = { nom: string; id: string; distanceM: number; hauteur: Hauteur | null };

export interface ResultatIndigo {
  parkings: Parking[];
  completes: CompletIndigo[];
  abaisses: CompletIndigo[];
  /** Même parking, hauteur égale ou plus haute chez Indigo : rien ne change */
  inchanges: CompletIndigo[];
  /** Même parking, sans hauteur chez nous, mais celle d'Indigo n'est pas prise */
  ecartes: { fiche: FicheIndigo; parking: Parking; raison: string }[];
  /** Peut-être un parking de Portik : ni complété, ni ajouté */
  douteux: { fiche: FicheIndigo; raison: string; voisin: Voisin }[];
  /** Aucun parking de Portik tout près : à ajouter plus tard, une fois les doublons triés (docs/etape-4d.md) */
  absents: { fiche: FicheIndigo; voisin: Voisin | null }[];
}

/** Deux fiches d'Indigo du même parking (« Paris-Lyon », deux identifiants) : une seule, avec la plus basse */
function sansDoublons(fiches: FicheIndigo[]): FicheIndigo[] {
  const gardees: FicheIndigo[] = [];
  for (const f of [...fiches].sort((a, b) => Number(!!a.ecartee) - Number(!!b.ecartee))) {
    const i = gardees.findIndex((g) => memeNomVille(f, g) && distance(f.lat, f.lon, g.lat, g.lon) <= RAYON_NOM_VILLE);
    if (i < 0) gardees.push(f);
    else if (f.hauteur && gardees[i].hauteur && valeur(f.hauteur)! < valeur(gardees[i].hauteur!)!) gardees[i] = f;
  }
  return gardees;
}

/**
 * Hors de Bordeaux : complète les parkings gris, et abaisse une hauteur plus haute
 * @param abonnes fiches réservées aux abonnés selon la Ville de Paris ou Saemes : Indigo ne le dit pas
 * @param reserves identifiants des parkings de Portik déjà reconnus comme réservés à ces abonnés
 */
export function rapprocherIndigo(parkings: Parking[], fiches: FicheIndigo[], contoursDe: (p: Parking) => Point[][], abonnes: Parking[] = [], reserves: ReadonlySet<string> = new Set()): ResultatIndigo {
  const liste = sansDoublons(fiches.filter((f) => !aBordeaux(f))).map((f) => {
    const a = abonnes.find((x) => distance(x.lat, x.lon, f.lat, f.lon) <= RAYON_FICHES && nomsCompatibles(x, f));
    return a && !f.ecartee ? { ...f, hauteur: null, ecartee: 'réservé aux abonnés selon la Ville de Paris ou Saemes' } : f;
  });
  const r: ResultatIndigo = { parkings: [], completes: [], abaisses: [], inchanges: [], ecartes: [], douteux: [], absents: [] };
  const { voisins, deF, deP } = apparier(parkings, liste, contoursDe, { apres: (f) => !!f.ecartee, strict: true });
  const remplaces = new Map<Parking, Parking>();
  for (const f of liste) {
    const x = deF.get(f);
    if (x) {
      const raison = f.ecartee ?? (reserves.has(x.p.id) ? 'réservé aux abonnés selon la Ville de Paris ou Saemes' : null);
      if (raison) {
        if (!x.p.hauteur) r.ecartes.push({ fiche: f, parking: x.p, raison });
        continue;
      }
      appliquer(r, x, remplaces);
      continue;
    }
    if (f.ecartee) continue;
    const restants = voisins.get(f)!.filter((v) => !deP.has(v.p));
    const gene = restants.find((v) => v.obstacle) ?? restants.find((v) => v.d <= RAYON_DOUTE);
    if (gene) r.douteux.push({ fiche: f, raison: gene.obstacle ?? 'un autre parking tout près, d’un autre nom', voisin: voisin(gene) });
    else r.absents.push({ fiche: f, voisin: voisins.get(f)!.length ? voisin(voisins.get(f)![0]) : null });
  }
  r.parkings = parkings.map((p) => remplaces.get(p) ?? p);
  return r;
}

const voisin = (v: Paire<FicheIndigo>): Voisin => ({ nom: v.p.nom, id: v.p.id, distanceM: Math.round(v.d), hauteur: v.p.hauteur });
const cas = (x: Paire<FicheIndigo>, apres: Hauteur): CompletIndigo => ({ fiche: x.f, parking: x.p, apres, motif: x.motif!, distanceM: Math.round(x.d), entreeConnue: !x.p.hauteur && hauteurConnue(x.p) });
const plusBas = (f: FicheIndigo, p: Parking) => !!f.hauteur && !!p.hauteur && valeur(p.hauteur) != null && valeur(f.hauteur)! < valeur(p.hauteur)! - 0.001;

function appliquer(r: ResultatIndigo, x: Paire<FicheIndigo>, remplaces: Map<Parking, Parking>): void {
  const { f, p } = x;
  if (p.hauteur && !plusBas(f, p)) {
    r.inchanges.push(cas(x, p.hauteur));
    return;
  }
  const complete = completer(p, f);
  remplaces.set(p, complete);
  (p.hauteur ? r.abaisses : r.completes).push(cas(x, complete.hauteur!));
}

/** À Bordeaux : une hauteur d'Indigo plus basse que la nôtre, et rien d'autre ; aucun parking complété ni ajouté */
export function abaisserBordeaux(parkings: Parking[], fiches: FicheIndigo[]): { parkings: Parking[]; abaisses: CompletIndigo[] } {
  const { deP } = apparier(parkings, sansDoublons(fiches.filter(aBordeaux)), () => [], { apres: (f) => !!f.ecartee, strict: true });
  const abaisses: CompletIndigo[] = [];
  return {
    parkings: parkings.map((p) => {
      const x = deP.get(p);
      if (!x || !plusBas(x.f, p)) return p;
      const hauteur = plusBasse([p.hauteur, x.f.hauteur])!;
      abaisses.push(cas(x, hauteur));
      return { ...p, hauteur, sources: [...p.sources, ...x.f.sources] };
    }),
    abaisses,
  };
}

/** Indigo en panne : les hauteurs qu'il avait abaissées dans les données précédentes le restent */
export function reprendreIndigo(parkings: Parking[], precedents: Parking[]): Parking[] {
  const avant = new Map(precedents.filter((p) => p.hauteur?.source === 'indigo').map((p) => [p.id, p]));
  return parkings.map((p) => {
    const a = avant.get(p.id);
    if (!a || !p.hauteur || valeur(p.hauteur) == null || valeur(a.hauteur!)! >= valeur(p.hauteur)! - 0.001) return p;
    return { ...p, hauteur: a.hauteur, sources: [...p.sources, ...a.sources.filter((s) => s.id === 'indigo')] };
  });
}
