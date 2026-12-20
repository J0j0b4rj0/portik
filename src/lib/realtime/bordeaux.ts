// Places libres en direct — Bordeaux Métropole (API Opendatasoft, CORS ouvert).
import type { EtatDirect } from '../model.ts';

const API = 'https://opendata.bordeaux-metropole.fr/api/explore/v2.1/catalog/datasets/st_park_p/records';

interface Ligne {
  gid: string;
  etat: string | null;
  libres: number | null;
  total: number | null;
  mdate: string | null;
}

const ETATS: Record<string, EtatDirect['etat']> = {
  LIBRE: 'ouvert',
  OUVERT: 'ouvert',
  COMPLET: 'complet',
  FERME: 'ferme',
};

/** États indexés par « gid » (clé unique de Bordeaux Métropole) */
export async function etatsBordeaux(signal?: AbortSignal): Promise<Record<string, EtatDirect>> {
  const res: Record<string, EtatDirect> = {};
  for (let offset = 0; ; offset += 100) {
    const url = `${API}?select=gid,etat,libres,total,mdate&limit=100&offset=${offset}`;
    const rep = await fetch(url, { signal });
    if (!rep.ok) throw new Error(`Places en direct indisponibles (HTTP ${rep.status})`);
    const page: { total_count: number; results: Ligne[] } = await rep.json();
    for (const l of page.results) {
      res[l.gid] = {
        libres: l.libres,
        total: l.total,
        etat: ETATS[l.etat ?? ''] ?? 'inconnu',
        date: l.mdate,
      };
    }
    if (offset + 100 >= page.total_count || !page.results.length) break;
  }
  return res;
}
