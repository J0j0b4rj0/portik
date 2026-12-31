import { describe, expect, it } from 'vitest';
import {
  comparerMoinsCher,
  confirmeGratuite,
  dureeMinutes,
  moinsChers,
  peutEtreMoinsCher,
  prixCourt,
  resumeTarif,
  sourceDesTarifs,
  verifierTarifs,
  type CandidatPrix,
  type ElementTriPrix,
  type ResumeTarif,
} from '../src/lib/tarif.ts';
import type { Parking, Restriction, Tarif } from '../src/lib/model.ts';

const LIBELLES = ['15 min', '30 min', '1 h', '2 h', '3 h', '4 h', '10 h', '24 h'];
/** Tarifs dans l'ordre de Bordeaux Métropole ; « Nuit » ajouté en dernier s'il est donné */
const grille = (prix: (number | null)[], nuit?: number): Tarif[] => [
  ...prix.flatMap((p, i) => (p == null ? [] : [{ libelle: LIBELLES[i], prix: p }])),
  ...(nuit != null ? [{ libelle: 'Nuit', prix: nuit }] : []),
];
type Donnees = Pick<Parking, 'tarifs' | 'gratuit' | 'tarifsAVerifier'>;
/** Parking tel que publié : contrôle fait à la génération */
const genere = (tarifs: Tarif[], gratuit: boolean | null = false, infos: string | null = null): Donnees => ({
  tarifs,
  gratuit,
  tarifsAVerifier: verifierTarifs({ tarifs, gratuit, infos }),
});
const texte = (p: Donnees) => resumeTarif(p)?.texte ?? null;
// Espace insécable ordinaire avant « € » dans les prix courts
const nb = (s: string) => s.replace(/ €/g, '\u00a0€');
// Explications : espace d'Intl, insécable ou fine selon la version d'ICU
const espaces = (s: string) => s.replace(/[\u00a0\u202f]/g, ' ');

// Tarifs réels de Bordeaux Métropole (décembre 2026)
const P3_ARRET_MINUTE = grille([2.1, 4.1, 0.2, 15.5, 21.6, 27.8, 47.3, 47.3]);
const P4_BELCIER = grille([2.4, 4.1, 9.5, 144, 17.3, 20.2, 37.3, 37.3]);
const PR_EXPRESS = grille([2.2, 62, 11.2, 20.8, 42.4, 53.4, 119.4, 130.4]);
const LYCEE_SUD_MEDOC = grille([0, 0, 0, 0, 0, 0, 0, 0], 0);
const GAMBETTA = grille([0.8, 1.6, 3.2, 6.4, 9.6, 12, 24, 24], 7);
const PARC_RELAIS = grille([4.5, 4.5, 4.5, 4.5, 4.5, 4.5, 4.5]);
const PESSAC_CENTRE = grille([0, 0, 0, 4.8, 7.2, 9, 9, 9]);
const GINKO = grille([0, 0, 0, 0, 2.4, 4.8, 18, 18]);

describe('dureeMinutes', () => {
  it('lit les libellés de durée, pas « Nuit »', () => {
    expect(dureeMinutes('15 min')).toBe(15);
    expect(dureeMinutes('1 h')).toBe(60);
    expect(dureeMinutes('24 h')).toBe(1440);
    expect(dureeMinutes('Nuit')).toBeNull();
  });
});

describe('verifierTarifs : à la génération, sans deviner le bon prix', () => {
  it('P3 Arrêt Minute : 1 h à 0,20 € après 30 min à 4,10 €, seule la ligne 1 h est marquée', () => {
    const v = verifierTarifs({ tarifs: P3_ARRET_MINUTE, gratuit: false })!;
    expect(v.lignes).toEqual(['1 h']);
    expect(v.heure).toBe(true);
    expect(espaces(v.raison)).toBe('30 min à 4,10 € mais 1 h à 0,20 €');
  });

  it('Pr Express : seule la ligne 30 min est marquée, mais le tarif 1 h reste douteux (règle prudente)', () => {
    const v = verifierTarifs({ tarifs: PR_EXPRESS, gratuit: false })!;
    expect(v.lignes).toEqual(['30 min']);
    expect(v.heure).toBe(true);
    expect(espaces(v.raison)).toBe('30 min à 62,00 € mais 1 h à 11,20 €');
  });

  it('P4 Belcier : seule la ligne 2 h est marquée, le tarif 1 h n’est pas en cause', () => {
    const v = verifierTarifs({ tarifs: P4_BELCIER, gratuit: false })!;
    expect(v.lignes).toEqual(['2 h']);
    expect(v.heure).toBe(false);
    expect(espaces(v.raison)).toBe('2 h à 144,00 € mais 3 h à 17,30 €');
  });

  it('le tarif « Nuit », plus cher que 15 min, n’est pas une incohérence', () => {
    expect(verifierTarifs({ tarifs: GAMBETTA, gratuit: false })).toBeNull();
  });

  it('forfaits et heures gratuites sont cohérents', () => {
    expect(verifierTarifs({ tarifs: PARC_RELAIS, gratuit: false })).toBeNull();
    expect(verifierTarifs({ tarifs: PESSAC_CENTRE, gratuit: false })).toBeNull();
  });

  it('payant selon la source mais tous les prix à 0 €, sans texte qui confirme : à vérifier', () => {
    const v = verifierTarifs({ tarifs: LYCEE_SUD_MEDOC, gratuit: false })!;
    expect(v.heure).toBe(true);
    expect(v.lignes).toEqual([]);
    expect(v.raison).toBe('Payant selon la source, mais tous les prix sont à 0 €');
  });

  it('Lycée Sud Médoc : tous les prix à 0 € et « parc relais gratuit » dans la source : rien à vérifier', () => {
    expect(verifierTarifs({ tarifs: LYCEE_SUD_MEDOC, gratuit: false, infos: 'parc relais gratuit' })).toBeNull();
  });

  it('un texte qui ne parle pas de la gratuité du parking ne confirme rien', () => {
    for (const infos of [
      '2 heures gratuites',
      'Abonnement gratuit pour les vélos',
      '17 BRVE, Abonnement gratuit pour les vélos',
      '40 minutes gratuites, 150 places réservées au personnel',
      '1h30 gratuite sur ticket Carrefour',
      'parking vélo gratuit',
      'parking non gratuit',
    ])
      expect(verifierTarifs({ tarifs: LYCEE_SUD_MEDOC, gratuit: false, infos })?.heure, infos).toBe(true);
  });

  it('confirmeGratuite : le parking lui-même est gratuit', () => {
    expect(confirmeGratuite('parc relais gratuit')).toBe(true);
    expect(confirmeGratuite('Parking provisoire gratuit, attente extension P+R')).toBe(true);
    expect(confirmeGratuite('Stationnement gratuit')).toBe(true);
    expect(confirmeGratuite('Vélos: 50€/an ou 10€/mois, 2 heures gratuites')).toBe(false);
    expect(confirmeGratuite(null)).toBe(false);
  });

  it('gratuit selon la source mais avec des prix : lignes payantes marquées', () => {
    const v = verifierTarifs({ tarifs: grille([0, 0, 1.5]), gratuit: true })!;
    expect(v.heure).toBe(true);
    expect(v.lignes).toEqual(['1 h']);
  });

  it('deux lignes qui se contredisent sans autre indice : les deux sont marquées', () => {
    const v = verifierTarifs({ tarifs: grille([null, null, 5, 3]), gratuit: false })!;
    expect(v.lignes).toEqual(['1 h', '2 h']);
  });

  it('sans tarif : rien à vérifier', () => {
    expect(verifierTarifs({ tarifs: [], gratuit: null })).toBeNull();
  });
});

describe('resumeTarif : texte de la bulle et de la liste', () => {
  it('prix d’une heure, toujours deux décimales', () => {
    expect(texte(genere(GAMBETTA))).toBe(nb('3,20 €/h'));
    expect(texte(genere(grille([null, null, 3])))).toBe(nb('3,00 €/h'));
  });

  it('« Gratuit » selon la source, même sans grille (OSM fee=no)', () => {
    expect(texte(genere([], true))).toBe('Gratuit');
    expect(resumeTarif(genere([], true))!.prixHeure).toBe(0);
  });

  it('« 1 h gratuite » si seule la première heure est à 0 €, « 2 h gratuites » au-delà', () => {
    expect(texte(genere(PESSAC_CENTRE))).toBe('1 h gratuite');
    expect(texte(genere(GINKO))).toBe('2 h gratuites');
    expect(resumeTarif(genere(GINKO))!.prixHeure).toBe(0);
  });

  it('forfait des parcs relais : même prix de 15 min à 10 h', () => {
    expect(texte(genere(PARC_RELAIS))).toBe(nb('4,50 € forfait'));
    expect(resumeTarif(genere(PARC_RELAIS))!.prixHeure).toBe(4.5);
  });

  it('tarif inconnu : pas de bulle, et surtout pas « Gratuit »', () => {
    expect(resumeTarif(genere([], null))).toBeNull();
    expect(resumeTarif(genere([], false))).toBeNull();
    expect(resumeTarif(genere(grille([null, null, null, 4])))).toBeNull();
  });

  it('tarif 1 h douteux : pas de bulle (P3 Arrêt Minute, Pr Express)', () => {
    expect(resumeTarif(genere(P3_ARRET_MINUTE))).toBeNull();
    expect(resumeTarif(genere(PR_EXPRESS))).toBeNull();
  });

  it('P4 Belcier garde sa bulle : son tarif 1 h n’est pas en cause', () => {
    expect(texte(genere(P4_BELCIER))).toBe(nb('9,50 €/h'));
  });

  it('payant à 0 € partout sans confirmation : le contrôle passe avant « tous les prix à 0 € = Gratuit »', () => {
    const p = genere(LYCEE_SUD_MEDOC, false);
    expect(resumeTarif(p)).toBeNull();
    expect(peutEtreMoinsCher({}, resumeTarif(p), true)).toBe(false);
  });

  it('Lycée Sud Médoc, gratuité confirmée par la source : « Gratuit », et il peut être le moins cher', () => {
    const p = genere(LYCEE_SUD_MEDOC, false, 'parc relais gratuit');
    expect(texte(p)).toBe('Gratuit');
    expect(peutEtreMoinsCher({}, resumeTarif(p), true)).toBe(true);
    expect(resumeTarif(genere(LYCEE_SUD_MEDOC, false, 'Abonnement gratuit pour les vélos'))).toBeNull();
  });

  it('prixCourt arrondit au centime', () => {
    expect(prixCourt(0.1 + 0.2)).toBe(nb('0,30 €'));
  });
});

describe('moins cher parmi les parkings visibles', () => {
  const c = (id: string, prixHeure: number, x = 0, y = 0): CandidatPrix => ({ id, prixHeure, x, y });
  const centre = { x: 0, y: 0 };

  it('le moins cher seul', () => {
    expect(moinsChers([c('a', 3.2), c('b', 2.4), c('c', 2.8)], centre)).toEqual(['b']);
  });

  it('tous les ex æquo, au centime près', () => {
    expect(moinsChers([c('a', 0.1 + 0.2), c('b', 0.3), c('c', 1)], centre).sort()).toEqual(['a', 'b']);
  });

  it('plus de 3 ex æquo : les 3 plus proches du centre de la carte visible', () => {
    const l = [c('loin', 3.5, 300, 0), c('pres', 3.5, 10, 0), c('moyen', 3.5, 100, 50), c('proche', 3.5, 0, 40), c('cher', 4.5)];
    expect(moinsChers(l, centre)).toEqual(['pres', 'proche', 'moyen']);
  });

  it('un seul tarif visible : rien à comparer, personne', () => {
    expect(moinsChers([c('a', 2.4)], centre)).toEqual([]);
    expect(moinsChers([c('a', 0)], centre, 1)).toEqual([]);
    // Un autre tarif connu est visible, même d'un parking trop bas ou réservé
    expect(moinsChers([c('a', 2.4)], centre, 2)).toEqual(['a']);
  });

  it('aucun candidat : personne', () => {
    expect(moinsChers([], centre, 3)).toEqual([]);
    expect(moinsChers([], centre)).toEqual([]);
  });

  it('un tarif inconnu ou douteux, un parking réservé à la clientèle, ou trop bas, ne gagne jamais', () => {
    const gratuit = resumeTarif(genere([], true));
    expect(peutEtreMoinsCher({}, null, true)).toBe(false);
    expect(peutEtreMoinsCher({ clientele: true }, gratuit, true)).toBe(false);
    expect(peutEtreMoinsCher({}, gratuit, false)).toBe(false);
    expect(peutEtreMoinsCher({}, gratuit, true)).toBe(true);
    // Sans véhicule choisi : tous les parkings visibles
    expect(peutEtreMoinsCher({}, gratuit, null)).toBe(true);
  });

  it('arrêt minute ou moins d’une heure : jamais le moins cher', () => {
    const gratuit = resumeTarif({ tarifs: [], gratuit: true });
    expect(peutEtreMoinsCher({ nom: 'Gare Saint Jean Arret Minute P1 Nord' }, gratuit, true)).toBe(false);
    expect(peutEtreMoinsCher({ nom: 'Parking', dureeMax: '30 minutes' }, gratuit, true)).toBe(false);
    expect(peutEtreMoinsCher({ nom: 'Parking', dureeMax: '2 hours' }, gratuit, true)).toBe(true);
  });

  it('accès réservé, fermé, réouverture à vérifier ou accès douteux : jamais le moins cher', () => {
    const prix = resumeTarif(genere([{ libelle: '1 h', prix: 1.5 }]));
    const r = (type: Restriction['type'], o: Partial<Restriction> = {}): Restriction => ({ type, source: 'bordeaux-metropole', texte: '', ...o });
    for (const type of ['abonnes', 'residents', 'clientele', 'reservation', 'ferme'] as const)
      expect(peutEtreMoinsCher({ restriction: r(type) }, prix, true, '2026-12-24'), type).toBe(false);
    // Silo (access=permit), Cars Tourisme : pas d'étiquette, mais jamais en bleu
    expect(peutEtreMoinsCher({ accesAVerifier: 'accès sur autorisation' }, prix, true, '2026-12-24')).toBe(false);
    // Arlac : fermé jusqu'à fin 2026, puis réouverture à vérifier pendant 3 mois, puis plus rien
    const arlac = { restriction: r('ferme', { jusquau: '2026-12-31', annonce: 'fin 2026' }) };
    expect(peutEtreMoinsCher(arlac, prix, true, '2027-03-31')).toBe(false);
    expect(peutEtreMoinsCher(arlac, prix, true, '2027-04-01')).toBe(true);
  });
});

describe('sourceDesTarifs', () => {
  const sources: Parking['sources'] = [
    { id: 'bordeaux-metropole', ref: 'CUBPK23', date: '2026-03-12T10:43:41+00:00' },
    { id: 'osm', ref: 'way/1', date: '2024-12-17T17:55:05Z' },
  ];
  it('source et mois de la fiche qui donne les tarifs', () => {
    expect(sourceDesTarifs({ sourceTarifs: 'bordeaux-metropole', sources, tarifs: GAMBETTA, gratuit: false })).toBe(
      'Tarifs selon Bordeaux Métropole (fiche mise à jour en mars 2026), à titre indicatif',
    );
    expect(sourceDesTarifs({ sourceTarifs: 'osm', sources, tarifs: [], gratuit: true })).toBe(
      'Gratuit selon OpenStreetMap (fiche mise à jour en décembre 2024)',
    );
  });
  it('payant sans aucun prix : « Payant selon », pas « Tarifs selon »', () => {
    expect(sourceDesTarifs({ sourceTarifs: 'osm', sources, tarifs: [], gratuit: false })).toBe('Payant selon OpenStreetMap (fiche mise à jour en décembre 2024)');
    expect(sourceDesTarifs({ sourceTarifs: 'bordeaux-metropole', sources, gratuit: false })).toBe('Payant selon Bordeaux Métropole (fiche mise à jour en mars 2026)');
  });
  it('sans date : la source seule ; sans tarif : rien', () => {
    expect(sourceDesTarifs({ sourceTarifs: 'osm', sources: [{ id: 'osm', ref: 'way/1', date: null }], tarifs: [], gratuit: true })).toBe(
      'Gratuit selon OpenStreetMap',
    );
    expect(sourceDesTarifs({ sourceTarifs: null, sources, tarifs: [], gratuit: null })).toBeNull();
  });
});

describe('tri « moins cher (1 h) » de la liste', () => {
  const t = (prixHeure: number): ResumeTarif => ({ texte: '', prixHeure });
  const e = (nom: string, statut: ElementTriPrix['statut'], tarif: ResumeTarif | null, margeMm: number | null = null): ElementTriPrix => ({
    nom,
    statut,
    tarif,
    margeMm,
  });
  it('où je passe, puis hauteur inconnue, puis trop bas ; chaque groupe par prix, tarif inconnu en fin de groupe', () => {
    const l = [
      e('rouge pas cher', 'rouge', t(0)),
      e('gris inconnu', 'gris', null),
      e('vert cher', 'vert', t(3.2), 50),
      e('gris 2,80', 'gris', t(2.8)),
      e('vert inconnu', 'vert', null, 80),
      e('orange 2,80', 'orange', t(2.8), 5),
      e('rouge inconnu', 'rouge', null),
      e('vert 2,80', 'vert', t(2.8), 40),
    ];
    expect([...l].sort(comparerMoinsCher).map((x) => x.nom)).toEqual([
      'vert 2,80',
      'orange 2,80',
      'vert cher',
      'vert inconnu',
      'gris 2,80',
      'gris inconnu',
      'rouge pas cher',
      'rouge inconnu',
    ]);
  });
  it('sans véhicule (tous gris) : par prix, puis par nom', () => {
    const l = [e('B', 'gris', null), e('Z', 'gris', t(1)), e('A', 'gris', t(1)), e('C', 'gris', t(0))];
    expect([...l].sort(comparerMoinsCher).map((x) => x.nom)).toEqual(['C', 'A', 'Z', 'B']);
  });
  it('dans chaque groupe : accès libre (tarif inconnu compris), puis accès limité par prix, puis fermés', () => {
    const l = [
      { ...e('Brazza, sur réservation, 1,50', 'vert', t(1.5), 30), acces: 1 as const },
      { ...e('Arlac, fermé, 4,50', 'vert', t(4.5), 30), acces: 2 as const },
      e('libre inconnu', 'vert', null, 30),
      { ...e('abonnés inconnu', 'vert', null, 30), acces: 1 as const },
      e('libre 3,20', 'vert', t(3.2), 30),
      { ...e('Silo, à vérifier, gratuit', 'gris', t(0)), acces: 1 as const },
      e('gris 2,80', 'gris', t(2.8)),
      { ...e('fermé trop bas', 'rouge', null), acces: 2 as const },
      e('rouge 1,00', 'rouge', t(1)),
    ];
    expect([...l].sort(comparerMoinsCher).map((x) => x.nom)).toEqual([
      'libre 3,20',
      'libre inconnu',
      'Brazza, sur réservation, 1,50',
      'abonnés inconnu',
      'Arlac, fermé, 4,50',
      'gris 2,80',
      'Silo, à vérifier, gratuit',
      'rouge 1,00',
      'fermé trop bas',
    ]);
  });
  it('réservés aux autocars où le véhicule passe en hauteur : après les trop bas', () => {
    const l = [{ ...e('Bristol, autocars', 'autocars', t(8), 2170), acces: 1 as const }, e('rouge 1,00', 'rouge', t(1)), e('gris inconnu', 'gris', null), e('vert 3,20', 'vert', t(3.2), 30)];
    expect([...l].sort(comparerMoinsCher).map((x) => x.nom)).toEqual(['vert 3,20', 'gris inconnu', 'rouge 1,00', 'Bristol, autocars']);
  });

  it('accès non précisé (peut-être privé) : après les autres parkings à hauteur inconnue, fermés compris', () => {
    const l = [
      { ...e('Yser, non précisé', 'gris', null), acces: 3 as const },
      e('rouge 1,00', 'rouge', t(1)),
      { ...e('gris fermé', 'gris', null), acces: 2 as const },
      e('gris inconnu', 'gris', null),
      e('vert 3,20', 'vert', t(3.2), 30),
    ];
    expect([...l].sort(comparerMoinsCher).map((x) => x.nom)).toEqual(['vert 3,20', 'gris inconnu', 'gris fermé', 'Yser, non précisé', 'rouge 1,00']);
  });
});
