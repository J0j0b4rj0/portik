<script lang="ts">
  import { onMount } from 'svelte';
  import {
    GeolocateControl,
    Map as CarteML,
    setWorkerUrl,
    type GeoJSONSource,
    type MapLayerMouseEvent,
    type MapMouseEvent,
  } from 'maplibre-gl';
  import type { FeatureCollection } from 'geojson';
  import 'maplibre-gl/dist/maplibre-gl.css';
  // MapLibre 6 charge son worker à côté de son propre fichier : une fois le code
  // regroupé par Vite, ce chemin n'existe plus, on le fournit donc explicitement.
  import urlWorker from 'maplibre-gl/dist/maplibre-gl-worker.mjs?url';
  import type { Parking } from '../lib/model.ts';
  import type { Zone } from '../lib/parkings.ts';
  import { hauteurReference } from '../lib/hauteur.ts';
  import { dessinerMarqueur, COULEURS, type Statut } from '../lib/marqueurs.ts';

  interface Props {
    parkings: Parking[];
    zone: Zone;
    selection: string | null;
    /** Hauteur (px) cachée en bas par la bottom sheet, pour recentrer au-dessus */
    margeBas?: number;
    onselect: (id: string | null) => void;
  }
  let { parkings, zone, selection, margeBas = 0, onselect }: Props = $props();

  let conteneur: HTMLDivElement;
  let carte: CarteML | undefined;
  let prete = $state(false);

  setWorkerUrl(urlWorker);

  const STYLE = 'https://tiles.openfreemap.org/styles/liberty';

  const libelleHauteur = (p: Parking) => {
    if (p.hauteur?.sansLimite) return '';
    const h = hauteurReference(p.hauteur);
    return h == null ? '' : h.toLocaleString('fr-FR', { minimumFractionDigits: 2 }) + ' m';
  };

  function geojson(liste: Parking[]): FeatureCollection {
    return {
      type: 'FeatureCollection',
      features: liste.map((p) => ({
        type: 'Feature',
        id: p.id,
        geometry: { type: 'Point', coordinates: [p.lon, p.lat] },
        // Étape 2 : statut calculé selon le véhicule choisi
        properties: { id: p.id, nom: p.nom, statut: 'gris' satisfies Statut, hauteur: libelleHauteur(p) },
      })),
    };
  }

  onMount(() => {
    const c = new CarteML({
      container: conteneur,
      style: STYLE,
      center: zone.centre,
      zoom: zone.zoom,
      attributionControl: false,
      maxPitch: 0,
      dragRotate: false,
    });
    carte = c;
    c.touchZoomRotate.disableRotation();
    // Attribution : affichée par notre propre mention en français (voir plus bas),
    // celle du style OpenFreeMap étant en anglais et sur plusieurs lignes.
    c.addControl(
      new GeolocateControl({ positionOptions: { enableHighAccuracy: true }, trackUserLocation: true }),
      'top-right',
    );

    c.on('load', () => {
      for (const s of Object.keys(COULEURS) as Statut[]) {
        c.addImage(`parking-${s}`, dessinerMarqueur(s), { pixelRatio: 2 });
      }
      c.addSource('parkings', { type: 'geojson', data: geojson(parkings) });
      c.addLayer({
        id: 'selection',
        type: 'circle',
        source: 'parkings',
        filter: ['==', ['get', 'id'], ''],
        paint: { 'circle-radius': 24, 'circle-color': '#0147d4', 'circle-opacity': 0.25, 'circle-stroke-width': 2, 'circle-stroke-color': '#0147d4' },
      });
      c.addLayer({
        id: 'parkings',
        type: 'symbol',
        source: 'parkings',
        layout: {
          'icon-image': ['concat', 'parking-', ['get', 'statut']],
          'icon-allow-overlap': true,
          'text-field': ['step', ['zoom'], '', 13, ['get', 'hauteur'], 16, ['format', ['get', 'nom'], {}, '\n', {}, ['get', 'hauteur'], { 'font-scale': 0.9 }]],
          'text-font': ['Noto Sans Bold'],
          'text-size': 12,
          'text-offset': [0, 1.4],
          'text-anchor': 'top',
          'text-optional': true,
          'text-max-width': 9,
        },
        paint: { 'text-color': '#1c2433', 'text-halo-color': '#fff', 'text-halo-width': 1.5 },
      });
      c.on('click', 'parkings', (e: MapLayerMouseEvent) => {
        const id = e.features?.[0]?.properties?.id;
        if (id) onselect(id);
      });
      c.on('click', (e: MapMouseEvent) => {
        if (!c.queryRenderedFeatures(e.point, { layers: ['parkings'] }).length) onselect(null);
      });
      c.on('mouseenter', 'parkings', () => (c.getCanvas().style.cursor = 'pointer'));
      c.on('mouseleave', 'parkings', () => (c.getCanvas().style.cursor = ''));
      prete = true;
    });
    return () => c.remove();
  });

  $effect(() => {
    if (prete) (carte!.getSource('parkings') as GeoJSONSource).setData(geojson(parkings));
  });

  $effect(() => {
    if (!prete) return;
    carte!.setFilter('selection', ['==', ['get', 'id'], selection ?? '']);
    const p = selection && parkings.find((x) => x.id === selection);
    if (p) {
      carte!.easeTo({
        center: [p.lon, p.lat],
        zoom: Math.max(carte!.getZoom(), 15),
        // En plein écran, la feuille couvre presque tout : on plafonne le décalage
        padding: { top: 0, left: 0, right: 0, bottom: Math.min(margeBas, conteneur.clientHeight * 0.6) },
        duration: 500,
      });
    }
  });

  /** Recentre la carte (après un retour depuis la liste, la taille a pu changer) */
  export function redimensionner() {
    carte?.resize();
  }
</script>

<div class="carte" bind:this={conteneur} role="application" aria-label="Carte des parkings"></div>
<div class="attribution">
  <a href="https://openfreemap.org" target="_blank" rel="noopener">OpenFreeMap</a> ·
  <a href="https://www.openmaptiles.org/" target="_blank" rel="noopener">© OpenMapTiles</a> ·
  <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">© contributeurs OpenStreetMap</a>
</div>

<style>
  .carte {
    position: absolute;
    inset: 0;
  }
  .attribution {
    position: absolute;
    right: 0;
    bottom: 0;
    z-index: 2;
    padding: 2px 6px;
    border-top-left-radius: 6px;
    background: rgb(255 255 255 / 0.8);
    font-size: 11px;
    color: #333;
  }
  .attribution a {
    color: inherit;
    text-decoration: none;
  }
  .carte :global(.maplibregl-ctrl-top-right) {
    top: calc(env(safe-area-inset-top, 0px) + 64px);
  }
</style>
