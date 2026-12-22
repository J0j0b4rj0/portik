import { describe, expect, it } from 'vitest';
import { evaluer, formatMarge } from '../src/lib/compatibilite.ts';
import type { Hauteur } from '../src/lib/model.ts';

const h = (std: number | null, max: number | null = null, extra: Partial<Hauteur> = {}): Hauteur => ({
  std,
  max,
  source: 'bordeaux-metropole',
  ...extra,
});

describe('evaluer', () => {
  it.each([
    // limite 1,90 m
    [1790, 'vert', 110],
    [1800, 'vert', 100], // 10 cm pile : vert
    [1801, 'orange', 99],
    [1900, 'orange', 0], // 0 cm : passe, de justesse
    [1901, 'rouge', -1],
    [2000, 'rouge', -100],
  ])('véhicule %i mm sous 1,90 m → %s (marge %i mm)', (vehicule, statut, marge) => {
    expect(evaluer(h(1.9), vehicule)).toMatchObject({ statut, margeMm: marge, limiteMm: 1900 });
  });

  it('évite les erreurs d’arrondi des décimales (2,1 m)', () => {
    expect(evaluer(h(2.1), 2000).margeMm).toBe(100);
    expect(evaluer(h(2.1), 2000).statut).toBe('vert');
  });

  it('gris si la hauteur est inconnue', () => {
    expect(evaluer(null, 1800).statut).toBe('gris');
    expect(evaluer(h(null), 1800).statut).toBe('gris');
  });

  it('gris sans véhicule, mais la limite reste connue', () => {
    expect(evaluer(h(1.9), null)).toEqual({ statut: 'gris', limiteMm: 1900, margeMm: null, zoneHaute: false });
  });

  it('vert sans limite de hauteur', () => {
    expect(evaluer(h(null, null, { sansLimite: true }), 3500).statut).toBe('vert');
  });

  it('se fie à la hauteur standard, et signale la zone haute', () => {
    const v = evaluer(h(1.9, 2.6), 2200);
    expect(v).toMatchObject({ statut: 'rouge', zoneHaute: true, margeMm: -300 });
    expect(evaluer(h(1.9, 2.1), 2200).zoneHaute).toBe(false);
  });

  it('prend la plus petite hauteur si la source est incohérente', () => {
    expect(evaluer(h(2.9, 1.9), 2000).statut).toBe('rouge');
  });

  it('se rabat sur la hauteur max si la standard manque', () => {
    expect(evaluer(h(null, 4), 2650).statut).toBe('vert');
  });
});

describe('formatMarge', () => {
  it('arrondit du côté prudent', () => {
    expect(formatMarge(99)).toBe('9 cm'); // marge : vers le bas
    expect(formatMarge(100)).toBe('10 cm');
    expect(formatMarge(-75)).toBe('8 cm'); // manque : vers le haut
    expect(formatMarge(-1)).toBe('1 cm');
  });
  it('passe en mètres à partir de 1 m', () => {
    expect(formatMarge(999)).toBe('99 cm');
    expect(formatMarge(1000)).toBe('1,00 m');
    expect(formatMarge(2119)).toBe('2,11 m'); // toujours vers le bas
    expect(formatMarge(-1201)).toBe('1,21 m'); // manque : vers le haut
  });
});
