import { describe, expect, it } from 'vitest';
import { construireFrance, decouper } from '../scripts/parkings/france.ts';
import { convertirOSM, type ElementOSM } from '../scripts/parkings/sources/osm.ts';
import { evaluerAcces, NOTE_PANNEAU, NOTE_PARTIELLE, phrasePartielle } from '../src/lib/acces.ts';
import {
  BBOX_BORDEAUX,
  carreauxDeVue,
  carreauxSuivis,
  endroitCharge,
  hauteurPeutEtrePartielle,
  lireDepart,
  MAX_LISTE,
  parkingsAutour,
  preparerCarreau,
  type IndexFrance,
  type Vue,
} from '../src/lib/carreaux.ts';
import { passePeutEtre, tresRisque } from '../src/lib/compatibilite.ts';
import { appliquerCorrections, fusionnerCorrections, type Correction } from '../src/lib/corrections.ts';
import { empreinteDe, reconcilier } from '../src/lib/empreinte.ts';
import { fusionnerFavoris, statutFavori, type Favori } from '../src/lib/favoris.ts';
import { filtrerOuJePasse } from '../src/lib/filtre.ts';
import type { Hauteur, Parking, TypeParking } from '../src/lib/model.ts';

const TRAVELLER = 1890;
const parking = (id: string, lat: number, lon: number, extra: Partial<Parking> = {}): Parking => ({
  id, nom: id, lat, lon, type: 'silo', hauteur: null, entrees: [], sources: [{ id: 'osm', ref: id.replace('osm:', ''), date: null }], ...extra,
});
const h = (std: number, extra: Partial<Hauteur> = {}): Hauteur => ({ std, max: null, source: 'osm', ...extra });

/** Les deux parkings de Poitiers avec leurs tags OSM du 2026-12-30, de la réponse d'Overpass jusqu'au téléphone */
const poitiers = () => {
  const elements: ElementOSM[] = [
    { type: 'way', id: 38907059, bounds: { minlat: 46.5789, minlon: 0.3387, maxlat: 46.5795, maxlon: 0.3393 }, tags: { access: 'yes', amenity: 'parking', building: 'parking', capacity: '625', fee: 'yes', maxheight: '2.9', name: 'Hôtel de Ville', parking: 'multi-storey' } },
    { type: 'node', id: 1917432070, lat: 46.5802, lon: 0.34, tags: { access: 'yes', amenity: 'parking', capacity: '625', fee: 'yes', maxheight: '2.9', name: 'Hôtel de Ville', parking: 'surface' } },
    { type: 'node', id: 467483023, lat: 46.58349, lon: 0.345, tags: { access: 'permit', amenity: 'parking', capacity: '642', layer: '-1', maxheight: '2.6', name: 'Notre-Dame', parking: 'underground' } },
    { type: 'node', id: 467483024, lat: 46.58352, lon: 0.345, tags: { access: 'permit', amenity: 'parking', capacity: '642', fee: 'yes', layer: '-1', maxheight: '2.6', name: 'Parking Notre-Dame', operator: 'Grand Poitiers', parking: 'underground' } },
  ];
  const publies = decouper(construireFrance(convertirOSM(elements), BBOX_BORDEAUX).parkings).flatMap((c) => JSON.parse(c.contenu).parkings as Parking[]);
  return preparerCarreau(publies, new Set());
};

describe('hauteur peut-être partielle', () => {
  it('Hôtel de Ville et Notre-Dame de Poitiers sont couverts dans OSM : orange pour le Traveller de 1,89 m', () => {
    const ps = poitiers();
    expect(ps.map((p) => [p.nom, p.type, p.hauteur?.std]).sort()).toEqual([['Hôtel de Ville', 'silo', 2.9], ['Notre-Dame', 'souterrain', 2.6]]);
    for (const p of ps) {
      const v = evaluerAcces(p, TRAVELLER);
      expect(v.statut, p.nom).toBe('orange');
      expect(passePeutEtre(v), p.nom).toBe(true);
      // La phrase du verdict dit déjà que la hauteur est peut-être partielle : la note ne le répète pas
      expect(phrasePartielle(v)).toBe(`${p.nom === 'Notre-Dame' ? '2,60' : '2,90'} m connus, peut-être moins dans une partie du parking`);
      expect(v.notes.map((n) => n.texte)).toContain(NOTE_PANNEAU);
      expect(v.notes.map((n) => n.texte)).not.toContain(NOTE_PARTIELLE);
    }
    // « Où je passe » les garde, comme tout parking orange
    expect(filtrerOuJePasse(ps, TRAVELLER, { seulementPasse: true, afficherInconnus: false }).nbPasse).toBe(2);
  });

  it.each([
    [1800, 'vert'],
    [1801, 'orange'],
    [1890, 'orange'],
    [2600, 'orange'],
    [2601, 'rouge'],
  ])('Notre-Dame (2,60 m), véhicule de %i mm : %s', (vehicule, statut) => {
    const p = poitiers().find((x) => x.nom === 'Notre-Dame')!;
    const v = evaluerAcces(p, vehicule);
    expect(v.statut).toBe(statut);
    // Le message accompagne l'orange, et lui seul
    expect(v.notes.some((n) => n.texte === NOTE_PARTIELLE || n.texte === NOTE_PANNEAU)).toBe(statut === 'orange');
  });

  it('marge faible sous la hauteur connue : « très risqué » reste « très risqué »', () => {
    const v = evaluerAcces(poitiers().find((x) => x.nom === 'Notre-Dame')!, 2590);
    expect(tresRisque(v)).toBe(true);
    expect(passePeutEtre(v)).toBe(false);
    expect(v.notes.map((n) => n.texte)).toContain(NOTE_PARTIELLE);
  });

  it('une correction saisie passe avant : vert avec 2,90 m vérifiés, trop bas avec 1,85 m', () => {
    const [p] = poitiers();
    const corrige = (hauteurMm: number) => appliquerCorrections([p], [{ id: p.id, nom: p.nom, hauteurMm, modifieLe: '2027-01-03' }]).visibles[0];
    expect(evaluerAcces(corrige(2900), TRAVELLER)).toMatchObject({ statut: 'vert', notes: [] });
    expect(evaluerAcces(corrige(1850), TRAVELLER).statut).toBe('rouge');
  });

  it('sans véhicule : gris, avec le message', () => {
    expect(evaluerAcces(poitiers()[0], null)).toMatchObject({ statut: 'gris', notes: [{ texte: NOTE_PARTIELLE }] });
  });

  it('entrée plus basse que la hauteur connue : la règle s’applique encore', () => {
    const entree = (hauteur: number) => ({ lat: 46, lon: 1, hauteur, ref: 'node/1' });
    const p = (hauteur: number) => preparerCarreau([parking('osm:way/1', 46, 1, { hauteur: h(2.9), entrees: [entree(hauteur)] })], new Set())[0];
    expect(evaluerAcces(p(2.4), TRAVELLER)).toMatchObject({ statut: 'orange', limiteMm: 2400, partielle: true });
    expect(evaluerAcces(p(1.8), TRAVELLER).statut).toBe('rouge');
  });

  it('seulement un parking couvert, au-dessus de 2 m, avec une seule hauteur', () => {
    const oui = (type: TypeParking, hauteur: Hauteur | null) => hauteurPeutEtrePartielle({ type, hauteur });
    expect(oui('silo', h(2.01))).toBe(true);
    expect(oui('souterrain', h(2))).toBe(false);
    expect(oui('surface', h(2.9))).toBe(false);
    expect(oui('toit', h(2.9))).toBe(false);
    expect(oui('silo', h(1.9, { max: 2.9 }))).toBe(false);
    expect(oui('silo', { std: null, max: null, sansLimite: true, source: 'osm' })).toBe(false);
    expect(oui('silo', null)).toBe(false);
  });

  it('ailleurs qu’en France (fichier de Bordeaux), rien ne change', () => {
    expect(evaluerAcces(parking('bm:1', 44.84, -0.58, { hauteur: h(2.9) }), TRAVELLER).statut).toBe('vert');
  });
});

const carreau = (id: string) => ({ id, nb: 1, nbHauteur: 1, centre: [0, 0] as [number, number], empreinte: 'x' });
const index = (...ids: string[]): IndexFrance => ({ version: 1, genere: '', pas: 1, sources: [], exclus: [], nb: 0, nbHauteur: 0, carreaux: ids.map(carreau) });
const FRANCE = index('43_1', '44_-1', '45_-1', '45_0', '46_0', '46_1', '47_0', '48_2');
const vue = (lat: number, lon: number, zoom: number, d = 0.05): Vue => ({ lat, lon, zoom, boite: [lat - d, lon - d, lat + d, lon + d] });

describe('carreaux à charger', () => {
  it('ceux qu’on voit et ceux de la Liste, le plus proche d’abord, jamais un carreau qui n’existe pas', () => {
    expect(carreauxDeVue(FRANCE, vue(46.58, 0.34, 14))).toEqual(['46_0']); // Poitiers, au milieu
    // À 10 km de la limite des 47° N : la Liste a besoin du carreau voisin
    expect(carreauxDeVue(FRANCE, vue(46.91, 0.5, 14))).toEqual(['46_0', '47_0']);
    expect(carreauxDeVue(FRANCE, vue(50.5, 3, 14))).toEqual([]);
  });

  it('vue de loin : aucun, seulement les bulles', () => {
    expect(carreauxDeVue(FRANCE, vue(46.5, 2, 5, 6))).toEqual([]);
  });

  it('suivis : les favoris hors de Bordeaux, et ceux près de sa limite', () => {
    expect(carreauxSuivis(FRANCE, [{ lat: 44.84, lon: -0.58 }])).toEqual([]);
    expect(carreauxSuivis(FRANCE, [{ lat: 46.58, lon: 0.34 }, { lat: 44.9999, lon: -0.58 }])).toEqual(['44_-1', '45_-1', '46_0']);
  });
});

describe('favoris et corrections protégés', () => {
  const p = parking('osm:way/7', 46.58, 0.34, { nom: 'Hôtel de Ville' });
  const favori: Favori = { id: p.id, type: 'parking', nom: p.nom, empreinte: empreinteDe(p), ajouteLe: '2026-12-30' };
  const charge = (charges: string[], i: IndexFrance | null = FRANCE) => (e: { lat: number; lon: number }) => endroitCharge(e, i, new Set(charges));

  it('carreau pas chargé ou index illisible : « pas encore chargé », jamais « disparu »', () => {
    const statut = (c: (e: { lat: number; lon: number }) => boolean) => statutFavori(favori, new Set(), new Set(), c(favori.empreinte));
    expect(statut(charge([]))).toBe('non-charge');
    expect(statut(charge([], null))).toBe('non-charge');
    expect(statut(charge(['46_0']))).toBe('disparu');
    // Bordeaux a son fichier : pas besoin de la France pour y savoir ce qui a disparu
    expect(charge([], null)({ lat: 44.84, lon: -0.58 })).toBe(true);
    expect(charge([])({ lat: 44.84, lon: -0.58 })).toBe(true);
  });

  it('un voisin au nom proche ne vole pas un favori ou une correction tant que l’endroit n’est pas chargé', () => {
    const voisin = parking('osm:way/8', 46.5803, 0.34, { nom: 'Hôtel de Ville' });
    const correction: Correction = { id: p.id, nom: p.nom, hauteurMm: 1900, modifieLe: '2027-01-03', empreinte: empreinteDe(p) };
    const f = reconcilier([favori], [voisin], fusionnerFavoris, charge([]));
    expect(f).toMatchObject({ elements: [favori], aSupprimer: [], aEnregistrer: [] });
    expect(f.introuvables.size).toBe(0);
    expect(reconcilier([correction], [voisin], fusionnerCorrections, charge([])).elements).toEqual([correction]);
    // Chargé, et l'identifiant n'existe plus : c'est bien lui, renuméroté
    expect(reconcilier([favori], [voisin], fusionnerFavoris, charge(['46_0'])).elements[0].id).toBe('osm:way/8');
  });
});

describe('parkings lus', () => {
  it('un parking déjà dans le fichier de Bordeaux n’est pas en double', () => {
    const ps = [parking('osm:way/1', 45.0001, -0.5), parking('osm:way/2', 45.001, -0.5)];
    expect(preparerCarreau(ps, new Set(['way/1'])).map((p) => p.id)).toEqual(['osm:way/2']);
  });

  it('Liste hors de Bordeaux : les plus proches du centre, à 30 km et 300 au plus', () => {
    const ps = Array.from({ length: 400 }, (_, i) => parking(`osm:way/${i}`, 46.58 + i * 0.0005, 0.34));
    const l = parkingsAutour([...ps].reverse(), { lat: 46.58, lon: 0.34 });
    expect(l).toHaveLength(MAX_LISTE);
    expect(l[0].id).toBe('osm:way/0');
    expect(parkingsAutour([parking('loin', 47, 0.34)], { lat: 46.58, lon: 0.34 })).toEqual([]);
  });

  it('dernière zone vue : ignorée si elle est absente ou abîmée', () => {
    expect(lireDepart({ centre: [0.34, 46.58], zoom: 15 })).toEqual({ centre: [0.34, 46.58], zoom: 15 });
    for (const x of [null, undefined, 'x', {}, { centre: [0.34], zoom: 15 }, { centre: [0.34, 466], zoom: 15 }, { centre: [NaN, 46], zoom: 15 }, { centre: [0, 46] }])
      expect(lireDepart(x)).toBeNull();
  });
});
