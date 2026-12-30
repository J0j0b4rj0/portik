import type { StyleSpecification } from 'maplibre-gl';

/**
 * Noms du fond de carte en français quand OpenStreetMap les donne (« Belgique », « Pays-Bas »), sinon le nom
 * local : le style d'OpenFreeMap les demande en anglais. Les numéros de route ne sont pas touchés.
 */
export function nomsEnFrancais(style: StyleSpecification): StyleSpecification {
  return {
    ...style,
    layers: style.layers.map((couche) => {
      if (couche.type !== 'symbol' || !/"name[:_"]/.test(JSON.stringify(couche.layout?.['text-field'] ?? ''))) return couche;
      return { ...couche, layout: { ...couche.layout, 'text-field': ['coalesce', ['get', 'name:fr'], ['get', 'name']] } };
    }),
  };
}
