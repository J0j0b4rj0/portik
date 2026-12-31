import { describe, expect, it } from 'vitest';
import { actionTarifs, aUnVraiNom, MOTEUR, texteRecherche, urlSure } from '../src/lib/liens.ts';
import { payantSansPrix } from '../src/lib/tarif.ts';
import type { Parking } from '../src/lib/model.ts';

const parking = (champs: Partial<Parking> = {}): Parking => ({
  id: 'osm:way/1',
  nom: 'Hôtel de Ville',
  ville: 'Poitiers',
  lat: 46.581234,
  lon: 0.341234,
  type: 'souterrain',
  hauteur: null,
  gratuit: false,
  entrees: [],
  sources: [{ id: 'osm', ref: 'way/1', date: null }],
  ...champs,
});
const prix = [{ libelle: '1 h', prix: 2 }];

describe('adresse d’un lien', () => {
  it('http et https seulement', () => {
    expect(urlSure('https://exemple.fr/tarifs')).toBe('https://exemple.fr/tarifs');
    expect(urlSure('www.exemple.fr')).toBe('https://www.exemple.fr/');
    expect(urlSure('javascript:alert(1)')).toBeNull();
    expect(urlSure('pas une adresse')).toBeNull();
    expect(urlSure(null)).toBeNull();
  });
});

describe('vrai nom', () => {
  it.each(['Hôtel de Ville', 'Parking de la Gare', 'Parking du Centre', 'Notre-Dame', 'Q-Park Les Halles', 'P2 République'])('%s : oui', (nom) =>
    expect(aUnVraiNom({ nom })).toBe(true),
  );
  it.each(['Parking', 'P2', 'P 1', 'Parking P4b', '3', 'Parking public', 'Parking visiteurs', 'Parking Indigo', 'Effia', 'Q-Park', 'P+R', 'Parc-Relais'])('%s : non', (nom) =>
    expect(aUnVraiNom({ nom })).toBe(false),
  );
  it('nom composé par Portik avec l’exploitant : non', () => {
    expect(aUnVraiNom({ nom: 'Parking Ville de Bandol', exploitant: 'Ville de Bandol' })).toBe(false);
  });
});

describe('texte de la recherche', () => {
  const texte = (nom: string, ville: string | undefined = 'Poitiers') => texteRecherche({ nom, ville });
  it('le nom et la ville, sans rien répéter', () => {
    expect(texte('Hôtel de Ville')).toBe('tarif parking Hôtel de Ville Poitiers');
    expect(texte('Parking Espace Toumaï')).toBe('tarif parking Espace Toumaï Poitiers');
    expect(texte('Gare de Poitiers')).toBe('tarif parking Gare de Poitiers');
    expect(texte('P+R La Poterie', 'Rennes')).toBe('tarif P+R La Poterie Rennes');
    expect(texte('Q-Park Stade', 'Chambéry')).toBe('tarif parking Q-Park Stade Chambéry');
  });
  it('un tiret n’exclut aucun mot', () => {
    expect(texte('Saint-Charles - Métro Niveau -2', 'Marseille')).toBe('tarif parking Saint-Charles Métro Niveau 2 Marseille');
  });
  it('rien sans vrai nom ou sans ville', () => {
    expect(texte('Parking')).toBeNull();
    expect(texteRecherche({ nom: 'Hôtel de Ville' })).toBeNull();
  });
});

describe('bouton des tarifs', () => {
  const type = (champs: Partial<Parking>) => actionTarifs(parking(champs))?.type ?? null;
  const url = 'https://exemple.fr/parking';
  it('lien vers des tarifs, vers un site, ou pas encore vérifié', () => {
    expect(actionTarifs(parking({ url, lien: 'tarifs' }))).toEqual({ type: 'tarifs', libelle: 'Voir les tarifs', url });
    expect(actionTarifs(parking({ url, lien: 'site' }))).toEqual({ type: 'site', libelle: 'Site du parking', url });
    expect(type({ url })).toBe('site');
    expect(type({ url, lien: 'tarifs', tarifs: prix })).toBe('tarifs');
    expect(type({ url, lien: 'tarifs', gratuit: true })).toBe('site');
  });
  it('lien mort ou absent : recherche, si le parking est payant ou qu’on ne sait pas', () => {
    expect(type({ url, lien: 'mort' })).toBe('recherche');
    expect(type({})).toBe('recherche');
    expect(type({ gratuit: null })).toBe('recherche');
  });
  it('pas de recherche si c’est gratuit, si le prix est connu, ou sans vrai nom', () => {
    expect(type({ gratuit: true })).toBeNull();
    expect(type({ tarifs: prix })).toBeNull();
    expect(type({ nom: 'Parking' })).toBeNull();
  });
  it('prix d’une heure douteux : recherche', () => {
    expect(type({ tarifs: prix, tarifsAVerifier: { lignes: ['1 h'], heure: true, raison: 'x' } })).toBe('recherche');
  });
  it('jamais la position dans l’adresse ouverte', () => {
    const a = actionTarifs(parking())!;
    expect(a.url).toBe(MOTEUR.recherche('tarif parking Hôtel de Ville Poitiers'));
    expect(a.url).toMatch(/^https:\/\/duckduckgo\.com\/\?q=tarif%20parking%20H.*Poitiers&kl=fr-fr$/);
    expect(a.url).not.toMatch(/46[.,]58|0[.,]34/);
  });
});

describe('pastille « € »', () => {
  it('payant sans prix d’une heure connu', () => {
    expect(payantSansPrix({ gratuit: false })).toBe(true);
    expect(payantSansPrix({ gratuit: false, tarifs: [{ libelle: 'Nuit', prix: 5 }] })).toBe(true);
    expect(payantSansPrix({ gratuit: false, tarifs: prix, tarifsAVerifier: { lignes: ['1 h'], heure: true, raison: 'x' } })).toBe(true);
  });
  it('jamais si le prix est connu, si c’est gratuit, ou si on ne sait pas', () => {
    expect(payantSansPrix({ gratuit: false, tarifs: prix })).toBe(false);
    expect(payantSansPrix({ gratuit: true })).toBe(false);
    expect(payantSansPrix({ gratuit: null })).toBe(false);
    expect(payantSansPrix({})).toBe(false);
  });
  it('« payant » avec tous ses prix à 0 € : on ne sait pas, pas de pastille', () => {
    expect(payantSansPrix({ gratuit: false, tarifs: [{ libelle: '1 h', prix: 0 }], tarifsAVerifier: { lignes: [], heure: true, raison: 'x' } })).toBe(false);
  });
});
