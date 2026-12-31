// Appels à l'API 0.6 d'OpenStreetMap : lire un objet, ouvrir et fermer un groupe de modifications (changeset),
// envoyer un objet modifié. Lecture en JSON ; l'écriture n'accepte que du XML. Le serveur est toujours passé
// en paramètre : seul le serveur de test est branché (config.ts).
import type { ServeurOsm } from './config.ts';
import type { JetonOsm } from './connexion.ts';

export type TypeObjet = 'node' | 'way' | 'relation';

export interface MembreOsm {
  type: TypeObjet;
  ref: number;
  role: string;
}

/** Objet OSM tel que l'API le renvoie (version courante) */
export interface ObjetOsm {
  type: TypeObjet;
  id: number;
  version: number;
  /** Groupe de modifications de la dernière version */
  changeset: number;
  tags: Record<string, string>;
  lat?: number;
  lon?: number;
  /** Nœuds d'un chemin, dans l'ordre */
  nodes?: number[];
  /** Membres d'une relation, dans l'ordre */
  members?: MembreOsm[];
  timestamp?: string;
}

/** Groupe de modifications relu après l'envoi */
export interface GroupeOsm {
  id: number;
  /** Pseudo du contributeur */
  user: string | null;
  open: boolean;
  tags: Record<string, string>;
}

/** Erreur de l'API : statut HTTP, ou null si la requête n'a pas abouti (réseau) */
export class ErreurOsm extends Error {
  readonly statut: number | null;
  constructor(statut: number | null, message: string) {
    super(message);
    this.name = 'ErreurOsm';
    this.statut = statut;
  }
}

type Fetch = typeof fetch;

/** « node/123 » → type et identifiant, ou null si la référence n'est pas celle d'un objet OSM */
export function lireRef(ref: string): { type: TypeObjet; id: number } | null {
  const m = /^(node|way|relation)\/(\d+)$/.exec(ref);
  return m ? { type: m[1] as TypeObjet, id: Number(m[2]) } : null;
}

export const refObjet = (o: Pick<ObjetOsm, 'type' | 'id'>) => `${o.type}/${o.id}`;

async function appeler(requete: Fetch, url: string, init: RequestInit = {}): Promise<Response> {
  let rep: Response;
  try {
    // Jamais de réponse en cache : la relecture doit voir la version du moment
    rep = await requete(url, { cache: 'no-store', ...init });
  } catch {
    throw new ErreurOsm(null, 'Pas de réseau.');
  }
  if (!rep.ok) {
    const detail = (await rep.text().catch(() => '')).trim().slice(0, 300);
    throw new ErreurOsm(rep.status, detail || `erreur ${rep.status}`);
  }
  return rep;
}

const api = (serveur: ServeurOsm) => `${serveur.url}/api/0.6`;

const enTetesEcriture = (jeton: JetonOsm) => ({
  Authorization: `Bearer ${jeton.valeur}`,
  'Content-Type': 'text/xml; charset=utf-8',
});

function verifierRef(ref: string): { type: TypeObjet; id: number } {
  const r = lireRef(ref);
  if (!r) throw new Error(`Référence OSM invalide : ${ref}`);
  return r;
}

/** Relit la version courante d'un objet (sans jeton : la lecture est publique) */
export async function lireObjet(serveur: ServeurOsm, ref: string, requete: Fetch = fetch): Promise<ObjetOsm> {
  const { type, id } = verifierRef(ref);
  const rep = await appeler(requete, `${api(serveur)}/${type}/${id}.json`);
  const corps = (await rep.json().catch(() => null)) as { elements?: ObjetOsm[] } | null;
  const objet = corps?.elements?.find((e) => e.type === type && e.id === id);
  if (!objet || typeof objet.version !== 'number') throw new ErreurOsm(rep.status, 'Réponse illisible.');
  return { ...objet, tags: objet.tags ?? {} };
}

/** Un objet et ses nœuds (chemin, relation) : pour placer les parkings de test sur la carte */
export async function lireObjetComplet(serveur: ServeurOsm, ref: string, requete: Fetch = fetch): Promise<ObjetOsm[]> {
  const { type, id } = verifierRef(ref);
  const chemin = type === 'node' ? `${type}/${id}.json` : `${type}/${id}/full.json`;
  const corps = (await (await appeler(requete, `${api(serveur)}/${chemin}`)).json().catch(() => null)) as {
    elements?: ObjetOsm[];
  } | null;
  return (corps?.elements ?? []).map((e) => ({ ...e, tags: e.tags ?? {} }));
}

/** Relit un groupe de modifications (le pseudo du contributeur y figure) */
export async function lireGroupe(serveur: ServeurOsm, id: number, requete: Fetch = fetch): Promise<GroupeOsm> {
  const rep = await appeler(requete, `${api(serveur)}/changeset/${id}.json`);
  const corps = (await rep.json().catch(() => null)) as { changeset?: Partial<GroupeOsm> } | null;
  const g = corps?.changeset;
  if (!g || g.id !== id) throw new ErreurOsm(rep.status, 'Réponse illisible.');
  return { id, user: typeof g.user === 'string' ? g.user : null, open: !!g.open, tags: g.tags ?? {} };
}

/** Échappe une valeur pour un attribut XML (les retours à la ligne sont gardés tels quels) */
export function echapperXml(s: string): string {
  return s
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;')
    .replace(/\t/g, '&#9;')
    .replace(/\n/g, '&#10;')
    .replace(/\r/g, '&#13;');
}

const tagsXml = (tags: Record<string, string>) =>
  Object.entries(tags)
    .map(([k, v]) => `<tag k="${echapperXml(k)}" v="${echapperXml(v)}"/>`)
    .join('');

const ENTETE_XML = '<?xml version="1.0" encoding="UTF-8"?>';

/** Corps de création d'un groupe de modifications */
export function xmlGroupe(tags: Record<string, string>): string {
  return `${ENTETE_XML}<osm><changeset>${tagsXml(tags)}</changeset></osm>`;
}

/**
 * Représentation complète d'un objet pour l'envoi : l'API remplace tout l'objet, donc toutes ses étiquettes,
 * les nœuds d'un chemin et les membres d'une relation sont repris, dans l'ordre.
 */
export function xmlObjet(o: ObjetOsm, groupe: number): string {
  let attributs = `id="${o.id}" version="${o.version}" changeset="${groupe}"`;
  let enfants = '';
  if (o.type === 'node') {
    if (o.lat == null || o.lon == null) throw new Error('Nœud sans coordonnées.');
    // 7 décimales, comme la base d'OSM (jamais de notation « 1e-7 »)
    attributs += ` lat="${o.lat.toFixed(7)}" lon="${o.lon.toFixed(7)}"`;
  } else if (o.type === 'way') {
    if (!o.nodes?.length) throw new Error('Chemin sans nœuds.');
    enfants = o.nodes.map((n) => `<nd ref="${n}"/>`).join('');
  } else {
    enfants = (o.members ?? []).map((m) => `<member type="${m.type}" ref="${m.ref}" role="${echapperXml(m.role)}"/>`).join('');
  }
  return `${ENTETE_XML}<osm><${o.type} ${attributs}>${enfants}${tagsXml(o.tags)}</${o.type}></osm>`;
}

const entier = (texte: string): number => {
  const n = Number(texte.trim());
  if (!Number.isInteger(n) || n <= 0) throw new ErreurOsm(200, `Réponse inattendue : ${texte.slice(0, 50)}`);
  return n;
};

/** Ouvre un groupe de modifications : renvoie son numéro */
export async function ouvrirGroupe(
  serveur: ServeurOsm,
  jeton: JetonOsm,
  tags: Record<string, string>,
  requete: Fetch = fetch,
): Promise<number> {
  const rep = await appeler(requete, `${api(serveur)}/changeset/create`, {
    method: 'PUT',
    headers: enTetesEcriture(jeton),
    body: xmlGroupe(tags),
  });
  return entier(await rep.text());
}

/** Envoie l'objet modifié dans le groupe : renvoie sa nouvelle version */
export async function modifierObjet(
  serveur: ServeurOsm,
  jeton: JetonOsm,
  objet: ObjetOsm,
  groupe: number,
  requete: Fetch = fetch,
): Promise<number> {
  const rep = await appeler(requete, `${api(serveur)}/${objet.type}/${objet.id}`, {
    method: 'PUT',
    headers: enTetesEcriture(jeton),
    body: xmlObjet(objet, groupe),
  });
  return entier(await rep.text());
}

export async function fermerGroupe(serveur: ServeurOsm, jeton: JetonOsm, groupe: number, requete: Fetch = fetch): Promise<void> {
  await appeler(requete, `${api(serveur)}/changeset/${groupe}/close`, {
    method: 'PUT',
    headers: { Authorization: `Bearer ${jeton.valeur}` },
  });
}
