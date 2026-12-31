// Visite des sites des parkings : une page à la fois par site, avec une pause, plusieurs sites en même temps.
import { genreDePage, observerErreur, observerStatut, type Observation } from './regles.ts';

/** Nom neutre, sans lien vers une personne */
const AGENT = 'Mozilla/5.0 (compatible; VerificateurLiens/1.0)';
const SITES_EN_MEME_TEMPS = 16;
const PAUSE_MS = 700;
const DELAI_MS = 20_000;
/** Au-delà, la suite de la page n'est pas lue */
const TAILLE_MAX = 3_000_000;

const attendre = (ms: number) => new Promise((ok) => setTimeout(ok, ms));

async function lireDebut(rep: Response): Promise<string> {
  const morceaux: Uint8Array[] = [];
  let taille = 0;
  for await (const m of rep.body ?? []) {
    morceaux.push(m);
    if ((taille += m.length) > TAILLE_MAX) break;
  }
  return Buffer.concat(morceaux).toString('utf8');
}

async function visiter(url: string): Promise<Observation> {
  try {
    const rep = await fetch(url, {
      headers: { 'User-Agent': AGENT, Accept: 'text/html,*/*;q=0.8', 'Accept-Language': 'fr' },
      signal: AbortSignal.timeout(DELAI_MS),
    });
    const etat = observerStatut(rep.status);
    if (etat !== 'vivant') {
      await rep.body?.cancel();
      return { etat, detail: `HTTP ${rep.status}` };
    }
    return { etat, genre: genreDePage(rep.url || url, await lireDebut(rep)) };
  } catch (e) {
    const code = ((e as Error).cause as { code?: string } | undefined)?.code;
    return { etat: observerErreur(code), detail: code ?? (e as Error).name };
  }
}

/** Une seconde chance avant de dire qu'un lien est mort ou muet */
async function visiterDeuxFois(url: string): Promise<Observation> {
  const o = await visiter(url);
  if (o.etat === 'vivant' || o.etat === 'bloque') return o;
  await attendre(3000);
  return visiter(url);
}

export async function visiterTous(urls: string[]): Promise<Map<string, Observation>> {
  // « page#parking-1 » et « page#parking-2 » : une seule visite
  const sansAncre = (u: string) => u.replace(/#.*$/, '');
  const parSite = new Map<string, string[]>();
  for (const u of new Set(urls.map(sansAncre))) {
    const site = new URL(u).hostname;
    (parSite.get(site) ?? parSite.set(site, []).get(site)!).push(u);
  }
  // Les sites aux nombreuses pages d'abord : ils durent le plus longtemps
  const file = [...parSite.values()].sort((a, b) => b.length - a.length);
  const resultat = new Map<string, Observation>();
  const ouvrier = async () => {
    for (let site = file.shift(); site; site = file.shift())
      for (const u of site) {
        resultat.set(u, await visiterDeuxFois(u));
        await attendre(PAUSE_MS);
      }
  };
  await Promise.all(Array.from({ length: SITES_EN_MEME_TEMPS }, ouvrier));
  return new Map(urls.map((u) => [u, resultat.get(sansAncre(u))!]));
}
