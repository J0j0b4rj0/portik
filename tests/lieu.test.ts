import { describe, expect, it } from 'vitest';
import { autourDuLieu, deVille, lieuDeVue, lieuQuitte, lireLieu, loinDe, nomDuLieu, type Lieu, type VueDuLieu } from '../src/lib/lieu.ts';
import type { Parking } from '../src/lib/model.ts';
import { comparerPassage, comparerProches, type ElementTri } from '../src/lib/tri.ts';

const POITIERS: Lieu = { type: 'ville', nom: 'Poitiers', detail: 'Vienne (86)', lat: 46.58, lon: 0.341 };
/** Parking à `km` kilomètres au nord du lieu */
const a = (km: number): Parking => ({
  id: `p${km}`, nom: `P${km}`, lat: POITIERS.lat + km / 111.2, lon: POITIERS.lon, type: 'surface', hauteur: null, entrees: [], sources: [],
});
const point = (km: number) => ({ lat: POITIERS.lat + km / 111.2, lon: POITIERS.lon });

describe('autourDuLieu', () => {
  it('reste à 5 km s’il y a 5 parkings, le plus proche d’abord', () => {
    const r = autourDuLieu([a(8), a(4), a(1), a(3), a(2), a(0.5)], POITIERS);
    expect(r.rayon).toBe(5_000);
    expect(r.parkings.map((p) => p.id)).toEqual(['p0.5', 'p1', 'p2', 'p3', 'p4']);
  });

  it('s’élargit s’il y en a moins de 5, jusqu’à 30 km', () => {
    expect(autourDuLieu([a(1), a(2), a(6), a(7), a(8), a(15)], POITIERS)).toMatchObject({ rayon: 10_000, parkings: { length: 5 } });
    expect(autourDuLieu([a(1), a(25), a(40)], POITIERS)).toMatchObject({ rayon: 30_000, parkings: { length: 2 } });
  });

  it('un parking masqué par défaut ne compte pas pour le rayon', () => {
    const ps = [a(1), a(2), a(3), a(4), a(4.5), a(7)];
    expect(autourDuLieu(ps, POITIERS, (p) => p.id !== 'p1').rayon).toBe(10_000);
  });
});

describe('adresse', () => {
  const RUE: Lieu = { ...POITIERS, type: 'adresse', nom: '10 Rue Carnot', detail: '86000 Poitiers' };
  const vue = (km: number, x: Partial<VueDuLieu> = {}): VueDuLieu => ({ centre: point(km), deLoin: false, fiche: false, rayon: 1_000, ...x });

  it('1 km autour, élargi à 2 puis 5 km sous 5 parkings', () => {
    expect(autourDuLieu([a(0.2), a(0.4), a(0.6), a(0.8), a(0.9), a(1.5)], RUE)).toMatchObject({ rayon: 1_000, parkings: { length: 5 } });
    expect(autourDuLieu([a(0.2), a(0.4), a(1.2), a(1.4), a(1.9), a(4)], RUE).rayon).toBe(2_000);
    expect(autourDuLieu([a(0.2), a(4)], RUE).rayon).toBe(30_000);
  });

  it('sa portée est plus courte que celle d’une ville', () => {
    expect(lieuDeVue(RUE, [RUE, POITIERS], vue(1.5))).toBe(RUE);
    expect(lieuDeVue(RUE, [RUE, POITIERS], vue(3))).toBe(POITIERS);
    expect(lieuDeVue(RUE, [RUE], vue(3))).toBeNull();
    // La Liste va jusqu'à 5 km : l'adresse reste, sans prétendre que la carte est dessus
    expect(lieuDeVue(RUE, [RUE], vue(3, { rayon: 5_000 }))).toBe(RUE);
    expect(nomDuLieu(RUE, point(3))).toBe('près de l’adresse');
    expect(nomDuLieu(RUE, point(1))).toBe('10 Rue Carnot');
  });

  it('reprise avant la ville, même un peu plus loin du centre', () => {
    expect(lieuDeVue(null, [{ ...RUE, ...point(1) }, POITIERS], vue(0))?.nom).toBe('10 Rue Carnot');
  });

  it('jamais relue du téléphone', () => {
    expect(lireLieu(RUE)).toBeNull();
  });
});

describe('nom et abandon du lieu', () => {
  it('le bandeau ne garde pas un nom devenu faux', () => {
    expect(nomDuLieu(POITIERS, null)).toBe('Poitiers');
    expect(nomDuLieu(POITIERS, point(3))).toBe('Poitiers');
    // À côté de la ville, mais encore dans le rayon de la Liste : le même titre qu'elle
    expect(nomDuLieu(POITIERS, point(6))).toBe('autour de Poitiers');
    expect(nomDuLieu({ ...POITIERS, type: 'moi', nom: 'Autour de moi' }, point(6))).toBe('Autour de moi');
  });

  it('« de », « d’ », « du », « des » selon le nom', () => {
    expect(['Poitiers', 'Angers', 'Évreux', 'Le Havre', 'Les Sables-d’Olonne', 'La Rochelle', 'Lesparre-Médoc'].map(deVille)).toEqual([
      'de Poitiers', 'd’Angers', 'd’Évreux', 'du Havre', 'des Sables-d’Olonne', 'de La Rochelle', 'de Lesparre-Médoc',
    ]);
  });

  describe('lieuDeVue : le même lieu pour le bandeau et la Liste', () => {
    const vue = (km: number, x: Partial<VueDuLieu> = {}): VueDuLieu => ({ centre: point(km), deLoin: false, fiche: false, rayon: 5_000, ...x });
    /** Ville enregistrée, 8 km au nord de Poitiers */
    const VOISINE: Lieu = { type: 'ville', nom: 'Voisine', lat: point(8).lat, lon: POITIERS.lon };

    it('oublié vu de loin ou ailleurs, repris quand la carte revient dessus', () => {
      expect(lieuDeVue(POITIERS, [POITIERS], vue(0, { deLoin: true }))).toBeNull();
      expect(lieuDeVue(POITIERS, [POITIERS], vue(50))).toBeNull();
      expect(lieuDeVue(null, [POITIERS], vue(6))).toBeNull();
      expect(lieuDeVue(null, [POITIERS], vue(4))).toBe(POITIERS);
    });

    it('une ville ni choisie en dernier ni enregistrée ne revient pas', () => {
      expect(lieuDeVue(null, [VOISINE], vue(0))).toBeNull();
    });

    it('garde le lieu tant qu’on est dessus, puis prend la ville connue la plus proche', () => {
      expect(lieuDeVue(POITIERS, [VOISINE], vue(4.5))).toBe(POITIERS);
      expect(lieuDeVue(POITIERS, [POITIERS, VOISINE], vue(6))).toBe(VOISINE);
      expect(lieuDeVue(null, [POITIERS, VOISINE], vue(4.8))).toBe(VOISINE);
    });

    it('fiche ouverte depuis la Liste, au bord du rayon : le lieu reste ; ailleurs (favori), non', () => {
      expect(lieuDeVue(POITIERS, [], vue(25, { fiche: true, rayon: 30_000 }))).toBe(POITIERS);
      expect(lieuDeVue(POITIERS, [], vue(300, { fiche: true, rayon: 30_000 }))).toBeNull();
    });

    it('fermé par ✕ : pas repris tant que la carte reste là', () => {
      expect(lieuDeVue(null, [POITIERS], vue(1), point(0))).toBeNull();
      expect(loinDe(point(0), point(9))).toBe(false);
      expect(loinDe(point(0), point(11))).toBe(true);
    });
  });

  it('le lieu est quitté hors du rayon de ses parkings, et au plus tard à 10 km', () => {
    expect(lieuQuitte(POITIERS, point(4), 5_000)).toBe(false);
    expect(lieuQuitte(POITIERS, point(6), 5_000)).toBe(true);
    expect(lieuQuitte(POITIERS, point(9), 30_000)).toBe(false);
    expect(lieuQuitte(POITIERS, point(11), 30_000)).toBe(true);
  });

  it('relit une ville, jamais une position ni un enregistrement abîmé', () => {
    expect(lireLieu({ ...POITIERS })).toEqual(POITIERS);
    expect(lireLieu({ ...POITIERS, type: 'moi' })).toBeNull();
    expect(lireLieu({ ...POITIERS, lat: 'x' })).toBeNull();
    expect(lireLieu(null)).toBeNull();
  });
});

describe('tris autour d’un lieu', () => {
  const e = (nom: string, statut: ElementTri['statut'], distance: number | null, acces: ElementTri['acces'] = 0, margeMm: number | null = null): ElementTri => ({ nom, statut, distance, acces, margeMm });
  const noms = (l: ElementTri[], c: typeof comparerPassage) => [...l].sort(c).map((x) => x.nom);

  it('« ça passe d’abord » : le verdict, puis la distance ; réservés et fermés en bas de leur groupe', () => {
    const l = [
      e('inconnu proche', 'gris', 50),
      e('vert loin', 'vert', 3000),
      e('orange proche', 'orange', 100),
      e('vert fermé tout proche', 'vert', 10, 2),
      e('vert abonnés tout proche', 'vert', 20, 1),
      e('vert proche', 'vert', 400),
    ];
    expect(noms(l, comparerPassage)).toEqual(['vert proche', 'vert loin', 'vert abonnés tout proche', 'vert fermé tout proche', 'orange proche', 'inconnu proche']);
  });

  it('« ça passe d’abord » sans lieu : la plus grande marge, comme avant', () => {
    expect(noms([e('serré', 'vert', null, 0, 110), e('large', 'vert', null, 0, 900)], comparerPassage)).toEqual(['large', 'serré']);
  });

  it('« les plus proches » : la distance, réservés et fermés en bas', () => {
    expect(noms([e('loin', 'vert', 900), e('réservé', 'vert', 10, 1), e('proche', 'rouge', 100)], comparerProches)).toEqual(['proche', 'loin', 'réservé']);
  });
});
