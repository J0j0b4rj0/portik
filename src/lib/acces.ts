// Verdict d'accès à un parking, entrée par entrée : la plus basse des hauteurs entre le parking et
// l'entrée l'emporte, sauf correction de l'utilisateur, qui l'emporte sur tout. Fonctions pures,
// partagées par la carte, la liste, le filtre, les favoris et la fiche.
import { evaluer, formatMarge, passePeutEtre, REFERENCE_PARTIELLE_MM, type Statut, type Verdict } from './compatibilite.ts';
import { destinationsDe, orientation, type Destination } from './itineraire.ts';
import { distance, type Point } from './geo.ts';
import { formatHauteur, hauteurReference } from './hauteur.ts';
import { LIBELLES_SOURCE } from './format.ts';
import { formatMetres } from './vehicule.ts';
import type { Entree, Hauteur, Parking } from './model.ts';

export interface VerdictEntree extends Verdict {
  destination: Destination;
  /** Hauteur inconnue à cette entrée : c'est celle du parking qui compte */
  hauteurInconnue: boolean;
  /** « Ça passe » ramené à orange : une autre entrée est plus basse que le parking */
  plafonnee: boolean;
}

export interface Note {
  /** attention : à lire avant d'entrer ; info : explication */
  ton: 'info' | 'attention';
  texte: string;
}

export interface VerdictAcces extends Verdict {
  /** Entrée retenue : celle choisie si elle existe encore, sinon la meilleure ; null sans entrée repérée */
  entree: VerdictEntree | null;
  /** Toutes les entrées, dans l'ordre des destinations */
  entrees: VerdictEntree[];
  /** Entrée où l'on passe, proposée quand on ne passe pas par l'entrée retenue */
  alternative: VerdictEntree | null;
  /** Les entrées ne donnent pas toutes le même verdict */
  selonEntree: boolean;
  /** Trop bas par toutes les entrées connues, mais une autre n'a pas de hauteur : gris, pas rouge */
  entreeConnueTropBasse: number | null;
  /** Hauteur corrigée par l'utilisateur : elle l'emporte sur tout */
  corrige: boolean;
  /** Explications pour la fiche (entrée plus haute ou plus basse, sortie basse…) */
  notes: Note[];
}

/** Choix d'une entrée : celles où l'on passe d'abord, une hauteur inconnue avant un « trop bas » */
const RANG_ACCES: Record<Statut, number> = { vert: 0, orange: 1, gris: 2, rouge: 3 };

const m = (mm: number) => formatHauteur(mm / 1000);

/** Hauteur de référence (mm) : Infinity sans limite, null inconnue */
function referenceMm(h: Hauteur | null): number | null {
  if (h?.sansLimite) return Infinity;
  const r = hauteurReference(h);
  return r == null ? null : Math.round(r * 1000);
}

function verdictEntree(
  p: Parking,
  d: Destination,
  vehiculeMm: number | null,
  corrige: boolean,
  autrePlusBasse: boolean,
): VerdictEntree {
  const h = p.hauteur;
  const refMm = referenceMm(h);
  const eMm = d.hauteur != null ? Math.round(d.hauteur * 1000) : null;
  const base = { destination: d, hauteurInconnue: false, plafonnee: false };
  // Correction de l'utilisateur, ou entrée sans hauteur : celle du parking
  if (corrige || eMm == null) {
    const v = evaluer(h, vehiculeMm);
    const hauteurInconnue = !corrige && eMm == null && refMm != null;
    if (hauteurInconnue && autrePlusBasse && v.statut === 'vert') return { ...v, ...base, hauteurInconnue, statut: 'orange', plafonnee: true };
    return { ...v, ...base, hauteurInconnue };
  }
  const entree: Hauteur = { std: eMm / 1000, max: null, source: h?.source ?? 'osm', peutEtrePartielle: h?.peutEtrePartielle };
  // Intérieur inconnu : une entrée trop basse suffit à dire « ça ne passe pas » ; sinon orange au mieux, jamais vert
  if (refMm == null) {
    const v = evaluer(entree, vehiculeMm);
    return { ...v, ...base, statut: v.statut === 'vert' ? 'orange' : v.statut, interieurInconnu: true };
  }
  return { ...evaluer(eMm < refMm ? entree : h, vehiculeMm), ...base };
}

const enMm = (e: Entree) => (e.hauteur != null ? Math.round(e.hauteur * 1000) : null);

/**
 * Hauteur (mm) sous laquelle il faut passer pour ressortir : la plus haute des sorties. null si aucune n'a de
 * hauteur, ou s'il reste un doute : une sortie sans hauteur, ou une entrée sans hauteur par laquelle on
 * pourrait peut-être ressortir (double sens, sens inconnu ou douteux).
 */
function limiteSortieMm(p: Parking): number | null {
  const sorties = p.sorties ?? [];
  if (!sorties.length || !p.entrees.length) return null;
  const hauteurs = [...sorties, ...p.entrees.filter((e) => !e.sensUnique)].map(enMm);
  return hauteurs.some((h) => h == null) ? null : Math.max(...(hauteurs as number[]));
}

/** Il faut aussi pouvoir ressortir : la plus haute sortie compte comme une limite, un doute ramène à orange */
function avecSorties(p: Parking, v: VerdictEntree, vehiculeMm: number | null): VerdictEntree {
  if (v.statut === 'rouge') return v;
  const limite = limiteSortieMm(p);
  const plusBasse = limite != null && limite < (v.limiteMm ?? Infinity);
  if (vehiculeMm == null) return plusBasse && (v.limiteMm != null || p.hauteur?.sansLimite) ? { ...v, limiteMm: limite } : v;
  if (plusBasse) {
    const s = evaluer({ std: limite / 1000, max: null, source: 'osm' }, vehiculeMm);
    if (s.statut === 'rouge') return { ...v, ...s, plafonnee: false, interieurInconnu: undefined, partielle: undefined, ressortir: 'impossible' };
    if (v.statut === 'vert' || v.statut === 'orange') return { ...v, limiteMm: s.limiteMm, margeMm: s.margeMm, statut: v.statut === 'vert' ? s.statut : 'orange' };
  }
  // Une sortie trop basse, mais peut-être une autre
  const tropBasse = (p.sorties ?? []).some((s) => (enMm(s) ?? Infinity) < vehiculeMm);
  return tropBasse && v.statut !== 'gris' ? { ...v, statut: 'orange', ressortir: 'doute' } : v;
}

/** Libellé d'une sortie, comme ceux des entrées (« Sortie nord-ouest ») */
function libelleSortie(p: Parking, s: Entree): string {
  return distance(p.lat, p.lon, s.lat, s.lon) >= 20 ? `Sortie ${orientation(p, s)}` : 'Sortie';
}

export const NOTE_PARTIELLE = 'Cette hauteur ne vaut peut-être que pour une partie du parking, vérifie le panneau';
/** Sous « Ça passe peut-être », qui dit déjà que la hauteur est peut-être partielle */
export const NOTE_PANNEAU = 'Vérifie le panneau à l’entrée du parking';

/** Sous « Ça passe peut-être » : jamais la marge, trop rassurante quand une partie du parking est peut-être plus basse */
export const phrasePartielle = (v: Pick<Verdict, 'limiteMm'>) => `${m(v.limiteMm!)} connus, peut-être moins dans une partie du parking`;

/** « 1,90 m à l'entrée, intérieur inconnu » ; « (à vérifier) » si cette entrée est peut-être une sortie */
export function phraseInterieurInconnu(v: VerdictAcces): string {
  const { hauteur, aVerifier } = v.entree!.destination;
  return `${formatHauteur(hauteur!)} à l’entrée${aVerifier ? ' (à vérifier)' : ''}, intérieur inconnu`;
}

/** Sous « Ça passe peut-être » : ce qui empêche d'en être sûr */
export function phrasePrudence(v: VerdictAcces): string {
  if (v.interieurInconnu) return phraseInterieurInconnu(v);
  return v.partielle ? phrasePartielle(v) : 'une sortie est trop basse, tu ne pourrais peut-être pas ressortir';
}

/** Trop bas par l'entrée connue, sans rien savoir des autres : ni « ça ne passe pas », ni « hauteur inconnue » */
export const phraseEntreeTropBasse = (mm: number) => `trop bas par l’entrée connue (${m(mm)}), une autre est sans hauteur`;

/** « tu ne pourrais pas ressortir : 1,80 m à la sortie, il manque 9 cm » */
export const phraseRessortir = (v: Pick<Verdict, 'limiteMm' | 'margeMm'>) =>
  `tu ne pourrais pas ressortir : ${m(v.limiteMm!)} à la sortie, il manque ${formatMarge(v.margeMm!)}`;

function notesDe(p: Parking, r: VerdictEntree | null, v: Verdict, vehiculeMm: number | null, corrige: boolean): Note[] {
  const notes: Note[] = [];
  // Sans véhicule, la note prévient aussi ; un véhicule jusqu'à 1,80 m n'est pas concerné
  const partielle = v.partielle || (vehiculeMm == null && !!p.hauteur?.peutEtrePartielle && (v.limiteMm ?? 0) > REFERENCE_PARTIELLE_MM);
  if (partielle) notes.push({ ton: 'attention', texte: passePeutEtre(v) ? NOTE_PANNEAU : NOTE_PARTIELLE });
  const refMm = referenceMm(p.hauteur);
  const d = r?.destination;
  const eMm = d?.hauteur != null ? Math.round(d.hauteur * 1000) : null;
  if (d?.aVerifier) notes.push({ ton: 'attention', texte: 'Entrée à vérifier (peut-être une sortie)' });
  // Entrée plus basse que le parking, ou intérieur inconnu : pas de note, le bloc « Hauteur max »
  // de la fiche montre les deux hauteurs (voir hauteurFiche)
  if (corrige) {
    if (eMm != null && refMm != null && refMm > eMm)
      notes.push({
        ton: 'info',
        texte: `${m(eMm)} selon OpenStreetMap à cette entrée · ta correction : ${refMm === Infinity ? 'sans limite' : m(refMm)}`,
      });
  } else if (eMm != null && refMm != null && refMm !== Infinity && eMm > refMm) {
    notes.push({ ton: 'info', texte: `${m(eMm)} à l’entrée selon OpenStreetMap, mais ${m(refMm)} à l’intérieur` });
  } else if (r?.hauteurInconnue && !partielle) {
    notes.push({
      ton: 'attention',
      texte: r.plafonnee
        ? 'Hauteur non connue à cette entrée, vérifie le panneau : une autre entrée est plus basse que le parking'
        : 'Hauteur non connue à cette entrée, vérifie le panneau',
    });
  }
  // Il faut aussi pouvoir ressortir. Intérieur inconnu : la sortie se compare à l'entrée
  const comparee = refMm ?? eMm;
  const dites = new Set<string>();
  for (const s of p.sorties ?? []) {
    const sMm = enMm(s);
    if (sMm == null || comparee == null || sMm >= comparee) continue;
    const debut = `${libelleSortie(p, s)} : ${m(sMm)} selon OpenStreetMap`;
    // Deux sorties côte à côte, de même hauteur : une seule phrase
    if (dites.has(debut)) continue;
    dites.add(debut);
    const suite = vehiculeMm != null && vehiculeMm > sMm ? `moins que ta voiture (${formatMetres(vehiculeMm)})` : `plus bas que ${refMm == null ? 'l’entrée' : 'le parking'}`;
    // « Ça ne passe pas : tu ne pourrais pas ressortir » le dit déjà
    notes.push({ ton: 'attention', texte: `${debut}, ${suite}.${v.ressortir === 'impossible' ? '' : ' Il faut aussi pouvoir ressortir.'}` });
  }
  return notes;
}

/**
 * Verdict d'accès pour un véhicule.
 * @param libelleChoisi entrée choisie dans la fiche ; gardée même trop basse, tant qu'elle existe
 * @param position position de l'utilisateur : à verdict égal, l'entrée la plus proche est retenue
 */
export function evaluerAcces(
  p: Parking,
  vehiculeMm: number | null,
  libelleChoisi: string | null = null,
  position: Point | null = null,
): VerdictAcces {
  const corrige = p.hauteur?.source === 'utilisateur';
  const destinations = destinationsDe(p, position).filter((d) => d.estEntree);
  const refMm = referenceMm(p.hauteur);
  const entrees = destinations.map((d) => {
    const autrePlusBasse =
      refMm != null && destinations.some((o) => o !== d && o.hauteur != null && Math.round(o.hauteur * 1000) < refMm);
    const v = verdictEntree(p, d, vehiculeMm, corrige, autrePlusBasse);
    return corrige ? v : avecSorties(p, v, vehiculeMm);
  });
  // Meilleure entrée : verdict d'abord, puis l'ordre des destinations (la plus proche en premier). Intérieur
  // inconnu, donc jamais vert : une entrée large avant une entrée de justesse
  const rang = (e: VerdictEntree) => RANG_ACCES[e.statut] - (e.interieurInconnu && passePeutEtre(e) ? 0.5 : 0);
  const classees = [...entrees].sort((a, b) => rang(a) - rang(b));
  const entree = entrees.find((e) => e.destination.libelle === libelleChoisi) ?? classees[0] ?? null;
  const v: Verdict = entree ?? evaluer(p.hauteur, vehiculeMm);
  const passe = (e: VerdictEntree) => e.statut === 'vert' || e.statut === 'orange';
  const tropBasse = entrees.filter((e) => e.statut === 'rouge' && e.interieurInconnu).map((e) => e.limiteMm!);
  const alternative = entree && entree.statut === 'rouge' ? (classees.find(passe) ?? null) : null;
  return {
    statut: v.statut,
    limiteMm: v.limiteMm,
    margeMm: v.margeMm,
    zoneHaute: v.zoneHaute,
    ...(v.partielle ? { partielle: true as const } : {}),
    ...(v.interieurInconnu ? { interieurInconnu: true as const } : {}),
    ...(v.ressortir ? { ressortir: v.ressortir } : {}),
    entree,
    entrees,
    alternative,
    selonEntree: new Set(entrees.map((e) => e.statut)).size > 1,
    entreeConnueTropBasse: v.statut === 'gris' && tropBasse.length ? Math.max(...tropBasse) : null,
    corrige,
    notes: notesDe(p, entree, v, vehiculeMm, corrige),
  };
}

/** Hauteur à montrer sur la pastille : celle du verdict (entrée retenue), « sans limite », ou null */
export function hauteurAffichee(p: Parking, v: Verdict): string | null {
  if (v.limiteMm != null) return m(v.limiteMm);
  return p.hauteur?.sansLimite ? 'sans limite' : null;
}

export interface HauteurFiche {
  /**
   * En gros : la vraie limite par l'entrée retenue (« 1,80 m », « Sans limite », « inconnue ») ; parking
   * inconnu mais entrée connue : « 1,80 m à l’entrée » (orange au mieux) ; sortie plus basse que tout le reste : « 1,80 m à
   * la sortie »
   */
  valeur: string;
  inconnue: boolean;
  /**
   * Entrée plus basse que le parking, ou intérieur inconnu : les deux hauteurs avec leur source
   * (« Parking : 1,90 m selon Bordeaux Métropole », « Entrée : 1,80 m selon OpenStreetMap »).
   * null sinon : la hauteur du parking suffit.
   */
  detail: string[] | null;
}

/** Bloc « Hauteur max » de la fiche, accordé au verdict ; la correction de l'utilisateur l'emporte */
export function hauteurFiche(p: Parking, acces: VerdictAcces): HauteurFiche {
  const refMm = referenceMm(p.hauteur);
  const d = acces.entree?.destination;
  const eMm = d?.hauteur != null ? Math.round(d.hauteur * 1000) : null;
  // La sortie est la vraie limite : les trois hauteurs avec leur source
  if (!acces.corrige && d && acces.limiteMm != null && acces.limiteMm < Math.min(refMm ?? Infinity, eMm ?? Infinity))
    return {
      valeur: `${m(acces.limiteMm)} à la sortie`,
      inconnue: false,
      detail: [
        `Parking : ${refMm == null ? 'non renseignée' : `${refMm === Infinity ? 'sans limite' : m(refMm)} selon ${LIBELLES_SOURCE[p.hauteur!.source]}`}`,
        ...(eMm != null ? [`${/^entrée\b/i.test(d.libelle) ? d.libelle : `Entrée ${d.libelle}`} : ${m(eMm)} selon OpenStreetMap`] : []),
        `Sortie : ${m(acces.limiteMm)} selon OpenStreetMap`,
      ],
    };
  if (!acces.corrige && d && eMm != null && (refMm == null || eMm < refMm)) {
    const source = p.hauteur ? LIBELLES_SOURCE[p.hauteur.source] : null;
    const parking = refMm == null ? 'non renseignée' : `${refMm === Infinity ? 'sans limite' : m(refMm)} selon ${source}`;
    const entree = /^entrée\b/i.test(d.libelle) ? d.libelle : `Entrée ${d.libelle}`;
    return {
      valeur: refMm == null ? `${m(eMm)} à l’entrée` : m(eMm),
      inconnue: false,
      detail: [`Parking : ${parking}`, `${entree} : ${m(eMm)} selon OpenStreetMap`],
    };
  }
  if (p.hauteur?.sansLimite) return { valeur: 'Sans limite', inconnue: false, detail: null };
  return { valeur: formatHauteur(hauteurReference(p.hauteur)), inconnue: refMm == null, detail: null };
}
