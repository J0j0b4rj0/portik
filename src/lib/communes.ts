// Recherche d'une ville parmi les communes de métropole. Fonctions pures ; chargement : communes.svelte.ts.

export interface FichierCommunes {
  version: 1;
  /** Date des données (AAAA-MM-JJ) */
  recupere: string;
  departements: Record<string, string>;
  /** Une ligne par commune, la plus peuplée d'abord : « nom;département;latitude;longitude » */
  communes: string;
}

export interface Commune {
  nom: string;
  /** Code et nom du département : plus de 2 000 communes ont le même nom qu'une autre */
  dep: string;
  departement: string;
  lat: number;
  lon: number;
}

export interface CommuneCherchable extends Commune {
  /** Nom normalisé, une espace devant chaque mot : « saint-Étienne » donne « saint etienne » précédé d'une espace */
  cle: string;
  /** Le même sans espaces : « laigle » trouve « L'Aigle » */
  colle: string;
}

/** Sans accents, ligatures, tirets ni apostrophes, « St » et « Ste » en toutes lettres */
export function normaliserVille(s: string): string {
  return s
    .toLowerCase()
    .replace(/œ/g, 'oe')
    .replace(/æ/g, 'ae')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()
    .replace(/\bst\b/g, 'saint')
    .replace(/\bste\b/g, 'sainte');
}

export function decoderCommunes(f: FichierCommunes): CommuneCherchable[] {
  return f.communes.split('\n').map((ligne) => {
    const [nom, dep, lat, lon] = ligne.split(';');
    const cle = ' ' + normaliserVille(nom);
    return { nom, dep, departement: f.departements[dep] ?? dep, lat: +lat, lon: +lon, cle, colle: cle.replaceAll(' ', '') };
  });
}

/** En dessous, trop de communes correspondent */
export const MIN_LETTRES = 2;

/**
 * Communes dont le nom contient tous les mots cherchés, chacun au début d'un mot (« rochelle » trouve « La
 * Rochelle »). Le numéro du département précise (« saint denis 93 »). D'abord le nom exact, puis les noms qui
 * commencent par le texte, puis les autres ; à égalité, la plus peuplée.
 */
export const chercherCommunes = (communes: CommuneCherchable[], texte: string, max: number): Commune[] =>
  classerCommunes(communes, texte).flat().slice(0, max);

/** Communes de ce nom exactement, aux accents et tirets près ; plusieurs si elles ont des homonymes */
export const communesExactes = (communes: CommuneCherchable[], texte: string): Commune[] => classerCommunes(communes, texte)[0] ?? [];

function classerCommunes(communes: CommuneCherchable[], texte: string): CommuneCherchable[][] {
  const q = normaliserVille(texte);
  if (q.length < MIN_LETTRES) return [];
  const colle = q.replaceAll(' ', '');
  const mots = q.split(' ');
  // « 93 », « 2a » : le département, seulement s'il accompagne un nom
  const estDep = (m: string) => mots.length > 1 && /^(\d\d|2[ab])$/.test(m);
  const deps = mots.filter(estDep);
  const noms = mots.filter((m) => !estDep(m)).map((m) => ' ' + m);
  const debut = noms.join('');
  const rangs: [CommuneCherchable[], CommuneCherchable[], CommuneCherchable[]] = [[], [], []];
  for (const c of communes) {
    if (deps.length && !deps.includes(c.dep.toLowerCase())) continue;
    if (c.cle === debut || c.colle === colle) rangs[0].push(c);
    else if (c.cle.startsWith(debut) || c.colle.startsWith(colle)) rangs[1].push(c);
    else if (noms.every((m) => c.cle.includes(m))) rangs[2].push(c);
  }
  return rangs;
}
