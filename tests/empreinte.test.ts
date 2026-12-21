import { describe, expect, it } from 'vitest';
import { empreinteDe, indexer, reconcilier, retrouver, type Empreinte } from '../src/lib/empreinte.ts';
import { favorisEnTete, fusionnerFavoris, statutFavori, type Favori } from '../src/lib/favoris.ts';
import { fusionnerCorrections, type Correction } from '../src/lib/corrections.ts';
import type { Parking, SourceRef } from '../src/lib/model.ts';

const parking = (id: string, nom: string, lat: number, lon: number, sources: Omit<SourceRef, 'date'>[] = []): Parking => ({
  id,
  nom,
  lat,
  lon,
  type: 'silo',
  hauteur: null,
  entrees: [],
  sources: sources.map((s) => ({ ...s, date: null })),
});

// Hangar 18, d'abord parking OSM isolé, puis rattaché à Bord'Eau Village (Bordeaux Métropole)
const hangarSeul = parking('osm:way/18', 'Hangar 18', 44.8571, -0.5655, [{ id: 'osm', ref: 'way/18' }]);
const bordeau = parking('bm:300', "Bord'Eau Village", 44.857, -0.5652, [
  { id: 'bordeaux-metropole', ref: 'CUBPK90' },
  { id: 'osm', ref: 'way/18' },
]);
const victoire = parking('bm:12', 'Victoire', 44.8305, -0.5726, [{ id: 'bordeaux-metropole', ref: 'CUBPK12' }]);

describe('empreinteDe', () => {
  it('garde nom, position et références des sources, sans les corrections de l’utilisateur', () => {
    const p = parking('bm:1', 'Test', 44.8, -0.5, [
      { id: 'bordeaux-metropole', ref: 'CUBPK1' },
      { id: 'utilisateur', ref: 'x' },
    ]);
    expect(empreinteDe(p)).toEqual({ nom: 'Test', lat: 44.8, lon: -0.5, refs: ['bordeaux-metropole:CUBPK1'] });
  });
});

describe('retrouver', () => {
  const index = indexer([bordeau, victoire]);

  it('par identifiant', () => {
    expect(retrouver(index, 'bm:12', undefined)).toBe(victoire);
  });

  it('par référence de source quand l’identifiant a changé (élément OSM rattaché)', () => {
    expect(retrouver(index, 'osm:way/18', empreinteDe(hangarSeul))).toBe(bordeau);
  });

  it('pas par référence quand le parking est trop loin (identifiant non unique)', () => {
    const loin: Empreinte = { nom: 'Autre', lat: 44.9, lon: -0.6, refs: ['bordeaux-metropole:CUBPK12'] };
    expect(retrouver(index, 'bm:999', loin)).toBeNull();
  });

  it('par nom proche à moins de 100 m', () => {
    const e: Empreinte = { nom: 'Parking Victoire', lat: 44.8309, lon: -0.5726, refs: ['osm:way/7'] };
    expect(retrouver(index, 'osm:way/7', e)).toBe(victoire);
  });

  it('disparu : ni identifiant, ni référence, ni nom proche', () => {
    const e: Empreinte = { nom: 'Quinconces', lat: 44.845, lon: -0.575, refs: ['osm:way/5'] };
    expect(retrouver(index, 'osm:way/5', e)).toBeNull();
    expect(retrouver(index, 'osm:way/5', undefined)).toBeNull();
  });
});

const favori = (p: Parking, ajouteLe: string): Favori => ({ id: p.id, type: 'parking', nom: p.nom, empreinte: empreinteDe(p), ajouteLe });

describe('reconcilier', () => {
  it('suit un parking qui change d’identifiant, et efface l’ancien', () => {
    const r = reconcilier([favori(hangarSeul, '2026-01-01')], [bordeau, victoire], fusionnerFavoris);
    expect(r.elements).toHaveLength(1);
    expect(r.elements[0]).toMatchObject({ id: 'bm:300', nom: "Bord'Eau Village", ajouteLe: '2026-01-01' });
    expect(r.elements[0].empreinte.refs).toContain('bordeaux-metropole:CUBPK90');
    expect(r.aSupprimer).toEqual(['osm:way/18']);
    expect(r.aEnregistrer.map((f) => f.id)).toEqual(['bm:300']);
    expect(r.introuvables.size).toBe(0);
  });

  it('réunit deux favoris qui désignent désormais le même parking (le plus ancien reste)', () => {
    const r = reconcilier([favori(bordeau, '2026-03-01'), favori(hangarSeul, '2026-01-01')], [bordeau], fusionnerFavoris);
    expect(r.elements).toHaveLength(1);
    expect(r.elements[0].ajouteLe).toBe('2026-01-01');
    expect(r.aSupprimer).toEqual(['osm:way/18']);
  });

  it('garde un favori disparu tel quel et le signale', () => {
    const f = favori(hangarSeul, '2026-01-01');
    const r = reconcilier([f], [victoire], fusionnerFavoris);
    expect(r.elements).toEqual([f]);
    expect(r.introuvables).toEqual(new Set(['osm:way/18']));
    expect(r.aSupprimer).toEqual([]);
    expect(r.aEnregistrer).toEqual([]);
  });

  it('ne réécrit rien quand tout est à jour', () => {
    const r = reconcilier([favori(victoire, '2026-01-01')], [victoire], fusionnerFavoris);
    expect(r.aEnregistrer).toEqual([]);
    expect(r.aSupprimer).toEqual([]);
  });

  it('donne une empreinte aux corrections d’avant la 0.4.0 (identifiant seul)', () => {
    const ancienne: Correction = { id: 'bm:12', nom: 'Victoire', hauteurMm: 1900, modifieLe: '2026-12-20' };
    const r = reconcilier([ancienne], [victoire], fusionnerCorrections);
    expect(r.aEnregistrer[0].empreinte).toEqual(empreinteDe(victoire));
  });

  it('corrections réunies : la plus récente l’emporte', () => {
    const a: Correction = { id: 'osm:way/18', nom: 'Hangar 18', hauteurMm: 2000, modifieLe: '2026-12-01', empreinte: empreinteDe(hangarSeul) };
    const b: Correction = { id: 'bm:300', nom: "Bord'Eau Village", masque: true, modifieLe: '2026-12-15' };
    const r = reconcilier([a, b], [bordeau], fusionnerCorrections);
    expect(r.elements).toHaveLength(1);
    expect(r.elements[0].masque).toBe(true);
  });
});

describe('favoris', () => {
  it('en tête de liste, sans changer l’ordre de chaque groupe', () => {
    const l = [victoire, bordeau, hangarSeul];
    expect(favorisEnTete(l, new Set(['osm:way/18', 'bm:12'])).map((p) => p.id)).toEqual(['bm:12', 'osm:way/18', 'bm:300']);
  });

  it('statut : visible, masqué ou disparu', () => {
    const f = favori(victoire, '2026-01-01');
    expect(statutFavori(f, new Set(['bm:12']), new Set())).toBe('visible');
    expect(statutFavori(f, new Set(['bm:12']), new Set(['bm:12']))).toBe('masque');
    expect(statutFavori(f, new Set(), new Set())).toBe('disparu');
  });
});
