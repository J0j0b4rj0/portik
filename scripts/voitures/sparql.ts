// Requêtes SPARQL vers Wikidata, portables entre les services :
// pas de « SERVICE wikibase:label » (absent de QLever), préfixes explicites.
import { fetchJson } from '../lib/http.ts';
import type { LigneSparql } from './traitement.ts';

/** Services interrogés à tour de rôle en cas d'échec (502, timeout…) */
export const SERVICES = [
  'https://query.wikidata.org/sparql',
  'https://query-next.wikidata.org/sparql',
  'https://qlever.dev/api/wikidata',
];

const PREFIXES = `PREFIX wd: <http://www.wikidata.org/entity/>
PREFIX wdt: <http://www.wikidata.org/prop/direct/>
PREFIX p: <http://www.wikidata.org/prop/>
PREFIX psv: <http://www.wikidata.org/prop/statement/value/>
PREFIX wikibase: <http://wikiba.se/ontology#>
PREFIX rdfs: <http://www.w3.org/2000/01/rdf-schema#>
`;

/** Modèle d'automobile (Q3231690) et ses sous-types (générations, millésimes…) */
const MODELES = `?type wdt:P279* wd:Q3231690 .
  ?item wdt:P31 ?type .`;

const ENTITE = 'http://www.wikidata.org/entity/';

type Binding = Record<string, { value: string } | undefined>;

async function requeter(requete: string): Promise<Binding[]> {
  const rep = await fetchJson<{ results: { bindings: Binding[] } }>(SERVICES, {
    init: {
      method: 'POST',
      headers: {
        'Content-Type': 'application/x-www-form-urlencoded',
        Accept: 'application/sparql-results+json',
      },
      body: new URLSearchParams({ query: PREFIXES + requete }).toString(),
    },
    essais: 8,
    delaiMs: 3000,
    timeoutMs: 90_000,
  });
  return rep.results.bindings;
}

const qid = (v?: { value: string }) => (v?.value.startsWith(ENTITE + 'Q') ? v.value.slice(ENTITE.length) : undefined);

/** Toutes les marques (P1716) et fabricants (P176) de modèles d'automobile */
export async function listerMarques(): Promise<string[]> {
  const lignes = await requeter(`SELECT DISTINCT ?marque WHERE {
  ${MODELES}
  { ?item wdt:P1716 ?marque } UNION { ?item wdt:P176 ?marque }
}`);
  // Les valeurs « inconnue » sont des identifiants techniques (genid) : on les écarte
  return [...new Set(lignes.map((l) => qid(l.marque)).filter((q): q is string => !!q))].sort();
}

const CHAMPS = `OPTIONAL {
    ?item p:P2048 ?declaration .
    ?declaration psv:P2048 ?valeur ; wikibase:rank ?rang .
    FILTER(?rang != wikibase:DeprecatedRank)
    ?valeur wikibase:quantityAmount ?hauteur ; wikibase:quantityUnit ?unite .
  }
  OPTIONAL { ?item rdfs:label ?labelFr FILTER(LANG(?labelFr) = "fr") }
  OPTIONAL { ?item rdfs:label ?labelMul FILTER(LANG(?labelMul) = "mul") }
  OPTIONAL { ?item rdfs:label ?labelEn FILTER(LANG(?labelEn) = "en") }`;

function versLigne(b: Binding, relation: LigneSparql['relation']): LigneSparql | null {
  const item = qid(b.item);
  if (!item) return null;
  return {
    item,
    relation,
    marque: qid(b.marque),
    marqueFr: b.marqueFr?.value,
    marqueMul: b.marqueMul?.value,
    marqueEn: b.marqueEn?.value,
    labelFr: b.labelFr?.value,
    labelMul: b.labelMul?.value,
    labelEn: b.labelEn?.value,
    hauteur: b.hauteur?.value,
    unite: qid(b.unite),
  };
}

/** Modèles d'un lot de marques, avec hauteur si elle existe */
export async function modelesDesMarques(marques: string[]): Promise<LigneSparql[]> {
  const lignes = await requeter(`SELECT ?item ?relation ?marque ?marqueFr ?marqueMul ?marqueEn
       ?labelFr ?labelMul ?labelEn ?hauteur ?unite WHERE {
  VALUES ?marque { ${marques.map((q) => 'wd:' + q).join(' ')} }
  ${MODELES}
  { ?item wdt:P1716 ?marque . BIND("marque" AS ?relation) }
  UNION
  { ?item wdt:P176 ?marque . BIND("fabricant" AS ?relation) }
  OPTIONAL { ?marque rdfs:label ?marqueFr FILTER(LANG(?marqueFr) = "fr") }
  OPTIONAL { ?marque rdfs:label ?marqueMul FILTER(LANG(?marqueMul) = "mul") }
  OPTIONAL { ?marque rdfs:label ?marqueEn FILTER(LANG(?marqueEn) = "en") }
  ${CHAMPS}
}`);
  return lignes
    .map((b) => versLigne(b, b.relation?.value === 'marque' ? 'marque' : 'fabricant'))
    .filter((l): l is LigneSparql => !!l);
}

/** Langues de secours (alphabet latin), par ordre de préférence */
export const LANGUES_SECOURS = ['de', 'it', 'es', 'nl', 'pt', 'pl', 'cs', 'sv', 'da', 'nb', 'fi', 'hu', 'ro', 'tr', 'id'];

/**
 * Libellés de secours pour les éléments sans nom en français, anglais ou « mul »
 * (ex. anciens modèles Opel ou NSU nommés seulement en allemand).
 */
export async function libellesSecours(qids: string[]): Promise<Map<string, string>> {
  const res = new Map<string, string>();
  const langues = LANGUES_SECOURS.map((l) => `"${l}"`).join(', ');
  for (let i = 0; i < qids.length; i += 300) {
    const lot = qids.slice(i, i + 300);
    const lignes = await requeter(`SELECT ?item ?label WHERE {
  VALUES ?item { ${lot.map((q) => 'wd:' + q).join(' ')} }
  ?item rdfs:label ?label .
  FILTER(LANG(?label) IN (${langues}))
}`);
    const rang = new Map<string, number>();
    for (const b of lignes) {
      const q = qid(b.item);
      const l = b.label as { value: string; 'xml:lang'?: string } | undefined;
      if (!q || !l) continue;
      const r = LANGUES_SECOURS.indexOf(l['xml:lang'] ?? '');
      if (r >= 0 && r < (rang.get(q) ?? Infinity)) {
        rang.set(q, r);
        res.set(q, l.value);
      }
    }
  }
  return res;
}

/** Modèles sans marque ni fabricant renseignés */
export async function modelesSansMarque(): Promise<LigneSparql[]> {
  const lignes = await requeter(`SELECT ?item ?labelFr ?labelMul ?labelEn ?hauteur ?unite WHERE {
  ${MODELES}
  FILTER NOT EXISTS { ?item wdt:P1716 ?m1 }
  FILTER NOT EXISTS { ?item wdt:P176 ?m2 }
  ${CHAMPS}
}`);
  return lignes.map((b) => versLigne(b, 'aucune')).filter((l): l is LigneSparql => !!l);
}
