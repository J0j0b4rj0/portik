import { describe, expect, it } from 'vitest';
import { destinationsDe, formatDistance, orientation, phraseVers } from '../src/lib/itineraire.ts';
import { liensItineraire } from '../src/lib/platform.ts';
import type { Entree, Parking } from '../src/lib/model.ts';

const centre = { lat: 44.84, lon: -0.58 };
// Environ 111 m par millième de degré de latitude, 79 m par millième de longitude à Bordeaux
const entree = (dLat: number, dLon: number, o: Partial<Entree> = {}): Entree => ({
  lat: centre.lat + dLat,
  lon: centre.lon + dLon,
  ref: `node/${dLat}${dLon}`,
  ...o,
});
const parking = (entrees: Entree[], nom = 'Victoire'): Parking => ({
  id: 'bm:1',
  nom,
  ...centre,
  type: 'souterrain',
  hauteur: null,
  entrees,
  sources: [],
});

describe('orientation', () => {
  it.each([
    [0.001, 0, 'nord'],
    [0.001, 0.0014, 'nord-est'],
    [0, 0.001, 'est'],
    [-0.001, 0, 'sud'],
    [0, -0.001, 'ouest'],
    [-0.001, -0.0014, 'sud-ouest'],
  ])('%f, %f → %s', (dLat, dLon, attendu) => {
    expect(orientation(centre, { lat: centre.lat + dLat, lon: centre.lon + dLon })).toBe(attendu);
  });
});

describe('destinationsDe', () => {
  it('sans entrée repérée : la position du parking', () => {
    expect(destinationsDe(parking([]))).toEqual([{ ...centre, libelle: 'Position du parking', estEntree: false }]);
  });

  it('libellés : nom de l’entrée, sinon orientation, sinon « Entrée » au centre', () => {
    const d = destinationsDe(
      parking([
        entree(0.001, 0, { nom: 'Entrée cours Clemenceau', hauteur: 1.9 }),
        entree(0, 0.001),
        entree(0.00001, 0, { nom: 'Victoire' }),
      ]),
    );
    expect(d.map((x) => x.libelle)).toEqual(['Entrée cours Clemenceau', 'Entrée est', 'Entrée']);
    expect(d[0].hauteur).toBe(1.9);
    expect(d.every((x) => x.estEntree)).toBe(true);
  });

  it('libellés en double numérotés', () => {
    const d = destinationsDe(parking([entree(0.001, 0), entree(0.002, 0.0001), entree(0, 0.001)]));
    expect(d.map((x) => x.libelle)).toEqual(['Entrée nord 1', 'Entrée nord 2', 'Entrée est']);
  });

  it('avec la position de l’utilisateur : la plus proche d’abord, avec la distance', () => {
    const moi = { lat: centre.lat, lon: centre.lon + 0.003 };
    const d = destinationsDe(parking([entree(0.001, 0), entree(0, 0.001)]), moi);
    expect(d.map((x) => x.libelle)).toEqual(['Entrée est', 'Entrée nord']);
    expect(d[0].distanceM).toBeGreaterThan(150);
    expect(d[0].distanceM).toBeLessThan(170);
  });
});

describe('formatDistance', () => {
  it.each([
    [4, 'à 10 m'],
    [123, 'à 120 m'],
    [1234, 'à 1,2 km'],
    [15400, 'à 15 km'],
  ])('%i m → %s', (m, attendu) => expect(formatDistance(m)).toBe(attendu));
});

describe('phraseVers', () => {
  it.each([
    ['Salinières', 'Vers Salinières'],
    ['Entrée nord 2', 'Vers l’entrée nord 2'],
    ['Entrée', 'Vers l’entrée'],
    ['Entrée cours Clemenceau', 'Vers l’entrée cours Clemenceau'],
    ['Entrepôt Lainé', 'Vers Entrepôt Lainé'],
  ])('%s → %s', (libelle, attendu) => expect(phraseVers(libelle)).toBe(attendu));
});

describe('liensItineraire', () => {
  it('Android : lien geo: qui laisse choisir l’appli, avec le nom sans parenthèses', () => {
    const l = liensItineraire(44.8310288, -0.5718999, 'Victoire (Cœur)', 'android');
    expect(l.principal).toEqual({
      libelle: 'Appli de navigation',
      url: 'geo:44.831029,-0.571900?q=44.831029,-0.571900(Victoire%20%20C%C5%93ur)',
      web: false,
    });
    expect(l.autres.map((a) => a.libelle)).toEqual(['Google Maps', 'Waze']);
  });

  it('iOS : Plans en voiture', () => {
    expect(liensItineraire(44.83, -0.57, 'Victoire', 'ios').principal.url).toBe('https://maps.apple.com/?daddr=44.830000,-0.570000&dirflg=d');
  });

  it('ailleurs : Google Maps dans le navigateur, Waze en secours', () => {
    const l = liensItineraire(44.83, -0.57, 'Victoire', 'autre');
    expect(l.principal.url).toBe('https://www.google.com/maps/dir/?api=1&destination=44.830000,-0.570000&travelmode=driving');
    expect(l.principal.web).toBe(true);
    expect(l.autres.map((a) => a.libelle)).toEqual(['Waze']);
  });
});
