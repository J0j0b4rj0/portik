// Carreaux de la France chargés sur le téléphone : ceux qu'on regarde, et ceux des favoris et des corrections.
import { preparerCarreau, type IndexFrance } from './carreaux.ts';
import type { Parking } from './model.ts';

const DOSSIER = './data/france';
/** Carreaux gardés en mémoire au-delà de ceux qui servent : revenir sur ses pas est immédiat */
const MAX_EN_RESERVE = 12;

class France {
  /** null : pas encore lu, ou illisible (hors ligne à la première ouverture, données pas encore publiées) */
  index = $state.raw<IndexFrance | null>(null);
  carreaux = $state.raw<ReadonlyMap<string, Parking[]>>(new Map());
  /** Un carreau affiché n'a pas pu être chargé */
  echec = $state(false);
}
export const france = new France();

const enCours = new Map<string, Promise<void>>();
/** Carreaux qui servent en ce moment, les derniers demandés */
let utiles: string[] = [];
let refsBordeaux: ReadonlySet<string> = new Set();

export async function chargerIndexFrance(bordeaux: Parking[]): Promise<void> {
  if (bordeaux.length) refsBordeaux = new Set(bordeaux.flatMap((p) => p.sources.filter((s) => s.id === 'osm').map((s) => s.ref)));
  if (france.index) return;
  try {
    const rep = await fetch(`${DOSSIER}/index.json`);
    if (!rep.ok) return;
    const index = (await rep.json()) as IndexFrance;
    if (index.version === 1 && Array.isArray(index.carreaux)) france.index = index;
  } catch {
    // Hors ligne et jamais lu : Bordeaux reste utilisable, nouvel essai au retour du réseau
  }
}

/** Version déjà vue d'un carreau, quand la nouvelle ne peut pas être téléchargée */
async function dejaVu(url: string): Promise<Response | null> {
  try {
    return (await (await caches.open('portik-carreaux')).matchAll(url, { ignoreSearch: true })).at(-1) ?? null;
  } catch {
    return null;
  }
}

async function charger(id: string, empreinte: string): Promise<void> {
  const url = `${DOSSIER}/${id}.json`;
  // L'empreinte dans l'adresse : un carreau gardé hors ligne n'est retéléchargé que s'il a changé
  const reseau = await fetch(`${url}?v=${empreinte}`).catch(() => null);
  const rep = reseau?.ok ? reseau : await dejaVu(url);
  if (!rep) throw new Error(`Carreau ${id} indisponible`);
  const { parkings } = (await rep.json()) as { parkings: Parking[] };
  const suite = new Map(france.carreaux);
  suite.set(id, preparerCarreau(parkings, refsBordeaux));
  // Les plus anciens laissent la place, jamais ceux qui servent
  const reserve = [...suite.keys()].filter((c) => c !== id && !utiles.includes(c));
  for (const c of reserve.slice(0, Math.max(0, reserve.length - MAX_EN_RESERVE))) suite.delete(c);
  france.carreaux = suite;
}

/** Charge les carreaux qui manquent ; ceux déjà chargés ou en cours ne sont pas redemandés */
export async function demanderCarreaux(ids: string[]): Promise<void> {
  const { index } = france;
  if (!index) return;
  utiles = ids;
  const resultats = await Promise.allSettled(
    ids
      .filter((id) => !france.carreaux.has(id))
      .map((id) => {
        const deja = enCours.get(id);
        if (deja) return deja;
        const p = charger(id, index.carreaux.find((c) => c.id === id)!.empreinte).finally(() => enCours.delete(id));
        enCours.set(id, p);
        return p;
      }),
  );
  // Une demande plus récente donnera son propre résultat
  if (utiles === ids) france.echec = resultats.some((r) => r.status === 'rejected');
}
