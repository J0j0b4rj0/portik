import { describe, expect, it } from 'vitest';
import { formatHeure, segmentsRemarque } from '../src/lib/format.ts';

describe('segmentsRemarque', () => {
  it('sans lien : le texte, espaces normalisés', () => {
    expect(segmentsRemarque('  Réservé   aux abonnés ')).toEqual([{ texte: 'Réservé aux abonnés' }]);
  });

  it('plans de Bordeaux Métropole : lien court vers la page publique, suite du texte gardée', () => {
    const infos =
      'PLANS PARKING SUR  https://opendata.bordeaux-metropole.fr/backoffice/catalog/datasets/st_park_p/#export    Park remis en service le 26/10/2020';
    expect(segmentsRemarque(infos)).toEqual([
      { texte: 'Plans du parking (fichiers AutoCAD)', url: 'https://opendata.bordeaux-metropole.fr/explore/dataset/st_park_p/export/' },
      { texte: 'Park remis en service le 26/10/2020' },
    ]);
  });

  it('autre lien : nom de domaine pour libellé, ponctuation finale hors du lien', () => {
    expect(segmentsRemarque('Voir https://www.exemple.fr/a/b?c=1. Merci')).toEqual([
      { texte: 'Voir' },
      { texte: 'exemple.fr', url: 'https://www.exemple.fr/a/b?c=1' },
      { texte: 'Merci' },
    ]);
  });
});

describe('formatHeure', () => {
  // Dates en heure locale : l'affichage suit le fuseau du téléphone
  const maintenant = new Date(2026, 11, 22, 22, 30).getTime();
  const iso = (j: number, h: number, m: number) => new Date(2026, 11, j, h, m).toISOString();
  it('donne l’heure de la donnée du jour', () => {
    expect(formatHeure(iso(22, 22, 21), maintenant)).toBe('à 22 h 21');
    expect(formatHeure(iso(22, 9, 5), maintenant)).toBe('à 9 h 05');
  });
  it('précise « hier » après minuit, la date au-delà', () => {
    const minuit20 = new Date(2026, 11, 23, 0, 20).getTime();
    expect(formatHeure(iso(22, 23, 50), minuit20)).toBe('hier à 23 h 50');
    expect(formatHeure(iso(3, 11, 34), maintenant)).toBe('le 3 déc. 2026 à 11 h 34');
  });
  it('renvoie une chaîne vide sans date valide', () => {
    expect(formatHeure(null, maintenant)).toBe('');
    expect(formatHeure('pas une date', maintenant)).toBe('');
  });
});
