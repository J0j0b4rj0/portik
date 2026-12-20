import { describe, expect, it } from 'vitest';
import { appliquerCorrections, estVide, resumeCorrection, type Correction } from '../src/lib/corrections.ts';
import { evaluer } from '../src/lib/compatibilite.ts';
import type { Parking } from '../src/lib/model.ts';

const parking = (id: string, std: number | null): Parking => ({
  id,
  nom: `Parking ${id}`,
  lat: 44.84,
  lon: -0.58,
  type: 'silo',
  hauteur: std == null ? null : { std, max: null, source: 'bordeaux-metropole' },
  entrees: [],
  sources: [],
});
const correction = (o: Partial<Correction> & Pick<Correction, 'id'>): Correction => ({
  nom: 'x',
  modifieLe: '2026-12-20T12:00:00Z',
  ...o,
});

describe('appliquerCorrections', () => {
  const parkings = [parking('a', 1.9), parking('b', null), parking('c', 2.1), parking('d', 1.8)];

  it('remplace la hauteur et rappelle la donnée d’origine', () => {
    const { visibles } = appliquerCorrections(parkings, [correction({ id: 'a', hauteurMm: 2050 })]);
    const a = visibles.find((p) => p.id === 'a')!;
    expect(a.hauteur).toMatchObject({ std: 2.05, source: 'utilisateur' });
    expect(a.hauteur!.remarque).toMatch(/donnée d’origine : 1,90 m \(Bordeaux Métropole\)/);
    // Le code couleur suit la correction : un véhicule de 2,00 m passe désormais, de justesse
    expect(evaluer(a.hauteur, 2000).statut).toBe('orange');
  });

  it('donne une hauteur à un parking qui n’en avait pas', () => {
    const { visibles } = appliquerCorrections(parkings, [correction({ id: 'b', hauteurMm: 1950 })]);
    const b = visibles.find((p) => p.id === 'b')!;
    expect(b.hauteur!.std).toBe(1.95);
    expect(b.hauteur!.remarque).toMatch(/aucune hauteur dans les données ouvertes/);
  });

  it('accepte « sans limite »', () => {
    const { visibles } = appliquerCorrections(parkings, [correction({ id: 'd', sansLimite: true })]);
    expect(evaluer(visibles.find((p) => p.id === 'd')!.hauteur, 3000).statut).toBe('vert');
  });

  it('met à part les parkings masqués, avec leur correction de hauteur', () => {
    const { visibles, masques } = appliquerCorrections(parkings, [correction({ id: 'c', masque: true, hauteurMm: 2000 })]);
    expect(visibles.map((p) => p.id)).toEqual(['a', 'b', 'd']);
    expect(masques.map((p) => [p.id, p.hauteur?.std])).toEqual([['c', 2]]);
  });

  it('ignore les corrections de parkings absents des données', () => {
    const { visibles, masques } = appliquerCorrections(parkings, [correction({ id: 'zz', masque: true })]);
    expect(visibles).toHaveLength(4);
    expect(masques).toHaveLength(0);
  });

  it('ne modifie pas les parkings d’origine', () => {
    appliquerCorrections(parkings, [correction({ id: 'a', hauteurMm: 2500 })]);
    expect(parkings[0].hauteur!.std).toBe(1.9);
  });
});

describe('corrections : outils', () => {
  it('reconnaît une correction vide', () => {
    expect(estVide(correction({ id: 'a' }))).toBe(true);
    expect(estVide(correction({ id: 'a', masque: false, hauteurMm: null }))).toBe(true);
    expect(estVide(correction({ id: 'a', masque: true }))).toBe(false);
    expect(estVide(correction({ id: 'a', hauteurMm: 1900 }))).toBe(false);
  });

  it('résume une correction', () => {
    expect(resumeCorrection(correction({ id: 'a', hauteurMm: 2050, masque: true }))).toBe('hauteur : 2,05 m · masqué');
    expect(resumeCorrection(correction({ id: 'a', sansLimite: true }))).toBe('hauteur : sans limite');
  });
});
