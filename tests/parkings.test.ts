import { describe, expect, it } from 'vitest';
import { estPerime, etatsFrais } from '../src/lib/parkings.ts';
import type { EtatDirect } from '../src/lib/model.ts';

const maintenant = Date.parse('2026-12-22T21:30:00Z');
const etat = (date: string | null, libres = 21): EtatDirect => ({ libres, total: 400, etat: 'ouvert', date });

describe('estPerime', () => {
  it('considère arrêté un comptage de plus de 2 h, ou non daté', () => {
    expect(estPerime(etat('2026-12-22T21:21:18+00:00'), maintenant)).toBe(false);
    expect(estPerime(etat('2026-12-22T19:31:00+00:00'), maintenant)).toBe(false);
    expect(estPerime(etat('2026-12-22T19:29:00+00:00'), maintenant)).toBe(true);
    expect(estPerime(etat('2026-08-03T09:34:02+00:00'), maintenant)).toBe(true); // Salinières
    expect(estPerime(etat(null), maintenant)).toBe(true);
    expect(estPerime(etat('pas une date'), maintenant)).toBe(true);
  });
});

describe('etatsFrais', () => {
  it('écarte les comptages arrêtés, qui comptent alors comme sans donnée', () => {
    const frais = etatsFrais(
      {
        'bm:244': etat('2026-12-22T21:21:18+00:00', 194),
        'bm:228': etat('2026-08-03T09:34:02+00:00', 21),
        'bm:1': { libres: null, total: null, etat: 'complet', date: '2025-05-01T10:00:00Z' },
      },
      maintenant,
    );
    expect(Object.keys(frais)).toEqual(['bm:244']);
    expect(frais['bm:244'].libres).toBe(194);
  });
});
