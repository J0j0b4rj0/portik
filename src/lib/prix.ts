// Prix notés par l'utilisateur (« Noter un prix ») : une heure, d'autres durées et une note libre. Saisie, contrôle,
// lecture d'une sauvegarde et âge. Fonctions pures.
import type { PrixNote, Tarif } from './model.ts';
import { ajouterMois, aujourdhuiLocal } from './restriction.ts';
import { formatEuros } from './format.ts';
import { verifierTarifs } from './tarif.ts';

/** Au-delà de cet âge, un prix n'a plus de pastille, et la fiche propose de le vérifier */
export const MOIS_PRIX = 18;
export const UNE_HEURE = '1 h';
/** Durées facultatives, derrière « + Ajouter d'autres durées » ; mêmes libellés que les tarifs des sources */
export const AUTRES_DUREES = ['30 min', '2 h', '3 h', '4 h', '10 h', '24 h', 'Nuit'] as const;
/** Prix maximal accepté (€) ; bien avant, un avertissement qui n'empêche pas d'enregistrer */
export const PRIX_MAX = 999;
const PRIX_ETONNANT = { heure: 50, autre: 150 };
export const REMARQUE_MAX = 200;

/** Ce que l'utilisateur note, tel qu'enregistré dans sa correction ; la date est à part */
export interface SaisiePrix {
  /** Prix d'une heure (€) ; 0 sans autre durée : gratuit */
  prixHeure?: number;
  /** Autres durées, dans l'ordre d'AUTRES_DUREES */
  prixDurees?: Tarif[];
  prixRemarque?: string;
}

/** Lit un prix saisi (« 2,40 », « 2.4 », « 2,40 € », « 2€40 »), arrondi au centime ; null si illisible */
export function lirePrix(saisie: string): number | null {
  const s = saisie.replace(/\s/g, '').replace(/^(\d+)€(\d{2})$/, '$1,$2').replace(/€$/, '').replace(',', '.');
  return /^(\d+\.?\d*|\.\d+)$/.test(s) ? Math.round(Number(s) * 100) / 100 : null;
}

export interface Formulaire {
  /** Texte tapé, par durée (« 1 h », « 2 h »…) */
  textes: Record<string, string>;
  gratuit: boolean;
  remarque: string;
}

/** Lit le formulaire : ce qui sera enregistré, ou les erreurs par durée (« 1 h » porte aussi celles de l'ensemble) */
export function lireFormulaire({ textes, gratuit, remarque }: Formulaire): { saisie: SaisiePrix; erreurs: Record<string, string> } {
  const erreurs: Record<string, string> = {};
  const note = remarque.trim().slice(0, REMARQUE_MAX);
  const saisie: SaisiePrix = note ? { prixRemarque: note } : {};
  if (gratuit) return { saisie: { prixHeure: 0, ...saisie }, erreurs };
  const lus: Tarif[] = [];
  for (const libelle of [UNE_HEURE, ...AUTRES_DUREES]) {
    const texte = textes[libelle]?.trim();
    if (!texte) continue;
    const prix = lirePrix(texte);
    if (prix == null) erreurs[libelle] = 'Écris un prix en euros, par exemple 2,40.';
    else if (prix > PRIX_MAX) erreurs[libelle] = 'Ce prix est trop grand.';
    else lus.push({ libelle, prix });
  }
  if (Object.keys(erreurs).length) return { saisie, erreurs };
  if (!lus.length && !note) erreurs[UNE_HEURE] = 'Indique un prix en euros, par exemple 2,40, ou coche « Gratuit ».';
  if (lus.length && lus.every((t) => t.prix === 0)) erreurs[lus[0].libelle] = 'Si le parking est gratuit, coche « Gratuit ». Sinon, ajoute une durée payante.';
  const heure = lus.find((t) => t.libelle === UNE_HEURE);
  const durees = lus.filter((t) => t !== heure);
  return { saisie: { ...(heure ? { prixHeure: heure.prix } : {}), ...(durees.length ? { prixDurees: durees } : {}), ...saisie }, erreurs };
}

/** Tous les prix, du plus court au plus long, « Nuit » à la fin */
export function tarifsDe({ prixHeure, prixDurees = [] }: SaisiePrix): Tarif[] {
  const tous = [...prixDurees, ...(prixHeure != null ? [{ libelle: UNE_HEURE, prix: prixHeure }] : [])];
  const ordre = ['30 min', UNE_HEURE, ...AUTRES_DUREES.slice(1)];
  return tous.sort((a, b) => ordre.indexOf(a.libelle) - ordre.indexOf(b.libelle));
}

/** Prix étonnant (2 h moins cher que 1 h, montant énorme) : un avertissement, jamais un refus ; null si tout va bien */
export function prixEtonnant(tarifs: Tarif[]): string | null {
  const enorme = tarifs.find((t) => t.prix > (t.libelle === UNE_HEURE || t.libelle === '30 min' ? PRIX_ETONNANT.heure : PRIX_ETONNANT.autre));
  if (enorme) return `${enorme.libelle} à ${formatEuros(enorme.prix)}`;
  return verifierTarifs({ tarifs, gratuit: null })?.raison ?? null;
}

const prixValide = (v: unknown): v is number => typeof v === 'number' && v >= 0 && v <= PRIX_MAX;

/** Relit des prix enregistrés dans une sauvegarde, sans ce qui est abîmé ; null s'il n'en reste rien */
export function lireSaisie(v: Record<string, unknown>): SaisiePrix | null {
  const lus = Array.isArray(v.prixDurees) ? (v.prixDurees as unknown[]) : [];
  const durees = AUTRES_DUREES.flatMap((libelle) => {
    const t = lus.find((x): x is Tarif => typeof x === 'object' && x !== null && (x as Tarif).libelle === libelle);
    return t && prixValide(t.prix) ? [{ libelle, prix: t.prix }] : [];
  });
  const remarque = typeof v.prixRemarque === 'string' ? v.prixRemarque.trim().slice(0, REMARQUE_MAX) : '';
  const s: SaisiePrix = {
    ...(prixValide(v.prixHeure) ? { prixHeure: v.prixHeure } : {}),
    ...(durees.length ? { prixDurees: durees } : {}),
    ...(remarque ? { prixRemarque: remarque } : {}),
  };
  return Object.keys(s).length ? s : null;
}

/** Prix noté il y a plus de 18 mois, jour pour jour, à la date du téléphone */
export const prixAncien = (le: string, aujourdhui: string = aujourdhuiLocal()): boolean => aujourdhui > ajouterMois(aujourdhuiLocal(new Date(le)), MOIS_PRIX);

/** Ce que la fiche, la carte et la Liste savent des prix notés */
export const prixNote = (s: SaisiePrix, le: string, aujourdhui?: string): PrixNote => ({
  tarifs: tarifsDe(s),
  ...(s.prixRemarque ? { remarque: s.prixRemarque } : {}),
  le,
  ...(prixAncien(le, aujourdhui) ? { ancien: true as const } : {}),
});
