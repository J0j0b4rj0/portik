// Jeton OpenStreetMap et demande de connexion en cours, rangés dans une base à part des données personnelles
// (garage, favoris, corrections) : jamais dans la sauvegarde exportée, effacés d'un coup en quittant le mode
// test. Le mode test lui-même n'est qu'un réglage, pour que la base ne soit créée qu'une fois activé.
import { deleteDB, openDB, type DBSchema, type IDBPDatabase } from 'idb';
import type { DemandeConnexion, JetonOsm } from './connexion.ts';
import { ecrireReglage, lireReglage } from '../stockage.ts';

interface SchemaOsm extends DBSchema {
  /** Clés « jeton » et « demande » */
  compte: { key: string; value: JetonOsm | DemandeConnexion };
}

/** Base du serveur de test : celle du vrai serveur portera un autre nom */
const NOM_BASE_TEST = 'portik-osm-test';
const CLE_MODE_TEST = 'osmModeTest';

let base: Promise<IDBPDatabase<SchemaOsm>> | null = null;

function ouvrir(): Promise<IDBPDatabase<SchemaOsm>> {
  base ??= openDB<SchemaOsm>(NOM_BASE_TEST, 1, {
    upgrade(db) {
      db.createObjectStore('compte');
    },
  });
  return base;
}

export const modeTestActif = async () => (await lireReglage<boolean>(CLE_MODE_TEST)) === true;

export const activerModeTest = () => ecrireReglage(CLE_MODE_TEST, true);

/** Quitte le mode test : réglage retiré, jeton et demande effacés */
export async function effacerModeTest(): Promise<void> {
  await ecrireReglage(CLE_MODE_TEST, null);
  if (base) (await base).close();
  base = null;
  await deleteDB(NOM_BASE_TEST);
}

export const lireJeton = async () => (await (await ouvrir()).get('compte', 'jeton')) as JetonOsm | undefined;
export const ecrireJeton = async (j: JetonOsm) => void (await (await ouvrir()).put('compte', j, 'jeton'));
export const effacerJeton = async () => (await ouvrir()).delete('compte', 'jeton');

export const ecrireDemande = async (d: DemandeConnexion) => void (await (await ouvrir()).put('compte', d, 'demande'));

/** Lit la demande en cours et l'efface : un retour d'OSM ne sert qu'une fois */
export async function prendreDemande(): Promise<DemandeConnexion | undefined> {
  const db = await ouvrir();
  const d = (await db.get('compte', 'demande')) as DemandeConnexion | undefined;
  await db.delete('compte', 'demande');
  return d;
}
