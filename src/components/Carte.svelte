<script lang="ts">
  import { onMount, tick, untrack } from 'svelte';
  import {
    GeolocateControl,
    Map as CarteML,
    Marker,
    setWorkerUrl,
    type ExpressionSpecification,
    type GeoJSONSource,
    type MapLayerMouseEvent,
    type MapMouseEvent,
    type FilterSpecification,
    type SymbolLayerSpecification,
  } from 'maplibre-gl';
  import type { FeatureCollection, Point } from 'geojson';
  import 'maplibre-gl/dist/maplibre-gl.css';
  // MapLibre 6 charge son worker à côté de son propre fichier : une fois le code
  // regroupé par Vite, ce chemin n'existe plus, on le fournit donc explicitement.
  import urlWorker from 'maplibre-gl/dist/maplibre-gl-worker.mjs?url';
  import type { Parking } from '../lib/model.ts';
  import type { Zone } from '../lib/parkings.ts';
  import { RANG_STATUT } from '../lib/compatibilite.ts';
  import { evaluerAcces, hauteurAffichee } from '../lib/acces.ts';
  import { destinationsDe } from '../lib/itineraire.ts';
  import { formatHauteur } from '../lib/hauteur.ts';
  import { position } from '../lib/position.svelte.ts';
  import { entreeChoisie } from '../lib/entree.svelte.ts';
  import { dessinerBulleTarif, dessinerEtoile, dessinerMarqueur, dessinerPastille, COULEURS, type Statut } from '../lib/marqueurs.ts';
  import { moinsChers, peutEtreMoinsCher, resumeTarif, type CandidatPrix, type ResumeTarif } from '../lib/tarif.ts';
  import { grouperSuperposes, hauteurGroupe, lireMembres, membresTexte } from '../lib/superposes.ts';
  import type { Verdict } from '../lib/compatibilite.ts';
  import type { Feature } from 'geojson';

  interface Props {
    parkings: Parking[];
    /** Parkings dessinés (filtre « Où je passe »), null : tous */
    affiches?: Set<string> | null;
    zone: Zone;
    selection: string | null;
    /** Identifiants des parkings favoris (petite étoile sur le marqueur) */
    favoris: Set<string>;
    /** Dernière position connue d'un favori disparu des données, à signaler sur la carte */
    repere?: { nom: string; lat: number; lon: number } | null;
    /** Hauteur totale du véhicule actif (mm), null sans véhicule */
    vehiculeMm: number | null;
    /** Hauteur (px) cachée en bas par la bottom sheet, pour recentrer au-dessus */
    margeBas?: number;
    onselect: (id: string | null) => void;
    /** Appui sur un marqueur de parkings superposés : choix entre eux */
    onchoix?: (ids: string[]) => void;
    /** Parkings superposés dont le choix est ouvert dans la fiche du bas */
    choix?: string[] | null;
    /** L'utilisateur déplace ou zoome la carte à la main */
    ondeplacement?: () => void;
  }
  let {
    parkings,
    affiches = null,
    zone,
    selection,
    favoris,
    repere = null,
    vehiculeMm,
    margeBas = 0,
    onselect,
    onchoix,
    choix = null,
    ondeplacement,
  }: Props = $props();

  let conteneur: HTMLDivElement;
  let carte: CarteML | undefined;
  let prete = $state(false);

  setWorkerUrl(urlWorker);

  const STYLE = 'https://tiles.openfreemap.org/styles/liberty';
  /** Jusqu'à ce zoom, les parkings proches sont regroupés en bulles */
  const GROUPES_ZOOM_MAX = 13;
  /** Pastilles de hauteur à partir de ce zoom (bulles alors séparées) */
  const PASTILLES_ZOOM_MIN = 14;
  /**
   * Entrées du parking sélectionné (points et noms) à partir de ce zoom : de plus loin, elles se
   * confondent avec son marqueur, que le point bleu de l'entrée choisie recouvrirait
   */
  const ZOOM_ENTREES = 15;
  /**
   * Bulles de tarif à partir de ce zoom. Entre PASTILLES_ZOOM_MIN et lui, seul le moins cher des
   * parkings visibles montre son tarif (en bleu) : tous les tarifs y feraient du bruit.
   */
  const TARIFS_ZOOM_MIN = 15;
  /** Texte des bulles de tarif (px) */
  const TAILLE_TARIF = 11.5;
  /** Position du texte de la bulle de tarif (em) : à droite du marqueur, un peu au-dessus de son centre */
  const DECALAGE_TARIF: [number, number] = [2.3, -0.25];
  /** Marge de la bulle autour de son texte (px), à gauche et à droite */
  const MARGE_TEXTE_TARIF = 6;
  /** Hors bulles : seuls les parkings individuels */
  const INDIVIDUELS: ['!', ['has', string]] = ['!', ['has', 'point_count']];
  /** Marqueur de parkings superposés (au même endroit) : il porte la liste de ses membres */
  const SUPERPOSES: FilterSpecification = ['all', INDIVIDUELS, ['has', 'membres']];
  const SIMPLES: FilterSpecification = ['all', INDIVIDUELS, ['!', ['has', 'membres']]];
  /** Le parking choisi, ou le marqueur de superposés qui le contient */
  const estChoisi = (id: string | null): ExpressionSpecification => [
    'any',
    ['==', ['get', 'id'], id ?? ''],
    ['in', `|${id ?? ''}|`, ['coalesce', ['get', 'membres'], '']],
  ];
  const AVEC_TARIF: ExpressionSpecification = ['!=', ['get', 'tarif'], ''];
  /** Tarifs neutres : tous sauf les moins chers, dessinés à part en bleu */
  const filtreTarifs = (ids: string[]): FilterSpecification => [
    'all',
    INDIVIDUELS,
    AVEC_TARIF,
    ['!', ['in', ['get', 'id'], ['literal', ids]]],
  ];
  const filtreMoinsChers = (ids: string[]): FilterSpecification => [
    'all',
    INDIVIDUELS,
    AVEC_TARIF,
    ['in', ['get', 'id'], ['literal', ids]],
  ];

  /** Parking qui peut être le moins cher (tarif sûr, le véhicule y passe…), avec son prix d'une heure */
  interface Eligible {
    id: string;
    lon: number;
    lat: number;
    prixHeure: number;
    /** Texte de sa bulle, pour savoir si elle tient entière à l'écran */
    texte: string;
  }
  /** Candidats au « moins cher » parmi les parkings dessinés, recalculés avec les données */
  let eligibles: Eligible[] = [];
  /** Parkings dont le tarif est mis en valeur (bleu) */
  let moinsChersActuels: string[] = [];
  /** Couches qui redessinent le parking sélectionné au-dessus des autres, avec leur filtre d'origine */
  const COUCHES_CHOISI = new Map<string, FilterSpecification>();
  /** Couches du parking ouvert alors que le filtre le masque, dessiné à part (source « isole ») */
  const COUCHES_ISOLE: string[] = [];
  const filtreChoisi = (base: FilterSpecification, id: string | null): FilterSpecification =>
    ['all', base as ExpressionSpecification, estChoisi(id)];

  /** Parkings dessinés sur la carte, filtre « Où je passe » appliqué */
  const dessines = () => (affiches ? parkings.filter((p) => affiches.has(p.id)) : parkings);

  /**
   * Parking ouvert (depuis la liste, les favoris…) que le filtre masque : dessiné à part, hors
   * des bulles de regroupement et de leur compte, tant que sa fiche est ouverte.
   */
  const isole = () => (selection && affiches && !affiches.has(selection) ? parkings.filter((p) => p.id === selection) : []);

  /**
   * @param candidats reçoit les parkings qui peuvent être mis en valeur comme le moins cher :
   *   tarif d'une heure sûr, pas réservé à la clientèle, et le véhicule y passe (sans véhicule : tous)
   */
  function geojson(liste: Parking[], vehicule: number | null, fav: Set<string>, candidats?: Eligible[]): FeatureCollection {
    interface Info {
      p: Parking;
      v: Verdict;
      tarif: ResumeTarif | null;
      eligible: boolean;
    }
    const infos = new Map<string, Info>(
      liste.map((p) => {
        // Parking ouvert : verdict par l'entrée choisie dans la fiche ; les autres, par leur meilleure entrée
        const choisie = p.id === selection && entreeChoisie.parkingId === p.id ? entreeChoisie.libelle : null;
        const v = evaluerAcces(p, vehicule, choisie);
        const tarif = resumeTarif(p);
        const passe = vehicule == null ? null : v.statut === 'vert' || v.statut === 'orange';
        return [p.id, { p, v, tarif, eligible: !!tarif && peutEtreMoinsCher(p, tarif, passe) }];
      }),
    );
    const point = (
      id: string,
      lon: number,
      lat: number,
      props: { nom: string; statut: Statut; hauteur: string; favori: boolean; tarif: ResumeTarif | null; eligible: boolean },
      extra: Record<string, string | number> = {},
    ): Feature => {
      if (candidats && props.eligible && props.tarif)
        candidats.push({ id, lon, lat, prixHeure: props.tarif.prixHeure, texte: props.tarif.texte });
      return {
        type: 'Feature',
        id,
        geometry: { type: 'Point', coordinates: [lon, lat] },
        properties: {
          id,
          nom: props.nom,
          statut: props.statut,
          hauteur: props.hauteur,
          rang: RANG_STATUT[props.statut],
          favori: props.favori ? 1 : 0,
          tarif: props.tarif?.texte ?? '',
          // Les moins chers placés d'abord quand la place manque
          prixHeure: props.tarif?.prixHeure ?? 999,
          // Parkings représentés, pour le compte des bulles de regroupement
          nombre: 1,
          ...extra,
        },
      };
    };

    // Parkings superposés (même endroit) : un seul marqueur. Avec « Où je passe », seuls les
    // parkings dessinés comptent : s'il n'en reste qu'un, il garde son marqueur normal.
    const groupes = grouperSuperposes(liste);
    const dansUnGroupe = new Set(groupes.flat().map((p) => p.id));
    const features: Feature[] = [];
    for (const { p, v, tarif, eligible } of infos.values()) {
      if (dansUnGroupe.has(p.id)) continue;
      features.push(
        point(p.id, p.lon, p.lat, { nom: p.nom, statut: v.statut, hauteur: hauteurAffichee(p, v) ?? '', favori: fav.has(p.id), tarif, eligible }),
      );
    }
    for (const g of groupes) {
      const membres = g.map((p) => infos.get(p.id)!);
      // Couleur : le meilleur verdict, comme les bulles de regroupement
      const meilleur = membres.reduce((a, b) => (RANG_STATUT[b.v.statut] < RANG_STATUT[a.v.statut] ? b : a));
      // Tarif : le moins cher où l'on passe (il peut passer en bleu), sinon le moins cher connu
      const parPrix = (l: Info[]) => l.filter((m) => m.tarif).sort((a, b) => a.tarif!.prixHeure - b.tarif!.prixHeure);
      const moinsCher = parPrix(membres.filter((m) => m.eligible))[0] ?? parPrix(membres)[0];
      const ids = g.map((p) => p.id);
      const f = point(
        `groupe:${ids[0]}`,
        g.reduce((s, p) => s + p.lon, 0) / g.length,
        g.reduce((s, p) => s + p.lat, 0) / g.length,
        {
          nom: `${g.length} parkings`,
          statut: meilleur.v.statut,
          hauteur: hauteurGroupe(membres.map((m) => m.v.limiteMm)),
          favori: ids.some((id) => fav.has(id)),
          tarif: moinsCher?.tarif ?? null,
          eligible: !!moinsCher?.eligible,
        },
        { nombre: g.length, membres: membresTexte(ids) },
      );
      features.push(f);
    }
    return { type: 'FeatureCollection', features };
  }

  /** Bleu de l'appli (var(--bleu)) : entrée choisie dans la fiche */
  const BLEU_ENTREE = '#0147d4';

  /** Halo bleu autour du parking sélectionné */
  const HALO_SELECTION = {
    type: 'circle',
    paint: { 'circle-radius': 24, 'circle-color': BLEU_ENTREE, 'circle-opacity': 0.25, 'circle-stroke-width': 2, 'circle-stroke-color': BLEU_ENTREE },
  } as const;

  /** Entrées véhicules du parking sélectionné, avec les libellés de la fiche */
  function geojsonEntrees(id: string | null, choisie: string | null): FeatureCollection {
    const p = id ? parkings.find((x) => x.id === id) : null;
    const entrees = p ? destinationsDe(p).filter((d) => d.estEntree) : [];
    return {
      type: 'FeatureCollection',
      features: entrees.map((d) => ({
        type: 'Feature',
        geometry: { type: 'Point', coordinates: [d.lon, d.lat] },
        properties: {
          libelle: d.hauteur ? `${d.libelle} · ${formatHauteur(d.hauteur)}` : d.libelle,
          choisie: d.libelle === choisie,
        },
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
    const localisation = new GeolocateControl({ positionOptions: { enableHighAccuracy: true }, trackUserLocation: true });
    c.addControl(localisation, 'top-right');
    // Position gardée (sur le téléphone) pour proposer l'entrée la plus proche
    localisation.on('geolocate', (e) => {
      position.derniere = { lat: e.coords.latitude, lon: e.coords.longitude, date: Date.now() };
    });

    c.on('load', () => {
      for (const s of Object.keys(COULEURS) as Statut[]) {
        c.addImage(`parking-${s}`, dessinerMarqueur(s), { pixelRatio: 2 });
        const { image, options } = dessinerPastille(s);
        c.addImage(`pastille-${s}`, image, options);
      }
      c.addImage('etoile', dessinerEtoile(), { pixelRatio: 2 });
      for (const [nom, moinsCher] of [['tarif', false], ['tarif-moins-cher', true]] as const) {
        const { image, options } = dessinerBulleTarif(moinsCher);
        c.addImage(nom, image, options);
      }
      c.addSource('parkings', {
        type: 'geojson',
        data: geojson(dessines(), vehiculeMm, favoris),
        cluster: true,
        clusterMaxZoom: GROUPES_ZOOM_MAX,
        clusterRadius: 42,
        // Couleur d'une bulle : le meilleur statut du groupe (rang le plus bas) ; nombre de favoris
        // qu'elle contient, pour lui ajouter l'étoile ; nombre de parkings, superposés compris
        clusterProperties: {
          meilleur: ['min', ['get', 'rang']],
          favoris: ['+', ['get', 'favori']],
          nombre: ['+', ['get', 'nombre']],
        },
      });
      // Bulles : nombre de parkings, couleur du meilleur statut ; elles s'ouvrent en zoomant
      c.addLayer({
        id: 'groupes',
        type: 'circle',
        source: 'parkings',
        filter: ['has', 'point_count'],
        paint: {
          'circle-color': ['match', ['get', 'meilleur'], 0, COULEURS.vert, 1, COULEURS.orange, 2, COULEURS.rouge, COULEURS.gris],
          'circle-radius': ['step', ['get', 'nombre'], 16, 10, 20, 30, 25],
          'circle-stroke-width': 3,
          'circle-stroke-color': '#fff',
        },
      });
      c.addLayer({
        id: 'groupes-nombre',
        type: 'symbol',
        source: 'parkings',
        filter: ['has', 'point_count'],
        layout: {
          'text-field': ['to-string', ['get', 'nombre']],
          'text-font': ['Noto Sans Bold'],
          'text-size': 14,
          'text-allow-overlap': true,
          'text-ignore-placement': true,
        },
        paint: { 'text-color': '#fff' },
      });
      // Étoile sur le bord d'une bulle qui contient au moins un favori
      c.addLayer({
        id: 'groupes-etoiles',
        type: 'symbol',
        source: 'parkings',
        filter: ['all', ['has', 'point_count'], ['>', ['get', 'favoris'], 0]],
        layout: {
          'icon-image': 'etoile',
          'icon-offset': ['step', ['get', 'nombre'], ['literal', [13, -13]], 10, ['literal', [16, -16]], 30, ['literal', [19, -19]]],
          'icon-allow-overlap': true,
          'icon-ignore-placement': true,
        },
      });
      c.addLayer({ ...HALO_SELECTION, id: 'selection', source: 'parkings', filter: estChoisi(null) });
      // Noms, au-dessus du marqueur, aux zooms rapprochés
      const noms: SymbolLayerSpecification = {
        id: 'noms',
        type: 'symbol',
        source: 'parkings',
        minzoom: 15.5,
        filter: INDIVIDUELS,
        layout: {
          'symbol-sort-key': ['get', 'rang'],
          'text-field': ['get', 'nom'],
          'text-font': ['Noto Sans Bold'],
          'text-size': 12,
          'text-anchor': 'bottom',
          // Plus haut au-dessus d'un favori, pour laisser la place à son étoile
          'text-offset': ['case', ['==', ['get', 'favori'], 1], ['literal', [0, -1.95]], ['literal', [0, -1.35]]],
          'text-max-width': 10,
          'text-optional': true,
        },
        paint: { 'text-color': '#1c2433', 'text-halo-color': '#fff', 'text-halo-width': 1.6 },
      };
      c.addLayer(noms);
      // Marqueurs, toujours tous affichés ; ceux où l'on passe dessinés par-dessus.
      // Ils n'entrent pas dans la détection des chevauchements (sinon chaque marqueur
      // masquerait sa propre pastille).
      const marqueurs: SymbolLayerSpecification = {
        id: 'parkings',
        type: 'symbol',
        source: 'parkings',
        filter: SIMPLES,
        layout: {
          'symbol-sort-key': ['-', 3, ['get', 'rang']],
          'icon-image': ['concat', 'parking-', ['get', 'statut']],
          'icon-allow-overlap': true,
          'icon-ignore-placement': true,
        },
      };
      c.addLayer(marqueurs);
      // Parkings superposés : un rond à la couleur du meilleur verdict, avec leur nombre, comme une
      // bulle de regroupement mais à tous les zooms ; l'appui ouvre le choix entre eux
      c.addLayer({
        id: 'superposes',
        type: 'circle',
        source: 'parkings',
        filter: SUPERPOSES,
        paint: {
          'circle-color': ['match', ['get', 'rang'], 0, COULEURS.vert, 1, COULEURS.orange, 2, COULEURS.rouge, COULEURS.gris],
          'circle-radius': 14,
          'circle-stroke-width': 2,
          'circle-stroke-color': '#fff',
        },
      });
      c.addLayer({
        id: 'superposes-nombre',
        type: 'symbol',
        source: 'parkings',
        filter: SUPERPOSES,
        layout: {
          'text-field': ['to-string', ['get', 'nombre']],
          'text-font': ['Noto Sans Bold'],
          'text-size': 15,
          'text-allow-overlap': true,
          'text-ignore-placement': true,
        },
        paint: { 'text-color': '#fff' },
      });
      // Étoile des favoris, sur le coin haut droit du marqueur
      const etoiles: SymbolLayerSpecification = {
        id: 'etoiles',
        type: 'symbol',
        source: 'parkings',
        filter: ['all', INDIVIDUELS, ['==', ['get', 'favori'], 1]],
        layout: {
          'icon-image': 'etoile',
          'icon-offset': [12, -12],
          'icon-allow-overlap': true,
          'icon-ignore-placement': true,
        },
      };
      c.addLayer(etoiles);
      // Bulles du tarif d'une heure, à droite du marqueur : plus petites que la hauteur, d'un gris
      // neutre (jamais les couleurs du verdict), en bleu pour le moins cher des parkings visibles.
      // Ordre de placement quand la place manque (couche la plus haute placée d'abord) : hauteur,
      // tarif en bleu, autres tarifs (les moins chers d'abord), puis nom.
      const coucheTarifs = (id: string, moinsCher: boolean): SymbolLayerSpecification => ({
        id,
        type: 'symbol',
        source: 'parkings',
        minzoom: moinsCher ? PASTILLES_ZOOM_MIN : TARIFS_ZOOM_MIN,
        filter: moinsCher ? filtreMoinsChers([]) : filtreTarifs([]),
        layout: {
          'symbol-sort-key': ['get', 'prixHeure'],
          'text-field': ['get', 'tarif'],
          'text-font': [moinsCher ? 'Noto Sans Bold' : 'Noto Sans Regular'],
          'text-size': TAILLE_TARIF,
          'text-anchor': 'left',
          // À droite du marqueur, un peu au-dessus de son centre : plus bas, la bulle toucherait la pastille de
          // hauteur du même parking et serait masquée ; assez loin pour laisser l'étoile d'un favori dégagée
          'text-offset': DECALAGE_TARIF,
          'text-padding': 1,
          'icon-image': moinsCher ? 'tarif-moins-cher' : 'tarif',
          'icon-text-fit': 'both',
          'icon-text-fit-padding': [1, MARGE_TEXTE_TARIF, 1, MARGE_TEXTE_TARIF],
        },
        paint: { 'text-color': moinsCher ? '#fff' : '#3d4757' },
      });
      const tarifs = coucheTarifs('tarifs', false);
      const tarifsMoinsChers = coucheTarifs('tarifs-moins-chers', true);
      c.addLayer(tarifs);
      c.addLayer(tarifsMoinsChers);
      // Pastilles de hauteur, collées sous le marqueur : fond blanc, bordure épaisse à
      // la couleur du statut, texte gras. Dessinées par-dessus les marqueurs pour rester
      // lisibles ; elles ne se chevauchent pas entre elles, et celles des parkings où
      // l'on passe sont placées en priorité.
      const pastilles: SymbolLayerSpecification = {
        id: 'pastilles',
        type: 'symbol',
        source: 'parkings',
        minzoom: PASTILLES_ZOOM_MIN,
        filter: ['all', INDIVIDUELS, ['!=', ['get', 'hauteur'], '']],
        layout: {
          'symbol-sort-key': ['get', 'rang'],
          'text-field': ['get', 'hauteur'],
          'text-font': ['Noto Sans Bold'],
          'text-size': 13,
          'text-anchor': 'top',
          'text-offset': [0, 1.15],
          // La place réservée est celle du texte, élargie de la bordure de la pastille : celle de
          // l'image étirée déborde sur le marqueur et masquait la bulle de tarif du même parking
          'text-padding': 5,
          'icon-image': ['concat', 'pastille-', ['get', 'statut']],
          'icon-text-fit': 'both',
          'icon-text-fit-padding': [3, 7, 2, 7],
          'icon-ignore-placement': true,
        },
        paint: { 'text-color': '#1c2433' },
      };
      c.addLayer(pastilles);
      // Entrées du parking sélectionné, sous les noms et les marqueurs.
      // MapLibre place les symboles de la couche la plus haute à la plus basse : les
      // libellés d'entrées, placés en dernier, évitent tout ce qui est déjà placé.
      c.addSource('entrees', { type: 'geojson', data: geojsonEntrees(null, null) });
      const choisie: ExpressionSpecification = ['==', ['get', 'choisie'], true];
      c.addLayer(
        {
          id: 'entrees',
          type: 'circle',
          source: 'entrees',
          minzoom: ZOOM_ENTREES,
          // L'entrée choisie dans la fiche : plus grosse, en bleu, au-dessus des autres
          layout: { 'circle-sort-key': ['case', choisie, 1, 0] },
          paint: {
            'circle-radius': ['case', choisie, 9, 6],
            'circle-color': ['case', choisie, BLEU_ENTREE, '#1c2433'],
            'circle-stroke-width': ['case', choisie, 3, 2.5],
            'circle-stroke-color': '#fff',
          },
        },
        'noms',
      );
      c.addLayer(
        {
          id: 'entrees-noms',
          type: 'symbol',
          source: 'entrees',
          minzoom: ZOOM_ENTREES,
          layout: {
            'text-field': ['get', 'libelle'],
            'text-font': ['Noto Sans Bold'],
            'text-size': 11,
            // Plusieurs positions essayées autour du point avant de masquer le libellé
            'text-variable-anchor': ['top', 'bottom', 'right', 'left', 'top-right', 'top-left', 'bottom-right', 'bottom-left'],
            'text-radial-offset': 0.8,
            'text-optional': true,
            // Le libellé de l'entrée choisie est placé en premier, il est donc toujours affiché
            'symbol-sort-key': ['case', choisie, 0, 1],
          },
          paint: { 'text-color': ['case', choisie, BLEU_ENTREE, '#1c2433'], 'text-halo-color': '#fff', 'text-halo-width': 1.6 },
        },
        'noms',
      );
      // Emprise invisible des marqueurs : ils sont dessinés sans réserver de place (pour ne
      // pas masquer leur propre pastille ni leur nom) ; cette couche, placée juste après
      // eux et avant les libellés d'entrées, la réserve pour que ces libellés les évitent.
      c.addLayer(
        {
          id: 'marqueurs-emprise',
          type: 'symbol',
          source: 'parkings',
          minzoom: 15,
          filter: INDIVIDUELS,
          layout: {
            'icon-image': 'parking-gris',
            'icon-allow-overlap': true,
            'icon-ignore-placement': false,
          },
          paint: { 'icon-opacity': 0 },
        },
        'noms',
      );
      // Parking sélectionné, redessiné par-dessus tous les autres (marqueur, étoile, pastille
      // de hauteur, nom) : un voisin ne cache jamais sa hauteur. Ses couches, les plus hautes,
      // sont placées en premier : pastilles et noms des voisins s'écartent des siens.
      // Le parking ouvert alors que le filtre le masque a les mêmes couches, sur sa propre source
      // (sans regroupement), avec son halo de sélection.
      c.addSource('isole', { type: 'geojson', data: geojson([], null, new Set()) });
      c.addLayer({ ...HALO_SELECTION, id: 'isole-selection', source: 'isole' });
      const auDessus = (base: SymbolLayerSpecification, extra: SymbolLayerSpecification['layout'] = {}) => {
        const id = `choisi-${base.id}`;
        const layout = { ...base.layout, ...extra };
        COUCHES_CHOISI.set(id, base.filter!);
        c.addLayer({ ...base, id, filter: filtreChoisi(base.filter!, null), layout });
        COUCHES_ISOLE.push(`isole-${base.id}`);
        c.addLayer({ ...base, id: `isole-${base.id}`, source: 'isole', layout });
      };
      auDessus(marqueurs);
      auDessus(etoiles);
      // Point bleu de l'entrée choisie, par-dessus le marqueur : visible même quand l'entrée est
      // à son pied (les autres entrées restent dessous). Mais sous la pastille de hauteur, qui
      // reste lisible quand l'entrée tombe dessus (Aeroport P0 Confort, « Entrée 2 »).
      c.addLayer({
        id: 'entree-choisie-dessus',
        type: 'circle',
        source: 'entrees',
        minzoom: ZOOM_ENTREES,
        filter: choisie,
        paint: { 'circle-radius': 9, 'circle-color': BLEU_ENTREE, 'circle-stroke-width': 3, 'circle-stroke-color': '#fff' },
      });
      auDessus(tarifs, { 'text-allow-overlap': true, 'icon-allow-overlap': true });
      auDessus(tarifsMoinsChers, { 'text-allow-overlap': true, 'icon-allow-overlap': true });
      auDessus(pastilles, { 'text-allow-overlap': true, 'icon-allow-overlap': true });
      auDessus(noms, { 'text-allow-overlap': true });
      const cliquables = [
        'parkings',
        'superposes',
        'superposes-nombre',
        'etoiles',
        'tarifs',
        'tarifs-moins-chers',
        'pastilles',
        ...COUCHES_CHOISI.keys(),
        ...COUCHES_ISOLE,
      ];
      for (const couche of cliquables) {
        c.on('click', couche, (e: MapLayerMouseEvent) => {
          const pr = e.features?.[0]?.properties;
          // Parkings superposés : choix entre eux ; sinon, la fiche du parking
          if (pr?.membres) onchoix?.(lireMembres(pr.membres));
          else if (pr?.id) onselect(pr.id);
        });
        c.on('mouseenter', couche, () => (c.getCanvas().style.cursor = 'pointer'));
        c.on('mouseleave', couche, () => (c.getCanvas().style.cursor = ''));
      }
      // Appui sur une bulle : zoom juste assez pour la séparer
      c.on('click', 'groupes', async (e: MapLayerMouseEvent) => {
        const f = e.features?.[0];
        if (!f) return;
        const source = c.getSource('parkings') as GeoJSONSource;
        const zoom = await source.getClusterExpansionZoom(f.properties.cluster_id);
        c.easeTo({ center: (f.geometry as Point).coordinates as [number, number], zoom: zoom + 0.2, duration: 400 });
      });
      c.on('mouseenter', 'groupes', () => (c.getCanvas().style.cursor = 'pointer'));
      c.on('mouseleave', 'groupes', () => (c.getCanvas().style.cursor = ''));
      c.on('click', (e: MapMouseEvent) => {
        if (!c.queryRenderedFeatures(e.point, { layers: [...cliquables, 'groupes', 'groupes-etoiles'] }).length) onselect(null);
      });
      // Gestes de l'utilisateur (les mouvements programmés n'ont pas d'originalEvent)
      c.on('dragstart', () => {
        ouverture = null;
        ouvertureChoix = null;
        ondeplacement?.();
      });
      c.on('zoomstart', (e) => {
        if (!e.originalEvent) return;
        ouverture = null;
        ouvertureChoix = null;
        ondeplacement?.();
      });
      // Moins cher parmi les parkings visibles : recalculé une fois la carte arrêtée, pas pendant le geste
      c.on('moveend', majMoinsChers);
      c.on('resize', majMoinsChers);
      prete = true;
    });
    return () => c.remove();
  });

  $effect(() => {
    if (!prete) return;
    const candidats: Eligible[] = [];
    (carte!.getSource('parkings') as GeoJSONSource).setData(geojson(dessines(), vehiculeMm, favoris, candidats));
    eligibles = candidats;
    untrack(majMoinsChers);
  });

  // La fiche change de cran : la partie visible de la carte aussi
  $effect(() => {
    void margeBas;
    untrack(majMoinsChers);
  });

  /**
   * Partie de la carte qu'on voit vraiment (pixels) : sous le bandeau du véhicule et le bouton
   * « Où je passe », au-dessus de la fiche du bas, quel que soit son cran
   */
  function zoneVisible() {
    return { haut: paddingVisible().top, bas: conteneur.clientHeight - margeBas, gauche: 0, droite: conteneur.clientWidth };
  }
  /** Demi-côté d'un marqueur (px) */
  const DEMI_MARQUEUR = 15;
  let mesure: CanvasRenderingContext2D | null = null;
  /** Largeur (px) du texte d'une bulle de tarif bleue, en gras */
  function largeurTexteTarif(texte: string): number {
    mesure ??= document.createElement('canvas').getContext('2d')!;
    mesure.font = `700 ${TAILLE_TARIF}px 'Noto Sans', system-ui, sans-serif`;
    return mesure.measureText(texte).width;
  }
  /**
   * Le marqueur et toute la bulle de tarif, à sa droite, sont dans la partie visible : une bulle
   * coupée par le bord de l'écran ne peut pas désigner le moins cher
   */
  function bulleEntiere(x: number, y: number, texte: string, z: ReturnType<typeof zoneVisible>): boolean {
    const droite = x + DECALAGE_TARIF[0] * TAILLE_TARIF + largeurTexteTarif(texte) + MARGE_TEXTE_TARIF;
    return x - DEMI_MARQUEUR >= z.gauche && droite <= z.droite && y - DEMI_MARQUEUR >= z.haut && y + DEMI_MARQUEUR <= z.bas;
  }

  /**
   * Met en bleu le tarif du moins cher des parkings visibles (zoom des pastilles et au-delà) ;
   * ex æquo trop nombreux : les plus proches du centre de la partie visible
   */
  function majMoinsChers() {
    if (!prete || !carte) return;
    const c = carte;
    const z = zoneVisible();
    let ids: string[] = [];
    if (c.getZoom() >= PASTILLES_ZOOM_MIN && z.bas > z.haut) {
      const limites = c.getBounds();
      const candidats: CandidatPrix[] = [];
      for (const e of eligibles) {
        if (!limites.contains([e.lon, e.lat])) continue;
        const { x, y } = c.project([e.lon, e.lat]);
        if (bulleEntiere(x, y, e.texte, z)) candidats.push({ id: e.id, prixHeure: e.prixHeure, x, y });
      }
      ids = moinsChers(candidats, { x: (z.gauche + z.droite) / 2, y: (z.haut + z.bas) / 2 }).sort();
    }
    if (ids.length === moinsChersActuels.length && ids.every((id, i) => id === moinsChersActuels[i])) return;
    moinsChersActuels = ids;
    for (const [couche, filtre] of [
      ['tarifs', filtreTarifs(ids)],
      ['tarifs-moins-chers', filtreMoinsChers(ids)],
    ] as const) {
      c.setFilter(couche, filtre);
      // Copie du parking sélectionné, redessinée par-dessus : même filtre, restreint à lui
      COUCHES_CHOISI.set(`choisi-${couche}`, filtre);
      c.setFilter(`choisi-${couche}`, filtreChoisi(filtre, selection));
    }
  }

  $effect(() => {
    if (prete) (carte!.getSource('isole') as GeoJSONSource).setData(geojson(isole(), vehiculeMm, favoris));
  });

  // Favori disparu des données : repère à sa dernière position connue
  let marqueurRepere: Marker | null = null;
  $effect(() => {
    if (!prete) return;
    marqueurRepere?.remove();
    marqueurRepere = null;
    if (!repere) return;
    const el = document.createElement('div');
    el.className = 'repere-disparu';
    el.innerHTML = '<span class="repere-point" aria-hidden="true">⭐</span><span class="repere-texte"></span>';
    el.querySelector('.repere-texte')!.textContent = `${repere.nom} · disparu des données`;
    marqueurRepere = new Marker({ element: el, anchor: 'top' }).setLngLat([repere.lon, repere.lat]).addTo(carte!);
    // Fiche fermée : on annule le décalage laissé par le dernier parking centré au-dessus d'elle
    carte!.easeTo({
      center: [repere.lon, repere.lat],
      zoom: Math.max(carte!.getZoom(), 16),
      padding: { top: 0, right: 0, bottom: 0, left: 0 },
      duration: 500,
    });
  });

  $effect(() => {
    if (!prete) return;
    const id = selection;
    carte!.setFilter('selection', estChoisi(id));
    for (const [couche, filtre] of COUCHES_CHOISI) carte!.setFilter(couche, filtreChoisi(filtre, id));
    // On recentre seulement quand le parking choisi change (jamais quand la fenêtre
    // change de cran, ce qui annulerait un déplacement de l'utilisateur), après
    // que la fenêtre a pris sa place à mi-hauteur.
    if (id)
      tick().then(() => {
        ouverture = { id, date: performance.now() };
        centrer(id);
      });
  });

  // Juste après l'ouverture, la fiche prend sa hauteur définitive une fois son contenu
  // mesuré : on recadre pour que le parking ne finisse pas caché sous elle (sauf si
  // l'utilisateur a déjà bougé la carte)
  let ouverture: { id: string; date: number } | null = null;
  /** Même chose pour le choix entre parkings superposés : leur marqueur commun reste visible */
  let ouvertureChoix: { centre: [number, number]; date: number } | null = null;
  $effect(() => {
    void margeBas;
    untrack(() => {
      if (prete && ouvertureChoix && performance.now() - ouvertureChoix.date <= 1000) centrerPoint(ouvertureChoix.centre);
      if (!prete || !ouverture || ouverture.id !== selection || performance.now() - ouverture.date > 1000) return;
      centrer(ouverture.id);
    });
  });

  // Choix ouvert entre parkings superposés : leur marqueur commun au-dessus de la fiche
  $effect(() => {
    if (!prete || !choix?.length) {
      ouvertureChoix = null;
      return;
    }
    const ids = choix;
    const membres = untrack(() => parkings.filter((p) => ids.includes(p.id)));
    if (!membres.length) return;
    const centre: [number, number] = [
      membres.reduce((s, p) => s + p.lon, 0) / membres.length,
      membres.reduce((s, p) => s + p.lat, 0) / membres.length,
    ];
    tick().then(() => {
      ouvertureChoix = { centre, date: performance.now() };
      centrerPoint(centre);
    });
  });

  function centrerPoint(centre: [number, number]) {
    carte?.easeTo({ center: centre, zoom: Math.max(carte.getZoom(), 16), padding: paddingVisible(), duration: 500 });
  }

  // Entrées du parking sélectionné, l'entrée choisie dans la fiche mise en évidence
  $effect(() => {
    if (!prete) return;
    const choisie = entreeChoisie.parkingId === selection ? entreeChoisie.libelle : null;
    (carte!.getSource('entrees') as GeoJSONSource).setData(geojsonEntrees(selection, choisie));
  });

  // Choix d'une entrée dans la fiche : la carte se centre dessus
  let demandeTraitee = untrack(() => entreeChoisie.demande);
  $effect(() => {
    const demande = entreeChoisie.demande;
    if (!prete || demande === demandeTraitee) return;
    demandeTraitee = demande;
    untrack(centrerEntree);
  });

  /** Marge autour de ce qui doit rester visible : marqueur du parking, point d'entrée et son nom */
  const MARGE_CADRAGE = 52;

  /**
   * Zone de carte réellement visible : sous le bandeau du véhicule et le bouton « Où je passe », posés sur la carte, et
   * au-dessus de la fiche (décalage plafonné quand elle est en plein écran).
   */
  function paddingVisible() {
    // Bandeau du véhicule et bouton « Où je passe », dessous
    const bas = [...document.querySelectorAll('[data-bandeau-carte]')].map((el) => el.getBoundingClientRect().bottom);
    const haut = Math.max(0, ...bas.map((b) => b - conteneur.getBoundingClientRect().top));
    return { top: haut, left: 0, right: 0, bottom: Math.min(margeBas, conteneur.clientHeight * 0.6) };
  }

  /** Entrée choisie dans la fiche pour ce parking (ou la première, choisie par défaut) */
  function entreeChoisieDe(p: Parking) {
    if (entreeChoisie.parkingId !== p.id || !entreeChoisie.libelle) return null;
    return destinationsDe(p).find((d) => d.libelle === entreeChoisie.libelle) ?? null;
  }

  function centrerEntree() {
    const p = parkings.find((x) => x.id === selection);
    const e = p ? entreeChoisieDe(p) : null;
    if (!e || !carte) return;
    carte.easeTo({ center: [e.lon, e.lat], zoom: Math.max(carte.getZoom(), 17), padding: paddingVisible(), duration: 500 });
  }

  /**
   * Ouverture d'un parking : lui et son entrée choisie, visibles ensemble entre le bandeau et
   * la fiche. Assez près pour distinguer l'entrée du marqueur, jamais au point d'en couper un.
   */
  function centrer(id: string) {
    const p = parkings.find((x) => x.id === id);
    if (!p || !carte) return;
    const visible = paddingVisible();
    const e = entreeChoisieDe(p);
    if (!e) {
      carte.easeTo({ center: [p.lon, p.lat], zoom: Math.max(carte.getZoom(), 15), padding: visible, duration: 500 });
      return;
    }
    const m = MARGE_CADRAGE;
    const cadre = { top: visible.top + m, bottom: visible.bottom + m, left: m, right: m };
    const largeur = conteneur.clientWidth - cadre.left - cadre.right;
    const hauteur = conteneur.clientHeight - cadre.top - cadre.bottom;
    // Écart en pixels au zoom actuel ; il double à chaque cran de zoom
    const a = carte.project([p.lon, p.lat]);
    const b = carte.project([e.lon, e.lat]);
    const rapport = Math.min(largeur / Math.abs(a.x - b.x), hauteur / Math.abs(a.y - b.y));
    const zoomCadre = largeur > 0 && hauteur > 0 ? carte.getZoom() + Math.log2(rapport) : Infinity;
    carte.easeTo({
      center: [(p.lon + e.lon) / 2, (p.lat + e.lat) / 2],
      zoom: Math.min(zoomCadre, Math.max(carte.getZoom(), 17)),
      padding: cadre,
      duration: 500,
    });
  }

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
  .carte :global(.repere-disparu) {
    display: flex;
    flex-direction: column;
    align-items: center;
    margin-top: -14px;
    pointer-events: none;
  }
  .carte :global(.repere-point) {
    display: grid;
    place-items: center;
    width: 28px;
    height: 28px;
    border: 2px dashed #7d8799;
    border-radius: 50%;
    background: rgb(255 255 255 / 0.9);
    font-size: 14px;
  }
  .carte :global(.repere-texte) {
    margin-top: 4px;
    padding: 3px 8px;
    border-radius: 8px;
    background: #1c2433;
    color: #fff;
    font-size: 12px;
    font-weight: 600;
    white-space: nowrap;
  }
  .carte :global(.maplibregl-ctrl-top-right) {
    top: calc(env(safe-area-inset-top, 0px) + 64px);
  }
</style>
