// Tarifs : contrôle des incohérences de la source (à la génération des données), résumé du
// tarif d'une heure pour la bulle de la carte et la liste, et recherche du moins cher à l'écran.
import type { Parking, PrixNote, Tarif, TarifsAVerifier } from './model.ts';
import { aujourdhuiLocal, exclusDuMoinsCher } from './restriction.ts';
import { dureeLimitee } from './duree.ts';
import { formatEuros, LIBELLES_SOURCE } from './format.ts';

/** Durée d'un libellé de tarif en minutes (« 15 min », « 2 h ») ; null pour « Nuit » ou un libellé inconnu */
export function dureeMinutes(libelle: string): number | null {
  const m = libelle.trim().match(/^(\d+(?:[.,]\d+)?)\s*(min|h)$/i);
  if (!m) return null;
  const n = Number(m[1].replace(',', '.'));
  return m[2].toLowerCase() === 'h' ? n * 60 : n;
}

interface LigneDuree extends Tarif {
  minutes: number;
}

/** Tarifs par durée croissante, sans ceux qui ne sont pas une durée (« Nuit ») */
export function tarifsParDuree(tarifs: Tarif[] | undefined): LigneDuree[] {
  return (tarifs ?? [])
    .flatMap((t) => {
      const minutes = dureeMinutes(t.libelle);
      return minutes == null ? [] : [{ ...t, minutes }];
    })
    .sort((a, b) => a.minutes - b.minutes);
}

/** Prix comparés au centime près (0,1 + 0,2 ≠ 0,3 en virgule flottante) */
const centimes = (v: number) => Math.round(v * 100);

/**
 * Lignes à écarter pour que les prix ne baissent plus quand la durée augmente : le plus petit
 * nombre possible. Si plusieurs choix aussi petits existent, toutes leurs lignes sont marquées
 * (on ne devine pas laquelle est fausse).
 */
function lignesEnCause(lignes: LigneDuree[]): Set<number> {
  const n = lignes.length;
  const croissant = (garde: number[]) => garde.every((i, k) => k === 0 || centimes(lignes[garde[k - 1]].prix) <= centimes(lignes[i].prix));
  // Au plus une dizaine de lignes par parking : on essaie toutes les combinaisons, des plus petites aux plus grandes
  if (n > 16 || croissant([...Array(n).keys()])) return new Set();
  for (let taille = 1; taille < n; taille++) {
    const choix = new Set<number>();
    for (let masque = 0; masque < 1 << n; masque++) {
      let bits = 0;
      for (let i = 0; i < n; i++) if (masque & (1 << i)) bits++;
      if (bits !== taille) continue;
      const garde = [...Array(n).keys()].filter((i) => !(masque & (1 << i)));
      if (croissant(garde)) for (let i = 0; i < n; i++) if (masque & (1 << i)) choix.add(i);
    }
    if (choix.size) return choix;
  }
  return new Set();
}

/** « 30 min à 4,10 € » */
const ligneTexte = (l: Tarif) => `${l.libelle} à ${formatEuros(l.prix)}`;

/** Mots entre « parking » et « gratuit » qui disent autre chose que la gratuité du parking */
const PAS_LA_VOITURE = /^(v[ée]los?|motos?|cargos?|v[ée]los?-cargos?|non|pas|plus)$/i;

/**
 * Le texte de la source dit que le parking lui-même est gratuit : « parc relais gratuit »,
 * « Parking provisoire gratuit ». Pas une durée offerte (« 2 heures gratuites »), un abonnement
 * (« Abonnement gratuit pour les vélos ») ni un autre véhicule (« parking vélo gratuit »).
 */
export function confirmeGratuite(infos: string | null | undefined): boolean {
  if (!infos) return false;
  const re = /(?:^|[^\p{L}])(parc[- ]relais|parking|parc|stationnement|p\+r)(?:\s+([\p{L}-]+))?\s+gratuits?(?![\p{L}])/giu;
  for (const m of infos.matchAll(re)) if (!m[2] || !PAS_LA_VOITURE.test(m[2])) return true;
  return false;
}

/**
 * Contrôle des tarifs publiés par la source, à la génération des données : un prix qui baisse
 * quand la durée augmente (le tarif « Nuit » mis à part), un parking « gratuit » avec des prix,
 * ou « payant » avec tous ses prix à 0 € sans que le texte de la source confirme la gratuité.
 * Rien n'est corrigé ; null si tout est cohérent.
 */
export function verifierTarifs(p: Pick<Parking, 'tarifs' | 'gratuit' | 'infos'>): TarifsAVerifier | null {
  const lignes = tarifsParDuree(p.tarifs);
  const marquees = new Set<string>();
  const raisons: string[] = [];
  let heure = false;

  const enCause = lignesEnCause(lignes);
  for (const i of enCause) {
    const l = lignes[i];
    marquees.add(l.libelle);
    // Prix qui la contredit, à la durée la plus proche : « 30 min à 62,00 € mais 1 h à 11,20 € »
    const contradictions = lignes
      .map((autre, j) => ({ autre, j }))
      .filter(({ autre, j }) => (j < i ? centimes(autre.prix) > centimes(l.prix) : j > i && centimes(autre.prix) < centimes(l.prix)))
      .sort((a, b) => Math.abs(a.j - i) - Math.abs(b.j - i));
    const c = contradictions[0];
    if (c) {
      const [avant, apres] = c.j < i ? [c.autre, l] : [l, c.autre];
      const phrase = `${ligneTexte(avant)} mais ${ligneTexte(apres)}`;
      if (!raisons.includes(phrase)) raisons.push(phrase);
    }
  }
  // Règle prudente pour la bulle : le tarif 1 h est douteux s'il fait partie d'une paire
  // incohérente, même quand c'est sans doute l'autre prix qui est faux
  const h1 = lignes.findIndex((l) => l.minutes === 60);
  if (h1 >= 0) {
    const p1 = centimes(lignes[h1].prix);
    heure = lignes.some((l, j) => (j < h1 ? centimes(l.prix) > p1 : j > h1 && centimes(l.prix) < p1));
  }

  const payantes = lignes.filter((l) => l.prix > 0);
  if (p.gratuit === true && payantes.length) {
    for (const l of payantes) marquees.add(l.libelle);
    raisons.push(`gratuit selon la source, mais ${ligneTexte(payantes[0])}`);
    heure = true;
  }
  // « Payant » mais 0 € partout : Gratuit seulement si le texte de la source le confirme (Lycée Sud Médoc)
  if (p.gratuit === false && lignes.length && !payantes.length && !confirmeGratuite(p.infos)) {
    raisons.push('payant selon la source, mais tous les prix sont à 0 €');
    heure = true;
  }

  if (!raisons.length) return null;
  const texte = raisons.join(' ; ');
  return {
    lignes: (p.tarifs ?? []).map((t) => t.libelle).filter((l) => marquees.has(l)),
    heure,
    raison: texte.charAt(0).toUpperCase() + texte.slice(1),
  };
}

/**
 * Prix court pour la carte et la liste : « 2,40 € ». Espace insécable ordinaire (U+00A0) et non
 * l'espace fine d'Intl, que la police de la carte n'a pas forcément.
 */
export function prixCourt(v: number): string {
  return `${(centimes(v) / 100).toFixed(2).replace('.', ',')}\u00a0€`;
}

export interface ResumeTarif {
  /** « 2,40 €/h », « Gratuit », « 1 h gratuite », « 4,50 € forfait » */
  texte: string;
  /** Prix d'une heure de stationnement (€), pour comparer : 0 pour « Gratuit » ou « 1 h gratuite » */
  prixHeure: number;
}

/** Prix d'une heure noté par l'utilisateur, ou « Gratuit » ; null sans prix d'une heure : jamais calculé d'après les autres durées */
export const resumePrixNote = ({ tarifs }: PrixNote): ResumeTarif | null =>
  tarifs.some((t) => dureeMinutes(t.libelle) === 60) ? resumeTarif({ tarifs }) : null;

/**
 * Tarif d'une heure, résumé pour la bulle de la carte et la liste. Null quand il est inconnu ou
 * douteux : jamais « Gratuit » par défaut. Un prix noté par l'utilisateur passe avant les sources.
 */
export function resumeTarif(p: Pick<Parking, 'tarifs' | 'gratuit' | 'tarifsAVerifier' | 'prixNote'>): ResumeTarif | null {
  // Notés par l'utilisateur : avant les sources ; trop anciens, ils ne comptent plus. Sans prix d'une heure, celui de la
  // source s'il existe vraiment dans ses tarifs (« gratuit » sans prix contredirait ceux de l'utilisateur)
  if (p.prixNote?.tarifs.length && !p.prixNote.ancien) {
    const note = resumePrixNote(p.prixNote);
    if (note || !p.tarifs?.some((t) => dureeMinutes(t.libelle) === 60)) return note;
  }
  // Le contrôle passe avant tout le reste : un parking « payant » à 0 € partout n'est pas « Gratuit »
  if (p.tarifsAVerifier?.heure) return null;
  const lignes = tarifsParDuree(p.tarifs);
  if (p.gratuit === true || (lignes.length && lignes.every((l) => l.prix === 0))) return { texte: 'Gratuit', prixHeure: 0 };
  const h1 = lignes.find((l) => l.minutes === 60);
  if (!h1) return null;
  if (h1.prix === 0) {
    // Heures gratuites : la plus longue durée à 0 €, toutes les durées plus courtes l'étant aussi
    let minutes = 60;
    for (const l of lignes) {
      if (l.prix !== 0) break;
      if (l.minutes >= 60) minutes = l.minutes;
    }
    const h = Math.floor(minutes / 60);
    return { texte: h === 1 ? '1 h gratuite' : `${h} h gratuites`, prixHeure: 0 };
  }
  // Forfait (parcs relais) : même prix de 15 min (ou 30 min) à 10 h
  const journee = lignes.filter((l) => l.minutes <= 600);
  const forfait =
    journee.some((l) => l.minutes <= 30) &&
    journee.some((l) => l.minutes === 600) &&
    journee.every((l) => centimes(l.prix) === centimes(h1.prix));
  return { texte: `${prixCourt(h1.prix)}${forfait ? ' forfait' : '/h'}`, prixHeure: h1.prix };
}

/** Ce que dit la pastille « € », pour les lecteurs d'écran et au survol */
export const PHRASE_PAYANT_SANS_PRIX = 'Payant, prix d’une heure inconnu';

/**
 * Payant d'après la source, mais prix d'une heure inconnu ou douteux : petite pastille « € ». Jamais quand la source
 * ne dit pas s'il est payant, ni quand elle le dit payant avec tous ses prix à 0 €.
 */
export function payantSansPrix(p: Pick<Parking, 'tarifs' | 'gratuit' | 'tarifsAVerifier' | 'prixNote'>): boolean {
  return p.gratuit === false && (!p.tarifs?.length || p.tarifs.some((t) => t.prix > 0)) && !resumeTarif(p);
}

/** Parking candidat au « moins cher », visible à l'écran (coordonnées en pixels) */
export interface CandidatPrix {
  id: string;
  prixHeure: number;
  x: number;
  y: number;
}

/** Au-delà de ce nombre d'ex æquo, seuls les plus proches du centre de la carte visible sont mis en valeur */
export const MAX_MOINS_CHERS = 3;

/**
 * Peut être mis en valeur comme le moins cher : tarif 1 h connu et sûr, accès libre (ni réservé, ni
 * fermé, ni à vérifier : src/lib/restriction.ts), ni arrêt minute ni moins d'une heure (src/lib/duree.ts), et le véhicule y passe (vert ou orange). Sans
 * véhicule choisi, tous les parkings.
 */
export function peutEtreMoinsCher(
  p: Pick<Parking, 'clientele' | 'restriction' | 'accesAVerifier' | 'accesNonPrecise'> & Partial<Pick<Parking, 'nom' | 'dureeMax'>>,
  resume: ResumeTarif | null,
  passe: boolean | null,
  aujourdhui: string = aujourdhuiLocal(),
): boolean {
  return resume != null && !exclusDuMoinsCher(p, aujourdhui) && !dureeLimitee({ nom: p.nom ?? '', dureeMax: p.dureeMax })?.courte && passe !== false;
}

/**
 * Le ou les moins chers parmi les candidats : tous les ex æquo, au plus MAX_MOINS_CHERS, les plus
 * proches du centre de la carte visible. Personne s'il n'y a rien à comparer.
 * @param tarifsVisibles parkings visibles au tarif connu, gratuits, trop bas et réservés compris
 */
export function moinsChers(candidats: CandidatPrix[], centre: { x: number; y: number }, tarifsVisibles = candidats.length, max = MAX_MOINS_CHERS): string[] {
  if (!candidats.length || tarifsVisibles < 2) return [];
  const min = Math.min(...candidats.map((c) => centimes(c.prixHeure)));
  const d = (c: CandidatPrix) => (c.x - centre.x) ** 2 + (c.y - centre.y) ** 2;
  return candidats
    .filter((c) => centimes(c.prixHeure) === min)
    .sort((a, b) => d(a) - d(b) || a.id.localeCompare(b.id))
    .slice(0, max)
    .map((c) => c.id);
}

/** Ordre du tri « moins cher (1 h) » : prix d'une heure croissant, tarifs inconnus ou douteux à la fin */
export const clePrix = (r: ResumeTarif | null) => (r ? r.prixHeure : Infinity);

/**
 * Ligne sous le tableau des tarifs : « Tarifs selon Bordeaux Métropole (fiche mise à jour en mars
 * 2026), à titre indicatif ». La date est celle de la dernière mise à jour de la fiche de la source,
 * pas forcément celle des prix : la phrase le dit. Payant sans aucun prix : « Payant selon OpenStreetMap (fiche mise à
 * jour en janvier 2025) », car il n'y a pas de tarif ; gratuit : « Gratuit selon… ». Null si la source ne dit rien.
 */
export function sourceDesTarifs(p: Pick<Parking, 'sourceTarifs' | 'sources' | 'tarifs' | 'gratuit'>): string | null {
  if (!p.sourceTarifs || (!p.tarifs?.length && p.gratuit == null)) return null;
  const date = p.sources.find((s) => s.id === p.sourceTarifs)?.date;
  const d = date ? new Date(date) : null;
  const mois = d && !isNaN(+d) ? ` (fiche mise à jour en ${d.toLocaleDateString('fr-FR', { month: 'long', year: 'numeric' })})` : '';
  const selon = `selon ${LIBELLES_SOURCE[p.sourceTarifs]}${mois}`;
  return p.tarifs?.length ? `Tarifs ${selon}, à titre indicatif` : `${p.gratuit ? 'Gratuit' : 'Payant'} ${selon}`;
}

/** Ce que le tri « moins cher (1 h) » de la liste compare pour un parking */
export interface ElementTriPrix {
  nom: string;
  tarif: ResumeTarif | null;
  /**
   * Verdict pour le véhicule actif ; gris pour tous sans véhicule ; « autocars » : passe en hauteur, mais
   * réservé aux autocars (ne compte pas comme « où je passe »)
   */
  statut: 'vert' | 'orange' | 'rouge' | 'gris' | 'autocars';
  margeMm: number | null;
  /** 0 accès libre, 1 accès limité ou à vérifier, ou durée courte, 2 fermé, 3 accès non précisé (rangAcces) ; absent : libre */
  acces?: 0 | 1 | 2 | 3;
}

/** Où je passe (vert, orange), puis hauteur inconnue, puis trop bas, puis réservés aux autocars */
const groupePassage = (s: ElementTriPrix['statut']) => (s === 'vert' || s === 'orange' ? 0 : s === 'gris' ? 1 : s === 'rouge' ? 2 : 3);

/**
 * Tri « moins cher (1 h) » : par groupe (où je passe, hauteur inconnue, trop bas, réservés aux autocars où
 * le véhicule passe en hauteur), puis dans chaque
 * groupe par prix d'une heure, tarifs inconnus ou douteux en fin de groupe, puis les parkings à accès
 * limité (abonnés, résidents, clientèle, sur réservation, à vérifier) ou à durée courte par prix, puis les fermés, puis les
 * parkings à l'accès non précisé (peut-être privés) ; à prix
 * égal, la plus grande marge de hauteur, puis le nom. Les favoris sont remis en tête par la liste.
 */
export function comparerMoinsCher(a: ElementTriPrix, b: ElementTriPrix): number {
  // Deux tarifs inconnus : Infinity - Infinity vaut NaN, faux pour « || », on passe au critère suivant
  return (
    groupePassage(a.statut) - groupePassage(b.statut) ||
    (a.acces ?? 0) - (b.acces ?? 0) ||
    clePrix(a.tarif) - clePrix(b.tarif) ||
    (b.margeMm ?? -Infinity) - (a.margeMm ?? -Infinity) ||
    a.nom.localeCompare(b.nom, 'fr')
  );
}
