import { describe, expect, it } from 'vitest';
import { segmentsRemarque } from '../src/lib/format.ts';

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
