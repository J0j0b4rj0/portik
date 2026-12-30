import { describe, expect, it } from 'vitest';
import { ordrePlacement, type APlacer } from '../src/lib/placement.ts';

/** Trois pastilles en ligne, à 100 m : celle du milieu gêne les deux autres */
const ligne: APlacer[] = [
  { lat: 44.84, lon: -0.58, rang: 2 },
  { lat: 44.84, lon: -0.58 + 100 / 78_900, rang: 2 },
  { lat: 44.84, lon: -0.58 + 200 / 78_900, rang: 2 },
];
const classement = (l: APlacer[]) => {
  const cles = ordrePlacement(l);
  return l.map((_, i) => i).sort((a, b) => cles[a] - cles[b]);
};

describe('ordrePlacement', () => {
  it('place d’abord les pastilles qui ont le moins de voisines', () => {
    expect(classement(ligne)).toEqual([0, 2, 1]);
  });

  it('fait passer le verdict avant tout le reste', () => {
    expect(classement(ligne.map((p, i) => (i === 1 ? { ...p, rang: 1 } : p)))).toEqual([1, 0, 2]);
  });

  it('ne change pas quand des parkings sont chargés ailleurs', () => {
    const ailleurs = Array.from({ length: 2000 }, (_, i) => ({ lat: 46 + i / 1000, lon: 0.34, rang: i % 4 }));
    expect(ordrePlacement([...ligne, ...ailleurs]).slice(0, 3)).toEqual(ordrePlacement(ligne));
  });

  it('garde des clés distinctes sur 32 bits', () => {
    const cles = ordrePlacement(Array.from({ length: 6000 }, (_, i) => ({ lat: 43 + i / 1000, lon: 1, rang: 4 })));
    expect(new Set(cles.map(Math.fround)).size).toBe(6000);
  });
});
