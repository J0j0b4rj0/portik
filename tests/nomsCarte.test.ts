import type { LayerSpecification, StyleSpecification } from 'maplibre-gl';
import { describe, expect, it } from 'vitest';
import { nomsEnFrancais } from '../src/lib/nomsCarte.ts';

// Libellés du style « liberty » d'OpenFreeMap
const NOM = ['case', ['has', 'name:nonlatin'], ['concat', ['get', 'name:latin'], '\n', ['get', 'name:nonlatin']], ['coalesce', ['get', 'name_en'], ['get', 'name']]];
const couches = [
  { id: 'fond', type: 'background' },
  { id: 'label_country_1', type: 'symbol', source: 'o', 'source-layer': 'place', layout: { 'text-field': NOM, 'text-size': 12 } },
  { id: 'highway-shield-non-us', type: 'symbol', source: 'o', 'source-layer': 'transportation_name', layout: { 'text-field': ['to-string', ['get', 'ref']] } },
  { id: 'fleches', type: 'symbol', source: 'o', 'source-layer': 'transportation', layout: { 'icon-image': 'arrow' } },
] as LayerSpecification[];
const layers = nomsEnFrancais({ version: 8, sources: {}, layers: couches } as StyleSpecification).layers;

describe('nomsEnFrancais', () => {
  it('prend le nom français, sinon le nom local, jamais l’anglais', () => {
    expect(layers[1]).toMatchObject({ layout: { 'text-field': ['coalesce', ['get', 'name:fr'], ['get', 'name']] } });
  });

  it('ne touche ni aux numéros de route, ni aux autres couches, ni au reste du libellé', () => {
    expect([layers[0], layers[2], layers[3]]).toEqual([couches[0], couches[2], couches[3]]);
    expect(layers[1]).toMatchObject({ layout: { 'text-size': 12 } });
  });
});
