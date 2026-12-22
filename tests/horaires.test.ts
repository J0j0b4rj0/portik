import { describe, expect, it } from 'vitest';
import { formatHoraires } from '../src/lib/horaires.ts';

describe('formatHoraires', () => {
  it('traduit les horaires présents dans les données de Bordeaux', () => {
    expect(formatHoraires('24/7')).toEqual(['24 h/24, 7 j/7']);
    expect(formatHoraires('Mo-Su 04:30-24:00')).toEqual(['Tous les jours, 4 h 30 – minuit']);
    expect(formatHoraires('Mo-Su,PH 00:00-00:00')).toEqual(['Tous les jours et jours fériés, 24 h/24']);
    expect(formatHoraires('Mo-Su,PH 00:00-23:59')).toEqual(['Tous les jours et jours fériés, 24 h/24']);
    expect(formatHoraires('closed')).toEqual(['Fermé']);
    expect(formatHoraires('Su-We,PH 05:00-01:00; Th-Sa 05:00-02:00')).toEqual([
      'Du dimanche au mercredi et jours fériés, 5 h – 1 h',
      'Du jeudi au samedi, 5 h – 2 h',
    ]);
    expect(formatHoraires('05:00-01:00, Th-Sa 05:00-02:00, PH 05:00-02:00')).toEqual([
      'Tous les jours, 5 h – 1 h',
      'Du jeudi au samedi, 5 h – 2 h',
      'Les jours fériés, 5 h – 2 h',
    ]);
  });

  it('gère jours isolés, listes, coupures et fermetures', () => {
    expect(formatHoraires('Mo-Fr 08:00-12:00,14:00-18:30; Sa 09:00-12:00; Su off')).toEqual([
      'Du lundi au vendredi, 8 h – 12 h, 14 h – 18 h 30',
      'Samedi, 9 h – 12 h',
      'Dimanche, fermé',
    ]);
    expect(formatHoraires('Sa,Su 10:00-20:00')).toEqual(['Samedi et dimanche, 10 h – 20 h']);
    expect(formatHoraires('Mo,We,Fr 07:00-19:00')).toEqual(['Lundi, mercredi et vendredi, 7 h – 19 h']);
    expect(formatHoraires('Mo-Su 06:00-26:00')).toEqual(['Tous les jours, 6 h – 2 h']);
  });

  it('renvoie null quand le format est trop complexe', () => {
    for (const brut of [
      'Jan-Mar Mo-Fr 08:00-18:00',
      'Mo-Fr 08:00-18:00 "sur réservation"',
      'sunrise-sunset',
      'Mo-Fr 08:00+',
      'week 1-20 Mo 08:00-12:00',
      'Mo-Fr 08:00-18:00 || "sur rendez-vous"',
      'Mo-Fr',
      '',
    ]) {
      expect(formatHoraires(brut), brut).toBeNull();
    }
    expect(formatHoraires(null)).toBeNull();
  });
});
