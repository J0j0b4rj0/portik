// Données personnelles, stockées uniquement sur le téléphone (IndexedDB).
// Rien n'est envoyé à un serveur.
import { openDB, type DBSchema, type IDBPDatabase } from 'idb';
import type { Vehicule } from './vehicule.ts';
import type { Correction } from './corrections.ts';
import type { Favori } from './favoris.ts';
import type { Donnees } from './sauvegarde.ts';
import { lireVille, type Ville } from './villes.ts';

interface SchemaPortik extends DBSchema {
  vehicules: { key: string; value: Vehicule };
  /** Préférences simples (véhicule actif…) */
  reglages: { key: string; value: unknown };
  /** Parkings favoris (table créée dès la version 1 de la base) */
  favoris: { key: string; value: Favori };
  /** Hauteurs corrigées et parkings masqués par l'utilisateur */
  corrections: { key: string; value: Correction };
}

const NOM_BASE = 'portik';
const VERSION_BASE = 2;

let base: Promise<IDBPDatabase<SchemaPortik>> | null = null;

function ouvrir(): Promise<IDBPDatabase<SchemaPortik>> {
  base ??= openDB<SchemaPortik>(NOM_BASE, VERSION_BASE, {
    // Migrations successives : chaque version ajoute ce qui lui manque, sans
    // jamais effacer les données déjà enregistrées sur le téléphone.
    upgrade(db, ancienneVersion) {
      if (ancienneVersion < 1) {
        db.createObjectStore('vehicules', { keyPath: 'id' });
        db.createObjectStore('reglages');
        db.createObjectStore('favoris', { keyPath: 'id' });
      }
      if (ancienneVersion < 2) {
        db.createObjectStore('corrections', { keyPath: 'id' });
      }
    },
  });
  return base;
}

export async function listerCorrections(): Promise<Correction[]> {
  return (await ouvrir()).getAll('corrections');
}

export async function enregistrerCorrection(c: Correction): Promise<void> {
  await (await ouvrir()).put('corrections', JSON.parse(JSON.stringify(c)));
}

export async function supprimerCorrection(id: string): Promise<void> {
  await (await ouvrir()).delete('corrections', id);
}

export async function listerFavoris(): Promise<Favori[]> {
  return (await ouvrir()).getAll('favoris');
}

export async function enregistrerFavori(f: Favori): Promise<void> {
  await (await ouvrir()).put('favoris', JSON.parse(JSON.stringify(f)));
}

export async function supprimerFavori(id: string): Promise<void> {
  await (await ouvrir()).delete('favoris', id);
}

const CLE_ACTIF = 'vehiculeActif';
/** Villes enregistrées : une courte liste, gardée dans les réglages */
const CLE_VILLES = 'villes';

const lireVilles = (x: unknown): Ville[] => (Array.isArray(x) ? x.map(lireVille).filter((v) => v !== null) : []);

export async function listerVilles(): Promise<Ville[]> {
  return lireVilles(await lireReglage(CLE_VILLES));
}

export async function enregistrerVilles(l: Ville[]): Promise<void> {
  await ecrireReglage(CLE_VILLES, l.length ? JSON.parse(JSON.stringify(l)) : null);
}

/** Toutes les données personnelles (pour la sauvegarde) */
export async function lireTout(): Promise<Donnees> {
  const db = await ouvrir();
  return {
    vehicules: await listerVehicules(),
    vehiculeActif: ((await db.get('reglages', CLE_ACTIF)) as string | undefined) ?? null,
    favoris: await db.getAll('favoris'),
    corrections: await db.getAll('corrections'),
    villes: lireVilles(await db.get('reglages', CLE_VILLES)),
  };
}

/** Remplace toutes les données personnelles, en une seule transaction (tout ou rien) */
export async function ecrireTout(d: Donnees): Promise<void> {
  const db = await ouvrir();
  const tx = db.transaction(['vehicules', 'favoris', 'corrections', 'reglages'], 'readwrite');
  const copie = <T>(x: T): T => JSON.parse(JSON.stringify(x));
  await Promise.all([tx.objectStore('vehicules').clear(), tx.objectStore('favoris').clear(), tx.objectStore('corrections').clear()]);
  await Promise.all([
    ...d.vehicules.map((v) => tx.objectStore('vehicules').put(copie(v))),
    ...d.favoris.map((f) => tx.objectStore('favoris').put(copie(f))),
    ...d.corrections.map((c) => tx.objectStore('corrections').put(copie(c))),
    d.vehiculeActif ? tx.objectStore('reglages').put(d.vehiculeActif, CLE_ACTIF) : tx.objectStore('reglages').delete(CLE_ACTIF),
    d.villes.length ? tx.objectStore('reglages').put(copie(d.villes), CLE_VILLES) : tx.objectStore('reglages').delete(CLE_VILLES),
  ]);
  await tx.done;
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
