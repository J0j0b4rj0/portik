import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { appliquerComplements, lireComplements, verifierComplements } from '../scripts/voitures/complements.ts';
import { compacter, type Modele } from '../scripts/voitures/traitement.ts';
import { decompacter, qidWikidata, rechercher } from '../src/lib/catalogue.ts';

const ENTETE = 'marque;modele;generation;annee_debut;annee_fin;carrosserie;wikidata;hauteur_mm;source;date_consultation;remarque';
const URL = 'https://www.exemple-constructeur.fr/fiche';
const csv = (...lignes: string[]) => [ENTETE, ...lignes].join('\n');

const modeles: Modele[] = [
  { id: 'Q3425021', nom: 'Renault Clio IV', marque: 'Renault', hauteurMm: null },
  { id: 'Q118221446', nom: 'Renault Trafic III', marque: 'Renault', hauteurMm: null },
  { id: 'Q26208439', nom: 'Renault Kangoo II', marque: 'Renault', hauteurMm: null },
  { id: 'Q1', nom: 'Modèle avec hauteur', marque: 'X', hauteurMm: 1500 },
];

describe('lireComplements', () => {
  it('tolère le BOM, les fins de ligne Windows et les guillemets', () => {
    const l = lireComplements('﻿' + csv('"Renault";"Clio";"IV";2012;2019;citadine;q3425021; 1 448 ;' + URL + ';2026-12-20;') .replace(/\n/g, '\r\n'));
    expect(l).toHaveLength(1);
    expect(l[0]).toMatchObject({ numero: 2, marque: 'Renault', wikidata: 'Q3425021', hauteurMm: 1448, source: URL });
  });

  it('ignore les lignes vides et garde null pour une hauteur non remplie', () => {
    const l = lireComplements(csv('Renault;Clio;IV;2012;2019;citadine;Q3425021;;;;', ''));
    expect(l).toHaveLength(1);
    expect(l[0].hauteurMm).toBeNull();
  });

  it('refuse un fichier sans les colonnes attendues', () => {
    expect(() => lireComplements('marque;modele\nRenault;Clio')).toThrow(/Colonnes manquantes/);
  });
});

describe('verifierComplements', () => {
  it('n’exige rien des lignes non remplies', () => {
    expect(verifierComplements(lireComplements(csv('Renault;Clio;IV;;;;Q3425021;;;;')))).toEqual([]);
  });

  it('exige une source et une hauteur plausible en mm', () => {
    const e = verifierComplements(
      lireComplements(
        csv(
          'Renault;Clio;IV;;;;Q3425021;1448;;;',
          'Renault;Trafic;III;;;fourgon H1;Q118221446;1,97;' + URL + ';;',
          'Renault;Kangoo;II;;;;Q26208439;1830;https://…;;',
        ),
      ),
    );
    expect(e).toHaveLength(3);
    expect(e[0]).toMatch(/ligne 2 .*source manquante/);
    expect(e[1]).toMatch(/ligne 3 .*hauteur « 1.97 » invalide/);
    expect(e[2]).toMatch(/ligne 4 .*source manquante/);
  });
});

describe('appliquerComplements', () => {
  const lignes = lireComplements(
    csv(
      `Renault;Clio;IV;2012;2019;citadine;Q3425021;1448;${URL};2026-12-20;`,
      `Renault;Trafic;III;2014;;fourgon H1;Q118221446;1971;${URL};2026-12-20;toit normal`,
      `Renault;Trafic;III;2014;;fourgon H2;Q118221446;2498;${URL};2026-12-20;toit surélevé`,
      `Renault;Kangoo;II;2008;2021;ludospace;Q26208439;;;;version courte`,
      `Renault;Kangoo;II;2008;2021;ludospace;Q26208439;1844;${URL};2026-12-20;version longue (Maxi)`,
      `Renault;Modèle;X;;;;Q1;1450;${URL};2026-12-20;`,
      `Fiat;Ducato;III;2006;;camping-car;;2900;${URL};2026-12-20;`,
    ),
  );
  const res = appliquerComplements(modeles, lignes);
  const parId = new Map(res.map((m) => [m.id, m]));

  it('donne la hauteur à un modèle décrit par une seule ligne', () => {
    expect(parId.get('Q3425021')).toMatchObject({ hauteurMm: 1448, source: 'complement' });
  });

  it('garde la plus grande hauteur quand Wikidata en a déjà une', () => {
    expect(parId.get('Q1')).toMatchObject({ hauteurMm: 1500 });
    expect(parId.get('Q1')!.source).toBeUndefined();
  });

  it('crée une entrée par version, en gardant l’entrée générique', () => {
    expect(parId.get('Q118221446')!.hauteurMm).toBeNull();
    expect(parId.get('Q118221446:fourgon-h1')).toMatchObject({ nom: 'Renault Trafic III – fourgon H1', hauteurMm: 1971 });
    expect(parId.get('Q118221446:fourgon-h2')).toMatchObject({ nom: 'Renault Trafic III – fourgon H2', hauteurMm: 2498 });
  });

  it('distingue les versions par la remarque quand la carrosserie est identique', () => {
    expect(parId.get('Q26208439:version-longue-maxi')).toMatchObject({
      nom: 'Renault Kangoo II – version longue (Maxi)',
      hauteurMm: 1844,
    });
    expect([...parId.keys()].filter((k) => k.startsWith('Q26208439'))).toHaveLength(2); // la ligne vide n'ajoute rien
  });

  it('ajoute un modèle absent de Wikidata', () => {
    expect(parId.get('complement:fiat-ducato-iii-camping-car')).toMatchObject({ hauteurMm: 2900, marque: 'Fiat' });
  });

  it('les versions sont trouvées dans le garage et reliées à leur élément Wikidata', () => {
    const catalogue = decompacter(compacter(res, ''));
    const trouves = rechercher(catalogue, 'trafic 3 h2');
    expect(trouves.map((m) => m.nom)).toEqual(['Renault Trafic III – fourgon H2']);
    expect(trouves[0].complement).toBe(true);
    expect(qidWikidata(trouves[0].id)).toBe('Q118221446');
  });
});

describe('data/voitures-complements.csv du dépôt', () => {
  const lignes = lireComplements(readFileSync('data/voitures-complements.csv', 'utf8'));
  const catalogue = JSON.parse(readFileSync('public/data/voitures.json', 'utf8'));
  const ids = new Set(catalogue.modeles.map((m: unknown[]) => String(m[3]).split(':')[0]));

  it('est valide', () => {
    expect(verifierComplements(lignes)).toEqual([]);
  });

  it('ne cite que des éléments Wikidata présents dans la liste des voitures', () => {
    expect(lignes.filter((l) => l.wikidata && !ids.has(l.wikidata)).map((l) => l.numero)).toEqual([]);
  });

  it('fait au plus une centaine de lignes', () => {
    expect(lignes.length).toBeLessThanOrEqual(110);
  });
});
