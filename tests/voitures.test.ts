import { describe, expect, it } from 'vitest';
import {
  comparer,
  compacter,
  consolider,
  dedoublonner,
  depuisBrut,
  enMillimetres,
  qidsSansLibelle,
  serialiserBrut,
  versBrut,
  type LigneSparql,
} from '../scripts/voitures/traitement.ts';

describe('enMillimetres', () => {
  it.each([
    ['1477', 'Q174789', 1477], // mm
    ['147.7', 'Q174728', 1477], // cm
    ['1.477', 'Q11573', 1477], // m
    ['58', 'Q218593', 1473], // pouces
    ['1450', 'Q199', 1450], // sans unité, ordre de grandeur du mm
    ['1.45', undefined, 1450], // sans unité, ordre de grandeur du m
  ])('%s (%s) → %s mm', (v, u, attendu) => {
    expect(enMillimetres(v, u)).toBe(attendu);
  });

  it.each([
    ['0', 'Q174789'],
    ['12000', 'Q174789'], // 12 m : aberrant
    ['500', 'Q174789'], // 50 cm : aberrant
    ['abc', 'Q11573'],
    [undefined, undefined],
  ])('%s (%s) → null', (v, u) => {
    expect(enMillimetres(v, u)).toBeNull();
  });
});

const ligne = (o: Partial<LigneSparql> & Pick<LigneSparql, 'item'>): LigneSparql => ({ relation: 'marque', ...o });

describe('consolider', () => {
  it('garde la plus grande hauteur d’un modèle', () => {
    const m = consolider([
      ligne({ item: 'Q1', labelFr: 'Škoda Superb III', marqueFr: 'Škoda', hauteur: '1468', unite: 'Q174789' }),
      ligne({ item: 'Q1', labelFr: 'Škoda Superb III', marqueFr: 'Škoda', hauteur: '1477', unite: 'Q174789' }),
    ]);
    expect(m).toEqual([{ id: 'Q1', nom: 'Škoda Superb III', marque: 'Škoda', hauteurMm: 1477 }]);
  });

  it('préfère le libellé français, puis mul, puis anglais', () => {
    const [a] = consolider([ligne({ item: 'Q1', labelEn: 'Car', labelMul: 'Auto', labelFr: 'Voiture' })]);
    const [b] = consolider([ligne({ item: 'Q2', labelEn: 'Car', labelMul: 'Auto' })]);
    expect([a.nom, b.nom]).toEqual(['Voiture', 'Auto']);
  });

  it('utilise un libellé de secours pour le modèle et la marque', () => {
    const lignes = [ligne({ item: 'Q1', marque: 'Q9', hauteur: '2.5', unite: 'Q11573' })];
    expect(qidsSansLibelle(lignes)).toEqual(['Q1', 'Q9']);
    const [m] = consolider(lignes, new Map([['Q1', 'Opel 10/24 PS'], ['Q9', 'Opel']]));
    expect(m).toEqual({ id: 'Q1', nom: 'Opel 10/24 PS', marque: 'Opel', hauteurMm: 2500 });
  });

  it('écarte un modèle sans aucun libellé', () => {
    expect(consolider([ligne({ item: 'Q1', hauteur: '1500', unite: 'Q174789' })])).toEqual([]);
  });

  it('préfère la marque (P1716) au fabricant (P176)', () => {
    const [m] = consolider([
      ligne({ item: 'Q1', labelFr: 'Sandero', relation: 'fabricant', marqueFr: 'Renault' }),
      ligne({ item: 'Q1', labelFr: 'Sandero', relation: 'marque', marqueFr: 'Dacia' }),
    ]);
    expect(m.marque).toBe('Dacia');
  });

  it('garde les modèles sans hauteur (pour la saisie manuelle)', () => {
    const [m] = consolider([ligne({ item: 'Q3425021', labelFr: 'Renault Clio IV', marqueFr: 'Renault' })]);
    expect(m.hauteurMm).toBeNull();
  });
});

describe('dedoublonner', () => {
  it('fusionne marque + nom identiques en gardant la plus grande hauteur', () => {
    const res = dedoublonner([
      { id: 'Q1', nom: 'Renault Kangoo II', marque: 'Renault', hauteurMm: 1800 },
      { id: 'Q2', nom: 'Renault  Kangoo II', marque: 'renault', hauteurMm: 1830 },
      { id: 'Q3', nom: 'Renault Kangoo II', marque: 'Renault', hauteurMm: null },
    ]);
    expect(res).toEqual([{ id: 'Q2', nom: 'Renault  Kangoo II', marque: 'renault', hauteurMm: 1830 }]);
  });

  it('garde deux marques différentes', () => {
    const res = dedoublonner([
      { id: 'Q1', nom: 'Model Y', marque: 'Tesla', hauteurMm: 1623 },
      { id: 'Q2', nom: 'Model Y', marque: 'Ford', hauteurMm: 1626 },
    ]);
    expect(res.map((m) => m.marque)).toEqual(['Ford', 'Tesla']);
  });
});

describe('formats', () => {
  const modeles = [
    { id: 'Q2', nom: 'Renault Clio IV', marque: 'Renault', hauteurMm: null },
    { id: 'Q1', nom: 'Peugeot 208', marque: 'Peugeot', hauteurMm: 1430 },
    { id: 'Q3', nom: 'Voiturette', marque: null, hauteurMm: 1200 },
  ];

  it('aller-retour avec le fichier brut, une entrée par ligne', () => {
    const texte = serialiserBrut(versBrut(modeles));
    expect(texte.split('\n')).toHaveLength(modeles.length + 3);
    expect(depuisBrut(JSON.parse(texte))).toEqual(modeles);
  });

  it('format compact avec index de marques', () => {
    const c = compacter(modeles, '2026-12-20T00:00:00Z');
    expect(c.marques).toEqual(['Peugeot', 'Renault']);
    expect(c.modeles).toEqual([
      [1, 'Renault Clio IV', null, 'Q2'],
      [0, 'Peugeot 208', 1430, 'Q1'],
      [-1, 'Voiturette', 1200, 'Q3'],
    ]);
  });

  it('compte les écarts entre deux extractions', () => {
    const avant = [
      { id: 'Q1', nom: 'A', marque: 'M', hauteurMm: 1400 },
      { id: 'Q2', nom: 'B', marque: 'M', hauteurMm: null },
      { id: 'Q3', nom: 'C', marque: 'M', hauteurMm: 1500 },
    ];
    const apres = [
      { id: 'Q1', nom: 'A', marque: 'M', hauteurMm: 1450 },
      { id: 'Q2', nom: 'B', marque: 'M', hauteurMm: 1600 },
      { id: 'Q4', nom: 'D', marque: 'M', hauteurMm: null },
    ];
    expect(comparer(avant, apres)).toEqual({ ajoutes: 1, retires: 1, hauteursModifiees: 1, hauteursAjoutees: 1 });
  });
});
