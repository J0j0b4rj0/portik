import { describe, expect, it } from 'vitest';
import { decompacter, rechercher, type ModeleCatalogue } from '../src/lib/catalogue.ts';
import { erreurAccessoires, erreurHauteur, formatMetres, hauteurTotaleMm, lireNombre } from '../src/lib/vehicule.ts';

const catalogue: ModeleCatalogue[] = decompacter({
  version: 1,
  genere: '',
  source: 'Wikidata',
  licence: 'CC0 1.0',
  marques: ['Ford', 'Renault', 'Tesla', 'Škoda'],
  modeles: [
    [1, 'Renault Kangoo II', null, 'Q1'],
    [1, 'Renault Kangoo III', null, 'Q2'],
    [1, 'Renault Kangoo', 1800, 'Q3'],
    [1, 'Renault Clio IV', null, 'Q4'],
    [1, 'Renault Trafic II', null, 'Q5'],
    [2, 'Tesla Model Y', 1623, 'Q6'],
    [0, 'Ford Model Y', 1626, 'Q7'],
    [3, 'Škoda Superb III', 1477, 'Q8'],
    [1, 'Alpine A110', 1252, 'Q9'],
  ],
});
const noms = (saisie: string) => rechercher(catalogue, saisie).map((m) => m.nom);

describe('rechercher', () => {
  it('trouve une génération écrite en chiffres arabes', () => {
    expect(noms('kangoo 2')).toEqual(['Renault Kangoo II']);
    expect(noms('clio 4')).toEqual(['Renault Clio IV']);
  });

  it('préfère le mot exact au début de mot (II avant III)', () => {
    expect(noms('kangoo ii')[0]).toBe('Renault Kangoo II');
  });

  it('ignore accents et casse', () => {
    expect(noms('skoda superb')).toEqual(['Škoda Superb III']);
  });

  it('cherche aussi dans la marque quand le nom ne la contient pas', () => {
    expect(noms('renault a110')).toEqual(['Alpine A110']);
  });

  it('accepte des débuts de mots dans n’importe quel ordre', () => {
    expect(noms('model tes')).toEqual(['Tesla Model Y']);
  });

  it('renvoie tous les modèles d’une marque', () => {
    expect(noms('kangoo')).toHaveLength(3);
    expect(noms('kangoo')[0]).toBe('Renault Kangoo');
  });

  it('ne renvoie rien pour une saisie vide ou inconnue', () => {
    expect(noms('  ')).toEqual([]);
    expect(noms('zzz')).toEqual([]);
  });
});

describe('véhicule', () => {
  it('ajoute les accessoires de toit à la hauteur', () => {
    expect(hauteurTotaleMm({ hauteurMm: 1820, accessoiresCm: 8 })).toBe(1900);
    expect(hauteurTotaleMm({ hauteurMm: 1820, accessoiresCm: 0 })).toBe(1820);
  });

  it('lit les nombres saisis en français', () => {
    expect(lireNombre('182,5')).toBe(182.5);
    expect(lireNombre(' 190 ')).toBe(190);
    expect(lireNombre('')).toBeNull();
    expect(lireNombre('abc')).toBeNull();
  });

  it('valide la hauteur et les accessoires', () => {
    expect(erreurHauteur(182)).toBeNull();
    expect(erreurHauteur(null)).toMatch(/Indique/);
    expect(erreurHauteur(1820)).toMatch(/entre 80 et 450/); // saisie en mm par erreur
    expect(erreurAccessoires(0)).toBeNull();
    expect(erreurAccessoires(-5)).toMatch(/0/);
    expect(erreurAccessoires(300)).toMatch(/vérifie/);
  });

  it('formate en mètres', () => {
    expect(formatMetres(1900)).toBe('1,90 m');
  });
});
