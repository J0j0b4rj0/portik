import { describe, expect, it } from 'vitest';
import { grouperSuperposes, hauteurGroupe, lireMembres, membresTexte } from '../src/lib/superposes.ts';

// Coordonnées réelles des trois parkings Belcier (gare Saint-Jean), à 2 à 4 m l'un de l'autre
const P3 = { id: 'bm:253', lat: 44.8223325, lon: -0.5551923 };
const P3_ARRET_MINUTE = { id: 'bm:1575', lat: 44.822314, lon: -0.5552388 };
const P4 = { id: 'bm:503', lat: 44.8223342, lon: -0.5552405 };
// Parc Relais La Gardette Nord et Sud, à 20,7 m : deux parkings distincts
const GARDETTE_NORD = { id: 'bm:211', lat: 44.86, lon: -0.5 };
const GARDETTE_SUD = { id: 'bm:263', lat: 44.86 + 20.7 / 111_195, lon: -0.5 };

describe('grouperSuperposes', () => {
  it('les trois parkings Belcier forment un seul groupe', () => {
    const g = grouperSuperposes([P4, GARDETTE_NORD, P3, P3_ARRET_MINUTE, GARDETTE_SUD]);
    expect(g.map((x) => x.map((p) => p.id))).toEqual([['bm:1575', 'bm:253', 'bm:503']]);
  });

  it('à plus de 10 m, deux parkings restent séparés', () => {
    expect(grouperSuperposes([GARDETTE_NORD, GARDETTE_SUD])).toEqual([]);
  });

  it('de proche en proche : A à 8 m de B, B à 8 m de C, un seul groupe', () => {
    const pas = 8 / 111_195;
    const l = [0, 1, 2].map((k) => ({ id: `p${k}`, lat: 45 + k * pas, lon: 1 }));
    expect(grouperSuperposes(l)).toHaveLength(1);
  });

  it('un parking seul (par exemple, le seul où le véhicule passe) ne forme pas de groupe', () => {
    expect(grouperSuperposes([P3])).toEqual([]);
  });

  it('de part et d’autre d’une limite de case de la grille', () => {
    const a = { id: 'a', lat: 44.0000001, lon: 0 };
    const b = { id: 'b', lat: 43.9999999 - 5 / 111_195, lon: 0 };
    expect(grouperSuperposes([a, b])).toHaveLength(1);
  });
});

describe('hauteurGroupe', () => {
  it('même hauteur pour tous : une seule valeur', () => {
    expect(hauteurGroupe([1880, 1880, 1880])).toBe('1,88 m');
  });
  it('hauteurs différentes (après une correction) : la fourchette', () => {
    expect(hauteurGroupe([1880, 1850, 1880])).toBe('1,85 à 1,88 m');
  });
  it('hauteurs inconnues ignorées ; aucune connue : vide', () => {
    expect(hauteurGroupe([null, 1880])).toBe('1,88 m');
    expect(hauteurGroupe([null, null])).toBe('');
  });
});

describe('membres', () => {
  it('aller-retour des identifiants', () => {
    expect(lireMembres(membresTexte(['bm:253', 'bm:503']))).toEqual(['bm:253', 'bm:503']);
  });
});
