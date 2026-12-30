import { describe, expect, it } from 'vitest';
import { evaluerAcces, hauteurAffichee, hauteurFiche, phraseInterieurInconnu, phrasePrudence, phraseRessortir } from '../src/lib/acces.ts';
import { passePeutEtre, tresRisque, evaluer } from '../src/lib/compatibilite.ts';
import { appliquerCorrections } from '../src/lib/corrections.ts';
import type { Entree, Hauteur, Parking } from '../src/lib/model.ts';

const TRAVELLER = 1890;
const hauteur = (std: number | null, extra: Partial<Hauteur> = {}): Hauteur => ({ std, max: null, source: 'bordeaux-metropole', ...extra });
// Entrées à plus de 20 m du centre : libellées par leur orientation
const entree = (nom: string, hauteur: number | null, extra: Partial<Entree> = {}): Entree => ({
  lat: 44.84,
  lon: -0.58,
  nom,
  hauteur,
  ref: `node/${nom}`,
  ...extra,
});
const parking = (h: Hauteur | null, entrees: Entree[], extra: Partial<Parking> = {}): Parking =>
  ({ id: 'bm:1', nom: 'P', lat: 44.84, lon: -0.58, type: 'souterrain', hauteur: h, entrees, sources: [], ...extra }) as Parking;

describe('evaluerAcces : la plus basse des hauteurs l’emporte', () => {
  // Grands Hommes après le tri : une seule entrée, à 1,80 m ; parking à 1,90 m
  const grandsHommes = parking(hauteur(1.9), [entree('Entrée', 1.8)]);

  it('Grands Hommes sans correction : trop bas pour le Traveller, à cause de l’entrée', () => {
    const v = evaluerAcces(grandsHommes, TRAVELLER);
    expect(v.statut).toBe('rouge');
    expect(v.limiteMm).toBe(1800);
    expect(hauteurAffichee(grandsHommes, v)).toBe('1,80 m');
    // Le bloc « Hauteur max » le dit : pas de note qui le répète sous le verdict
    expect(v.notes).toEqual([]);
    expect(hauteurFiche(grandsHommes, v)).toEqual({
      valeur: '1,80 m',
      inconnue: false,
      detail: ['Parking : 1,90 m selon Bordeaux Métropole', 'Entrée : 1,80 m selon OpenStreetMap'],
    });
  });

  it('Grands Hommes avec la correction à 2,00 m : vert partout pour le Traveller de 1,89 m', () => {
    const corrige = appliquerCorrections([grandsHommes], [{ id: 'bm:1', nom: 'Grands Hommes', hauteurMm: 2000, modifieLe: '2026-12-23' }]).visibles[0];
    const v = evaluerAcces(corrige, TRAVELLER);
    expect(v.statut).toBe('vert');
    expect(v.margeMm).toBe(110);
    expect(v.corrige).toBe(true);
    expect(v.entrees.every((e) => e.statut === 'vert')).toBe(true);
    expect(hauteurAffichee(corrige, v)).toBe('2,00 m');
    expect(v.notes.map((n) => n.texte)).toEqual(['1,80 m selon OpenStreetMap à cette entrée · ta correction : 2,00 m']);
    expect(hauteurFiche(corrige, v)).toEqual({ valeur: '2,00 m', inconnue: false, detail: null });
  });

  it('Meriadeck : 2,30 m aux entrées sud, mais 1,80 m à l’intérieur', () => {
    const meriadeck = parking(hauteur(1.8), [entree('Entrée sud', 2.3), entree('Entrée', 1.8)]);
    const v = evaluerAcces(meriadeck, TRAVELLER, 'Entrée sud');
    expect(v.statut).toBe('rouge');
    expect(v.limiteMm).toBe(1800);
    expect(v.alternative).toBeNull();
    expect(v.notes.map((n) => n.texte)).toEqual(['2,30 m à l’entrée selon OpenStreetMap, mais 1,80 m à l’intérieur']);
    expect(hauteurFiche(meriadeck, v)).toEqual({ valeur: '1,80 m', inconnue: false, detail: null });
  });

  it('nomme l’entrée qui porte un nom (Salinières)', () => {
    const salinieres = parking(hauteur(2, { source: 'osm' }), [entree('Salinières', 1.9)]);
    expect(hauteurFiche(salinieres, evaluerAcces(salinieres, null)).detail).toEqual([
      'Parking : 2,00 m selon OpenStreetMap',
      'Entrée Salinières : 1,90 m selon OpenStreetMap',
    ]);
  });
});

describe('evaluerAcces : entrée sans hauteur connue', () => {
  it('prend la hauteur du parking et demande de vérifier le panneau', () => {
    const v = evaluerAcces(parking(hauteur(2.2), [entree('Entrée', null)]), TRAVELLER);
    expect(v.statut).toBe('vert');
    expect(v.notes.map((n) => n.texte)).toEqual(['Hauteur non connue à cette entrée, vérifie le panneau']);
  });

  it('reste verte si l’autre entrée est plus haute que le parking : elle suit le parking', () => {
    const p = parking(hauteur(2.2), [entree('Haute', 2.5), entree('Inconnue', null)]);
    const inconnue = evaluerAcces(p, TRAVELLER, 'Inconnue').entree!;
    expect(inconnue.destination.libelle).toBe('Inconnue');
    expect(inconnue.statut).toBe('vert');
    expect(inconnue.plafonnee).toBe(false);
  });

  it('orange au mieux si une autre entrée est plus basse que le parking', () => {
    const p = parking(hauteur(2.2), [entree('Basse', 1.8), entree('Inconnue', null)]);
    const v = evaluerAcces(p, TRAVELLER);
    // La basse ne passe pas ; l'inconnue est retenue, mais plafonnée à orange
    expect(v.entree!.destination.libelle).toBe('Inconnue');
    expect(v.statut).toBe('orange');
    expect(v.entree!.plafonnee).toBe(true);
    expect(v.selonEntree).toBe(true);
  });
});

describe('evaluerAcces : hauteur du parking inconnue (Bourse-Jaurès)', () => {
  const bourse = parking(null, [entree('Bourse-Jaurès', 2.65)]);

  it('orange au mieux, jamais vert, même avec beaucoup de marge à l’entrée', () => {
    const v = evaluerAcces(bourse, TRAVELLER);
    expect(v.statut).toBe('orange');
    expect(passePeutEtre(v)).toBe(true);
    expect(phrasePrudence(v)).toBe('2,65 m à l’entrée, intérieur inconnu');
    expect(hauteurAffichee(bourse, v)).toBe('2,65 m');
    expect(evaluerAcces(bourse, 1000).statut).toBe('orange');
    // Sans véhicule : la hauteur de l'entrée, sans couleur
    expect(evaluerAcces(bourse, null)).toMatchObject({ statut: 'gris', limiteMm: 2650 });
    expect(v.notes).toEqual([]);
    expect(hauteurFiche(bourse, v)).toEqual({
      valeur: '2,65 m à l’entrée',
      inconnue: false,
      detail: ['Parking : non renseignée', 'Entrée Bourse-Jaurès : 2,65 m selon OpenStreetMap'],
    });
  });

  it('arrêt minute P2 Sud : « 1,80 m à l’entrée » en gros, comme la pastille', () => {
    const p2 = parking(null, [entree('Arrêt minute 2', 1.8)]);
    const v = evaluerAcces(p2, TRAVELLER);
    expect(v.statut).toBe('rouge');
    expect(hauteurAffichee(p2, v)).toBe('1,80 m');
    expect(hauteurFiche(p2, v)).toEqual({
      valeur: '1,80 m à l’entrée',
      inconnue: false,
      detail: ['Parking : non renseignée', 'Entrée Arrêt minute 2 : 1,80 m selon OpenStreetMap'],
    });
    // Plusieurs entrées connues : celle de la pastille, c'est-à-dire l'entrée retenue
    const deux = parking(null, [entree('Nord', 2.1), entree('Sud', 1.8)]);
    const v2 = evaluerAcces(deux, 2200);
    expect(hauteurAffichee(deux, v2)).toBe('2,10 m');
    expect(hauteurFiche(deux, v2).valeur).toBe('2,10 m à l’entrée');
    const v3 = evaluerAcces(deux, 2200, 'Sud');
    expect(hauteurAffichee(deux, v3)).toBe('1,80 m');
    expect(hauteurFiche(deux, v3).valeur).toBe('1,80 m à l’entrée');
    expect(evaluerAcces(p2, 1500).statut).toBe('orange');
    expect(hauteurFiche(p2, evaluerAcces(p2, 1500)).valeur).toBe('1,80 m à l’entrée');
  });

  it('rouge si le véhicule dépasse toutes les entrées, toutes connues', () => {
    expect(evaluerAcces(bourse, 2700).statut).toBe('rouge');
    const deux = parking(null, [entree('A', 2.65), entree('B', null)]);
    // Une autre entrée sans hauteur : pas de rouge, mais on dit ce qu'on sait
    expect(evaluerAcces(deux, 2700)).toMatchObject({ statut: 'gris', entreeConnueTropBasse: 2650 });
    expect(evaluerAcces(parking(null, [entree('B', null)]), 2700).entreeConnueTropBasse).toBeNull();
  });

  it('Montaigne et Francheville (Périgueux), 1,90 m à l’entrée : très risqué pour le Traveller', () => {
    const montaigne = evaluerAcces(parking(null, [entree('', 1.9)]), TRAVELLER);
    expect(montaigne).toMatchObject({ statut: 'orange', margeMm: 10 });
    expect(tresRisque(montaigne)).toBe(true);
    expect(phraseInterieurInconnu(montaigne)).toBe('1,90 m à l’entrée, intérieur inconnu');
    const francheville = evaluerAcces(parking(null, [entree('', 1.9, { aVerifier: true })]), TRAVELLER);
    expect(phraseInterieurInconnu(francheville)).toBe('1,90 m à l’entrée (à vérifier), intérieur inconnu');
    expect(francheville.notes.map((n) => n.texte)).toEqual(['Entrée à vérifier (peut-être une sortie)']);
  });

  it('retient l’entrée la plus large avant une entrée de justesse', () => {
    expect(evaluerAcces(parking(null, [entree('Basse', 1.9), entree('Haute', 3.5)]), TRAVELLER).entree!.destination.libelle).toBe('Haute');
  });

  it('une correction de l’utilisateur l’emporte : vert possible', () => {
    const corrige = appliquerCorrections([bourse], [{ id: 'bm:1', nom: 'B', hauteurMm: 2100, modifieLe: '2026-12-30' }]).visibles[0];
    const v = evaluerAcces(corrige, TRAVELLER);
    expect(v.statut).toBe('vert');
    expect(v.interieurInconnu).toBeUndefined();
  });
});

describe('evaluerAcces : entrée choisie', () => {
  const p = parking(hauteur(2.2), [entree('Basse', 1.8), entree('Haute', 2.1)]);

  it('sans choix, retient une entrée où l’on passe', () => {
    expect(evaluerAcces(p, TRAVELLER).entree!.destination.libelle).toBe('Haute');
    expect(evaluerAcces(p, TRAVELLER).statut).toBe('vert');
  });

  it('garde le choix même trop bas, et propose l’autre entrée', () => {
    const v = evaluerAcces(p, TRAVELLER, 'Basse');
    expect(v.statut).toBe('rouge');
    expect(v.alternative!.destination.libelle).toBe('Haute');
  });

  it('si l’entrée choisie a disparu, en prend une où l’on passe', () => {
    expect(evaluerAcces(p, TRAVELLER, 'Entrée nord').entree!.destination.libelle).toBe('Haute');
  });

  it('signale une entrée à vérifier', () => {
    const v = evaluerAcces(parking(hauteur(2.2), [entree('Peut-être', null, { aVerifier: true })]), TRAVELLER);
    expect(v.notes[0]).toEqual({ ton: 'attention', texte: 'Entrée à vérifier (peut-être une sortie)' });
  });
});

describe('evaluerAcces : sorties', () => {
  // Sortie à plus de 20 m au nord-ouest du marqueur
  const sortie = (hauteur: number): Entree => ({ lat: 44.8403, lon: -0.5804, hauteur, ref: 'node/s' });

  const seule = (nom: string, h: number | null) => entree(nom, h, { sensUnique: true });

  it('signale une sortie plus basse que le parking', () => {
    const v = evaluerAcces(parking(hauteur(2.2), [], { sorties: [sortie(2)] }), TRAVELLER);
    expect(v.statut).toBe('vert');
    expect(v.notes).toEqual([{ ton: 'attention', texte: 'Sortie nord-ouest : 2,00 m selon OpenStreetMap, plus bas que le parking. Il faut aussi pouvoir ressortir.' }]);
  });

  it('plus fermement si le véhicule la dépasse', () => {
    const v = evaluerAcces(parking(hauteur(2.2), [], { sorties: [sortie(1.8)] }), TRAVELLER);
    expect(v.notes[0].texte).toBe('Sortie nord-ouest : 1,80 m selon OpenStreetMap, moins que ta voiture (1,89 m). Il faut aussi pouvoir ressortir.');
  });

  // Près de Lyon (way/1593038881) : entrées à sens unique de 3,80 et 1,80 m, seule sortie à 1,80 m
  const lyon = parking(null, [seule('Haute', 3.8), seule('Basse', 1.8)], { sorties: [sortie(1.8)] });

  it('toutes les sorties connues et trop basses : rouge, on ne pourrait pas ressortir', () => {
    const v = evaluerAcces(lyon, TRAVELLER);
    expect(v).toMatchObject({ statut: 'rouge', limiteMm: 1800, margeMm: -90, ressortir: 'impossible', alternative: null });
    expect(phraseRessortir(v)).toBe('tu ne pourrais pas ressortir : 1,80 m à la sortie, il manque 9 cm');
    expect(v.notes.map((n) => n.texte)).toEqual(['Sortie nord-ouest : 1,80 m selon OpenStreetMap, moins que ta voiture (1,89 m).']);
    expect(hauteurAffichee(lyon, v)).toBe('1,80 m');
    expect(hauteurFiche(lyon, v)).toEqual({
      valeur: '1,80 m à la sortie',
      inconnue: false,
      detail: ['Parking : non renseignée', 'Entrée Haute : 3,80 m selon OpenStreetMap', 'Sortie : 1,80 m selon OpenStreetMap'],
    });
    // La sortie est la vraie limite : la marge aussi
    expect(evaluerAcces(lyon, 1750)).toMatchObject({ statut: 'orange', limiteMm: 1800, margeMm: 50 });
    expect(evaluerAcces(lyon, null)).toMatchObject({ statut: 'gris', limiteMm: 1800 });
  });

  it('même règle si la hauteur du parking est connue, sauf correction de l’utilisateur', () => {
    const p = parking(hauteur(2.2), [seule('E', 2.2)], { sorties: [sortie(1.8)] });
    expect(evaluerAcces(p, TRAVELLER)).toMatchObject({ statut: 'rouge', ressortir: 'impossible' });
    const corrige = appliquerCorrections([p], [{ id: 'bm:1', nom: 'P', hauteurMm: 2200, modifieLe: '2026-12-30' }]).visibles[0];
    expect(evaluerAcces(corrige, TRAVELLER).statut).toBe('vert');
  });

  it('une autre sortie possible ou un doute : orange, avec l’avertissement', () => {
    const cas: [string, Entree[], Entree[]][] = [
      ['autre sortie assez haute', [seule('E', 2.2)], [sortie(1.8), sortie(2.2)]],
      ['autre sortie sans hauteur', [seule('E', 2.2)], [sortie(1.8), { ...sortie(0), hauteur: null }]],
      // Saint-Brieuc (way/78118091) : une « entrée à vérifier » est peut-être une sortie
      ['entrée à vérifier', [seule('E', 1.85), entree('AV', 1.9, { aVerifier: true })], [sortie(1.85)]],
      ['entrée à double sens ou sens inconnu', [entree('E', 2.2)], [sortie(1.8)]],
    ];
    for (const [nom, entrees, sorties] of cas) {
      const v = evaluerAcces(parking(null, entrees, { sorties }), TRAVELLER);
      expect(v, nom).toMatchObject({ statut: 'orange', ressortir: 'doute' });
      expect(v.notes.at(-1)!.texte, nom).toContain('Il faut aussi pouvoir ressortir.');
    }
    // Hauteur du parking connue : plus de vert, et la raison est dite
    const v = evaluerAcces(parking(hauteur(2.2), [entree('E', 2.2)], { sorties: [sortie(1.8)] }), TRAVELLER);
    expect(v.statut).toBe('orange');
    expect(phrasePrudence(v)).toBe('une sortie est trop basse, tu ne pourrais peut-être pas ressortir');
  });

  it('entrée possible trop basse elle aussi : ce n’est pas une autre sortie', () => {
    expect(evaluerAcces(parking(null, [seule('Haute', 2.2), entree('Basse', 1.8)], { sorties: [sortie(1.8)] }), TRAVELLER).statut).toBe('rouge');
  });

  it('ne dit rien d’une sortie aussi haute que le parking', () => {
    expect(evaluerAcces(parking(hauteur(2), [], { sorties: [sortie(2)] }), TRAVELLER).notes).toEqual([]);
  });
});

describe('evaluerAcces : sans entrée repérée', () => {
  it('se comporte comme le verdict du parking', () => {
    const p = parking(hauteur(1.9, { max: 2.1 }), []);
    expect(evaluerAcces(p, 2000)).toMatchObject(evaluer(p.hauteur, 2000));
    expect(evaluerAcces(p, 2000).entree).toBeNull();
  });
});

describe('tresRisque', () => {
  it('de 0 à 2 cm de marge, et seulement si ça passe', () => {
    expect(tresRisque(evaluer(hauteur(1.9), 1900))).toBe(true);
    expect(tresRisque(evaluer(hauteur(1.9), 1880))).toBe(true);
    expect(tresRisque(evaluer(hauteur(1.9), 1879))).toBe(false);
    expect(tresRisque(evaluer(hauteur(1.9), 1901))).toBe(false);
  });
});
