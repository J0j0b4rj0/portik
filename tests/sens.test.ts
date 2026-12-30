import { describe, expect, it } from 'vitest';
import { sensEntree, type VoieOSM } from '../scripts/parkings/sens.ts';
import { repartirEntrees } from '../scripts/parkings/merge.ts';
import type { EntreeOSM } from '../scripts/parkings/sources/osm.ts';
import type { Parking } from '../src/lib/model.ts';
import type { Point } from '../src/lib/geo.ts';
import reels from './donnees/entrees-osm.json' with { type: 'json' };

interface PointReel {
  noeud: number;
  nom: string | null;
  position: Point;
  souterrain: boolean;
  attendu: string;
  voies: VoieOSM[];
}
const cas = reels.parkings as Record<string, { type: string; contour: Point[]; points: PointReel[] }>;

describe('sensEntree, cas réels relevés sur le terrain', () => {
  const sens = (parking: string, noeud: number) => {
    const p = cas[parking];
    const pt = p.points.find((x) => x.noeud === noeud)!;
    return sensEntree(pt.noeud, pt.position, pt.voies, p.contour, pt.souterrain || p.type === 'souterrain');
  };

  it('Grands Hommes : une seule entrée, « Entrée nord » est la sortie', () => {
    expect(sens('Grands Hommes', 256546814)).toBe('entree');
    expect(sens('Grands Hommes', 510722552)).toBe('sortie');
  });

  it('Salinières : l’entrée est le point nommé « Salinières », « Entrée nord-ouest » est la sortie', () => {
    expect(cas.Salinieres.points.find((x) => x.noeud === 3090779526)!.nom).toBe('Salinières');
    expect(sens('Salinieres', 3090779526)).toBe('entree');
    expect(sens('Salinieres', 1267590572)).toBe('sortie');
  });

  it('Gambetta : sans contour, on y arrive en descendant, c’est une entrée', () => {
    expect(cas.Gambetta.contour).toEqual([]);
    expect(sens('Gambetta', 3090463565)).toBe('entree');
  });

  it('chaque point réel est classé comme attendu', () => {
    for (const [nom, p] of Object.entries(cas))
      for (const pt of p.points) expect(`${nom} ${pt.noeud} ${sens(nom, pt.noeud)}`).toBe(`${nom} ${pt.noeud} ${pt.attendu}`);
  });
});

describe('sensEntree, règles', () => {
  // Parking carré ; le nœud est sur son bord sud, une voie part vers le sud (dehors)
  const contour = [
    { lat: 44.84, lon: -0.58 },
    { lat: 44.84, lon: -0.579 },
    { lat: 44.841, lon: -0.579 },
    { lat: 44.841, lon: -0.58 },
    { lat: 44.84, lon: -0.58 },
  ];
  const noeud = { lat: 44.84, lon: -0.5795 };
  const dehors = { lat: 44.8395, lon: -0.5795 };
  const voie = (tags: Record<string, string>, versDehors: boolean): VoieOSM => ({
    tags: { highway: 'service', ...tags },
    noeuds: versDehors ? [1, 2] : [2, 1],
    geometrie: versDehors ? [noeud, dehors] : [dehors, noeud],
  });

  it('sens unique qui quitte le parking : sortie ; qui y arrive : entrée', () => {
    expect(sensEntree(1, noeud, [voie({ oneway: 'yes' }, true)], contour, false)).toBe('sortie');
    expect(sensEntree(1, noeud, [voie({ oneway: 'yes' }, false)], contour, false)).toBe('entree');
    expect(sensEntree(1, noeud, [voie({ oneway: '-1' }, true)], contour, false)).toBe('entree');
  });

  it('double sens, ou aucune voie : inconnu (le point reste une entrée)', () => {
    expect(sensEntree(1, noeud, [voie({}, true)], contour, false)).toBe('inconnu');
    expect(sensEntree(1, noeud, [], contour, false)).toBe('inconnu');
  });

  it('allée piétonne : ne dit rien du sens', () => {
    expect(sensEntree(1, noeud, [voie({ highway: 'footway', oneway: 'yes' }, true)], contour, false)).toBe('inconnu');
  });

  it('indices contradictoires (contour et pente) : doute', () => {
    // Le trafic quitte le parking… en descendant vers un souterrain
    expect(sensEntree(1, noeud, [voie({ oneway: 'yes', incline: 'down' }, true)], contour, true)).toBe('doute');
  });

  it('la pente ne compte que pour un souterrain', () => {
    expect(sensEntree(1, noeud, [voie({ oneway: 'yes', incline: 'up' }, true)], [], true)).toBe('sortie');
    expect(sensEntree(1, noeud, [voie({ oneway: 'yes', incline: 'up' }, true)], [], false)).toBe('inconnu');
  });
});

describe('repartirEntrees', () => {
  const point = (ref: string, sens: EntreeOSM['sens'], hauteur: number | null = null): EntreeOSM => ({
    lat: 44.84,
    lon: -0.58,
    ref,
    hauteur,
    sens,
    voies: [],
    souterrain: true,
  });
  const parking = (entrees: EntreeOSM[]): Parking =>
    ({ id: 'bm:1', nom: 'P', lat: 44.84, lon: -0.58, type: 'souterrain', hauteur: null, entrees, sources: [] }) as Parking;

  it('retire les sorties des entrées et les garde à part, sans les indices de tri', () => {
    const p = repartirEntrees(parking([point('node/1', 'entree', 1.8), point('node/2', 'sortie', 1.7)]));
    expect(p.entrees).toEqual([{ lat: 44.84, lon: -0.58, ref: 'node/1', hauteur: 1.8, sensUnique: true }]);
    expect(p.sorties).toEqual([{ lat: 44.84, lon: -0.58, ref: 'node/2', hauteur: 1.7 }]);
  });

  it('« sens unique » : seulement une entrée sûre, et si une sortie a une hauteur', () => {
    const p = repartirEntrees(parking([point('node/1', 'entree'), point('node/2', 'inconnu'), point('node/3', 'doute'), point('node/4', 'sortie', 1.8)]));
    expect(p.entrees.map((e) => !!e.sensUnique)).toEqual([true, false, false]);
    expect(repartirEntrees(parking([point('node/1', 'entree'), point('node/4', 'sortie')])).entrees[0]).not.toHaveProperty('sensUnique');
  });

  it('garde un sens douteux comme entrée à vérifier', () => {
    const p = repartirEntrees(parking([point('node/1', 'doute'), point('node/2', 'inconnu')]));
    expect(p.entrees.map((e) => [e.ref, !!e.aVerifier])).toEqual([
      ['node/1', true],
      ['node/2', false],
    ]);
    expect(p).not.toHaveProperty('sorties');
  });

  it('si tous les points semblent des sorties, les garde tous en entrées à vérifier', () => {
    const p = repartirEntrees(parking([point('node/1', 'sortie'), point('node/2', 'sortie')]));
    expect(p.entrees.map((e) => [e.ref, e.aVerifier])).toEqual([
      ['node/1', true],
      ['node/2', true],
    ]);
    expect(p).not.toHaveProperty('sorties');
  });
});
