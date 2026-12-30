import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import type { Lieu } from '../src/lib/lieu.ts';
import { idVille, lieuDeVille, lireVille, premiers, villeDeLieu } from '../src/lib/villes.ts';

const SAINT_DENIS: Lieu = { type: 'ville', nom: 'Saint-Denis', detail: 'Seine-Saint-Denis (93)', lat: 48.936, lon: 2.358 };

describe('villes enregistrées', () => {
  it('aller-retour entre le lieu choisi et la ville enregistrée', () => {
    const v = villeDeLieu(SAINT_DENIS, new Date('2026-12-30T15:00:00Z'));
    expect(lieuDeVille(v)).toEqual(SAINT_DENIS);
    expect(lireVille(JSON.parse(JSON.stringify(v)))).toEqual(v);
  });

  it('deux communes de même nom restent distinctes', () => {
    expect(idVille(SAINT_DENIS)).not.toBe(idVille({ nom: 'Saint-Denis', detail: 'Aude (11)' }));
    // Le département suffit à les départager
    const lignes = (JSON.parse(readFileSync('data/communes.json', 'utf8')).communes as string).split('\n').map((l) => l.split(';').slice(0, 2).join());
    expect(new Set(lignes).size).toBe(lignes.length);
  });

  it('refuse une ville abîmée', () => {
    for (const x of [null, 'Poitiers', { nom: 'Poitiers' }, { nom: 'Poitiers', detail: '', lat: 200, lon: 0 }]) expect(lireVille(x)).toBeNull();
  });

  it('le menu reste court, sans jamais cacher l’élément choisi', () => {
    expect(premiers([1, 2, 3], 3, 3)).toEqual([1, 2, 3]);
    expect(premiers([1, 2, 3, 4, 5], 2, 3)).toEqual([1, 2, 3]);
    expect(premiers([1, 2, 3, 4, 5], 5, 3)).toEqual([1, 2, 5]);
    expect(premiers([1, 2, 3, 4], null, 3)).toEqual([1, 2, 3]);
  });
});
