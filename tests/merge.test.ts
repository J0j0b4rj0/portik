import { describe, expect, it } from 'vitest';
import { fusionner, nomCommun, regrouperVoisins } from '../scripts/parkings/merge.ts';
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
