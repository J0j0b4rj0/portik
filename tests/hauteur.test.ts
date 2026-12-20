import { describe, expect, it } from 'vitest';
import { formatHauteur, hauteurReference, parseMaxheight } from '../src/lib/hauteur.ts';
import { hauteurBordeaux } from '../scripts/parkings/sources/bordeaux.ts';

describe('parseMaxheight (tag OSM)', () => {
  it.each([
    ['2.1', 2.1],
    ['2,10', 2.1],
    ['1.9 m', 1.9],
    ['190 cm', 1.9],
    ['190', 1.9],
    ['2100 mm', 2.1],
    ["6'6\"", 1.98],
    ["6'", 1.83],
    ['12 ft 6 in', 3.81],
  ])('« %s » → %s m', (brut, attendu) => {
    expect(parseMaxheight(brut)).toBe(attendu);
  });

  it('« none » = pas de limite', () => {
    expect(parseMaxheight('none')).toBe(Infinity);
  });

  it.each(['default', 'below_default', '', 'abc', '0.2', '45 m', null, undefined])('« %s » → inconnu', (brut) => {
    expect(parseMaxheight(brut)).toBeNull();
  });
});

describe('hauteurReference (code couleur)', () => {
  it('utilise la hauteur standard', () => {
    expect(hauteurReference({ std: 1.9, max: 2.6 })).toBe(1.9);
  });
  it('prend la plus petite si la source est incohérente', () => {
    expect(hauteurReference({ std: 2.9, max: 1.9 })).toBe(1.9);
  });
  it('se rabat sur la max si la standard manque', () => {
    expect(hauteurReference({ std: null, max: 4 })).toBe(4);
  });
  it('inconnue sans donnée', () => {
    expect(hauteurReference(null)).toBeNull();
  });
});

describe('hauteurBordeaux', () => {
  it('ignore max quand elle égale std', () => {
    expect(hauteurBordeaux(1.9, 1.9)).toEqual({ std: 1.9, max: null, source: 'bordeaux-metropole' });
  });
  it('signale une incohérence', () => {
    expect(hauteurBordeaux(2.9, 1.9)?.remarque).toMatch(/incohérentes/);
  });
  it('0 ou null = inconnue', () => {
    expect(hauteurBordeaux(0, null)).toBeNull();
  });
});

describe('formatHauteur', () => {
  it('formate en français', () => {
    expect(formatHauteur(1.9)).toBe('1,90 m');
    expect(formatHauteur(null)).toBe('inconnue');
    expect(formatHauteur(Infinity)).toBe('sans limite');
  });
});
