import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { decoderCommunes, type FichierCommunes } from '../src/lib/communes.ts';
import { actionEntree } from '../src/lib/recherche.ts';

const communes = decoderCommunes(JSON.parse(readFileSync('data/communes.json', 'utf8')) as FichierCommunes);
const parkings = [
  { id: 'a', nom: 'Hôtel de Ville' },
  { id: 'b', nom: 'Carnot' },
  { id: 'c', nom: 'Parking' },
  { id: 'd', nom: 'Parking' },
];

describe('touche Entrée dans la recherche', () => {
  it.each(['poitiers', ' Poitiers ', 'PÉRIGUEUX', 'st etienne', 'saint-denis 93'])('« %s » : choisit la ville, sans rien envoyer', (q) => {
    expect(actionEntree(q, [], communes).type).toBe('ville');
  });

  it('choisit un parking proposé dont c’est le nom exact', () => {
    expect(actionEntree('hotel de ville', parkings, communes)).toEqual({ type: 'parking', id: 'a' });
  });

  it('plusieurs du même nom : à choisir dans la liste, sans rien envoyer', () => {
    expect(actionEntree('Saint-Denis', [], communes)).toEqual({ type: 'a-choisir' });
    // La Rochelle a une homonyme en Haute-Saône : le département tranche
    expect(actionEntree('la rochelle', [], communes)).toEqual({ type: 'a-choisir' });
    expect(actionEntree('la rochelle 17', [], communes)).toMatchObject({ type: 'ville', commune: { dep: '17' } });
    expect(actionEntree('parking', parkings, communes)).toEqual({ type: 'a-choisir' });
    expect(actionEntree('Poitiers', [{ id: 'p', nom: 'Poitiers' }], communes)).toEqual({ type: 'a-choisir' });
  });

  it.each(['10 rue carnot', 'rue carnot', 'poit', 'hotel de vil', 'poitiers 10 rue carnot'])('« %s » : cherche l’adresse', (q) => {
    expect(actionEntree(q, parkings, communes)).toEqual({ type: 'adresse' });
  });

  it('attend la liste des communes avant d’envoyer ce qui est peut-être une ville', () => {
    expect(actionEntree('poitiers', [], null)).toEqual({ type: 'communes-inconnues' });
    expect(actionEntree('saint denis 93', [], null)).toEqual({ type: 'communes-inconnues' });
    expect(actionEntree('10 rue carnot', [], null)).toEqual({ type: 'adresse' });
  });

  it.each(['', '  ', 'a', 'zq'])('« %s » : trop court, rien', (q) => {
    expect(actionEntree(q, [], communes)).toEqual({ type: 'rien' });
  });
});
