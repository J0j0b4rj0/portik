import { describe, expect, it } from 'vitest';
import { fusionner } from '../scripts/parkings/merge.ts';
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
