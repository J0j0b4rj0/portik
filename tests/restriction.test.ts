import { describe, expect, it } from 'vitest';
import { RANG_APPARENCE } from '../src/lib/compatibilite.ts';
import { COULEURS, COULEURS_PASTILLE } from '../src/lib/marqueurs.ts';
import {
  accesNonPrecise,
  apparence,
  ajouterMois,
  aujourdhuiLocal,
  contreditParLeDirect,
  fermeDirectEnDoublon,
  deciderAcces,
  etatRestriction,
  etiquetteRestriction,
  exclusDuMoinsCher,
  lireFermetureOSM,
  lireTexteAcces,
  passeMaisAutocars,
  phraseRestriction,
  raisonNonPrecise,
  sourceRestriction,
  symboleAcces,
  rangAcces,
  reserveAuxAutocars,
  restrictionAffichee,
  restrictionAvantVerdict,
  type SignauxBordeaux,
  type SignauxOSM,
} from '../src/lib/restriction.ts';
import type { Restriction } from '../src/lib/model.ts';

const AUJOURDHUI = '2026-12-24';

/** Fiche Bordeaux Métropole : texte et type de tarif, sans prix par défaut */
const bm = (texte: string | null, o: Partial<SignauxBordeaux> = {}): SignauxBordeaux => ({
  texte,
  typeTarif: 'PAYANT_TARIF_HORAIRE',
  tarifHoraire: true,
  capacite: 300,
  url: null,
  ...o,
});
const abonnesBM = (texte: string | null, o: Partial<SignauxBordeaux> = {}) =>
  bm(texte, { typeTarif: 'PAYANT_RESERVE_ABONNES', tarifHoraire: false, ...o });
const osm = (o: Partial<SignauxOSM> = {}): SignauxOSM => ({ ref: 'way/1', date: '2025-01-01T00:00:00Z', ...o });

describe('textes réels de Bordeaux Métropole', () => {
  it('abonnés : « Abonnés seulement » (Bonnac, Croix de Seguey)', () => {
    const d = deciderAcces(abonnesBM('Abonnés seulement'), [], AUJOURDHUI);
    expect(d.restriction).toEqual({ type: 'abonnes', source: 'bordeaux-metropole', texte: 'Abonnés seulement' });
    expect(d.doutes).toEqual([]);
  });

  it('abonnés : « abonnés pour le moment » (Bastide Niel)', () => {
    const texte = 'Parking de BMA, Bordeaux Métropole Amenagement, abonnés pour le moment';
    expect(deciderAcces(abonnesBM(texte), [], AUJOURDHUI).restriction).toMatchObject({ type: 'abonnes', texte });
  });

  it('résidents : le texte précise le type de tarif « abonnés » (Lhote, Rue de Bègles)', () => {
    const d = deciderAcces(abonnesBM('Résidents seulement; Vélos: 50€/an ou 10€/mois'), [], AUJOURDHUI);
    expect(d.restriction).toEqual({ type: 'residents', source: 'bordeaux-metropole', texte: 'Résidents seulement' });
    expect(deciderAcces(abonnesBM('Résidents seulement'), [], AUJOURDHUI).restriction?.type).toBe('residents');
  });

  it('abonnés d’après le seul type de tarif, sans prix : étiquette, et à vérifier (Alsace Lorraine, Leroy)', () => {
    const leroy = deciderAcces(abonnesBM(null, { url: 'https://www.resaplace.com/fr/parking/le-roy' }), [], AUJOURDHUI);
    expect(leroy.restriction).toMatchObject({ type: 'abonnes', source: 'bordeaux-metropole' });
    expect(leroy.doutes).toEqual([
      'réservé aux abonnés d’après le seul type de tarif, sans texte qui le dise ; la fiche renvoie vers https://www.resaplace.com/fr/parking/le-roy',
    ]);
    // Alsace Lorraine : un texte d'abonnement (un prix), et access=customers dans OSM, ignoré sur un parking officiel
    const alsace = deciderAcces(
      abonnesBM('Moins 40% pour abonnements aux titulaires  carte européenne Mobilité inclusion'),
      [osm({ access: 'customers' })],
      AUJOURDHUI,
    );
    expect(alsace.restriction?.type).toBe('abonnes');
    expect(alsace.doutes).toHaveLength(1);
  });

  it('type de tarif « abonnés » mais des prix à l’heure : pas d’étiquette, à vérifier', () => {
    const d = deciderAcces(abonnesBM(null, { tarifHoraire: true }), [], AUJOURDHUI);
    expect(d.restriction).toBeNull();
    expect(d.accesAVerifier).toMatch(/prix à l’heure/);
  });

  it('sur réservation (Brazza Yespark)', () => {
    const d = deciderAcces(bm('Réservation obligatoire via Yespark, 1h minimum'), [], AUJOURDHUI);
    expect(d.restriction).toEqual({ type: 'reservation', source: 'bordeaux-metropole', texte: 'Réservation obligatoire via Yespark, 1h minimum' });
  });

  it('fermé sans date de fin (Front du Médoc)', () => {
    const texte = 'FERMé POUR TRAVAUX DEPUIS LE _ décembre 2023';
    const d = deciderAcces(bm(texte, { tarifHoraire: false }), [], AUJOURDHUI);
    expect(d.restriction).toEqual({ type: 'ferme', source: 'bordeaux-metropole', texte });
    expect(etatRestriction(d.restriction!, '2030-01-01')).toBe('active');
  });

  it('fermé jusqu’à fin 2026 (Arlac) : les horaires « closed » d’OSM confirment', () => {
    const texte = 'réouverture après travaux fin 2026, abonnement annuel Riverain nocturne 300€';
    const d = deciderAcces(bm(texte), [osm({ horaires: 'closed' })], AUJOURDHUI);
    expect(d.restriction).toEqual({ type: 'ferme', source: 'bordeaux-metropole', texte, jusquau: '2026-12-31', annonce: 'fin 2026' });
    expect(d.doutes).toEqual([]);
  });

  it('date dépassée depuis plus de 3 mois : rien (République, texte et OSM d’accord)', () => {
    const d = deciderAcces(
      bm('Fermé jusqu\'en janvier 2026 Vélos: 50€/an ou 10€/mois, Moins 40% pour abonnements aux titulaires  carte européenne Mobilité inclusion'),
      [osm({ conditionnel: 'no @ (2025 May 26-2026 Jan 31)' })],
      AUJOURDHUI,
    );
    expect(d.restriction).toBeNull();
    expect(d.accesAVerifier).toBeNull();
    expect(d.doutes).toEqual([]);
    expect(d.notes[0]).toMatch(/dépassée depuis plus de 3 mois/);
  });

  it('dates d’ouverture passées : rien (Mermoz, Simone Veil, Amedee St Germain, Caroline Aigle…)', () => {
    for (const texte of [
      'ouverture le 02/07/2026',
      'ouverture le 1er mai 2026',
      'ouverture le 13/10/22',
      'ouverture en janvier 2024',
      'parc relais mis en service le 8 mars 2025',
      'mise en service aout 2023,  forfait 24h à 16h',
      'PLANS PARKING SUR  https://opendata.bordeaux-metropole.fr/backoffice/catalog/datasets/st_park_p/#export    Park remis en service le 26/10/2020',
    ]) {
      const d = deciderAcces(bm(texte), [], AUJOURDHUI);
      expect(d.restriction, texte).toBeNull();
      expect(d.doutes, texte).toEqual([]);
    }
  });

  it('à ne pas marquer : Bergonié, parcs mixtes, abonnements, clients, riverains, amodiations', () => {
    for (const texte of [
      '40 minutes gratuites, 150 places réservées au personnel',
      'Vélos: 50€/an ou 10€/mois. 1h gratuite semaine +samedi 8 à 13h gratuit. Parc mixte avec places P+R abonnés · Parc Relais Merignac Centre, Mixte : 100 places ouvertes en parc-relais dans le parking METPARK MERIGNAC CENTRE',
      'Vélos: 50€/an ou 10€/mois, 2 heures gratuites; Parc mixte avec places P+R abonnés · Parc Relais Pessac Centre, Mixte : 80 places parc relais posibles dans le parking Metpark',
      'Abonnement 150€ mensuel: lundi à vendredi 7h à 18h30',
      'Vélos: 50€/an ou 10€/mois, 2h gratuite clients Centre commercial quand il est ouvert',
      'abonnement annuel Riverain nocturne 300€ et forfait court-séjour, 3.5€ pour tous les occupants du VL',
      "entrée VL derrière le batiment par rue de la Seiglière, puis à gauche; propriétaire Indigo infra; 413 places dont 50 amodiations, soit 363 places ouvertes",
      '1h30 gratuite sur ticket Carrefour',
      'Parking provisoire gratuit, attente extension P+R',
      '9 places pour Autocars à 8€ la 1e heure',
      'mi 2023 : 432 places ouvertes sur 593 au total. 4.5€ pour 1 à 5 passagers dans le VL',
      '4.5€ pour 1 à 5 passagers dans le VL, 214 places mais 121 a partir du 7 avril 2025',
    ]) {
      const d = deciderAcces(bm(texte), [], AUJOURDHUI);
      expect(d.restriction, texte).toBeNull();
      expect(d.accesAVerifier, texte).toBeNull();
      expect(d.doutes, texte).toEqual([]);
    }
  });

});

describe('parkings réservés aux autocars', () => {
  const BRISTOL = '39€ pour 24 heures, 9 emplacements réserves aux autocars';

  it('toutes les places réservées aux autocars : réservé aux autocars (Allées de Bristol, 9 places sur 9)', () => {
    const d = deciderAcces(bm(BRISTOL, { capacite: 9 }), [], AUJOURDHUI);
    expect(d.restriction).toEqual({ type: 'autocars', source: 'bordeaux-metropole', texte: BRISTOL });
    expect(d.accesAVerifier).toBeNull();
    expect(d.doutes).toEqual([]);
  });

  it('une partie des places seulement : parking ordinaire, rien', () => {
    for (const texte of [BRISTOL, '9 places pour Autocars à 8€ la 1e heure']) {
      const d = deciderAcces(bm(texte, { capacite: 300 }), [], AUJOURDHUI);
      expect(d.restriction, texte).toBeNull();
      expect(d.accesAVerifier, texte).toBeNull();
      expect(d.doutes, texte).toEqual([]);
    }
  });

  it('capacité inconnue : pas d’étiquette, à vérifier', () => {
    const d = deciderAcces(bm(BRISTOL, { capacite: null }), [], AUJOURDHUI);
    expect(d.restriction).toBeNull();
    expect(d.accesAVerifier).toMatch(/autocars.*capacité inconnue/);
  });

  it('la source le dit clairement : réservé aux autocars, quelle que soit la capacité', () => {
    for (const texte of ['Réservé aux autocars', 'Parking réservé aux cars de tourisme', 'Autocars uniquement', 'Stationnement uniquement pour les autocars']) {
      expect(deciderAcces(bm(texte), [], AUJOURDHUI).restriction, texte).toMatchObject({ type: 'autocars', texte });
    }
  });

  it('l’emporte sur fermé : une voiture n’y a jamais droit', () => {
    const d = deciderAcces(bm(`${BRISTOL} ; fermé pour travaux`, { capacite: 9 }), [], AUJOURDHUI);
    expect(d.restriction?.type).toBe('autocars');
    expect(d.notes).toEqual(['réservé aux autocars : « fermé pour travaux » non affiché']);
  });

  it('verdict atténué quand le véhicule passe en hauteur ; trop bas ou inconnu : verdict habituel', () => {
    const autocars = { restriction: { type: 'autocars' as const, source: 'bordeaux-metropole' as const, texte: BRISTOL } };
    expect(passeMaisAutocars(autocars, 'vert', AUJOURDHUI)).toBe(true);
    expect(passeMaisAutocars(autocars, 'orange', AUJOURDHUI)).toBe(true);
    expect(passeMaisAutocars(autocars, 'rouge', AUJOURDHUI)).toBe(false);
    expect(passeMaisAutocars(autocars, 'gris', AUJOURDHUI)).toBe(false);
    // Les autres restrictions ne changent pas le verdict
    for (const type of ['abonnes', 'residents', 'clientele', 'reservation', 'ferme'] as const)
      expect(passeMaisAutocars({ restriction: { type, source: 'osm', texte: '' } }, 'vert', AUJOURDHUI), type).toBe(false);
    expect(passeMaisAutocars({}, 'vert', AUJOURDHUI)).toBe(false);
  });

  it('apparence : blanc à contour gris et petit bus quand le véhicule passe ; rouge et gris inchangés', () => {
    const autocars = { restriction: { type: 'autocars' as const, source: 'bordeaux-metropole' as const, texte: BRISTOL } };
    expect(apparence(autocars, 'vert', AUJOURDHUI)).toBe('autocars');
    expect(apparence(autocars, 'orange', AUJOURDHUI)).toBe('autocars');
    expect(apparence(autocars, 'rouge', AUJOURDHUI)).toBe('rouge');
    expect(apparence(autocars, 'gris', AUJOURDHUI)).toBe('gris');
    for (const type of ['abonnes', 'residents', 'clientele', 'reservation', 'ferme'] as const)
      expect(apparence({ restriction: { type, source: 'osm', texte: '' } }, 'vert', AUJOURDHUI), type).toBe('vert');
    // Pastille à contour gris, jamais verte
    expect(COULEURS_PASTILLE.autocars).toBe(COULEURS.gris);
    expect(COULEURS_PASTILLE.vert).toBe(COULEURS.vert);
  });

  it('bulles de regroupement et superposés : « autocars » ne compte jamais comme « ça passe »', () => {
    // La bulle prend la couleur du rang le plus bas de ses parkings : autocars passe après tous les autres
    for (const s of ['vert', 'orange', 'rouge', 'gris'] as const) expect(RANG_APPARENCE.autocars, s).toBeGreaterThan(RANG_APPARENCE[s]);
  });

  it('étiquette, phrase de la fiche au-dessus du verdict, jamais le moins cher, cadenas', () => {
    const r: Restriction = { type: 'autocars', source: 'bordeaux-metropole', texte: BRISTOL };
    expect(etiquetteRestriction(r, 'active')).toBe('autocars');
    expect(phraseRestriction(r, 'active')).toBe('Réservé aux autocars');
    expect(sourceRestriction(r)).toBe(`Selon Bordeaux Métropole : « ${BRISTOL} »`);
    expect(restrictionAvantVerdict({ r, etat: 'active' })).toBe(true);
    expect(reserveAuxAutocars({ restriction: r }, AUJOURDHUI)).toBe(true);
    expect(reserveAuxAutocars({ restriction: { ...r, type: 'abonnes' } }, AUJOURDHUI)).toBe(false);
    expect(reserveAuxAutocars({}, AUJOURDHUI)).toBe(false);
    expect(exclusDuMoinsCher({ restriction: r }, AUJOURDHUI)).toBe(true);
    expect(symboleAcces({ restriction: r }, AUJOURDHUI)).toBe('cadenas');
  });
});

describe('textes ambigus : pas d’étiquette, liste à vérifier', () => {
  it('un mot d’accès sans formule reconnue', () => {
    for (const texte of ['Parking privé', 'réservé aux salariés', 'Fermé le dimanche', 'travaux en cours niveau -2']) {
      const d = deciderAcces(bm(texte), [], AUJOURDHUI);
      expect(d.restriction, texte).toBeNull();
      expect(d.accesAVerifier, texte).toBeTruthy();
      expect(d.doutes, texte).toHaveLength(1);
    }
  });

  it('une date de réouverture trop vague', () => {
    for (const texte of ['réouverture mi-2027', 'réouverture prochaine', 'fermé jusqu’à nouvel ordre']) {
      const d = deciderAcces(bm(texte), [], AUJOURDHUI);
      expect(d.restriction, texte).toBeNull();
      expect(d.doutes[0], texte).toMatch(/date de réouverture absente ou trop vague/);
    }
  });

  it('fermé selon les horaires d’OSM seulement', () => {
    const d = deciderAcces(bm(null), [osm({ horaires: 'closed' })], AUJOURDHUI);
    expect(d.restriction).toBeNull();
    expect(d.accesAVerifier).toMatch(/horaires d’OpenStreetMap/);
  });
});

describe('OpenStreetMap', () => {
  it('clientèle sur un parking connu d’OSM seul, jamais sur un parking officiel (Bourse-Jaurès)', () => {
    expect(deciderAcces(null, [osm({ access: 'customers' })], AUJOURDHUI).restriction).toEqual({
      type: 'clientele',
      source: 'osm',
      texte: 'access=customers',
    });
    expect(deciderAcces(bm(null), [osm({ access: 'customers' })], AUJOURDHUI).restriction).toBeNull();
  });

  it('clientèle sur une partie seulement des éléments OSM : à vérifier', () => {
    const d = deciderAcces(null, [osm({ access: 'customers' }), osm({ ref: 'way/2' })], AUJOURDHUI);
    expect(d.restriction).toBeNull();
    expect(d.accesAVerifier).toMatch(/une partie seulement/);
  });

  it('accès sur autorisation (Silo) : pas d’étiquette, à vérifier', () => {
    const d = deciderAcces(null, [osm({ access: 'permit', ref: 'way/1143853792' })], AUJOURDHUI);
    expect(d.restriction).toBeNull();
    expect(d.accesAVerifier).toBe('accès sur autorisation selon OpenStreetMap (access=permit, way/1143853792)');
  });

  it('access:conditional : fermé entre deux dates', () => {
    expect(lireFermetureOSM('no @ (2025 May 26-2026 Jan 31)')).toEqual({ debut: '2025-05-26', fin: '2026-01-31' });
    expect(lireFermetureOSM('no @ (Mo-Fr 08:00-18:00)')).toBe('illisible');
    expect(lireFermetureOSM('customers @ (Mo-Fr)')).toBeNull();
    const d = deciderAcces(null, [osm({ conditionnel: 'no @ (2026 Dec 01-2027 Feb 28)' })], AUJOURDHUI);
    expect(d.restriction).toMatchObject({ type: 'ferme', source: 'osm', jusquau: '2027-02-28' });
    // Fermeture à venir : rien pour l'instant
    expect(deciderAcces(null, [osm({ conditionnel: 'no @ (2027 Mar 01-2027 Jun 30)' })], AUJOURDHUI).restriction).toBeNull();
  });

  it('réouverture confirmée : horaires d’ouverture saisis dans OSM après la date', () => {
    const texte = 'réouverture après travaux fin 2026';
    const confirme = deciderAcces(bm(texte), [osm({ horaires: '24/7', date: '2027-01-15T10:00:00Z' })], '2027-01-20');
    expect(confirme.restriction).toBeNull();
    expect(confirme.notes[0]).toMatch(/réouverture confirmée/);
    // Horaires plus anciens que la date : ne confirment rien
    const ancien = deciderAcces(bm(texte), [osm({ horaires: '24/7', date: '2025-06-01T10:00:00Z' })], '2027-01-20');
    expect(ancien.restriction?.type).toBe('ferme');
  });
});

describe('date de réouverture : même calcul à la génération et sur le téléphone', () => {
  const arlac: Restriction = { type: 'ferme', source: 'bordeaux-metropole', texte: 'réouverture après travaux fin 2026', jusquau: '2026-12-31', annonce: 'fin 2026' };

  it('la veille : fermé ; le lendemain : réouverture à vérifier ; après 3 mois : plus rien', () => {
    expect(etatRestriction(arlac, '2026-12-31')).toBe('active');
    expect(etatRestriction(arlac, '2027-01-01')).toBe('a-verifier');
    expect(etatRestriction(arlac, '2027-03-31')).toBe('a-verifier');
    expect(etatRestriction(arlac, '2027-04-01')).toBe('passee');
  });

  it('à la génération : mêmes dates, et le doute part dans la liste à vérifier', () => {
    const signaux = bm('réouverture après travaux fin 2026');
    expect(deciderAcces(signaux, [], '2026-12-31')).toMatchObject({ restriction: { jusquau: '2026-12-31' }, doutes: [] });
    const lendemain = deciderAcces(signaux, [], '2027-01-01');
    expect(lendemain.restriction?.type).toBe('ferme');
    expect(lendemain.doutes).toEqual(['réouverture annoncée fin 2026, sans confirmation : « réouverture après travaux fin 2026 »']);
    const apres = deciderAcces(signaux, [], '2027-04-01');
    expect(apres.restriction).toBeNull();
    expect(apres.doutes).toEqual([]);
  });

  it('sur le téléphone : l’étiquette suit la date du jour', () => {
    const p = { restriction: arlac };
    expect(restrictionAffichee(p, '2026-12-31')).toEqual({ r: arlac, etat: 'active' });
    expect(etiquetteRestriction(arlac, 'active')).toBe('fermé');
    expect(phraseRestriction(arlac, 'active')).toBe('Fermé, réouverture annoncée fin 2026');
    expect(restrictionAffichee(p, '2027-01-01')?.etat).toBe('a-verifier');
    expect(etiquetteRestriction(arlac, 'a-verifier')).toBe('réouverture à vérifier');
    expect(phraseRestriction(arlac, 'a-verifier')).toBe('Réouverture à vérifier : annoncée fin 2026, sans confirmation depuis');
    expect(exclusDuMoinsCher(p, '2027-03-31')).toBe(true);
    expect(restrictionAffichee(p, '2027-04-01')).toBeNull();
    expect(exclusDuMoinsCher(p, '2027-04-01')).toBe(false);
  });

  it('dates précises et approchées', () => {
    const lire = (t: string) => lireTexteAcces(t)[0];
    // « jusqu'au » : fermé ce jour-là ; « réouverture le » : fermé jusqu'à la veille
    expect(lire('Fermé jusqu’au 15/03/2027')).toMatchObject({ type: 'ferme', jusquau: '2027-03-15', annonce: '15/03/2027' });
    expect(lire('Réouverture le 1er mars 2027')).toMatchObject({ type: 'ferme', jusquau: '2027-02-28', annonce: '1er mars 2027' });
    expect(lire('Fermé pour travaux, réouverture en mars 2027')).toMatchObject({ jusquau: '2027-03-31', annonce: 'mars 2027' });
    expect(lire('fermé jusqu’à fin juin 2027')).toMatchObject({ jusquau: '2027-06-30', annonce: 'fin juin 2027' });
    // Ouverture à venir d'un parking neuf
    expect(lire('ouverture le 02/07/2027')).toMatchObject({ type: 'ferme', jusquau: '2027-07-01', ouverture: true });
  });

  it('ajout de mois ramené à la fin du mois', () => {
    expect(ajouterMois('2026-12-31', 3)).toBe('2027-03-31');
    expect(ajouterMois('2026-11-30', 3)).toBe('2027-02-28');
    expect(ajouterMois('2027-11-30', 3)).toBe('2028-02-29');
  });

  it('date du jour locale', () => {
    expect(aujourdhuiLocal(new Date(2026, 11, 24, 23, 59))).toBe('2026-12-24');
  });
});

describe('affichage et mise en avant', () => {
  const abonnes: Restriction = { type: 'abonnes', source: 'bordeaux-metropole', texte: 'Abonnés seulement' };

  it('étiquettes courtes', () => {
    const r = (type: Restriction['type']): Restriction => ({ type, source: 'osm', texte: '' });
    expect(['abonnes', 'residents', 'clientele', 'reservation', 'ferme'].map((t) => etiquetteRestriction(r(t as Restriction['type']), 'active'))).toEqual([
      'abonnés',
      'résidents',
      'clientèle',
      'sur réservation',
      'fermé',
    ]);
  });

  it('source citée dans la fiche', () => {
    expect(sourceRestriction(abonnes)).toBe('Selon Bordeaux Métropole : « Abonnés seulement »');
    expect(sourceRestriction({ type: 'abonnes', source: 'bordeaux-metropole', texte: 'type de tarif « réservé aux abonnés »' })).toBe(
      'Selon Bordeaux Métropole (type de tarif « réservé aux abonnés »)',
    );
    expect(sourceRestriction({ type: 'clientele', source: 'osm', texte: 'access=customers' })).toBe('Selon OpenStreetMap (access=customers)');
    expect(phraseRestriction({ type: 'ferme', source: 'bordeaux-metropole', texte: '' }, 'active')).toBe('Fermé');
    expect(phraseRestriction({ type: 'reservation', source: 'bordeaux-metropole', texte: '' }, 'active')).toBe('Sur réservation uniquement');
  });

  it('au-dessus du verdict de la fiche : fermé (et réouverture à vérifier), réservé aux autocars ; sinon en dessous', () => {
    const r = (type: Restriction['type']): Restriction => ({ type, source: 'osm', texte: '' });
    expect(restrictionAvantVerdict({ r: r('ferme'), etat: 'active' })).toBe(true);
    expect(restrictionAvantVerdict({ r: r('ferme'), etat: 'a-verifier' })).toBe(true);
    expect(restrictionAvantVerdict({ r: r('autocars'), etat: 'active' })).toBe(true);
    for (const type of ['abonnes', 'residents', 'clientele', 'reservation'] as const) expect(restrictionAvantVerdict({ r: r(type), etat: 'active' }), type).toBe(false);
    expect(restrictionAvantVerdict(null)).toBe(false);
  });

  it('l’ancien champ clientele d’un instantané d’avant la 0.7.0 compte encore', () => {
    expect(restrictionAffichee({ clientele: true }, AUJOURDHUI)?.r.type).toBe('clientele');
  });

  it('jamais le moins cher : restriction, ou accès à vérifier sans étiquette', () => {
    expect(exclusDuMoinsCher({ restriction: abonnes }, AUJOURDHUI)).toBe(true);
    expect(exclusDuMoinsCher({ accesAVerifier: 'access=permit' }, AUJOURDHUI)).toBe(true);
    expect(exclusDuMoinsCher({}, AUJOURDHUI)).toBe(false);
  });

  it('jamais le moins cher : accès non précisé', () => {
    expect(exclusDuMoinsCher({ accesNonPrecise: true }, AUJOURDHUI)).toBe(true);
  });

  it('rang dans le tri « moins cher » : accès non précisé après tous les autres, sauf s’il a une étiquette', () => {
    expect(rangAcces({ accesNonPrecise: true }, AUJOURDHUI)).toBe(3);
    expect(rangAcces({ accesNonPrecise: true, restriction: abonnes }, AUJOURDHUI)).toBe(1);
  });

  it('rang dans le tri « moins cher » : libre, limité (ou à vérifier), fermé', () => {
    const ferme: Restriction = { type: 'ferme', source: 'bordeaux-metropole', texte: '', jusquau: '2026-12-31', annonce: 'fin 2026' };
    expect(rangAcces({}, AUJOURDHUI)).toBe(0);
    expect(rangAcces({ restriction: abonnes }, AUJOURDHUI)).toBe(1);
    expect(rangAcces({ accesAVerifier: 'access=permit' }, AUJOURDHUI)).toBe(1);
    expect(rangAcces({ restriction: ferme }, AUJOURDHUI)).toBe(2);
    expect(rangAcces({ restriction: ferme }, '2027-01-01')).toBe(1);
  });

  it('symbole de la carte : fermé (et réouverture à vérifier) rayé, cadenas sinon, rien sans étiquette', () => {
    const r = (type: Restriction['type'], o: Partial<Restriction> = {}): Restriction => ({ type, source: 'osm', texte: '', ...o });
    for (const type of ['abonnes', 'residents', 'clientele', 'reservation'] as const) expect(symboleAcces({ restriction: r(type) }, AUJOURDHUI), type).toBe('cadenas');
    const arlac = { restriction: r('ferme', { jusquau: '2026-12-31', annonce: 'fin 2026' }) };
    expect(symboleAcces(arlac, '2026-12-31')).toBe('ferme');
    expect(symboleAcces(arlac, '2027-01-01')).toBe('ferme');
    expect(symboleAcces(arlac, '2027-04-01')).toBeNull();
    expect(symboleAcces({ accesAVerifier: 'access=permit' } as never, AUJOURDHUI)).toBeNull();
    expect(symboleAcces({}, AUJOURDHUI)).toBeNull();
  });

  it('« Fermé » du direct masqué seulement en doublon de l’étiquette « fermé »', () => {
    const ferme = { r: { type: 'ferme' as const, source: 'bordeaux-metropole' as const, texte: '' }, etat: 'active' as const };
    expect(fermeDirectEnDoublon(ferme, 'ferme')).toBe(true);
    expect(fermeDirectEnDoublon(ferme, 'ouvert')).toBe(false);
    expect(fermeDirectEnDoublon({ ...ferme, etat: 'a-verifier' }, 'ferme')).toBe(false);
    expect(fermeDirectEnDoublon({ r: { type: 'abonnes', source: 'bordeaux-metropole', texte: '' }, etat: 'active' }, 'ferme')).toBe(false);
    expect(fermeDirectEnDoublon(null, 'ferme')).toBe(false);
  });

  it('fermé contredit par le comptage en direct', () => {
    const ferme = { r: { type: 'ferme' as const, source: 'bordeaux-metropole' as const, texte: '' }, etat: 'active' as const };
    expect(contreditParLeDirect(ferme, 'ouvert')).toBe(true);
    expect(contreditParLeDirect(ferme, 'complet')).toBe(true);
    expect(contreditParLeDirect(ferme, 'ferme')).toBe(false);
    expect(contreditParLeDirect(ferme, undefined)).toBe(false);
    expect(contreditParLeDirect({ r: abonnes, etat: 'active' }, 'ouvert')).toBe(false);
  });
});

describe('accès non précisé : parking connu d’OSM seul dont rien ne dit qu’il est public', () => {
  const rien = { nom: false, exploitant: false, tarif: false, hauteur: false };
  /** Parking de résidence du cours de l'Yser (way/155843920) : parking=multi-storey, rien d'autre */
  const yser = osm({ ref: 'way/155843920', renseigne: rien });

  it('ni nom, ni exploitant, ni tarif, ni hauteur, ni tag access : accès non précisé', () => {
    expect(accesNonPrecise(null, [yser], false)).toBe(true);
  });

  it('un seul de ces renseignements suffit à l’écarter', () => {
    for (const cle of Object.keys(rien) as (keyof typeof rien)[])
      expect(accesNonPrecise(null, [osm({ renseigne: { ...rien, [cle]: true } })], false), cle).toBe(false);
    for (const access of ['yes', 'customers', 'permit', 'destination'])
      expect(accesNonPrecise(null, [osm({ access, renseigne: rien })], false), access).toBe(false);
    expect(accesNonPrecise(null, [osm({ conditionnel: 'no @ (2025 May 26-2026 Jan 31)', renseigne: rien })], false)).toBe(false);
  });

  it('une hauteur sur une entrée compte comme une hauteur', () => {
    expect(accesNonPrecise(null, [yser], true)).toBe(false);
  });

  it('jamais sur un parking de Bordeaux Métropole, ni sans élément OSM, ni sans les tags lus', () => {
    expect(accesNonPrecise(bm(null), [yser], false)).toBe(false);
    expect(accesNonPrecise(null, [], false)).toBe(false);
    expect(accesNonPrecise(null, [osm()], false)).toBe(false);
  });

  it('raison de la liste à vérifier, avec le lien OpenStreetMap', () => {
    expect(raisonNonPrecise([yser])).toBe(
      'accès non précisé dans OpenStreetMap : ni nom, ni exploitant, ni tarif, ni hauteur, ni tag access ; peut-être privé (https://www.openstreetmap.org/way/155843920)',
    );
  });
});
