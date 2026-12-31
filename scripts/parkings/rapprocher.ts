// Rapproche les fiches des villes et des gérants (sources/villes.ts) des parkings de France déjà connus d'OSM.
// Une hauteur ne passe d'une fiche à un parking que si c'est sûrement le même ; dans le doute, rien n'est complété
// ni ajouté, et le cas est dans le rapport. Entre plusieurs hauteurs, la plus basse l'emporte toujours.
import { aBordeaux } from '../../src/lib/carreaux.ts';
import { selonSource } from '../../src/lib/format.ts';
import { distance, distanceContour, type Point } from '../../src/lib/geo.ts';
import { formatHauteur } from '../../src/lib/hauteur.ts';
import type { Hauteur, Parking, Restriction } from '../../src/lib/model.ts';
import { hauteurConnue, motsPropres, nomsCompatibles, SORTIE_NOMMEE } from './france.ts';
import { memeNom, RAYON_NOM_ENTREE, repartirEntrees, type DeplacementEntree } from './merge.ts';
import { sensEntree } from './sens.ts';
import type { EntreeOSM } from './sources/osm.ts';
import type { FicheVille } from './sources/villes.ts';

/** Même nom, ou l'un contenu dans l'autre : distance max (m) entre l'entrée donnée par la fiche et le parking OSM */
export const RAYON_NOM_VILLE = 200;
/** Parking OSM sans nom : il faut être tout près, et nettement plus près que de tout autre */
export const RAYON_SANS_NOM_VILLE = 40;
/** Même endroit : le nom peut différer un peu, ou l'exploitant avoir changé, si autre chose le confirme */
export const RAYON_MEME_ENDROIT = 30;
/** Un parking de Portik à moins de cette distance, sans être sûrement le même : la fiche n'est pas ajoutée */
export const RAYON_DOUTE = 60;
/** Deux fiches du même parking, Ville de Paris et Saemes : chacune donne sa propre entrée */
export const RAYON_FICHES = 300;

export type MotifRapprochement = 'même nom' | 'nom contenu dans l’autre' | 'même endroit, même capacité' | 'sans nom dans OSM, tout près';

export interface Rapprochement {
  fiche: FicheVille;
  parking: { id: string; nom: string; lat: number; lon: number };
  motif: MotifRapprochement;
  distanceM: number;
  /** Hauteur du parking avant, et hauteur retenue */
  avant: Hauteur | null;
  apres: Hauteur | null;
  /** Avant, une hauteur était connue à une entrée au moins */
  entreeConnue: boolean;
}

export interface ResultatVilles {
  parkings: Parking[];
  rapprochements: Rapprochement[];
  nouveaux: { fiche: FicheVille; parking: Parking; voisin: { nom: string; id: string; distanceM: number } | null }[];
  douteux: { fiche: FicheVille; raison: string; voisin: { nom: string; id: string; distanceM: number; hauteur: Hauteur | null } | null }[];
  /** Réservés aux abonnés : jamais ajoutés ; `parking` s'ils sont déjà dans Portik d'après OSM */
  abonnes: { fiche: FicheVille; parking: Parking | null; distanceM: number | null }[];
  /** « Réservé aux abonnés » selon la ville, par identifiant de parking : étiquette posée par acces.ts */
  restrictions: Map<string, Restriction>;
  /** Fiches de deux sources réunies avant d'être rapprochées d'OSM */
  reunies: { garde: FicheVille; absorbe: FicheVille; distanceM: number }[];
  /** Entrées d'OSM jusque-là sans parking, rattachées à un nouveau parking d'après leur nom */
  entrees: DeplacementEntree[];
}

// ---------------------------------------------------------------------------------------------
// Hauteurs

const valeur = (h: Hauteur) => (h.sansLimite ? Infinity : (h.std ?? h.max));
const texte = (v: number) => (v === Infinity ? 'sans limite' : formatHauteur(v));

/**
 * La plus basse des hauteurs de plusieurs sources. Si elles diffèrent, la remarque les donne toutes, chacune avec sa
 * source. À hauteur égale, la première source de la liste est gardée.
 */
export function plusBasse(hauteurs: (Hauteur | null)[]): Hauteur | null {
  const connues = hauteurs.filter((h): h is Hauteur => !!h && valeur(h) != null);
  if (!connues.length) return hauteurs.find((h) => h) ?? null;
  const basse = connues.reduce((a, b) => (valeur(b)! < valeur(a)! - 0.001 ? b : a));
  if (connues.every((h) => Math.abs(valeur(h)! - valeur(basse)!) < 0.001 || valeur(h) === valeur(basse))) return basse;
  const dites = [...new Set(connues.map((h) => `${texte(valeur(h)!)} ${selonSource(h.source)}`))];
  const note = `Les sources diffèrent : ${dites.join(', ')}. La plus basse est retenue.`;
  return { ...basse, remarque: basse.remarque ? `${basse.remarque} ${note}` : note };
}

// ---------------------------------------------------------------------------------------------
// Noms

/** Mêmes écritures des deux côtés : « St » et « Saint », « 17ème » et « 17e » */
const complet = (p: { nom: string; exploitant?: string | null }) => ({
  nom: p.nom.replace(/\bSte\b\.?/gi, 'Sainte').replace(/\bSt\b\.?/gi, 'Saint').replace(/(\d)\s?[eè]me(?!\p{L})/giu, '$1e'),
  exploitant: p.exploitant,
});
const memeNomVille = (a: Parking, b: Parking) => memeNom(complet(a).nom, complet(b).nom);
const mots = (p: Parking, autre: Parking) => motsPropres(complet(p).nom, [p.exploitant, autre.exploitant]);
/** Vinci Park s'appelle Indigo depuis 2015 ; OSM garde souvent l'ancien nom */
const sigle = (s: string | null | undefined) => (s ?? '').toLowerCase().normalize('NFD').replace(/[^a-z0-9]/g, '').replace(/^vinci(park)?$/, 'indigo');
const exploitantsOpposes = (a: Parking, b: Parking) => {
  const x = sigle(a.exploitant), y = sigle(b.exploitant);
  return !!x && !!y && !x.includes(y) && !y.includes(x);
};
const capacitesOpposees = (a: Parking, b: Parking) =>
  a.capacite != null && b.capacite != null && Math.max(a.capacite, b.capacite) > 2 * Math.min(a.capacite, b.capacite);
/** À 10 % près, et assez grande pour que ce ne soit pas un hasard */
const memeCapacite = (a: Parking, b: Parking) =>
  a.capacite != null && b.capacite != null && Math.min(a.capacite, b.capacite) >= 100 && Math.abs(a.capacite - b.capacite) <= 0.1 * Math.max(a.capacite, b.capacite);

// ---------------------------------------------------------------------------------------------
// Fiches de deux sources

/**
 * Réunit la fiche de la Ville de Paris et celle de Saemes d'un même parking, chacune la hauteur la plus basse. Deux
 * fiches de même nom mais loin l'une de l'autre : l'une des deux est mal placée (Porte d'Orléans, dans le 9e chez
 * Saemes) ; celle du gérant est écartée.
 */
export function reunirFiches(fiches: FicheVille[], reunies: ResultatVilles['reunies'] = [], douteux: ResultatVilles['douteux'] = []): FicheVille[] {
  const paris = fiches.filter((f) => f.sources[0].id === 'paris').map((f) => ({ ...f, sources: [...f.sources] }));
  const autres = fiches.filter((f) => f.sources[0].id !== 'paris');
  const pris = new Set<FicheVille>();
  const paires = autres
    .flatMap((a) => paris.filter((p) => !exploitantsOpposes(a, p) && nomsCompatibles(complet(a), complet(p)) && mots(a, p).size && mots(p, a).size).map((p) => ({ a, p, exact: memeNomVille(a, p), d: distance(a.lat, a.lon, p.lat, p.lon) })))
    .sort((x, y) => Number(y.exact) - Number(x.exact) || x.d - y.d);
  for (const { a, p, exact, d } of paires) {
    if (pris.has(a) || pris.has(p)) continue;
    if (d > RAYON_FICHES) {
      if (!exact) continue;
      pris.add(a);
      if (!a.abonnes)
        douteux.push({ fiche: a, raison: `position douteuse : à ${(d / 1000).toFixed(1).replace('.', ',')} km de la fiche de la Ville de Paris du même nom`, voisin: null });
      continue;
    }
    pris.add(a);
    pris.add(p);
    reunies.push({ garde: { ...p }, absorbe: a, distanceM: Math.round(d) });
    p.hauteurs = [p.hauteur, a.hauteur].filter((h) => h != null);
    p.hauteur = plusBasse(p.hauteurs);
    p.nom = nomChoisi(p.nom, a.nom);
    p.sources.push(...a.sources);
    p.capacite ??= a.capacite;
    // La Ville renvoie parfois encore vers l'ancien exploitant (Montholon, page Indigo disparue)
    if (a.url && !p.url?.includes('saemes.fr')) p.url = a.url;
    // Dans le doute, réservé aux abonnés
    p.abonnes ||= a.abonnes;
  }
  return [...paris, ...autres.filter((a) => !pris.has(a))];
}

/** Même nom : celui du gérant a ses accents et ses tirets (« Les Halles-Saint Eustache ») ; sinon celui de la ville */
const nomChoisi = (ville: string, gerant: string) => (memeNom(ville, gerant) && accents(gerant) >= accents(ville) ? gerant.replace(/'/g, '’') : ville);
const accents = (nom: string) => nom.match(/[^\x00-\x7f’]/g)?.length ?? 0;

// ---------------------------------------------------------------------------------------------
// Fiches et parkings d'OSM

/**
 * @param parkings parkings de France d'après OSM ; ceux qui sont complétés sont remplacés, jamais modifiés sur place
 * @param contoursDe contours OSM d'un parking (un par élément réuni)
 * @param libres entrées d'OSM restées sans parking : celles qui portent le nom d'un nouveau parking lui reviennent
 */
export function rapprocherVilles(parkings: Parking[], fiches: FicheVille[], contoursDe: (p: Parking) => Point[][], libres: EntreeOSM[] = []): ResultatVilles {
  const r: ResultatVilles = { parkings: [], rapprochements: [], nouveaux: [], douteux: [], abonnes: [], reunies: [], entrees: [], restrictions: new Map() };
  // À Bordeaux, les données de la métropole suffisent
  const liste = reunirFiches(fiches, r.reunies, r.douteux).filter((f) => !aBordeaux(f));
  const ecart = (f: Point, p: Parking) =>
    Math.min(distance(f.lat, f.lon, p.lat, p.lon), ...contoursDe(p).map((c) => (c.length > 1 ? distanceContour(f, c) : Infinity)));

  type Paire = { f: FicheVille; p: Parking; d: number; rang: number; motif: MotifRapprochement | null; obstacle: string | null };
  const paires: Paire[] = [];
  const voisins = new Map<FicheVille, Paire[]>();
  for (const f of liste) {
    const proches = parkings
      .filter((p) => Math.abs(p.lat - f.lat) < 0.006 && Math.abs(p.lon - f.lon) < 0.009)
      .map((p) => ({ p, d: ecart(f, p) }))
      .filter(({ d }) => d <= RAYON_NOM_VILLE)
      .sort((a, b) => a.d - b.d);
    voisins.set(f, proches.map(({ p, d }, i) => {
      const A = mots(f, p), B = mots(p, f);
      const paire: Paire = { f, p, d, rang: 9, motif: null, obstacle: null };
      if (memeNomVille(f, p)) return { ...paire, rang: 0, motif: 'même nom' };
      const oppose = exploitantsOpposes(f, p) ? `exploitant différent (${p.exploitant})` : capacitesOpposees(f, p) ? `capacités trop différentes (${f.capacite} et ${p.capacite} places)` : null;
      if (A.size && B.size) {
        const commun = [...A].filter((m) => B.has(m));
        if (nomsCompatibles(complet(f), complet(p))) {
          // Deux mots en commun au même endroit : la concession a changé d'exploitant (Marais Lobau, de Q-Park à SAGS)
          const sur = d <= RAYON_MEME_ENDROIT && commun.length > 1;
          return { ...paire, rang: 1, motif: 'nom contenu dans l’autre', obstacle: sur ? null : oppose };
        }
        // « Université Diderot » et « Grands Moulins », « Magenta Gare de l'Est » et « Alban Satragne - Magenta »
        if (d <= RAYON_MEME_ENDROIT && memeCapacite(f, p) && !exploitantsOpposes(f, p)) return { ...paire, rang: 2, motif: 'même endroit, même capacité' };
        return commun.length ? { ...paire, obstacle: `noms qui se ressemblent (« ${commun.join(' ')} »)` } : paire;
      }
      if (d > RAYON_SANS_NOM_VILLE) return paire;
      const suivant = proches[i === 0 ? 1 : 0];
      const seul = i === 0 && (!suivant || suivant.d > 2 * d + 20);
      return { ...paire, rang: 3, motif: 'sans nom dans OSM, tout près', obstacle: oppose ?? (seul ? null : 'plusieurs parkings tout près') };
    }));
    paires.push(...voisins.get(f)!.filter((x) => x.motif && !x.obstacle));
  }

  // Le plus sûr d'abord ; une fiche publique avant sa voisine réservée aux abonnés (« Garage » du même ouvrage)
  paires.sort((a, b) => a.rang - b.rang || Number(a.f.abonnes) - Number(b.f.abonnes) || a.d - b.d);
  const deF = new Map<FicheVille, Paire>(), deP = new Map<Parking, Paire>();
  for (const x of paires) {
    if (deF.has(x.f) || deP.has(x.p)) continue;
    deF.set(x.f, x);
    deP.set(x.p, x);
  }

  const remplaces = new Map<Parking, Parking>();
  for (const f of liste) {
    const x = deF.get(f);
    if (f.abonnes) {
      r.abonnes.push({ fiche: f, parking: x?.p ?? null, distanceM: x ? Math.round(x.d) : null });
      if (x) {
        // Seulement l'étiquette, avec sa source : la fiche ne complète rien d'autre
        const source = f.sources[0].id;
        r.restrictions.set(x.p.id, { type: 'abonnes', source, texte: source === 'saemes' ? 'type de parc « résidentiel »' : 'type d’usagers « abonnés »' });
        remplaces.set(x.p, { ...x.p, sources: [...x.p.sources, ...f.sources] });
      }
      continue;
    }
    if (x) {
      const complete = completer(x.p, f);
      remplaces.set(x.p, complete);
      r.rapprochements.push({ fiche: f, parking: { id: x.p.id, nom: x.p.nom, lat: x.p.lat, lon: x.p.lon }, motif: x.motif!, distanceM: Math.round(x.d), avant: x.p.hauteur, apres: complete.hauteur, entreeConnue: !x.p.hauteur && hauteurConnue(x.p) });
      continue;
    }
    const restants = voisins.get(f)!.filter((v) => !deP.has(v.p));
    const gene = restants.find((v) => v.obstacle) ?? restants.find((v) => v.d <= RAYON_DOUTE);
    const voisin = (v: Paire | undefined) => (v ? { nom: v.p.nom, id: v.p.id, distanceM: Math.round(v.d), hauteur: v.p.hauteur } : null);
    if (gene) r.douteux.push({ fiche: f, raison: gene.obstacle ?? 'un autre parking tout près, d’un autre nom', voisin: voisin(gene) });
    // Sans hauteur, une fiche n'apporte rien à Portik
    else if (!f.hauteur) r.douteux.push({ fiche: f, raison: 'hauteur inconnue', voisin: null });
    else {
      const { abonnes: _a, hauteurs: _h, ...parking } = f;
      r.nouveaux.push({ fiche: f, parking, voisin: voisin(voisins.get(f)![0]) });
    }
  }
  rattacherLibres(r, libres);
  r.parkings = [...parkings.map((p) => remplaces.get(p) ?? p), ...r.nouveaux.map((n) => n.parking)];
  return r;
}

/**
 * Entrée d'OSM sans parking dont le nom désigne un nouveau parking (« Montholon », « Soufflot Panthéon ») : au plus
 * proche. Sa hauteur compte alors comme toute hauteur d'entrée : la plus basse l'emporte.
 */
function rattacherLibres(r: ResultatVilles, libres: EntreeOSM[]): void {
  const recues = new Map<Parking, EntreeOSM[]>();
  for (const en of libres) {
    if (!en.nom?.trim()) continue;
    const entree = { nom: en.nom };
    const candidats = r.nouveaux
      .map(({ parking: p }) => ({ p, d: distance(p.lat, p.lon, en.lat, en.lon) }))
      .filter(({ p, d }) => d <= RAYON_NOM_ENTREE && motsPropres(complet(entree).nom, [p.exploitant]).size && nomsCompatibles(complet(entree), complet(p)))
      .map((c) => ({ ...c, exact: memeNom(complet(entree).nom, complet(c.p).nom) }))
      .sort((a, b) => Number(b.exact) - Number(a.exact) || a.d - b.d);
    if (!candidats.length) continue;
    const { p, d } = candidats[0];
    const sortie = en.sortieTaguee || (SORTIE_NOMMEE.test(en.nom) && !/entr[ée]e/i.test(en.nom));
    // Sans contour connu, le sens ne se déduit que de la pente d'un souterrain
    const sens = sortie ? 'sortie' : sensEntree(Number(en.ref.split('/')[1]), en, en.voies ?? [], [], !!en.souterrain);
    (recues.get(p) ?? recues.set(p, []).get(p)!).push({ ...en, sens });
    r.entrees.push({ entree: { ref: en.ref, nom: en.nom }, de: null, vers: { id: p.id, nom: p.nom }, distanceM: Math.round(d) });
  }
  for (const n of r.nouveaux) if (recues.has(n.parking)) n.parking = repartirEntrees({ ...n.parking, entrees: recues.get(n.parking)! });
}

/** Parking d'OSM complété par sa fiche : son identifiant, son nom s'il en a un, sa place et ses entrées ne changent pas */
function completer(p: Parking, f: FicheVille): Parking {
  // « Parking » ou « Parking SAEMES » : le nom de la fiche en dit plus
  const nomVide = !mots(p, f).size;
  return {
    ...p,
    nom: nomVide ? f.nom : p.nom,
    type: p.type === 'inconnu' ? f.type : p.type,
    // Les hauteurs d'origine, et non celle déjà retenue : une seule remarque, avec toutes les sources
    hauteur: plusBasse([p.hauteur, ...(f.hauteurs ?? [f.hauteur])]),
    capacite: p.capacite ?? f.capacite,
    placesPmr: p.placesPmr ?? f.placesPmr,
    adresse: p.adresse || f.adresse,
    exploitant: p.exploitant ?? f.exploitant,
    url: p.url ?? f.url,
    sources: [...p.sources, ...f.sources],
  };
}
