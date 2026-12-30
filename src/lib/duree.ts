// Durée de stationnement maximale (`maxstay` d'OpenStreetMap) en français, et arrêts minute. Fonctions pures.
import type { Parking } from './model.ts';

/** En dessous (min), on ne peut pas vraiment se garer : parking en bas de son groupe */
export const DUREE_COURTE_MIN = 60;

export interface DureeLimitee {
  /** Limite en minutes ; null : connue seulement comme « arrêt minute », ou sans unité dans OSM */
  minutes: number | null;
  /** Arrêt minute ou moins d'une heure */
  courte: boolean;
  /** « 30 min », « 2 h », « 7 jours », « arrêt minute », « durée limitée » */
  texte: string;
}

/** Formules explicites seulement : « PA minute & P1 Premium » ou « courte et longue durée » n'en sont pas */
const ARRET_MINUTE = /arr[êe]ts?[ -]minute|d[ée]poses?[ -]minute|^parking minute$|kiss\s*(&|and|et)\s*(fly|ride|rail)/i;
const LONGUE_DUREE = /longue dur[ée]e/i;
/** Pas « m » seul : « 1,90 m », une hauteur saisie au mauvais endroit, existe */
const UNITES: Record<string, number> = { min: 1, mins: 1, minute: 1, minutes: 1, h: 60, hour: 60, hours: 60, d: 1440, day: 1440, days: 1440 };
const SANS_LIMITE = /^(no|none|unlimited|unrestricted)$/i;

function minutesDe(maxstay: string): number | null {
  const m = /^(\d+(?:[.,]\d+)?)\s*([a-z]+)$/i.exec(maxstay.trim());
  const unite = m && UNITES[m[2].toLowerCase()];
  const n = m && unite ? Math.round(Number(m[1].replace(',', '.')) * unite) : 0;
  return n > 0 ? n : null;
}

export function formatDuree(minutes: number): string {
  if (minutes < 60) return `${minutes} min`;
  if (minutes > 2880 && minutes % 1440 === 0) return `${minutes / 1440} jours`;
  const reste = minutes % 60;
  return `${Math.floor(minutes / 60)} h${reste ? ` ${String(reste).padStart(2, '0')}` : ''}`;
}

/** Limite de durée du parking ; null : aucune connue, ou une valeur incompréhensible */
export function dureeLimitee(p: Pick<Parking, 'nom' | 'dureeMax'>): DureeLimitee | null {
  const brut = p.dureeMax?.trim() ?? '';
  const minutes = minutesDe(brut);
  if (minutes != null) return { minutes, courte: minutes < DUREE_COURTE_MIN, texte: formatDuree(minutes) };
  if (SANS_LIMITE.test(brut)) return null;
  if (brut === 'load-unload' || (ARRET_MINUTE.test(p.nom) && !LONGUE_DUREE.test(p.nom))) return { minutes: null, courte: true, texte: 'arrêt minute' };
  // « 48 » : heures ou minutes, OSM ne le dit pas
  return Number(brut) > 0 ? { minutes: null, courte: false, texte: 'durée limitée' } : null;
}
