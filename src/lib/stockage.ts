// Données personnelles, stockées uniquement sur le téléphone (IndexedDB).
// Rien n'est envoyé à un serveur.
import { openDB, type DBSchema, type IDBPDatabase } from 'idb';
import type { Vehicule } from './vehicule.ts';

interface SchemaPortik extends DBSchema {
  vehicules: { key: string; value: Vehicule };
  /** Préférences simples (véhicule actif…) */
  reglages: { key: string; value: unknown };
  /** Étape 3 : parkings et villes favoris */
  favoris: { key: string; value: { id: string; type: 'parking' | 'ville'; [champ: string]: unknown } };
}

const NOM_BASE = 'portik';
const VERSION_BASE = 1;

let base: Promise<IDBPDatabase<SchemaPortik>> | null = null;

function ouvrir(): Promise<IDBPDatabase<SchemaPortik>> {
  base ??= openDB<SchemaPortik>(NOM_BASE, VERSION_BASE, {
    upgrade(db) {
      // Version 1 : création des magasins. Les versions suivantes ajouteront
      // ici leurs migrations, sans jamais effacer les données existantes.
      db.createObjectStore('vehicules', { keyPath: 'id' });
      db.createObjectStore('reglages');
      db.createObjectStore('favoris', { keyPath: 'id' });
    },
  });
  return base;
}

export async function listerVehicules(): Promise<Vehicule[]> {
  const v = await (await ouvrir()).getAll('vehicules');
  return v.sort((a, b) => a.ajouteLe.localeCompare(b.ajouteLe));
}

export async function enregistrerVehicule(v: Vehicule): Promise<void> {
  // Copie simple : IndexedDB refuse les objets réactifs (proxys) de Svelte
  await (await ouvrir()).put('vehicules', JSON.parse(JSON.stringify(v)));
}

export async function supprimerVehicule(id: string): Promise<void> {
  await (await ouvrir()).delete('vehicules', id);
}

export async function lireReglage<T>(cle: string): Promise<T | undefined> {
  return (await (await ouvrir()).get('reglages', cle)) as T | undefined;
}

export async function ecrireReglage(cle: string, valeur: unknown): Promise<void> {
  const db = await ouvrir();
  if (valeur === undefined || valeur === null) await db.delete('reglages', cle);
  else await db.put('reglages', valeur, cle);
}

/**
 * Demande au navigateur de ne pas effacer nos données en cas de manque de place.
 * Accordé d'office ou selon l'usage (appli installée, site souvent visité).
 */
export async function demanderPersistance(): Promise<boolean> {
  try {
    if (await navigator.storage?.persisted?.()) return true;
    return (await navigator.storage?.persist?.()) ?? false;
  } catch {
    return false;
  }
}

export async function estPersistant(): Promise<boolean | null> {
  try {
    return (await navigator.storage?.persisted?.()) ?? null;
  } catch {
    return null;
  }
}
