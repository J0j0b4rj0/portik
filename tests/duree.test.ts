import { describe, expect, it } from 'vitest';
import { dureeLimitee } from '../src/lib/duree.ts';
import { comparerPassage, type ElementTri } from '../src/lib/tri.ts';

const d = (dureeMax: string | null, nom = 'Parking') => {
  const r = dureeLimitee({ nom, dureeMax });
  return r && [r.texte, r.courte];
};

describe('dureeLimitee', () => {
  // Valeurs présentes dans les données le 2026-12-30
  it.each([
    ['30 minutes', '30 min', true],
    ['15 minutes', '15 min', true],
    ['1 hour', '1 h', false],
    ['1.5 hours', '1 h 30', false],
    ['90 minutes', '1 h 30', false],
    ['2 hours', '2 h', false],
    ['1 day', '24 h', false],
    ['2 days', '48 h', false],
    ['7 d', '7 jours', false],
    ['load-unload', 'arrêt minute', true],
    // Sans unité : on ne devine pas
    ['48', 'durée limitée', false],
  ])('« %s » : %s', (brut, texte, courte) => {
    expect(d(brut)).toEqual([texte, courte]);
  });

  it.each(['unlimited', 'no', 'none', 'unrestricted', '0', '1,90 m', '', null])('« %s » : rien à dire', (brut) => {
    expect(d(brut)).toBeNull();
  });

  it('arrêt minute d’après le nom, formules explicites seulement', () => {
    for (const nom of ['Gare Saint Jean Arret Minute P1 Nord', 'Dépose-minute', 'Parking Dépose Minute', 'Parking minute', 'Kiss & Fly']) expect(d(null, nom), nom).toEqual(['arrêt minute', true]);
    expect(d('10', 'P3 Belcier Arret Minute - Gare Saint Jean')).toEqual(['arrêt minute', true]);
    expect(d('30 minutes', 'Parking Espace Toumaï - Arrêt minute')).toEqual(['30 min', true]);
    for (const nom of ['PA minute & P1 Premium', 'P2 - Dépose Minute et longue durée', 'Parking Minuterie']) expect(d(null, nom), nom).toBeNull();
    expect(d('no', 'P2 - Dépose Minute et longue durée')).toBeNull();
  });
});

describe('tri « ça passe d’abord »', () => {
  it('durée courte en bas de son groupe, avant les réservés et les fermés', () => {
    const e = (nom: string, statut: ElementTri['statut'], x: Partial<ElementTri> = {}): ElementTri => ({ nom, statut, margeMm: 100, acces: 0, distance: 100, ...x });
    const l = [e('orange', 'orange'), e('vert fermé', 'vert', { acces: 2 }), e('vert arrêt minute', 'vert', { dureeCourte: true, distance: 10 }), e('vert abonnés', 'vert', { acces: 1 }), e('vert', 'vert', { distance: 4000 })];
    expect(l.sort(comparerPassage).map((x) => x.nom)).toEqual(['vert', 'vert arrêt minute', 'vert abonnés', 'vert fermé', 'orange']);
  });
});
