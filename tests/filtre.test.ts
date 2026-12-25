import { describe, expect, it } from 'vitest';
import { filtrerOuJePasse, masqueParDefaut, phraseInconnus } from '../src/lib/filtre.ts';
import type { Hauteur, Parking } from '../src/lib/model.ts';

const parking = (id: string, hauteur: Partial<Hauteur> | null): Parking =>
  ({ id, nom: id, lat: 44.84, lon: -0.58, type: 'souterrain', sources: [], entrees: [], hauteur: hauteur && { std: null, max: null, source: 'bordeaux-metropole', ...hauteur } }) as Parking;

const parkings = [
  parking('large', { std: 2.2 }), // vert pour 1,90 m
  parking('juste', { std: 1.95 }), // orange
  parking('bas', { std: 1.8 }), // rouge
  parking('inconnu', null), // gris
  parking('sans-limite', { sansLimite: true }), // vert
  parking('inconnu-2', { std: null }), // gris
];
const ids = (l: Parking[]) => l.map((p) => p.id);

describe('filtrerOuJePasse', () => {
  it('ne garde que les parkings où le véhicule passe, inconnus masqués et comptés', () => {
    const r = filtrerOuJePasse(parkings, 1900, { seulementPasse: true, afficherInconnus: false });
    expect(r.actif).toBe(true);
    expect(ids(r.affiches)).toEqual(['large', 'juste', 'sans-limite']);
    expect(r.nbPasse).toBe(3);
    expect(r.nbInconnus).toBe(2);
  });

  it('réaffiche les inconnus sans les compter parmi ceux où l’on passe', () => {
    const r = filtrerOuJePasse(parkings, 1900, { seulementPasse: true, afficherInconnus: true });
    expect(ids(r.affiches)).toEqual(['large', 'juste', 'inconnu', 'sans-limite', 'inconnu-2']);
    expect(r.nbPasse).toBe(3);
    expect(r.nbInconnus).toBe(2);
  });

  it('suit la hauteur du véhicule', () => {
    const r = filtrerOuJePasse(parkings, 2100, { seulementPasse: true, afficherInconnus: false });
    expect(ids(r.affiches)).toEqual(['large', 'sans-limite']);
    expect(r.nbPasse).toBe(2);
  });

  it('garde un parking où l’on passe par au moins une entrée', () => {
    const deuxEntrees = {
      ...parking('deux-entrees', { std: 2.2 }),
      entrees: [
        { lat: 44.84, lon: -0.58, nom: 'Basse', hauteur: 1.8, ref: 'node/1' },
        { lat: 44.84, lon: -0.58, nom: 'Haute', hauteur: 2.1, ref: 'node/2' },
      ],
    };
    const r = filtrerOuJePasse([deuxEntrees], 1900, { seulementPasse: true, afficherInconnus: false });
    expect(ids(r.affiches)).toEqual(['deux-entrees']);
    // Toutes les entrées trop basses : masqué
    const basses = { ...deuxEntrees, entrees: [deuxEntrees.entrees[0]] };
    expect(filtrerOuJePasse([basses], 1900, { seulementPasse: true, afficherInconnus: false }).affiches).toEqual([]);
  });

  it('ne filtre rien quand le réglage est désactivé', () => {
    const r = filtrerOuJePasse(parkings, 1900, { seulementPasse: false, afficherInconnus: false });
    expect(r.actif).toBe(false);
    expect(r.affiches).toBe(parkings);
  });

  it('ne filtre rien sans véhicule, même réglage activé', () => {
    const r = filtrerOuJePasse(parkings, null, { seulementPasse: true, afficherInconnus: false });
    expect(r.actif).toBe(false);
    expect(r.affiches).toBe(parkings);
  });
});

describe('phraseInconnus', () => {
  it('accorde au singulier et au pluriel', () => {
    expect(phraseInconnus(1)).toBe('1 parking à hauteur inconnue masqué');
    expect(phraseInconnus(38)).toBe('38 parkings à hauteur inconnue masqués');
  });
});

describe('masqueParDefaut : parkings réservés aux autocars', () => {
  const AUJOURDHUI = '2026-12-24';
  const autocars = { id: 'bm:1613', restriction: { type: 'autocars' as const, source: 'bordeaux-metropole' as const, texte: '9 emplacements réserves aux autocars' } };

  it('masqué par défaut, pour tous les véhicules', () => {
    expect(masqueParDefaut(autocars, new Set(), false, AUJOURDHUI)).toBe(true);
  });

  it('affiché en favori, ou trouvé par la recherche', () => {
    expect(masqueParDefaut(autocars, new Set(['bm:1613']), false, AUJOURDHUI)).toBe(false);
    expect(masqueParDefaut(autocars, new Set(), true, AUJOURDHUI)).toBe(false);
  });

  it('« Où je passe » : ne compte jamais comme « ça passe », même en favori (donc affiché)', () => {
    const car = { ...parking('bm:1613', { std: null, max: 4 }), restriction: autocars.restriction };
    const r = filtrerOuJePasse([car, parking('large', { std: 2.2 })], 1830, { seulementPasse: true, afficherInconnus: true }, AUJOURDHUI);
    expect(ids(r.affiches)).toEqual(['large']);
    expect(r.nbPasse).toBe(1);
    expect(r.nbInconnus).toBe(0);
  });

  it('les autres parkings, réservés ou fermés compris, restent affichés', () => {
    expect(masqueParDefaut({ id: 'a' }, new Set(), false, AUJOURDHUI)).toBe(false);
    for (const type of ['abonnes', 'residents', 'clientele', 'reservation', 'ferme'] as const)
      expect(masqueParDefaut({ id: 'a', restriction: { type, source: 'osm', texte: '' } }, new Set(), false, AUJOURDHUI), type).toBe(false);
  });
});
