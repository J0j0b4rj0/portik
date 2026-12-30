import { describe, expect, it } from 'vitest';
import { alleger, construireFrance, decouper, hauteurConnue, motifDoublon, nomsCompatibles, refus, toucheRectangle } from '../scripts/parkings/france.ts';
import { BBOX_BORDEAUX, convertirOSM, type DonneesOSM, type ElementOSM } from '../scripts/parkings/sources/osm.ts';
import { idCarreau } from '../src/lib/carreaux.ts';
import type { Point } from '../src/lib/geo.ts';

type ParkingOSM = DonneesOSM['parkings'][number];

/** Carré d'environ 40 m de côté */
const carre = (lat: number, lon: number, d = 0.0002): Point[] => [
  { lat: lat - d, lon: lon - d },
  { lat: lat - d, lon: lon + d },
  { lat: lat + d, lon: lon + d },
  { lat: lat + d, lon: lon - d },
  { lat: lat - d, lon: lon - d },
];

let n = 0;
const osm = (o: Partial<ParkingOSM> & { lat: number; lon: number }): ParkingOSM => {
  const ref = `way/${++n}`;
  return {
    id: `osm:${ref}`,
    nom: 'Parking',
    type: 'silo',
    hauteur: null,
    entrees: [],
    sources: [{ id: 'osm', ref, date: null }],
    contour: [{ lat: o.lat, lon: o.lon }],
    ...o,
  };
};
const h = (std: number) => ({ std, max: null, source: 'osm' as const });
const construire = (parkings: ParkingOSM[], entrees: DonneesOSM['entrees'] = []) => construireFrance({ parkings, entrees }, BBOX_BORDEAUX);
const [sud, ouest, nord, est] = BBOX_BORDEAUX;

describe('limite avec le rectangle de Bordeaux', () => {
  it('ce qui touche le rectangle est à Bordeaux, même sans sommet dedans', () => {
    expect(toucheRectangle(carre(44.84, -0.58), BBOX_BORDEAUX)).toBe(true);
    expect(toucheRectangle(carre(nord, -0.58), BBOX_BORDEAUX)).toBe(true); // à cheval
    // Un coin du rectangle dans le parking : ses côtés traversent, aucun sommet n'est dedans
    expect(toucheRectangle([{ lat: nord + 0.0005, lon: est - 0.001 }, { lat: nord - 0.001, lon: est + 0.0005 }], BBOX_BORDEAUX)).toBe(true);
    expect(toucheRectangle(carre(nord + 0.001, -0.58), BBOX_BORDEAUX)).toBe(false);
    expect(toucheRectangle([{ lat: sud, lon: ouest }], BBOX_BORDEAUX)).toBe(true);
    expect(toucheRectangle([{ lat: sud - 0.0001, lon: ouest }], BBOX_BORDEAUX)).toBe(false);
  });

  it('ni doublon ni trou : chaque parking est dans un fichier et un seul', () => {
    const ps = [-0.001, -0.0001, 0, 0.0001, 0.001].map((d) => osm({ lat: nord + d, lon: -0.58 + d * 100, contour: carre(nord + d, -0.58 + d * 100) }));
    const r = construire(ps);
    const refs = [...r.parkings.map((p) => p.sources[0].ref), ...r.refsBordeaux];
    expect(refs.sort()).toEqual(ps.map((p) => p.sources[0].ref).sort());
    expect(r.parkings).toHaveLength(1);
  });

  it('un parking en deux éléments de part et d’autre de la limite reste entier à Bordeaux', () => {
    const r = construire([
      osm({ nom: 'Gare', lat: nord - 0.0001, lon: -0.58, contour: carre(nord - 0.00025, -0.58) }),
      osm({ nom: 'Gare', lat: nord + 0.0003, lon: -0.58, contour: carre(nord + 0.0003, -0.58) }),
    ]);
    expect(r.parkings).toEqual([]);
    expect(r.refsBordeaux).toHaveLength(2);
  });

  it('une entrée de Bordeaux n’est pas rattachée à un parking de France voisin', () => {
    const r = construire(
      [osm({ lat: nord - 0.0001, lon: -0.58 }), osm({ nom: 'Autre', type: 'toit', lat: nord + 0.00025, lon: -0.58 })],
      [{ lat: nord - 0.00005, lon: -0.58, ref: 'node/1' }],
    );
    expect(r.parkings.map((p) => p.entrees)).toEqual([[]]);
  });
});

describe('carreaux', () => {
  it('coin sud-ouest, à l’ouest de Greenwich compris', () => {
    expect(idCarreau(46.58, 0.34)).toBe('46_0'); // Poitiers
    expect(idCarreau(45.18, 0.72)).toBe('45_0'); // Périgueux
    expect(idCarreau(47.21, -1.55)).toBe('47_-2'); // Nantes
    expect(idCarreau(47, -1)).toBe('47_-1');
  });

  it('chaque parking dans un seul carreau, même exactement sur la limite', () => {
    const ps = [[46.9999999, 0.5], [47, 0.5], [47.0000001, 0.5], [47, 0.9999999], [47, 1], [47, -0.0000001]].map(([lat, lon]) => osm({ lat, lon, nom: `P${n}` }));
    const c = decouper(ps);
    const ids = c.flatMap((x) => (JSON.parse(x.contenu).parkings as { id: string }[]).map((p) => p.id));
    expect(ids.sort()).toEqual(ps.map((p) => p.id).sort());
    expect(c.reduce((s, x) => s + x.resume.nb, 0)).toBe(ps.length);
  });

  it('empreinte stable quand l’ordre change, différente quand une hauteur change', () => {
    const a = osm({ lat: 46.58, lon: 0.34 }), b = osm({ lat: 46.59, lon: 0.35 });
    const e = (l: ParkingOSM[]) => decouper(l)[0].resume.empreinte;
    expect(e([a, b])).toBe(e([b, a]));
    expect(e([a, { ...b, hauteur: h(1.9) }])).not.toBe(e([a, b]));
  });

  it('allège sans perdre « hauteur inconnue » ni « gratuit : non »', () => {
    const p = alleger({ ...osm({ lat: 46.123456789, lon: 0.1 }), gratuit: false, horaires: null, tarifs: [], capacite: 0 });
    expect(p).toMatchObject({ lat: 46.123457, hauteur: null, gratuit: false, capacite: 0, entrees: [] });
    expect(p).not.toHaveProperty('horaires');
    expect(p).not.toHaveProperty('tarifs');
  });
});

describe('noms compatibles', () => {
  const oui = (a: string, b: string, ex?: string) => expect(nomsCompatibles({ nom: a, exploitant: ex }, { nom: b, exploitant: ex }), `${a} / ${b}`).toBe(true);
  const non = (a: string, b: string, ex?: string) => expect(nomsCompatibles({ nom: a, exploitant: ex }, { nom: b, exploitant: ex }), `${a} / ${b}`).toBe(false);

  it('un nom qui précise l’autre, un exploitant ou un niveau ne séparent pas', () => {
    oui('Parking', 'Les Halles');
    oui('Parking Q-Park', 'Q-Park Perrache Carnot', 'Q-Park');
    oui('Parking souterrain', 'Parking Cathédrale');
    oui('Le Louvre Parking', 'Q-Park Louvre Saint Honoré');
    oui("Parking couvert de l'hôtel de ville", "Parking public de l'hôtel de ville");
    oui('Saint-Charles - Métro Niveau -2', 'Saint-Charles - Métro Niveau -3');
  });

  it('un nom d’exploitant n’est pas un nom vide : dans le doute, deux parkings', () => {
    non('P+R Métro Arènes 1', 'Parking Tisséo', 'Tisséo');
    non('Parking souterrain Place de Catalogne', 'Parking Toulouse Métropole', 'Toulouse Métropole');
    non('Parking Q-Park', 'Parking Cathédrale', 'Q-Park');
  });

  it('chacun son nom, son numéro ou sa lettre, ou un arrêt minute : deux parkings', () => {
    non('Parking Cheval Noir', 'Parking Cheval Blanc');
    non('P2', 'G2', "Aéroport de Nice-Côte d'Azur");
    non('Parking A - Parly 2', 'Parking E - Parly 2');
    non('Parking Espace Toumaï', 'Parking Espace Toumaï - Arrêt minute');
    non('P3', 'Kiss & Fly');
    non('Parking Saint-Michel Sud', 'Saint-Michel Nord');
  });
});

describe('doublons d’OpenStreetMap', () => {
  const contour = (p: { sources: { ref: string }[] }) => (p as ParkingOSM).contour ?? [];

  it('Hôtel de Ville de Poitiers : point et bâtiment réunis, le bâtiment donne la position', () => {
    const point = osm({ nom: 'Hôtel de Ville', type: 'surface', lat: 46.5802, lon: 0.34, capacite: 625, hauteur: h(2.9) });
    const batiment = osm({ nom: 'Hôtel de Ville', lat: 46.5792, lon: 0.339, capacite: 625, hauteur: h(2.9), contour: carre(46.5792, 0.339) });
    const r = construire([point, batiment]);
    expect(r.parkings).toHaveLength(1);
    expect(r.parkings[0]).toMatchObject({ id: batiment.id, hauteur: { std: 2.9 } });
    // Favoris et corrections retrouvent le parking par les deux références
    expect(r.parkings[0].sources).toHaveLength(2);
    expect(r.fusions).toMatchObject([{ motif: 'même nom', garde: { id: batiment.id } }]);
  });

  it('capacités trop différentes, deux parkings de plein air ou trop loin : séparés', () => {
    const a = osm({ nom: 'Verdun', type: 'souterrain', lat: 46, lon: 1, capacite: 557 });
    expect(motifDoublon(a, osm({ nom: 'Verdun', type: 'surface', lat: 46, lon: 1.0005, capacite: 71 }), contour)).toBeNull();
    expect(motifDoublon(a, osm({ nom: 'Verdun', type: 'souterrain', lat: 46, lon: 1.0005, capacite: 206 }), contour)).toBeNull();
    expect(motifDoublon(a, osm({ nom: 'Verdun', type: 'souterrain', lat: 46, lon: 1.0025, capacite: 557 }), contour)).toBeNull();
    const s = { nom: 'Mairie', type: 'surface' as const, hauteur: h(1.9) };
    expect(motifDoublon(osm({ ...s, lat: 46, lon: 1 }), osm({ ...s, lat: 46, lon: 1.0005 }), contour)).toBeNull();
  });

  it('un « Parking » sans nom dans le contour d’un parking nommé du même type : le même ; d’un autre type : non', () => {
    const halles = osm({ nom: 'Les Halles', type: 'souterrain', lat: 46, lon: 1, contour: carre(46, 1) });
    expect(motifDoublon(halles, osm({ type: 'souterrain', lat: 46.0001, lon: 1 }), contour)).toBe('même endroit');
    expect(motifDoublon(halles, osm({ type: 'silo', lat: 46.0001, lon: 1 }), contour)).toBeNull();
    expect(motifDoublon(halles, osm({ type: 'souterrain', lat: 46.0005, lon: 1 }), contour)).toBeNull();
  });

  it('hauteurs différentes : la plus basse du parking, celle d’une entrée reste à l’entrée', () => {
    const r = construire(
      [
        osm({ nom: 'Nouveau Siècle', type: 'souterrain', lat: 46, lon: 1, hauteur: h(2.4), contour: carre(46, 1) }),
        osm({ nom: 'Nouveau Siècle', type: 'souterrain', lat: 46.0001, lon: 1, hauteur: h(2.3) }),
      ],
      [{ lat: 46.0002, lon: 1, hauteur: 1.9, ref: 'node/5' }],
    );
    expect(r.parkings).toHaveLength(1);
    const [p] = r.parkings;
    expect(p.hauteur).toMatchObject({ std: 2.3 });
    expect(p.hauteur?.remarque).toMatch(/2,30 m.*2,40 m/);
    expect(p.entrees).toMatchObject([{ ref: 'node/5', hauteur: 1.9 }]);
  });

  it('« Parking Tisséo » dans le contour de « Métro Arènes 1 » ou accolé : la hauteur ne passe pas de l’un à l’autre', () => {
    const arenes = { nom: 'P+R Métro Arènes 1', lat: 43.5933, lon: 1.417, contour: carre(43.5933, 1.417) };
    for (const exploitant of [undefined, 'Tisséo']) {
      const r = construire([osm({ ...arenes, exploitant }), osm({ nom: 'Parking Tisséo', exploitant: 'Tisséo', lat: 43.5934, lon: 1.417, hauteur: h(1.9) })]);
      expect(r.fusions).toEqual([]);
      expect(r.parkings.map((p) => [p.nom, p.hauteur?.std ?? null])).toEqual([['P+R Métro Arènes 1', null], ['Parking Tisséo', 1.9]]);
    }
  });

  it('hauteur connue à la seule entrée : elle n’est pas attribuée au parking', () => {
    const [p] = construire([osm({ nom: 'Montaigne', lat: 45.18, lon: 0.72 })], [{ lat: 45.18, lon: 0.72, hauteur: 1.9, ref: 'node/6' }]).parkings;
    expect(p.hauteur).toBeNull();
    expect(hauteurConnue(p)).toBe(true);
  });

  it('fiches réunies, l’une gratuite et l’autre payante : gratuité inconnue ; une seule le dit : elle est crue', () => {
    const gratuit = (a: boolean | null, b: boolean | null) => {
      const r = construire([osm({ nom: 'Notre-Dame', lat: 46, lon: 1, gratuit: a }), osm({ nom: 'Notre-Dame', lat: 46.0003, lon: 1, gratuit: b })]);
      expect(r.parkings).toHaveLength(1);
      return r.parkings[0].gratuit;
    };
    expect(gratuit(true, false)).toBeNull();
    expect(gratuit(false, true)).toBeNull();
    expect(gratuit(null, true)).toBe(true);
    expect(gratuit(false, false)).toBe(false);
  });

  it('arrêt minute accolé au parking du même nom : deux parkings', () => {
    const r = construire([
      osm({ nom: 'Parking Espace Toumaï', lat: 46.5837, lon: 0.335 }),
      osm({ nom: 'Parking Espace Toumaï - Arrêt minute', lat: 46.58375, lon: 0.335, hauteur: h(2) }),
    ]);
    expect(r.parkings).toHaveLength(2);
  });
});

describe('entrées', () => {
  const blossac = () => osm({ nom: 'Blossac', lat: 46.575, lon: 0.337 });

  it('« Parking Blossac », sans parking à moins de 30 m, rejoint « Blossac » ; « Saint-Michel Sud » pas « Nord »', () => {
    const r = construire(
      [blossac(), osm({ nom: 'Saint-Michel Nord', lat: 46, lon: 1 })],
      [
        { lat: 46.5755, lon: 0.337, nom: 'Parking Blossac', hauteur: 1.9, ref: 'node/1' },
        { lat: 46.0005, lon: 1, nom: 'Parking Saint-Michel Sud', ref: 'node/2' },
      ],
    );
    expect(r.parkings.map((p) => [p.nom, p.entrees.map((e) => e.ref)])).toEqual([['Blossac', ['node/1']], ['Saint-Michel Nord', []]]);
    expect(r.entreesLibres.map((e) => e.ref)).toEqual(['node/2']);
  });

  it('« Sortie » n’est pas une entrée, un accès piéton est ignoré', () => {
    const [p] = construire([blossac()], [
      { lat: 46.575, lon: 0.337, nom: 'Entrée Blossac', ref: 'node/1' },
      { lat: 46.575, lon: 0.337, nom: 'Sortie parking Blossac', ref: 'node/2' },
      { lat: 46.575, lon: 0.337, nom: 'Accès piéton', ref: 'node/3' },
      { lat: 46.575, lon: 0.337, nom: 'Blossac', sortieTaguee: true, ref: 'node/4' },
    ]).parkings;
    expect(p.entrees.map((e) => e.ref)).toEqual(['node/1']);
    expect(p.sorties?.map((e) => e.ref)).toEqual(['node/2', 'node/4']);
    expect(p.sorties![1]).not.toHaveProperty('sortieTaguee');
  });
});

describe('réponses incomplètes', () => {
  it('relation faite seulement de nœuds : un point, sans faire planter le regroupement', () => {
    const relation = (id: number): ElementOSM => ({
      type: 'relation',
      id,
      bounds: { minlat: 46, minlon: 1, maxlat: 46.0002, maxlon: 1.0002 },
      members: [{ role: 'entrance' }],
      tags: { amenity: 'parking', parking: 'underground', name: 'Opéra' },
    });
    const d = convertirOSM([relation(1), relation(2)]);
    expect(d.parkings[0].contour).toHaveLength(1);
    expect(construireFrance(d, BBOX_BORDEAUX).parkings).toHaveLength(1);
  });

  it('refuse des données tronquées, accepte une évolution normale', () => {
    const ancien = { nb: 5093, nbHauteur: 2248 };
    expect(refus({ nb: 5100, nbHauteur: 2260 }, ancien)).toBeNull();
    expect(refus({ nb: 5093, nbHauteur: 2248 }, null)).toBeNull();
    expect(refus({ nb: 4200, nbHauteur: 2200 }, ancien)).toMatch(/4200 parkings/);
    expect(refus({ nb: 5000, nbHauteur: 1600 }, ancien)).toMatch(/1600 hauteurs/);
    expect(refus({ nb: 12, nbHauteur: 3 }, null)).toMatch(/au moins/);
  });
});
