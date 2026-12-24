import { describe, expect, it } from 'vitest';
import { fusionner, fusionnerDoublons, memeNom, motsDistinctifs, nomCommun, rattacherParNom, regrouperVoisins, type DeplacementEntree, type Fusion } from '../scripts/parkings/merge.ts';
import { reconcilier, empreinteDe } from '../src/lib/empreinte.ts';
import { fusionnerFavoris, type Favori } from '../src/lib/favoris.ts';
import { fusionnerCorrections, type Correction } from '../src/lib/corrections.ts';
import type { Parking } from '../src/lib/model.ts';
import type { DonneesOSM } from '../scripts/parkings/sources/osm.ts';

const base = (o: Partial<Parking> & Pick<Parking, 'id' | 'nom' | 'lat' | 'lon'>): Parking => ({
  type: 'silo',
  hauteur: null,
  entrees: [],
  sources: [{ id: 'bordeaux-metropole', ref: o.id, date: null }],
  ...o,
});

// Carré d'environ 40 m de côté autour de (44.84, -0.58)
const carre = [
  { lat: 44.8398, lon: -0.5803 },
  { lat: 44.8398, lon: -0.5797 },
  { lat: 44.8402, lon: -0.5797 },
  { lat: 44.8402, lon: -0.5803 },
  { lat: 44.8398, lon: -0.5803 },
];

const osm = (o: Partial<DonneesOSM['parkings'][number]> = {}): DonneesOSM['parkings'][number] => ({
  ...base({ id: 'osm:way/1', nom: 'Parking Victoire', lat: 44.84, lon: -0.58 }),
  sources: [{ id: 'osm', ref: 'way/1', date: '2026-01-01' }],
  contour: carre,
  ...o,
});

describe('fusionner', () => {
  it('apparie un parking officiel situé dans le contour OSM et récupère entrée et durée max', () => {
    const off = base({ id: 'bm:1', nom: 'Victoire', lat: 44.84, lon: -0.58, hauteur: { std: 1.9, max: null, source: 'bordeaux-metropole' } });
    const res = fusionner([off], {
      parkings: [osm({ dureeMax: '24 h', hauteur: { std: 2.1, max: null, source: 'osm' } })],
      entrees: [{ lat: 44.8398, lon: -0.58, ref: 'node/9' }],
    });
    expect(res).toHaveLength(1);
    expect(res[0].entrees.map((e) => e.ref)).toEqual(['node/9']);
    expect(res[0].dureeMax).toBe('24 h');
    expect(res[0].hauteur?.std).toBe(1.9); // l'officiel prime
    expect(res[0].hauteur?.remarque).toMatch(/OpenStreetMap indique 2,10 m/);
    expect(res[0].sources.map((s) => s.id)).toEqual(['bordeaux-metropole', 'osm']);
  });

  it('complète une hauteur manquante avec OSM', () => {
    const off = base({ id: 'bm:1', nom: 'Victoire', lat: 44.84, lon: -0.58 });
    const res = fusionner([off], { parkings: [osm({ hauteur: { std: 2, max: null, source: 'osm' } })], entrees: [] });
    expect(res[0].hauteur).toMatchObject({ std: 2, source: 'osm' });
  });

  it('garde séparés deux parkings éloignés aux noms différents', () => {
    const off = base({ id: 'bm:1', nom: 'Gare', lat: 44.85, lon: -0.58 });
    const res = fusionner([off], { parkings: [osm()], entrees: [] });
    expect(res).toHaveLength(2);
    expect(res.find((p) => p.id.startsWith('osm:'))).not.toHaveProperty('contour');
  });

  it('ignore une entrée trop loin de tout parking', () => {
    const res = fusionner([], { parkings: [osm()], entrees: [{ lat: 44.845, lon: -0.58, ref: 'node/2' }] });
    expect(res[0].entrees).toEqual([]);
  });
});

describe('regrouperVoisins', () => {
  // Trois bâtiments alignés d'environ 80 m, accolés (comme les hangars du quai des Chartrons)
  const batiment = (i: number) => {
    const lon0 = -0.566 + i * 0.001;
    return [
      { lat: 44.8575, lon: lon0 },
      { lat: 44.8575, lon: lon0 + 0.001 },
      { lat: 44.858, lon: lon0 + 0.001 },
      { lat: 44.858, lon: lon0 },
      { lat: 44.8575, lon: lon0 },
    ];
  };
  const hangar = (i: number, o: Partial<DonneesOSM['parkings'][number]> = {}) =>
    osm({
      id: `osm:way/${i}`,
      nom: `Hangar ${16 + i}`,
      type: 'toit',
      lat: 44.85775,
      lon: -0.5655 + i * 0.001,
      contour: batiment(i),
      sources: [{ id: 'osm', ref: `way/${i}`, date: null }],
      ...o,
    });

  it('fusionne les éléments accolés d’un même parking', () => {
    const res = regrouperVoisins([
      hangar(0, { capacite: 393 }),
      hangar(1, { capacite: 393, entrees: [{ lat: 44.8575, lon: -0.5645, ref: 'node/1' }] }),
      hangar(2, { hauteur: { std: 2.1, max: null, source: 'osm' } }),
    ]);
    expect(res).toHaveLength(1);
    expect(res[0]).toMatchObject({ id: 'osm:way/0', nom: 'Hangars 16–18', capacite: 393 });
    expect(res[0].hauteur?.std).toBe(2.1);
    expect(res[0].entrees).toHaveLength(1);
    expect(res[0].sources.map((s) => s.ref)).toEqual(['way/0', 'way/1', 'way/2']);
    expect(res[0]).not.toHaveProperty('contour');
  });

  it('garde séparés deux parkings voisins sans ressemblance', () => {
    const res = regrouperVoisins([
      hangar(0, { nom: 'Parking Bacalan', capacite: 120 }),
      hangar(1, { nom: 'Parc des Expositions', capacite: 800 }),
    ]);
    expect(res).toHaveLength(2);
  });

  it('garde séparés deux parkings de types différents', () => {
    const res = regrouperVoisins([hangar(0), hangar(1, { type: 'souterrain' })]);
    expect(res).toHaveLength(2);
  });

  it('garde séparés deux éléments semblables mais éloignés', () => {
    const res = regrouperVoisins([hangar(0), hangar(3)]); // un bâtiment d'écart
    expect(res).toHaveLength(2);
  });
});

describe('nomCommun', () => {
  it.each([
    [['Hangar 16', 'Hangar 17', 'Hangar 18'], 'Hangars 16–18'],
    [['Parking', 'Parking'], 'Parking'],
    [['Parking', 'Parking du Lac'], 'Parking du Lac'],
    [['Quai 1', 'Quais 3'], 'Quai 1'],
  ])('%j → %s', (noms, attendu) => {
    expect(nomCommun(noms)).toBe(attendu);
  });
});

describe('fusionner : identifiant Bordeaux Métropole et exploitant', () => {
  const bat = (lon0: number) => [
    { lat: 44.8575, lon: lon0 },
    { lat: 44.8575, lon: lon0 + 0.001 },
    { lat: 44.858, lon: lon0 + 0.001 },
    { lat: 44.858, lon: lon0 },
    { lat: 44.8575, lon: lon0 },
  ];
  // Point officiel à plus de 200 m des bâtiments : l'appariement par distance échouerait
  const officiel = () =>
    base({
      id: 'bm:245',
      nom: "Bord'Eau Village",
      lat: 44.8557,
      lon: -0.563,
      exploitant: 'Q Park',
      sources: [{ id: 'bordeaux-metropole', ref: 'CUBPK14', date: null }],
    });
  const element = (n: number, lon0: number, o: Partial<DonneesOSM['parkings'][number]> = {}) =>
    osm({
      id: `osm:way/${n}`,
      nom: `Hangar ${n}`,
      lat: 44.85775,
      lon: lon0 + 0.0005,
      contour: bat(lon0),
      exploitant: 'Q-Park',
      sources: [{ id: 'osm', ref: `way/${n}`, date: null }],
      ...o,
    });

  it('rattache tous les éléments OSM portant ref:FR:CUB, puis le voisin de même exploitant', () => {
    const res = fusionner([officiel()], {
      parkings: [
        element(16, -0.5685, { refCub: 'CUBPK14', capacite: 393 }),
        element(17, -0.5670, { refCub: 'CUBPK14', capacite: 393 }), // 40 m plus loin
        element(18, -0.5655), // à 40 m du 17, même exploitant, sans identifiant
        element(19, -0.5600, { exploitant: 'Indigo' }), // autre exploitant, loin
      ],
      entrees: [],
    });
    const bm = res.find((p) => p.id === 'bm:245')!;
    expect(bm.sources.map((s) => s.ref)).toEqual(['CUBPK14', 'way/16', 'way/17', 'way/18']);
    expect(res.map((p) => p.id).sort()).toEqual(['bm:245', 'osm:way/19']);
    expect(res.find((p) => p.id === 'osm:way/19')).not.toHaveProperty('refCub');
  });
});

describe('memeNom : doublons', () => {
  it('même nom aux mots génériques, à l’ordre et aux accents près', () => {
    expect(memeNom('Bourse - Jaures', 'Bourse-Jaurès')).toBe(true);
    expect(memeNom('Parc Relais Pessac Centre, Mixte', 'Pessac Centre')).toBe(true);
    expect(memeNom('Parc Relais Arena Floirac', 'Floirac Arena')).toBe(true);
  });

  it('jamais pour un nom vide une fois « Parking » retiré', () => {
    expect(motsDistinctifs('Parking').size).toBe(0);
    expect(memeNom('Parking', 'Parking')).toBe(false);
    expect(memeNom('Parc relais', 'Parking')).toBe(false);
  });

  it('les numéros et les précisions distinguent deux parkings', () => {
    expect(memeNom('P3 Belcier - Gare Saint Jean', 'P4 Belcier -  Gare Saint Jean')).toBe(false);
    expect(memeNom('P3 Belcier - Gare Saint Jean', 'P3 Belcier Arret Minute - Gare Saint Jean')).toBe(false);
    expect(memeNom('Parc Relais La Gardette Nord', 'Parc Relais La Gardette Sud')).toBe(false);
  });
});

describe('fusionnerDoublons', () => {
  const h = (std: number, source: 'bordeaux-metropole' | 'osm' = 'bordeaux-metropole') => ({ std, max: null, source });
  const elementOSM = (o: Partial<Parking> & Pick<Parking, 'id' | 'nom' | 'lat' | 'lon'>): Parking =>
    base({ sources: [{ id: 'osm', ref: o.id.slice(4), date: null }], ...o });
  // Bourse-Jaurès : fiche officielle avec comptage, et un second élément OSM à 90 m
  const bourse = () =>
    base({ id: 'bm:227', nom: 'Bourse - Jaures', lat: 44.8437, lon: -0.5704, hauteur: { std: 2, max: 2.6, source: 'bordeaux-metropole' }, capacite: 1659, tempsReel: { fournisseur: 'bordeaux-metropole', ref: '227' } });
  const bourseOSM = () =>
    elementOSM({ id: 'osm:node/280933460', nom: 'Bourse-Jaurès', lat: 44.8429, lon: -0.5707, capacite: 968, infos: 'Réservé à la clientèle', entrees: [{ lat: 44.843, lon: -0.5709, hauteur: 2.65, ref: 'node/592477076' }] });

  it('Bourse-Jaurès : l’élément OSM rejoint la fiche officielle, avec son entrée et sa référence', () => {
    const fusions: Fusion[] = [];
    const res = fusionnerDoublons([bourse(), bourseOSM()], fusions);
    expect(res).toHaveLength(1);
    expect(res[0].id).toBe('bm:227');
    expect(res[0].entrees.map((e) => e.ref)).toEqual(['node/592477076']);
    expect(res[0].sources.map((s) => `${s.id}:${s.ref}`)).toContain('osm:node/280933460');
    expect(res[0].capacite).toBe(1659);
    // Les infos d'un élément OSM seul ne passent pas (comme pour les autres rapprochements)
    expect(res[0].infos).toBeUndefined();
    expect(fusions).toEqual([{ garde: { id: 'bm:227', nom: 'Bourse - Jaures' }, absorbe: { id: 'osm:node/280933460', nom: 'Bourse-Jaurès' }, distanceM: 92 }]);
  });

  it('parc relais dans un parking Metpark : infos et tarif P+R gardés, capacité non additionnée', () => {
    const metpark = base({ id: 'bm:275', nom: 'Pessac Centre', lat: 44.8051, lon: -0.6322, hauteur: h(1.8), capacite: 346, infos: 'Parc mixte', tempsReel: { fournisseur: 'bordeaux-metropole', ref: '275' }, tarifs: [{ libelle: '1 h', prix: 0 }] });
    const pr = base({ id: 'bm:2113', nom: 'Parc Relais Pessac Centre, Mixte', lat: 44.80506, lon: -0.63223, capacite: 345, infos: '80 places parc relais', tarifs: [{ libelle: '24 h', prix: 4.5 }] });
    const [p, ...reste] = fusionnerDoublons([pr, metpark]);
    expect(reste).toEqual([]);
    expect(p.id).toBe('bm:275');
    expect(p.capacite).toBe(346);
    expect(p.hauteur).toEqual(h(1.8));
    // Espace insécable fine avant « € » (format français)
    expect(p.infos?.replace(/\s/g, ' ')).toBe('Parc mixte · Parc Relais Pessac Centre, Mixte : 80 places parc relais · Tarifs Parc Relais Pessac Centre, Mixte : 24 h 4,50 €');
    expect(p.tarifs).toEqual([{ libelle: '1 h', prix: 0 }]);
  });

  it('deux hauteurs différentes : la plus basse l’emporte, les deux sont montrées avec leur source', () => {
    const a = base({ id: 'bm:1', nom: 'Gare', lat: 44.84, lon: -0.58, hauteur: h(2.1), tempsReel: { fournisseur: 'bordeaux-metropole', ref: '1' } });
    const b = elementOSM({ id: 'osm:way/2', nom: 'Parking de la Gare', lat: 44.8401, lon: -0.58, hauteur: h(1.9, 'osm') });
    const [p] = fusionnerDoublons([a, b]);
    expect(p.hauteur?.std).toBe(1.9);
    expect(p.hauteur?.source).toBe('osm');
    expect(p.hauteur?.remarque).toBe(
      'Deux fiches pour ce parking : 2,10 m selon Bordeaux Métropole (« Gare »), 1,90 m selon OpenStreetMap (« Parking de la Gare »). La plus basse est retenue.',
    );
  });

  it('ne fusionne pas : nom vide, deux fiches OSM seules, trop loin, ou deux comptages en direct', () => {
    // « Parking » officiel et « Parking » OSM à 10 m : nom vide, aucune fusion
    expect(fusionnerDoublons([base({ id: 'bm:1', nom: 'Parking', lat: 44.84, lon: -0.58 }), elementOSM({ id: 'osm:way/1', nom: 'Parking', lat: 44.8401, lon: -0.58 })])).toHaveLength(2);
    // Deux éléments OSM seuls au même nom : pas de fiche officielle, regroupés ailleurs s'il le faut
    expect(fusionnerDoublons([elementOSM({ id: 'osm:way/1', nom: 'Hangar', lat: 44.84, lon: -0.58 }), elementOSM({ id: 'osm:way/2', nom: 'Hangar', lat: 44.8401, lon: -0.58 })])).toHaveLength(2);
    // Gare de Blanquefort : deux fiches officielles à 95 m (parking provisoire et parc relais)
    expect(fusionnerDoublons([base({ id: 'bm:450', nom: 'Gare Blanquefort', lat: 44.9188, lon: -0.6232 }), base({ id: 'bm:214', nom: 'Parc Relais Gare De Blanquefort', lat: 44.9189, lon: -0.6220 })])).toHaveLength(2);
    // Deux comptages en direct : deux parkings gérés à part
    const direct = (id: string, lat: number) => base({ id, nom: 'Gare', lat, lon: -0.58, tempsReel: { fournisseur: 'bordeaux-metropole', ref: id } });
    expect(fusionnerDoublons([direct('bm:1', 44.84), direct('bm:2', 44.8401)])).toHaveLength(2);
  });

  it('favoris et corrections du parking absorbé suivent le parking gardé', () => {
    const absorbe = bourseOSM();
    const [garde] = fusionnerDoublons([bourse(), bourseOSM()]);
    const favori = (p: Parking, ajouteLe: string): Favori => ({ id: p.id, type: 'parking', nom: p.nom, empreinte: empreinteDe(p), ajouteLe });
    const favoris = reconcilier([favori(absorbe, '2026-01-01'), favori(bourse(), '2026-02-01')], [garde], fusionnerFavoris);
    expect(favoris.elements).toHaveLength(1);
    expect(favoris.elements[0].id).toBe('bm:227');
    expect(favoris.aSupprimer).toEqual(['osm:node/280933460']);

    const correction = (p: Parking, hauteurMm: number, modifieLe: string): Correction => ({ id: p.id, nom: p.nom, empreinte: empreinteDe(p), hauteurMm, modifieLe });
    const corr = reconcilier([correction(absorbe, 2100, '2026-03-01'), correction(bourse(), 2000, '2026-01-01')], [garde], fusionnerCorrections);
    expect(corr.elements).toEqual([expect.objectContaining({ id: 'bm:227', hauteurMm: 2100 })]);
  });
});

describe('entrée nommée : au parking que son nom désigne', () => {
  const belcier = () => [
    base({ id: 'bm:503', nom: 'P4 Belcier -  Gare Saint Jean', lat: 44.8223342, lon: -0.5552405 }),
    base({ id: 'bm:253', nom: 'P3 Belcier - Gare Saint Jean', lat: 44.8223325, lon: -0.5551923 }),
    base({ id: 'bm:1575', nom: 'P3 Belcier Arret Minute - Gare Saint Jean', lat: 44.822314, lon: -0.5552388 }),
  ];
  const entree = (ref: string, nom: string | undefined, lat: number, lon: number) => ({ lat, lon, ref, ...(nom ? { nom } : {}), sens: 'entree' as const });

  it('« Arrêt minute 3 », posée sur le contour du P4, va au P3 Belcier Arrêt Minute ; le P4 garde la sienne', () => {
    const [p4, p3, am] = belcier();
    const am3 = entree('node/9900147547', 'Arrêt minute 3 - Gare Saint-Jean', 44.8223109, -0.5552597);
    const sansNom = entree('node/7247987239', undefined, 44.8223429, -0.5552582);
    p4.entrees = [sansNom, am3];
    const deplacements: DeplacementEntree[] = [];
    rattacherParNom([p4, p3, am], [], deplacements);
    expect(p4.entrees.map((e) => e.ref)).toEqual(['node/7247987239']);
    expect(am.entrees.map((e) => e.ref)).toEqual(['node/9900147547']);
    expect(p3.entrees).toEqual([]);
    expect(deplacements).toEqual([
      {
        entree: { ref: 'node/9900147547', nom: 'Arrêt minute 3 - Gare Saint-Jean' },
        de: { id: 'bm:503', nom: 'P4 Belcier -  Gare Saint Jean' },
        vers: { id: 'bm:1575', nom: 'P3 Belcier Arret Minute - Gare Saint Jean' },
        distanceM: 2,
      },
    ]);
  });

  it('une entrée sans parking est rattachée de la même façon (« Arrêt minute 2 » → P2 Sud), sens recalculé', () => {
    const p2 = base({ id: 'bm:723', nom: 'Gare Saint Jean Arret Minute P2 Sud', lat: 44.8252, lon: -0.5572 });
    const gare = base({ id: 'bm:230', nom: 'Gare Saint Jean', lat: 44.8261, lon: -0.5574 });
    const am2 = { lat: 44.8252531, lon: -0.5571548, ref: 'node/1581190501', nom: 'Arrêt minute 2 - Gare Saint-Jean', hauteur: 1.8, voies: [] };
    rattacherParNom([p2, gare], [am2]);
    expect(p2.entrees).toEqual([{ ...am2, sens: 'inconnu' }]);
    expect(gare.entrees).toEqual([]);
  });

  it('pas assez d’avance : « P2 Gare Saint-Jean », à 9 m du parking Gare Saint Jean, ne part pas au P2 Sud', () => {
    const p2 = base({ id: 'bm:723', nom: 'Gare Saint Jean Arret Minute P2 Sud', lat: 44.8252, lon: -0.5572 });
    const gare = base({ id: 'bm:230', nom: 'Gare Saint Jean', lat: 44.8261, lon: -0.5574 });
    const libre = { lat: 44.8260928, lon: -0.5573807, ref: 'node/926737778', nom: 'P2 Gare Saint-Jean', voies: [] };
    const deplacements: DeplacementEntree[] = [];
    rattacherParNom([p2, gare], [libre], deplacements);
    expect(deplacements).toEqual([]);
    expect(p2.entrees).toEqual([]);
  });

  it('une entrée qui porte le nom de son parking reste où elle est ; loin de tout parking, elle reste libre', () => {
    const bourse = base({ id: 'bm:227', nom: 'Bourse - Jaures', lat: 44.843, lon: -0.5709 });
    const e = entree('node/592477076', 'Bourse-Jaurès', 44.8430591, -0.5709082);
    bourse.entrees = [e];
    const loin = { lat: 44.9, lon: -0.5709, ref: 'node/1', nom: 'Bourse-Jaurès', voies: [] };
    const deplacements: DeplacementEntree[] = [];
    rattacherParNom([bourse], [loin], deplacements);
    expect(bourse.entrees).toEqual([e]);
    expect(deplacements).toEqual([]);
  });
});
