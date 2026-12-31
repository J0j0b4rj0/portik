// Corrections de l'utilisateur, gardées sur le téléphone : hauteur max saisie
// à la main, prix notés, ou parking masqué. Elles priment sur les données ouvertes.
import { formatHauteur, hauteurReference } from './hauteur.ts';
import { formatDate, LIBELLES_SOURCE } from './format.ts';
import type { Parking } from './model.ts';
import type { Empreinte } from './empreinte.ts';
import { prixNote, tarifsDe, type SaisiePrix } from './prix.ts';
import { aujourdhuiLocal } from './restriction.ts';
import { prixCourt } from './tarif.ts';

export interface Correction extends SaisiePrix {
  /** Identifiant du parking corrigé */
  id: string;
  /** Nom du parking au moment de la correction (affiché même si le parking quitte les données) */
  nom: string;
  /** Hauteur max saisie (mm) ; absente : pas de correction de hauteur */
  hauteurMm?: number | null;
  /** « Pas de limite de hauteur » */
  sansLimite?: boolean;
  masque?: boolean;
  note?: string;
  /** Date des prix notés (SaisiePrix) : à part, car ils vieillissent, et corriger la hauteur ne les rajeunit pas */
  prixLe?: string;
  /** Date de la correction (hauteur, masquage, note) ; celle des prix s'il n'y a qu'eux */
  modifieLe: string;
  /** Pour retrouver le parking s'il change d'identifiant (absente des corrections d'avant la 0.4.0) */
  empreinte?: Empreinte;
}

export const corrigeHauteur = (c: Correction) => c.hauteurMm != null || !!c.sansLimite;
export const aPrix = (c: Correction): c is Correction & { prixLe: string } => !!c.prixLe && (c.prixHeure != null || !!c.prixDurees?.length || !!c.prixRemarque);
/** Corrige autre chose que le prix : hauteur, masquage ou note */
export const corrigeAutreChose = (c: Correction) => corrigeHauteur(c) || !!c.masque || !!c.note?.trim();

/** Une correction qui ne corrige plus rien peut être supprimée */
export const estVide = (c: Correction) => !corrigeAutreChose(c) && !aPrix(c);

/** La correction sans ses prix (vide s'il n'y avait qu'eux) */
export function sansPrix(c: Correction): Correction {
  const { prixHeure: _, prixDurees: __, prixRemarque: ___, prixLe: ____, ...reste } = c;
  return reste;
}

/** Seulement les prix d'une correction */
export const saisieDe = ({ prixHeure, prixDurees, prixRemarque }: Correction): SaisiePrix => ({
  ...(prixHeure != null ? { prixHeure } : {}),
  ...(prixDurees?.length ? { prixDurees } : {}),
  ...(prixRemarque ? { prixRemarque } : {}),
});

/** La correction avec ces prix, à la place des précédents ; la date de la hauteur corrigée ou du masquage ne change pas */
export const avecPrix = (c: Correction, saisie: SaisiePrix, prixLe: string): Correction => ({
  ...sansPrix(c),
  ...saisie,
  prixLe,
  modifieLe: corrigeAutreChose(c) ? c.modifieLe : prixLe,
});

/** Efface la hauteur corrigée et sa note ; un parking masqué le reste, et le prix noté aussi */
export function sansHauteur(c: Correction): Correction {
  const { hauteurMm: _, sansLimite: __, note: ___, ...reste } = c;
  return corrigeAutreChose(reste) ? reste : prixSeul(reste);
}

/** Ne garde que le prix noté : la hauteur corrigée, le masquage et la note sont annulés */
export function prixSeul(c: Correction): Correction {
  const { hauteurMm: _, sansLimite: __, masque: ___, note: ____, ...reste } = c;
  return { ...reste, modifieLe: c.prixLe ?? c.modifieLe };
}

/**
 * Deux corrections qui désignent désormais le même parking : la plus récente l'emporte, le prix noté à part. Un prix
 * noté hier n'efface donc jamais une hauteur corrigée avant, ni l'inverse.
 */
export function fusionnerCorrections(a: Correction, b: Correction): Correction {
  const autreChose = [a, b].filter(corrigeAutreChose);
  const base = (autreChose.length ? autreChose : [a, b]).reduce((x, y) => (x.modifieLe >= y.modifieLe ? x : y));
  const prix = [a, b].filter(aPrix);
  if (!prix.length) return base;
  const p = prix.reduce((x, y) => (x.prixLe >= y.prixLe ? x : y));
  return p === base ? base : avecPrix(base, saisieDe(p), p.prixLe);
}

function libelleOrigine(p: Parking): string {
  const h = p.hauteur;
  if (!h) return 'aucune hauteur dans les données ouvertes';
  const valeur = h.sansLimite ? 'sans limite' : formatHauteur(hauteurReference(h));
  return `donnée d’origine : ${valeur} (${LIBELLES_SOURCE[h.source]})`;
}

/** Applique les corrections : hauteurs remplacées, prix notés ajoutés, parkings masqués mis à part */
export function appliquerCorrections(
  parkings: Parking[],
  corrections: Correction[],
  aujourdhui: string = aujourdhuiLocal(),
): { visibles: Parking[]; masques: Parking[] } {
  const parId = new Map(corrections.map((c) => [c.id, c]));
  const visibles: Parking[] = [];
  const masques: Parking[] = [];
  for (const p of parkings) {
    const c = parId.get(p.id);
    if (!c) {
      visibles.push(p);
      continue;
    }
    const corrige: Parking = corrigeHauteur(c)
      ? {
          ...p,
          hauteur: {
            std: c.sansLimite ? null : c.hauteurMm! / 1000,
            max: null,
            sansLimite: !!c.sansLimite,
            source: 'utilisateur',
            remarque: `Ta correction du ${formatDate(c.modifieLe)}, ${libelleOrigine(p)}.`,
          },
        }
      : p;
    (c.masque ? masques : visibles).push(aPrix(c) ? { ...corrige, prixNote: prixNote(c, c.prixLe, aujourdhui) } : corrige);
  }
  return { visibles, masques };
}

/** « prix : gratuit », « prix : 2,40 €/h », « prix : 1 h 2,00 €, 2 h 4,00 € » */
function resumePrix(c: Correction): string {
  if (!c.prixDurees?.length) return c.prixHeure == null ? 'note sur les prix' : c.prixHeure === 0 ? 'prix : gratuit' : `prix : ${prixCourt(c.prixHeure)}/h`;
  return `prix : ${tarifsDe(c).map((t) => `${t.libelle === 'Nuit' ? 'nuit' : t.libelle} ${prixCourt(t.prix)}`).join(', ')}`;
}

/** Résumé d'une correction pour la liste « Mes corrections » */
export function resumeCorrection(c: Correction): string {
  const morceaux: string[] = [];
  if (c.sansLimite) morceaux.push('hauteur : sans limite');
  else if (c.hauteurMm != null) morceaux.push(`hauteur : ${formatHauteur(c.hauteurMm / 1000)}`);
  if (aPrix(c)) morceaux.push(resumePrix(c));
  if (c.masque) morceaux.push('masqué');
  return morceaux.join(' · ') || 'note';
}
