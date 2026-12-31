// Requêtes HTTP robustes pour les scripts de données (CI) :
// relances avec délai exponentiel sur 429 / 5xx / timeout, rotation de miroirs.
import { readFileSync } from 'node:fs';

const pkg = JSON.parse(readFileSync(new URL('../../package.json', import.meta.url), 'utf8'));
const depot = String(pkg.repository ?? '').replace(/^github:/, 'https://github.com/');
/** User-Agent identifiable, demandé par Overpass et Wikidata */
export const USER_AGENT = `Portik/${pkg.version} (${depot})`;

export interface OptionsRequete {
  init?: RequestInit;
  essais?: number; // nombre total de tentatives (tous miroirs confondus)
  delaiMs?: number; // délai initial entre deux tentatives
  timeoutMs?: number;
}

const attendre = (ms: number) => new Promise((r) => setTimeout(r, ms));

export const fetchJson = <T = unknown>(urls: string | string[], opts: OptionsRequete = {}): Promise<T> =>
  requete(urls, opts, 'application/json', async (rep) => (await rep.json()) as T);

/** Fichier binaire (archive ZIP) */
export const fetchOctets = (urls: string | string[], opts: OptionsRequete = {}): Promise<Buffer> =>
  requete(urls, opts, '*/*', async (rep) => Buffer.from(await rep.arrayBuffer()));

async function requete<T>(urls: string | string[], opts: OptionsRequete, accept: string, lire: (rep: Response) => Promise<T>): Promise<T> {
  const liste = Array.isArray(urls) ? urls : [urls];
  const { init = {}, essais = 6, delaiMs = 2000, timeoutMs = 120_000 } = opts;
  let derniere: unknown;
  for (let i = 0; i < essais; i++) {
    const url = liste[i % liste.length];
    try {
      const rep = await fetch(url, {
        ...init,
        headers: { 'User-Agent': USER_AGENT, Accept: accept, ...(init.headers ?? {}) },
        signal: AbortSignal.timeout(timeoutMs),
      });
      if (rep.ok) return await lire(rep);
      const corps = (await rep.text()).slice(0, 200).replace(/\s+/g, ' ');
      derniere = new Error(`HTTP ${rep.status} sur ${new URL(url).host} : ${corps}`);
      // Erreurs définitives : inutile d'insister
      if (rep.status >= 400 && rep.status < 500 && rep.status !== 429 && rep.status !== 408) throw derniere;
    } catch (e) {
      derniere = e;
      if (e instanceof Error && /^HTTP 4(?!29|08)/.test(e.message)) throw e;
    }
    const delai = delaiMs * 2 ** i * (0.75 + Math.random() / 2);
    console.warn(`  tentative ${i + 1}/${essais} échouée (${(derniere as Error)?.message ?? derniere}), nouvel essai dans ${Math.round(delai / 1000)} s`);
    if (i < essais - 1) await attendre(delai);
  }
  throw derniere;
}
