// Traitement des modèles de voitures issus de Wikidata (CC0) : conversion des
// unités, choix des libellés, dédoublonnage et format compact pour l'appli.
// Fonctions pures, testées dans tests/voitures.test.ts.

/** Ligne brute renvoyée par une requête SPARQL (valeurs déjà extraites) */
export interface LigneSparql {
  item: string; // « Q3425021 »
  relation: 'marque' | 'fabricant' | 'aucune';
  marque?: string; // Qid de la marque ou du fabricant
  marqueFr?: string;
  marqueMul?: string;
  marqueEn?: string;
  labelFr?: string;
  labelMul?: string;
  labelEn?: string;
  hauteur?: string; // valeur numérique brute
  unite?: string; // Qid de l'unité
}

/** Modèle consolidé, une entrée par modèle Wikidata */
export interface Modele {
  id: string;
  nom: string;
  marque: string | null;
  hauteurMm: number | null;
  /** Origine de la hauteur : Wikidata (par défaut) ou fichier de compléments */
  source?: 'wikidata' | 'complement';
}

/** Format du fichier data/voitures-wikidata.json (une entrée par ligne, diffs lisibles) */
export interface LigneBrute {
  modele: string; // URL Wikidata
  modeleLabel: string;
  marque: string | null;
  hauteur_mm: string | null;
}

/** Format compact servi à l'appli : public/data/voitures.json */
export interface VoituresCompact {
  version: 1;
  genere: string;
  source: string;
  licence: string;
  marques: string[];
  /**
   * [indice de marque (-1 si inconnue), nom, hauteur en mm ou null, identifiant, 1 si hauteur issue des compléments]
   * L'identifiant est le Qid Wikidata, suivi de « :version » pour une version (« Q118221446:fourgon-h2 »).
   */
  modeles: ([number, string, number | null, string] | [number, string, number | null, string, 1])[];
}

export const HAUTEUR_MIN_MM = 800;
export const HAUTEUR_MAX_MM = 4500;

const UNITES_MM: Record<string, number> = {
  Q174789: 1, // millimètre
  Q174728: 10, // centimètre
  Q11573: 1000, // mètre
  Q218593: 25.4, // pouce
  Q3710: 304.8, // pied
};

/** Convertit une hauteur Wikidata en mm ; null si l'unité est inconnue ou la valeur aberrante */
export function enMillimetres(valeur: string | undefined, unite: string | undefined): number | null {
  if (valeur == null) return null;
  const v = Number(valeur);
  if (!Number.isFinite(v) || v <= 0) return null;
  let mm: number;
  if (unite && UNITES_MM[unite]) mm = v * UNITES_MM[unite];
  // Sans unité (Q199 « 1 ») : on devine d'après l'ordre de grandeur
  else if (v >= HAUTEUR_MIN_MM && v <= HAUTEUR_MAX_MM) mm = v;
  else if (v >= HAUTEUR_MIN_MM / 1000 && v <= HAUTEUR_MAX_MM / 1000) mm = v * 1000;
  else return null;
  mm = Math.round(mm);
  return mm >= HAUTEUR_MIN_MM && mm <= HAUTEUR_MAX_MM ? mm : null;
}

const premier = (...v: (string | undefined)[]) => v.find((x) => x && x.trim())?.trim();

/** Éléments (modèles et marques) sans libellé en français, « mul » ou anglais */
export function qidsSansLibelle(lignes: LigneSparql[]): string[] {
  const res = new Set<string>();
  for (const l of lignes) {
    if (!premier(l.labelFr, l.labelMul, l.labelEn)) res.add(l.item);
    if (l.marque && !premier(l.marqueFr, l.marqueMul, l.marqueEn)) res.add(l.marque);
  }
  return [...res].sort();
}

/**
 * Regroupe les lignes par modèle : plus grande hauteur, libellé fr > mul > en
 * (puis libellé de secours dans une autre langue), marque (P1716) préférée au fabricant (P176).
 */
export function consolider(lignes: LigneSparql[], secours: Map<string, string> = new Map()): Modele[] {
  type Acc = Modele & { relationMarque: LigneSparql['relation'] };
  const parId = new Map<string, Acc>();
  const rang = { marque: 0, fabricant: 1, aucune: 2 };
  for (const l of lignes) {
    const nom = premier(l.labelFr, l.labelMul, l.labelEn, secours.get(l.item));
    let m = parId.get(l.item);
    if (!m) {
      if (!nom) continue; // sans aucun libellé : inexploitable
      m = { id: l.item, nom, marque: null, hauteurMm: null, relationMarque: 'aucune' };
      parId.set(l.item, m);
    }
    const marque = premier(l.marqueFr, l.marqueMul, l.marqueEn, l.marque ? secours.get(l.marque) : undefined);
    if (marque && rang[l.relation] < rang[m.relationMarque]) {
      m.marque = marque;
      m.relationMarque = l.relation;
    }
    const h = enMillimetres(l.hauteur, l.unite);
    if (h != null && (m.hauteurMm == null || h > m.hauteurMm)) m.hauteurMm = h;
  }
  return [...parId.values()].map(({ relationMarque: _r, ...m }) => m);
}

const normaliser = (s: string) =>
  s
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();

/**
 * Dédoublonne les modèles portant la même marque et le même nom
 * (plusieurs éléments Wikidata pour un même modèle) en gardant la plus grande hauteur.
 */
export function dedoublonner(modeles: Modele[]): Modele[] {
  const parCle = new Map<string, Modele>();
  for (const m of modeles) {
    const cle = `${normaliser(m.marque ?? '')}|${normaliser(m.nom)}`;
    const deja = parCle.get(cle);
    if (!deja || (m.hauteurMm ?? -1) > (deja.hauteurMm ?? -1)) parCle.set(cle, m);
  }
  return trier([...parCle.values()]);
}

export function trier(modeles: Modele[]): Modele[] {
  return modeles.sort(
    (a, b) =>
      (a.marque ?? '￿').localeCompare(b.marque ?? '￿', 'fr') ||
      a.nom.localeCompare(b.nom, 'fr') ||
      a.id.localeCompare(b.id),
  );
}

export function versBrut(modeles: Modele[]): LigneBrute[] {
  return modeles.map((m) => ({
    modele: `http://www.wikidata.org/entity/${m.id}`,
    modeleLabel: m.nom,
    marque: m.marque,
    hauteur_mm: m.hauteurMm == null ? null : String(m.hauteurMm),
  }));
}

export function depuisBrut(lignes: LigneBrute[]): Modele[] {
  return lignes.map((l) => ({
    id: l.modele.split('/').pop()!,
    nom: l.modeleLabel,
    marque: l.marque ?? null,
    hauteurMm: l.hauteur_mm == null ? null : Number(l.hauteur_mm),
  }));
}

/** Une entrée par ligne : les Pull Requests mensuelles restent lisibles */
export function serialiserBrut(lignes: LigneBrute[]): string {
  return '[\n' + lignes.map((l) => JSON.stringify(l)).join(',\n') + '\n]\n';
}

export function compacter(modeles: Modele[], genere: string): VoituresCompact {
  const marques = [...new Set(modeles.map((m) => m.marque).filter((m): m is string => !!m))].sort((a, b) =>
    a.localeCompare(b, 'fr'),
  );
  const indice = new Map(marques.map((m, i) => [m, i]));
  return {
    version: 1,
    genere,
    source: 'Wikidata',
    licence: 'CC0 1.0',
    marques,
    modeles: modeles.map((m) => {
      const base: [number, string, number | null, string] = [m.marque ? indice.get(m.marque)! : -1, m.nom, m.hauteurMm, m.id];
      return m.source === 'complement' ? [...base, 1] : base;
    }),
  };
}

export interface Ecarts {
  ajoutes: number;
  retires: number;
  hauteursModifiees: number;
  hauteursAjoutees: number;
}

/** Compare deux extractions (pour le texte de la Pull Request mensuelle) */
export function comparer(avant: Modele[], apres: Modele[]): Ecarts {
  const a = new Map(avant.map((m) => [m.id, m]));
  const b = new Map(apres.map((m) => [m.id, m]));
  const e: Ecarts = { ajoutes: 0, retires: 0, hauteursModifiees: 0, hauteursAjoutees: 0 };
  for (const [id, m] of b) {
    const p = a.get(id);
    if (!p) e.ajoutes++;
    else if (p.hauteurMm == null && m.hauteurMm != null) e.hauteursAjoutees++;
    else if (p.hauteurMm != null && m.hauteurMm != null && p.hauteurMm !== m.hauteurMm) e.hauteursModifiees++;
  }
  for (const id of a.keys()) if (!b.has(id)) e.retires++;
  return e;
}
