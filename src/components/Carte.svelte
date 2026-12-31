<script lang="ts">
  import { onMount, tick, untrack } from 'svelte';
  import {
    GeolocateControl,
    Map as CarteML,
    Marker,
    setWorkerUrl,
    type ExpressionSpecification,
    type GeoJSONSource,
    type MapGeoJSONFeature,
    type MapMouseEvent,
    type PointLike,
    type FilterSpecification,
    type SymbolLayerSpecification,
  } from 'maplibre-gl';
  import type { FeatureCollection, Point } from 'geojson';
  import 'maplibre-gl/dist/maplibre-gl.css';
  // MapLibre 6 charge son worker à côté de son propre fichier : une fois le code
  // regroupé par Vite, ce chemin n'existe plus, on le fournit donc explicitement.
  import urlWorker from 'maplibre-gl/dist/maplibre-gl-worker.mjs?url';
  import type { Parking } from '../lib/model.ts';
  import { ZOOM_CARREAUX, type Depart, type Vue } from '../lib/carreaux.ts';
  import { RANG_APPARENCE } from '../lib/compatibilite.ts';
  import { evaluerAcces, hauteurAffichee } from '../lib/acces.ts';
  import { destinationsDe } from '../lib/itineraire.ts';
  import { nomsEnFrancais } from '../lib/nomsCarte.ts';
  import { ordrePlacement } from '../lib/placement.ts';
  import { formatHauteur } from '../lib/hauteur.ts';
  import { position } from '../lib/position.svelte.ts';
  import { entreeChoisie } from '../lib/entree.svelte.ts';
  import {
    dessinerEtoile,
    dessinerMarqueur,
    dessinerMarqueurAutocars,
    dessinerPastille,
    dessinerPastilleTarif,
    dessinerPayant,
    BLEU_TARIF,
    COULEURS,
    type Apparence,
    type Statut,
  } from '../lib/marqueurs.ts';
  import { apparence, aujourdhuiLocal, symboleAcces } from '../lib/restriction.ts';
  import { moinsChers, payantSansPrix, peutEtreMoinsCher, resumeTarif, type CandidatPrix, type ResumeTarif } from '../lib/tarif.ts';
  import { grouperSuperposes, hauteurGroupe, lireMembres, membresTexte } from '../lib/superposes.ts';
  import type { Verdict } from '../lib/compatibilite.ts';
  import type { Feature } from 'geojson';

  /** Parkings d'un carreau, vus de loin : leur nombre, sans verdict (ils ne sont pas tous chargés) */
  interface Bulle {
    lon: number;
    lat: number;
    nb: number;
    favoris: number;
  }

  interface Props {
    parkings: Parking[];
    /** Parkings dessinés (filtre « Où je passe »), null : tous */
    affiches?: Set<string> | null;
    /** Vue à l'ouverture : la dernière zone vue */
    depart: Depart;
    /** Vue de loin : une bulle par carreau de la France, et une pour Bordeaux */
    bulles: Bulle[];
    /** La carte s'est arrêtée sur une nouvelle vue */
    onvue?: (vue: Vue) => void;
    /** La carte suit la position de l'utilisateur : bouton rond, puis chaque déplacement tant qu'elle la suit */
    onposition?: (p: { lat: number; lon: number }) => void;
    selection: string | null;
    /** Identifiants des parkings favoris (petite étoile sur le marqueur) */
    favoris: Set<string>;
    /** Dernière position connue d'un favori disparu des données ou pas encore chargé, à signaler sur la carte */
    repere?: { texte: string; lat: number; lon: number } | null;
    /** Adresse cherchée : un repère, sans texte pour ne cacher aucune hauteur */
    adresse?: { nom: string; lat: number; lon: number } | null;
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
    depart,
    bulles,
    onvue,
    onposition,
    selection,
    favoris,
    repere = null,
    adresse = null,
    vehiculeMm,
    margeBas = 0,
    onselect,
    onchoix,
    choix = null,
    ondeplacement,
  }: Props = $props();

  let conteneur: HTMLDivElement;
  let carte: CarteML | undefined;
  let localisation: GeolocateControl;
  /** La carte suit la position de l'utilisateur : un nouvel appui sur le bouton arrêterait le suivi */
  let suivi = false;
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
  /** Pastille « € » (payant, prix inconnu) : de près seulement */
  const PAYANTS_ZOOM_MIN = 16;
  /** Texte des pastilles de hauteur et de tarif (px) : même taille pour les deux, à partir de ZOOM_TAILLE_NORMALE */
  const TAILLE_PASTILLE = 13;
  /**
   * Au zoom des pastilles (14), tout est un peu plus petit (texte à 11 px), puis reprend sa taille normale
   * progressivement jusqu'au zoom 16 : pastilles, marqueurs, étoiles, noms, dans les mêmes proportions
   */
  const ECHELLE_PETITE = 11 / TAILLE_PASTILLE;
  const ZOOM_TAILLE_NORMALE = 16;
  /** Valeur réduite au zoom 14, normale au zoom 16, entre les deux en proportion */
  const selonZoom = (valeur: number | number[]): ExpressionSpecification => {
    const petit = Array.isArray(valeur) ? ['literal', valeur.map((v) => v * ECHELLE_PETITE)] : valeur * ECHELLE_PETITE;
    const normal = Array.isArray(valeur) ? ['literal', valeur] : valeur;
    return ['interpolate', ['linear'], ['zoom'], 14, petit, ZOOM_TAILLE_NORMALE, normal] as ExpressionSpecification;
  };
  /** Échelle au zoom z, comme selonZoom (calculs de place en pixels) */
  const echelle = (z: number) =>
    ECHELLE_PETITE + (1 - ECHELLE_PETITE) * Math.min(1, Math.max(0, (z - 14) / (ZOOM_TAILLE_NORMALE - 14)));
  /**
   * Tolérance d'un appui (px) autour du point touché : un marqueur réduit (22 px au zoom 14) reste facile
   * à toucher au doigt, sur 44 px au moins
   */
  const TOLERANCE_APPUI = 11;
  /** Haut du texte de la pastille de hauteur, sous le marqueur (em) */
  const DECALAGE_HAUTEUR = 1.15;
  /**
   * Haut du texte de la pastille de tarif (em) : sous celle de la hauteur (25 px de haut), 5 px plus bas.
   * Moins, et la place qu'elle réserve (2 px autour d'elle) toucherait celle de la hauteur du même parking.
   */
  const DECALAGE_TARIF = DECALAGE_HAUTEUR + 30 / TAILLE_PASTILLE;
  /**
   * Haut du texte de la pastille de tarif d'un parking sans hauteur connue (em) : 3 px sous le carré du
   * marqueur (13 px sous son centre), pastille (6 px au-dessus du texte) et sa marge (2 px) comprises
   */
  const DECALAGE_TARIF_SEUL = (13 + 3 + 6 + 2) / TAILLE_PASTILLE;
  /** Marge d'une pastille autour de son texte (px, taille normale), sans la bordure de 3 px : haut, droite, bas, gauche */
  const MARGE_PASTILLE = [3, 7, 2, 7];
  /** Bordure des pastilles (px, taille normale) : réduite comme le reste au zoom 14 */
  const BORDURE_PASTILLE = 3;
  /**
   * Échelle du fond des pastilles, la même que celle du texte : MapLibre ajuste le fond au texte une fois par
   * tuile, pour la taille du texte au zoom suivant, puis ne le met à l'échelle qu'avec icon-size. Sans cela,
   * au zoom 14 le texte rétrécit dans un fond resté trop grand, collé en haut (ou à gauche dans le repli).
   */
  const ECHELLE_FOND = selonZoom(1);
  /**
   * Repli de la pastille du moins cher quand la place sous la hauteur est prise : à droite du marqueur (em),
   * assez loin pour laisser l'étoile d'un favori dégagée, assez haut pour ne pas toucher la hauteur
   */
  const DECALAGE_REPLI: [number, number] = [2.5, -0.5];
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

  /** Marqueur au tarif connu, avec son prix d'une heure */
  interface MarqueurTarif {
    id: string;
    /** Peut être le moins cher (accès libre, le véhicule y passe…) ; les autres comptent seulement pour comparer */
    eligible: boolean;
    /** Parkings au tarif connu sous ce marqueur : plusieurs s'ils sont superposés */
    nbTarifs: number;
    lon: number;
    lat: number;
    prixHeure: number;
    /** Texte de sa bulle, pour savoir si elle tient entière à l'écran */
    texte: string;
  }
  /** Tarifs connus des parkings dessinés, recalculés avec les données */
  let marqueursTarif: MarqueurTarif[] = [];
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
   * @param tarifs reçoit les marqueurs au tarif d'une heure connu. « eligible » : peut être mis en valeur
   *   comme le moins cher, accès libre (ni réservé, ni fermé, ni à vérifier), et le véhicule y passe
   *   (sans véhicule : tous)
   */
  function geojson(liste: Parking[], vehicule: number | null, fav: Set<string>, tarifs?: MarqueurTarif[]): FeatureCollection {
    /** Date du jour : un « fermé » se termine à la date annoncée */
    const jour = aujourdhuiLocal();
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
      props: { nom: string; statut: Apparence; hauteur: string; favori: boolean; tarif: ResumeTarif | null; eligible: boolean; nbTarifs?: number; symbole?: string; payant: boolean },
      extra: Record<string, string | number> = {},
    ): Feature => {
      if (tarifs && props.tarif)
        tarifs.push({ id, eligible: props.eligible, nbTarifs: props.nbTarifs ?? 1, lon, lat, prixHeure: props.tarif.prixHeure, texte: props.tarif.texte });
      return {
        type: 'Feature',
        id,
        geometry: { type: 'Point', coordinates: [lon, lat] },
        properties: {
          id,
          nom: props.nom,
          statut: props.statut,
          // Suffixe de l'image du marqueur : « -cadenas », « -ferme », ou rien (« P »)
          symbole: props.symbole ? `-${props.symbole}` : '',
          hauteur: props.hauteur,
          // « autocars » après tous les autres : il ne colore jamais une bulle comme « ça passe »
          rang: RANG_APPARENCE[props.statut],
          favori: props.favori ? 1 : 0,
          tarif: props.tarif?.texte ?? '',
          payant: props.payant ? 1 : 0,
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
      const a = apparence(p, v.statut, jour);
      features.push(
        point(p.id, p.lon, p.lat, {
          nom: p.nom,
          statut: a,
          hauteur: hauteurAffichee(p, v) ?? '',
          favori: fav.has(p.id),
          tarif,
          eligible,
          payant: payantSansPrix(p),
          // Réservé aux autocars où l'on passe : le petit bus remplace le cadenas
          symbole: a === 'autocars' ? undefined : (symboleAcces(p, jour) ?? undefined),
        }),
      );
    }
    const apparenceDe = (m: Info) => apparence(m.p, m.v.statut, jour);
    for (const g of groupes) {
      const membres = g.map((p) => infos.get(p.id)!);
      // Couleur : la meilleure apparence, comme les bulles de regroupement
      const meilleur = membres.reduce((a, b) => (RANG_APPARENCE[apparenceDe(b)] < RANG_APPARENCE[apparenceDe(a)] ? b : a));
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
          statut: apparenceDe(meilleur),
          hauteur: hauteurGroupe(membres.map((m) => m.v.limiteMm)),
          favori: ids.some((id) => fav.has(id)),
          tarif: moinsCher?.tarif ?? null,
          eligible: !!moinsCher?.eligible,
          nbTarifs: parPrix(membres).length,
          // Superposés : « € » seulement s'ils sont tous payants sans prix connu
          payant: g.every(payantSansPrix),
        },
        { nombre: g.length, membres: membresTexte(ids) },
      );
      features.push(f);
    }
    // Place des pastilles de hauteur quand elles se gênent
    const avecHauteur = features.filter((f) => f.properties!.hauteur);
    const ordre = ordrePlacement(
      avecHauteur.map((f) => {
        const [lon, lat] = (f.geometry as Point).coordinates;
        return { lat, lon, rang: f.properties!.rang };
      }),
    );
    avecHauteur.forEach((f, i) => (f.properties!.ordre = ordre[i]));
    return { type: 'FeatureCollection', features };
  }

  /** Couleur des bulles vues de loin : aucune de celles du verdict */
  const COULEUR_BULLES = '#44506a';
  const geojsonBulles = (l: Bulle[]): FeatureCollection => ({
    type: 'FeatureCollection',
    features: l.map(({ lon, lat, nb, favoris: f }) => ({
      type: 'Feature',
      geometry: { type: 'Point', coordinates: [lon, lat] },
      properties: { nombre: nb, favoris: f },
    })),
  });

  /** Vue actuelle, pour charger les carreaux affichés et retenir la dernière zone vue */
  function signalerVue() {
    if (!carte || !onvue) return;
    const b = carte.getBounds();
    const { lat, lng } = carte.getCenter();
    onvue({ boite: [b.getSouth(), b.getWest(), b.getNorth(), b.getEast()], lat, lon: lng, zoom: carte.getZoom() });
  }

  /** Bleu de l'appli (var(--bleu)) : entrée choisie dans la fiche */
  const BLEU_ENTREE = '#0147d4';

  /** Halo bleu autour du parking sélectionné */
  const HALO_SELECTION = {
    type: 'circle',
    paint: { 'circle-radius': selonZoom(24), 'circle-color': BLEU_ENTREE, 'circle-opacity': 0.25, 'circle-stroke-width': 2, 'circle-stroke-color': BLEU_ENTREE },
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
      center: depart.centre,
      zoom: depart.zoom,
      attributionControl: false,
      maxPitch: 0,
      dragRotate: false,
    });
    carte = c;
    c.setStyle(STYLE, { transformStyle: (_, style) => nomsEnFrancais(style) });
    // Carte accessible au script des captures du README (scripts/captures.ts), en développement seulement :
    // absente du build de production
    if (import.meta.env.DEV) (window as unknown as { __carte?: CarteML }).__carte = c;
    c.touchZoomRotate.disableRotation();
    // Attribution : affichée par notre propre mention en français (voir plus bas),
    // celle du style OpenFreeMap étant en anglais et sur plusieurs lignes.
    localisation = new GeolocateControl({ positionOptions: { enableHighAccuracy: true }, trackUserLocation: true });
    c.addControl(localisation, 'top-right');
    // Position gardée (sur le téléphone) pour proposer l'entrée la plus proche
    localisation.on('trackuserlocationstart', () => (suivi = true));
    localisation.on('trackuserlocationend', () => (suivi = false));
    localisation.on('geolocate', (e) => {
      position.derniere = { lat: e.coords.latitude, lon: e.coords.longitude, date: Date.now() };
      if (suivi) onposition?.(position.derniere);
    });
    // Bouton rond quand la carte s'était éloignée : elle revient sur la position déjà connue
    localisation.on('userlocationfocus', () => position.derniere && onposition?.(position.derniere));

    c.on('load', () => {
      for (const s of Object.keys(COULEURS) as Statut[]) {
        c.addImage(`parking-${s}`, dessinerMarqueur(s), { pixelRatio: 2 });
        for (const symbole of ['cadenas', 'ferme'] as const) c.addImage(`parking-${s}-${symbole}`, dessinerMarqueur(s, symbole), { pixelRatio: 2 });
        const { image, options } = dessinerPastille(s);
        c.addImage(`pastille-${s}`, image, options);
      }
      // Réservé aux autocars, le véhicule passe en hauteur : marqueur blanc à contour gris, petit bus
      c.addImage('parking-autocars', dessinerMarqueurAutocars(), { pixelRatio: 2 });
      const pastilleAutocars = dessinerPastille('autocars');
      c.addImage('pastille-autocars', pastilleAutocars.image, pastilleAutocars.options);
      c.addImage('etoile', dessinerEtoile(), { pixelRatio: 2 });
      for (const sorte of ['payant', 'gratuit', 'moins-cher'] as const) {
        const { image, options } = dessinerPastilleTarif(sorte);
        c.addImage(`tarif-${sorte}`, image, options);
      }
      c.addImage('payant-sans-prix', dessinerPayant(), { pixelRatio: 2 });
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
      // Vue de loin : nombre de parkings par carreau, réunis de proche en proche
      c.addSource('bulles', {
        type: 'geojson',
        data: geojsonBulles(bulles),
        cluster: true,
        clusterMaxZoom: ZOOM_CARREAUX,
        clusterRadius: 45,
        clusterProperties: { nombre: ['+', ['get', 'nombre']], favoris: ['+', ['get', 'favoris']] },
      });
      c.addLayer({
        id: 'bulles',
        type: 'circle',
        source: 'bulles',
        maxzoom: ZOOM_CARREAUX,
        paint: {
          'circle-color': COULEUR_BULLES,
          'circle-radius': ['step', ['get', 'nombre'], 15, 50, 19, 300, 24],
          'circle-stroke-width': 3,
          'circle-stroke-color': '#fff',
        },
      });
      c.addLayer({
        id: 'bulles-nombre',
        type: 'symbol',
        source: 'bulles',
        maxzoom: ZOOM_CARREAUX,
        layout: {
          'text-field': ['to-string', ['get', 'nombre']],
          'text-font': ['Noto Sans Bold'],
          'text-size': 13,
          'text-allow-overlap': true,
          'text-ignore-placement': true,
        },
        paint: { 'text-color': '#fff' },
      });
      c.addLayer({
        id: 'bulles-etoiles',
        type: 'symbol',
        source: 'bulles',
        maxzoom: ZOOM_CARREAUX,
        filter: ['>', ['get', 'favoris'], 0],
        layout: {
          'icon-image': 'etoile',
          'icon-offset': ['step', ['get', 'nombre'], ['literal', [12, -12]], 50, ['literal', [15, -15]], 300, ['literal', [18, -18]]],
          'icon-allow-overlap': true,
          'icon-ignore-placement': true,
        },
      });
      // Bulles : nombre de parkings, couleur du meilleur statut ; elles s'ouvrent en zoomant
      c.addLayer({
        id: 'groupes',
        type: 'circle',
        source: 'parkings',
        minzoom: ZOOM_CARREAUX,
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
        minzoom: ZOOM_CARREAUX,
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
        minzoom: ZOOM_CARREAUX,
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
          'text-size': selonZoom(12),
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
        minzoom: ZOOM_CARREAUX,
        filter: SIMPLES,
        layout: {
          'symbol-sort-key': ['-', 3, ['get', 'rang']],
          'icon-image': ['concat', 'parking-', ['get', 'statut'], ['get', 'symbole']],
          'icon-size': selonZoom(1),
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
        minzoom: ZOOM_CARREAUX,
        filter: SUPERPOSES,
        paint: {
          'circle-color': ['match', ['get', 'rang'], 0, COULEURS.vert, 1, COULEURS.orange, 2, COULEURS.rouge, COULEURS.gris],
          'circle-radius': selonZoom(14),
          'circle-stroke-width': 2,
          'circle-stroke-color': '#fff',
        },
      });
      c.addLayer({
        id: 'superposes-nombre',
        type: 'symbol',
        source: 'parkings',
        minzoom: ZOOM_CARREAUX,
        filter: SUPERPOSES,
        layout: {
          'text-field': ['to-string', ['get', 'nombre']],
          'text-font': ['Noto Sans Bold'],
          'text-size': selonZoom(15),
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
        minzoom: ZOOM_CARREAUX,
        filter: ['all', INDIVIDUELS, ['==', ['get', 'favori'], 1]],
        layout: {
          'icon-image': 'etoile',
          // Décalage multiplié par la taille de l'icône : l'étoile reste sur le coin du marqueur
          'icon-size': selonZoom(1),
          'icon-offset': [12, -12],
          'icon-allow-overlap': true,
          'icon-ignore-placement': true,
        },
      };
      c.addLayer(etoiles);
      // Pastilles du tarif d'une heure, sous celle de la hauteur et de la même taille, tout en bleu
      // (jamais les couleurs du verdict) : payant sur fond blanc, gratuit sur fond bleu clair, le moins
      // cher des parkings visibles en bleu plein. Ordre de placement quand la place manque (couche la
      // plus haute placée d'abord) : hauteur, tarif bleu, autres tarifs (les moins chers d'abord), puis nom.
      const coucheTarifs = (id: string, moinsCher: boolean, repli = false): SymbolLayerSpecification => ({
        id,
        type: 'symbol',
        source: 'parkings',
        minzoom: moinsCher ? PASTILLES_ZOOM_MIN : TARIFS_ZOOM_MIN,
        filter: moinsCher ? filtreMoinsChers([]) : filtreTarifs([]),
        layout: {
          'symbol-sort-key': ['get', 'prixHeure'],
          'text-field': ['get', 'tarif'],
          'text-font': ['Noto Sans Bold'],
          'text-size': selonZoom(TAILLE_PASTILLE),
          // Sous la pastille de hauteur ; parking sans hauteur connue : juste sous le marqueur, à sa place.
          // Repli du moins cher : à droite du marqueur.
          ...(repli
            ? { 'text-anchor': 'left' as const, 'text-offset': DECALAGE_REPLI }
            : {
                'text-anchor': 'top' as const,
                'text-offset': [
                  'case',
                  ['==', ['get', 'hauteur'], ''],
                  ['literal', [0, DECALAGE_TARIF_SEUL]],
                  ['literal', [0, DECALAGE_TARIF]],
                ] as ExpressionSpecification,
              }),
          // Place réservée : la pastille entière (boîte de l'image), un peu élargie pour ne pas mordre
          // sur le bord d'une pastille de hauteur voisine, dont la place réservée est plus étroite
          'text-padding': 0,
          'icon-padding': selonZoom(2),
          'icon-image': moinsCher
            ? 'tarif-moins-cher'
            : ['case', ['==', ['get', 'prixHeure'], 0], 'tarif-gratuit', 'tarif-payant'],
          'icon-text-fit': 'both',
          'icon-text-fit-padding': selonZoom(MARGE_PASTILLE),
          'icon-size': ECHELLE_FOND,
        },
        paint: { 'text-color': moinsCher ? '#fff' : BLEU_TARIF },
      });
      const tarifs = coucheTarifs('tarifs', false);
      const tarifsMoinsChers = coucheTarifs('tarifs-moins-chers', true);
      c.addLayer(tarifs);
      // Placée après la pastille du moins cher sous la hauteur, avant les autres tarifs : ne reçoit que
      // les moins chers dont la pastille n'a pas trouvé sa place sous la hauteur (voir majRepli)
      c.addLayer(coucheTarifs('tarifs-moins-chers-droite', true, true));
      c.addLayer(tarifsMoinsChers);
      // Emprise invisible des marqueurs : ils sont dessinés sans réserver de place (pour ne pas
      // masquer leur propre pastille ni leur nom) ; cette couche, placée après les hauteurs mais
      // avant les tarifs, les noms et les libellés d'entrées, la réserve pour qu'ils les évitent :
      // une pastille de tarif ne cache jamais le marqueur d'un voisin. Carré visible du marqueur
      // seulement (26 px sur 30), pour ne pas écarter le nom du parking lui-même.
      c.addLayer({
        id: 'marqueurs-emprise',
        type: 'symbol',
        source: 'parkings',
        minzoom: PASTILLES_ZOOM_MIN,
        filter: INDIVIDUELS,
        layout: {
          'icon-image': 'parking-gris',
          'icon-size': selonZoom(26 / 30),
          'icon-padding': 0,
          'icon-allow-overlap': true,
          'icon-ignore-placement': false,
        },
        paint: { 'icon-opacity': 0 },
      });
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
          'symbol-sort-key': ['get', 'ordre'],
          'text-field': ['get', 'hauteur'],
          'text-font': ['Noto Sans Bold'],
          'text-size': selonZoom(TAILLE_PASTILLE),
          'text-anchor': 'top',
          'text-offset': [0, DECALAGE_HAUTEUR],
          // La place réservée est celle du texte, élargie de la bordure de la pastille : celle de
          // l'image étirée déborde sur le marqueur et masquait la pastille de tarif d'un voisin
          'text-padding': selonZoom(5),
          'icon-image': ['concat', 'pastille-', ['get', 'statut']],
          'icon-text-fit': 'both',
          'icon-text-fit-padding': selonZoom(MARGE_PASTILLE),
          'icon-size': ECHELLE_FOND,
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
            // Sur une ligne le plus souvent (« Entrée nord-est · 1,90 m ») : plus bas, il passerait sous la fiche
            'text-max-width': 16,
            // Plusieurs positions essayées autour du point avant de masquer le libellé
            'text-variable-anchor': ['top', 'bottom', 'right', 'left', 'top-right', 'top-left', 'bottom-right', 'bottom-left'],
            // Assez loin pour que le point ne cache pas le texte, même sur deux lignes : rayon et contour du
            // point (12 px pour l'entrée choisie, 8,5 px sinon), 3 px d'écart, et 3 px que MapLibre retire en haut et en bas
            'text-radial-offset': ['case', choisie, 18 / 11, 14.5 / 11],
            'text-optional': true,
            // Le libellé de l'entrée choisie est placé en premier, il est donc toujours affiché
            'symbol-sort-key': ['case', choisie, 0, 1],
          },
          paint: { 'text-color': ['case', choisie, BLEU_ENTREE, '#1c2433'], 'text-halo-color': '#fff', 'text-halo-width': 1.6 },
        },
        'noms',
      );
      // Emprise invisible des points d'entrée, placée juste avant leurs libellés : celui d'une entrée évite le
      // point de sa voisine. Carré un peu plus petit que le point, pour ne pas écarter son propre libellé.
      c.addLayer(
        {
          id: 'entrees-emprise',
          type: 'symbol',
          source: 'entrees',
          minzoom: ZOOM_ENTREES,
          layout: {
            'icon-image': 'parking-gris',
            'icon-size': ['case', choisie, 20 / 30, 16 / 30],
            'icon-padding': 0,
            'icon-allow-overlap': true,
            'icon-ignore-placement': false,
          },
          paint: { 'icon-opacity': 0 },
        },
        'noms',
      );
      // Payant, prix inconnu : petit « € » sous la hauteur, à la place du tarif. Couche la plus basse, donc placée en
      // dernier : elle s'efface devant une hauteur, un tarif, un marqueur, un nom ou une entrée, jamais l'inverse.
      c.addLayer(
        {
          id: 'payants',
          type: 'symbol',
          source: 'parkings',
          minzoom: PAYANTS_ZOOM_MIN,
          filter: ['all', INDIVIDUELS, ['==', ['get', 'payant'], 1]],
          layout: {
            'icon-image': 'payant-sans-prix',
            // Centre du rond (px) : sous la pastille de hauteur, ou juste sous le marqueur sans hauteur
            'icon-offset': ['case', ['==', ['get', 'hauteur'], ''], ['literal', [0, 29]], ['literal', [0, 50]]],
            'icon-size': selonZoom(1),
            'icon-padding': 1,
          },
        },
        'entrees',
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
        'tarifs-moins-chers-droite',
        'pastilles',
        'payants',
        ...COUCHES_CHOISI.keys(),
        ...COUCHES_ISOLE,
      ];
      for (const couche of [...cliquables, 'groupes', 'bulles']) {
        c.on('mouseenter', couche, () => (c.getCanvas().style.cursor = 'pointer'));
        c.on('mouseleave', couche, () => (c.getCanvas().style.cursor = ''));
      }
      // Appui : le parking (ou la bulle) le plus proche dans un carré autour du doigt, pas seulement sous
      // le point touché, pour que les marqueurs réduits restent faciles à toucher
      c.on('click', async (e: MapMouseEvent) => {
        const t = TOLERANCE_APPUI;
        const zone: [PointLike, PointLike] = [
          [e.point.x - t, e.point.y - t],
          [e.point.x + t, e.point.y + t],
        ];
        const plusProche = (couches: string[]) => {
          let meilleur: MapGeoJSONFeature | null = null;
          let ecart = Infinity;
          for (const f of c.queryRenderedFeatures(zone, { layers: couches })) {
            if (f.geometry.type !== 'Point') continue;
            const q = c.project(f.geometry.coordinates as [number, number]);
            // Le point d'un parking est le centre de son marqueur ; ses pastilles sont dessous
            const d = Math.hypot(q.x - e.point.x, q.y - e.point.y);
            if (d < ecart) [meilleur, ecart] = [f, d];
          }
          return meilleur;
        };
        const touche = plusProche(cliquables);
        if (touche) {
          const pr = touche.properties;
          // Parkings superposés : choix entre eux ; sinon, la fiche du parking
          if (pr?.membres) onchoix?.(lireMembres(pr.membres));
          else if (pr?.id) onselect(pr.id);
          return;
        }
        // Appui sur une bulle : zoom juste assez pour la séparer
        const bulle = plusProche(['groupes', 'groupes-etoiles']);
        if (bulle) {
          const source = c.getSource('parkings') as GeoJSONSource;
          const zoom = await source.getClusterExpansionZoom(bulle.properties.cluster_id);
          c.easeTo({ center: (bulle.geometry as Point).coordinates as [number, number], zoom: zoom + 0.2, duration: 400 });
          return;
        }
        // Bulle vue de loin : assez près pour voir les parkings du carreau, ou pour la séparer
        const lointaine = plusProche(['bulles', 'bulles-etoiles']);
        if (lointaine) {
          const source = c.getSource('bulles') as GeoJSONSource;
          const id = lointaine.properties.cluster_id;
          const zoom = id == null ? ZOOM_CARREAUX : Math.min(ZOOM_CARREAUX, await source.getClusterExpansionZoom(id));
          c.easeTo({ center: (lointaine.geometry as Point).coordinates as [number, number], zoom: zoom + 0.5, duration: 400 });
          return;
        }
        onselect(null);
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
      c.on('moveend', signalerVue);
      signalerVue();
      c.on('resize', majMoinsChers);
      c.on('idle', majRepli);
      prete = true;
    });
    return () => c.remove();
  });

  $effect(() => {
    if (!prete) return;
    const tarifs: MarqueurTarif[] = [];
    (carte!.getSource('parkings') as GeoJSONSource).setData(geojson(dessines(), vehiculeMm, favoris, tarifs));
    marqueursTarif = tarifs;
    untrack(majMoinsChers);
  });

  $effect(() => {
    if (prete) (carte!.getSource('bulles') as GeoJSONSource).setData(geojsonBulles(bulles));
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
  /** Demi-côté d'un marqueur (px, taille normale) */
  const DEMI_MARQUEUR = 15;
  let mesure: CanvasRenderingContext2D | null = null;
  /** Largeur (px) du texte d'une pastille de tarif, en gras */
  function largeurTexteTarif(texte: string): number {
    mesure ??= document.createElement('canvas').getContext('2d')!;
    mesure.font = `700 ${TAILLE_PASTILLE}px 'Noto Sans', system-ui, sans-serif`;
    return mesure.measureText(texte).width;
  }
  /**
   * Le marqueur et toute la pastille de tarif, centrée sous lui, sont dans la partie visible : une
   * pastille coupée par le bord de l'écran ne peut pas désigner le moins cher. k : échelle au zoom actuel.
   */
  function bulleEntiere(x: number, y: number, texte: string, z: ReturnType<typeof zoneVisible>, k: number): boolean {
    const [, cote, bas] = MARGE_PASTILLE.map((m) => m * k);
    const bord = BORDURE_PASTILLE * k;
    const demiLargeur = Math.max(DEMI_MARQUEUR * k, (largeurTexteTarif(texte) * k) / 2 + cote + bord);
    const pied = y + (DECALAGE_TARIF + 1) * TAILLE_PASTILLE * k + bas + bord;
    return x - demiLargeur >= z.gauche && x + demiLargeur <= z.droite && y - DEMI_MARQUEUR * k >= z.haut && pied <= z.bas;
  }

  /** Même chose pour la pastille repliée à droite du marqueur : le marqueur et elle, entiers */
  function repliEntier(x: number, y: number, texte: string, z: ReturnType<typeof zoneVisible>, k: number): boolean {
    const taille = TAILLE_PASTILLE * k;
    const [haut, cote, bas] = MARGE_PASTILLE.map((m) => m * k);
    const bord = BORDURE_PASTILLE * k;
    const gauche = x + DECALAGE_REPLI[0] * taille - cote - bord;
    const droite = x + DECALAGE_REPLI[0] * taille + largeurTexteTarif(texte) * k + cote + bord;
    const milieu = y + DECALAGE_REPLI[1] * taille;
    const demi = DEMI_MARQUEUR * k;
    return (
      // Le marqueur entier, puis la pastille à sa droite
      x - demi >= z.gauche &&
      y - demi >= z.haut &&
      y + demi <= z.bas &&
      gauche >= z.gauche &&
      droite <= z.droite &&
      milieu - taille / 2 - haut - bord >= z.haut &&
      milieu + taille / 2 + bas + bord <= z.bas
    );
  }

  /**
   * Met en bleu le tarif du moins cher des parkings visibles (zoom des pastilles et au-delà) ;
   * ex æquo trop nombreux : les plus proches du centre de la partie visible. Il faut au moins deux
   * parkings visibles au tarif connu : seul, un prix n'est pas « le moins cher »
   */
  function majMoinsChers() {
    if (!prete || !carte) return;
    const c = carte;
    const z = zoneVisible();
    let ids: string[] = [];
    const aDroite: string[] = [];
    if (c.getZoom() >= PASTILLES_ZOOM_MIN && z.bas > z.haut) {
      const limites = c.getBounds();
      const candidats: CandidatPrix[] = [];
      let tarifsVisibles = 0;
      for (const e of marqueursTarif) {
        if (!limites.contains([e.lon, e.lat])) continue;
        const { x, y } = c.project([e.lon, e.lat]);
        // Pastille entière sous la hauteur, ou à défaut à droite du marqueur (bas de l'écran, par exemple)
        const k = echelle(c.getZoom());
        const dessous = bulleEntiere(x, y, e.texte, z, k);
        if (!dessous && !repliEntier(x, y, e.texte, z, k)) continue;
        tarifsVisibles += e.nbTarifs;
        if (!e.eligible) continue;
        candidats.push({ id: e.id, prixHeure: e.prixHeure, x, y });
        if (!dessous) aDroite.push(e.id);
      }
      ids = moinsChers(candidats, { x: (z.gauche + z.droite) / 2, y: (z.haut + z.bas) / 2 }, tarifsVisibles).sort();
    }
    if (ids.length === moinsChersActuels.length && ids.every((id, i) => id === moinsChersActuels[i])) return;
    moinsChersActuels = ids;
    // Coupés sous la hauteur : à droite d'emblée ; les autres, à droite seulement si la place sous la
    // hauteur est prise, ce qu'on sait une fois la carte dessinée (majRepli)
    repliImpose = ids.filter((id) => aDroite.includes(id));
    repliActuel = repliImpose;
    c.setFilter('tarifs-moins-chers-droite', filtreMoinsChers(repliActuel));
    const dessous = ids.filter((id) => !repliImpose.includes(id));
    for (const [couche, filtre] of [
      ['tarifs', filtreTarifs(ids)],
      ['tarifs-moins-chers', filtreMoinsChers(dessous)],
    ] as const) {
      c.setFilter(couche, filtre);
      // Copie du parking sélectionné, redessinée par-dessus : même filtre, restreint à lui
      COUCHES_CHOISI.set(`choisi-${couche}`, filtre);
      c.setFilter(`choisi-${couche}`, filtreChoisi(filtre, selection));
    }
  }

  /** Moins chers dont la pastille est repliée à droite du marqueur */
  let repliActuel: string[] = [];
  /** Ceux dont la pastille serait coupée sous la hauteur par le bord de la partie visible : à droite d'emblée */
  let repliImpose: string[] = [];
  /**
   * Une fois la carte dessinée : un moins cher dont la pastille n'a pas trouvé sa place sous la hauteur
   * (marqueur ou hauteur d'un voisin juste dessous) la montre à droite de son marqueur, si elle y tient
   * entière à l'écran. Les autres tarifs n'ont jamais de repli.
   */
  function majRepli() {
    if (!prete || !carte || !moinsChersActuels.length) return;
    const c = carte;
    const places = new Set(
      c
        .queryRenderedFeatures({ layers: ['tarifs-moins-chers', 'choisi-tarifs-moins-chers', 'isole-tarifs-moins-chers'] })
        .map((f) => f.properties.id as string),
    );
    const z = zoneVisible();
    const k = echelle(c.getZoom());
    const ids = moinsChersActuels
      .filter((id) => {
        if (repliImpose.includes(id)) return true;
        if (places.has(id) || id === selection) return false;
        const e = marqueursTarif.find((x) => x.id === id);
        if (!e) return false;
        const { x, y } = c.project([e.lon, e.lat]);
        return repliEntier(x, y, e.texte, z, k);
      })
      .sort();
    if (ids.length === repliActuel.length && ids.every((id, i) => id === repliActuel[i])) return;
    repliActuel = ids;
    c.setFilter('tarifs-moins-chers-droite', filtreMoinsChers(ids));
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
    el.querySelector('.repere-texte')!.textContent = repere.texte;
    marqueurRepere = new Marker({ element: el, anchor: 'top' }).setLngLat([repere.lon, repere.lat]).addTo(carte!);
    // Fiche fermée : on annule le décalage laissé par le dernier parking centré au-dessus d'elle
    carte!.easeTo({
      center: [repere.lon, repere.lat],
      zoom: Math.max(carte!.getZoom(), 16),
      padding: { top: 0, right: 0, bottom: 0, left: 0 },
      duration: 500,
    });
  });

  let marqueurAdresse: Marker | null = null;
  $effect(() => {
    if (!prete) return;
    marqueurAdresse?.remove();
    marqueurAdresse = null;
    if (!adresse) return;
    const el = document.createElement('div');
    el.className = 'repere-adresse';
    el.setAttribute('role', 'img');
    el.setAttribute('aria-label', `Adresse cherchée : ${adresse.nom}`);
    el.innerHTML =
      '<svg viewBox="0 0 28 38" width="28" height="38" aria-hidden="true"><path d="M14 1.5c6.9 0 12.5 5.4 12.5 12.2C26.5 22.5 14 36.5 14 36.5S1.5 22.5 1.5 13.7C1.5 6.9 7.1 1.5 14 1.5z" fill="#1c2433" stroke="#fff" stroke-width="2"/><circle cx="14" cy="14" r="4.6" fill="#fff"/></svg>';
    marqueurAdresse = new Marker({ element: el, anchor: 'bottom' }).setLngLat([adresse.lon, adresse.lat]).addTo(carte!);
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
    return { top: haut, left: 0, right: 0, bottom: Math.min(margeBas, conteneur.clientHeight * 0.66) };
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

  /** Va directement à un lieu choisi, sans survoler le pays */
  export function allerA(p: { lat: number; lon: number }, zoom: number) {
    carte?.jumpTo({ center: [p.lon, p.lat], zoom, padding: { top: 0, right: 0, bottom: 0, left: 0 } });
  }

  /**
   * Centre la carte sur l'utilisateur, comme le bouton de localisation, et donne sa position. Appelée
   * seulement quand il choisit « Autour de moi » ; rejetée s'il refuse ou si la position ne vient pas.
   */
  export function localiser(): Promise<{ lat: number; lon: number }> {
    return new Promise((ok, ko) => {
      const connue = position.derniere && Date.now() - position.derniere.date < 60_000 ? position.derniere : null;
      const lancee = suivi || localisation.trigger();
      if (!lancee) return ko(new Error('localisation indisponible'));
      if (connue) return ok({ lat: connue.lat, lon: connue.lon });
      const fini = (action: () => void) => {
        clearTimeout(minuterie);
        localisation.off('geolocate', trouvee);
        localisation.off('error', ratee);
        action();
      };
      const trouvee = (e: { coords: { latitude: number; longitude: number } }) => fini(() => ok({ lat: e.coords.latitude, lon: e.coords.longitude }));
      const ratee = () => fini(() => ko(new Error('position refusée ou introuvable')));
      const minuterie = setTimeout(ratee, 20_000);
      localisation.on('geolocate', trouvee);
      localisation.on('error', ratee);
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
  .carte :global(.repere-adresse) {
    pointer-events: none;
    filter: drop-shadow(0 2px 3px rgb(0 0 0 / 0.35));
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
