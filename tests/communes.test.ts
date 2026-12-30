import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { chercherCommunes, decoderCommunes, normaliserVille, type FichierCommunes } from '../src/lib/communes.ts';

const fichier = JSON.parse(readFileSync('data/communes.json', 'utf8')) as FichierCommunes;
const communes = decoderCommunes(fichier);
const premier = (q: string) => {
  const c = chercherCommunes(communes, q, 1)[0];
  return c ? `${c.nom} (${c.dep})` : null;
};

describe('liste des communes', () => {
  it('couvre la métropole, avec un département et une position partout', () => {
    expect(communes.length).toBeGreaterThan(34_000);
    expect(Object.keys(fichier.departements)).toHaveLength(96);
    expect(communes.filter((c) => c.departement === c.dep || !(c.lat > 41 && c.lat < 51.2 && c.lon > -5.3 && c.lon < 9.7))).toEqual([]);
  });

  it('place une ville à sa mairie, pas au centre géométrique (Arles : 15 km d’écart)', () => {
    expect(chercherCommunes(communes, 'Arles', 1)[0]).toMatchObject({ nom: 'Arles', departement: 'Bouches-du-Rhône', lat: 43.677, lon: 4.627 });
  });
});

describe('chercherCommunes', () => {
  it.each([
    ['poitiers', 'Poitiers (86)'],
    ['POITI', 'Poitiers (86)'],
    ['perigueux', 'Périgueux (24)'],
    ['Périgueux', 'Périgueux (24)'],
    // « St » pour « Saint », tirets oubliés
    ['st etienne', 'Saint-Étienne (42)'],
    ['St-Étienne', 'Saint-Étienne (42)'],
    ['saint medard en jalles', 'Saint-Médard-en-Jalles (33)'],
    ['ste foy la grande', 'Sainte-Foy-la-Grande (33)'],
    ['bourg st maurice', 'Bourg-Saint-Maurice (73)'],
    // Article oublié, apostrophes, ligatures, mot du milieu
    ['rochelle', 'La Rochelle (17)'],
    ['le havre', 'Le Havre (76)'],
    ['laigle', "L'Aigle (61)"],
    ['l’haÿ les roses', "L'Haÿ-les-Roses (94)"],
    ['oeting', 'Œting (57)'],
    ['aix provence', 'Aix-en-Provence (13)'],
    // Département pour départager
    ['saint denis', 'Saint-Denis (93)'],
    ['saint denis 11', 'Saint-Denis (11)'],
    // Nom entier avant un nom plus peuplé qui commence pareil
    ['bron', 'Bron (69)'],
    ['zzz', null],
    ['p', null],
    ['', null],
  ])('« %s » : %s', (q, attendu) => {
    expect(premier(q)).toBe(attendu);
  });

  it('ne dépasse pas le nombre demandé', () => {
    expect(chercherCommunes(communes, 'saint', 8)).toHaveLength(8);
  });

  it('normalise sans toucher aux « st » à l’intérieur d’un mot', () => {
    expect(normaliserVille('Brest')).toBe('brest');
    expect(normaliserVille(" L'Île-d'Yeu ")).toBe('l ile d yeu');
  });
});
