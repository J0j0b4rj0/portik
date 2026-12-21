import { describe, expect, it } from 'vitest';
import { ouvert24h, servicesDe, totalComptageDifferent } from '../src/lib/services.ts';
import { servicesBordeaux } from '../scripts/parkings/sources/bordeaux.ts';
import { servicesOSM } from '../scripts/parkings/sources/osm.ts';
import { fusionnerServices } from '../scripts/parkings/merge.ts';
import type { Parking } from '../src/lib/model.ts';

const parking = (o: Partial<Parking> = {}): Parking => ({
  id: 'bm:1',
  nom: 'Test',
  lat: 44.84,
  lon: -0.58,
  type: 'surface',
  hauteur: null,
  entrees: [],
  sources: [],
  ...o,
});

describe('ouvert24h', () => {
  it.each(['24/7', 'Mo-Su 00:00-24:00', 'Mo-Su,PH 00:00-00:00', 'Mo-Su,PH 00:00-23:59'])('« %s » : ouvert en permanence', (h) =>
    expect(ouvert24h(h)).toBe(true),
  );
  it.each(['Mo-Su 04:30-24:00', 'closed', '05:00-01:00', null])('« %s » : non', (h) => expect(ouvert24h(h)).toBe(false));
});

describe('servicesDe', () => {
  it("n'affiche rien quand rien n'est connu", () => {
    expect(servicesDe(parking())).toEqual([]);
  });

  it('affiche les services connus dans un ordre stable, avec leurs libellés', () => {
    const s = servicesDe(
      parking({
        type: 'silo',
        horaires: '24/7',
        placesPmr: 12,
        services: { recharge: 20, velos: 72, velosElectriques: 4, motos: 1, carteBancaire: true },
      }),
    );
    expect(s.map((x) => x.id)).toEqual(['couvert', 'h24', 'pmr', 'recharge', 'cb', 'velos', 'motos']);
    expect(s.find((x) => x.id === 'pmr')?.libelle).toBe('12 places PMR');
    expect(s.find((x) => x.id === 'velos')?.libelle).toBe('72 places vélo, dont 4 pour vélos électriques');
    expect(s.find((x) => x.id === 'motos')?.libelle).toBe('1 place deux-roues motorisés');
  });

  it('borne de recharge sans nombre connu', () => {
    expect(servicesDe(parking({ services: { recharge: true } }))[0].libelle).toBe('Bornes de recharge électrique');
  });

  it("un parking sur le toit n'est pas couvert", () => {
    expect(servicesDe(parking({ type: 'toit' }))).toEqual([]);
  });
});

describe('sources des services', () => {
  it('Bordeaux Métropole : garde les nombres strictement positifs', () => {
    expect(servicesBordeaux({ np_vle: 20, np_veltot: 72, np_velec: 0, np_2rmot: null, np_stlav: 2 })).toEqual({
      recharge: 20,
      velos: 72,
      lavage: 2,
    });
    expect(servicesBordeaux({ np_vle: 0 })).toBeNull();
  });

  it('OpenStreetMap : carte bancaire, bornes et surveillance', () => {
    expect(servicesOSM({ 'payment:credit_cards': 'yes', 'capacity:charging': '4', supervised: 'yes' })).toEqual({
      carteBancaire: true,
      recharge: 4,
      surveille: true,
    });
    expect(servicesOSM({ 'capacity:charging': 'yes' })).toEqual({ recharge: true });
    expect(servicesOSM({ 'payment:credit_cards': 'no' })).toBeNull();
  });

  it('fusion : la source passée en dernier prime, les autres complètent', () => {
    expect(fusionnerServices({ recharge: 4, carteBancaire: true }, { recharge: 20 })).toEqual({ recharge: 20, carteBancaire: true });
    expect(fusionnerServices(null, undefined)).toBeNull();
  });
});

describe('totalComptageDifferent', () => {
  const etat = (total: number | null) => ({ libres: 391, total, etat: 'ouvert' as const, date: null });
  it('renvoie le total du comptage quand il diffère de la capacité', () => {
    expect(totalComptageDifferent(566, etat(585))).toBe(585);
    expect(totalComptageDifferent(null, etat(70))).toBe(70);
  });
  it('rien quand ils concordent ou sans comptage', () => {
    expect(totalComptageDifferent(566, etat(566))).toBeNull();
    expect(totalComptageDifferent(566, etat(null))).toBeNull();
    expect(totalComptageDifferent(566, undefined)).toBeNull();
  });
});
