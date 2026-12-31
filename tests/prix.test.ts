import { describe, expect, it } from 'vitest';
import { appliquerCorrections, avecPrix, estVide, fusionnerCorrections, prixSeul, resumeCorrection, sansHauteur, sansPrix, type Correction } from '../src/lib/corrections.ts';
import { actionTarifs } from '../src/lib/liens.ts';
import { erreurPrix, lirePrix, prixAncien } from '../src/lib/prix.ts';
import { creerSauvegarde, importer, lireSauvegarde, type Donnees, type Sauvegarde } from '../src/lib/sauvegarde.ts';
import { payantSansPrix, peutEtreMoinsCher, resumeTarif } from '../src/lib/tarif.ts';
import type { Parking } from '../src/lib/model.ts';

const LE = '2026-12-31T12:00:00.000Z';
const parking = (champs: Partial<Parking> = {}): Parking => ({
  id: 'osm:way/1',
  nom: 'Hôtel de Ville',
  ville: 'Poitiers',
  lat: 46.58,
  lon: 0.34,
  type: 'silo',
  hauteur: { std: 2.9, max: null, source: 'osm' },
  gratuit: false,
  entrees: [],
  sources: [{ id: 'osm', ref: 'way/1', date: null }],
  ...champs,
});
const c0: Correction = { id: 'osm:way/1', nom: 'Hôtel de Ville', modifieLe: '2026-12-01T12:00:00.000Z' };
const hauteur: Correction = { ...c0, hauteurMm: 1900 };
const prix = (heure = 2.4, le = LE) => avecPrix(c0, heure, le);
const texte = (p: Parking) => resumeTarif(p)?.texte.replace('\u00a0', ' ') ?? null;
const avec = (c: Correction, champs: Partial<Parking> = {}, jour = '2026-12-31') => appliquerCorrections([parking(champs)], [c], jour).visibles[0];

describe('saisie d’un prix', () => {
  it.each([['2,40', 2.4], ['2.4', 2.4], [' 2,40 € ', 2.4], ['2€40', 2.4], ['3', 3], ['0', 0], [',5', 0.5], ['1,999', 2]])('%s → %s', (s, attendu) => expect(lirePrix(s)).toBe(attendu));
  it.each(['', 'gratuit', '-2', '2,4,0', '1e3', ',', '2 h'])('« %s » : refusé', (s) => expect(erreurPrix(lirePrix(s))).toMatch(/en euros/));
  it('0 : cocher « Gratuit » ; trop cher : faute de frappe', () => {
    expect(erreurPrix(0)).toMatch(/coche « Gratuit »/);
    expect(erreurPrix(lirePrix('0,001'))).toMatch(/coche « Gratuit »/);
    expect(erreurPrix(240)).toMatch(/vérifie/);
    expect(erreurPrix(2.4)).toBeNull();
  });
});

describe('prix noté : avant les sources', () => {
  it('payant sans prix : pastille du prix, plus de « € », mais la recherche reste', () => {
    expect(payantSansPrix(parking())).toBe(true);
    const p = avec(prix());
    expect(texte(p)).toBe('2,40 €/h');
    expect(payantSansPrix(p)).toBe(false);
    expect(actionTarifs(p)).toEqual(actionTarifs(parking()));
    expect(actionTarifs(p)?.type).toBe('recherche');
    // Prix déjà donné par la source : pas de recherche, avec ou sans prix noté
    expect(actionTarifs(avec(prix(), { tarifs: [{ libelle: '1 h', prix: 3 }] }))).toBeNull();
    expect(p.hauteur).toEqual(parking().hauteur);
  });
  it('gratuit', () => {
    const p = avec(prix(0));
    expect(texte(p)).toBe('Gratuit');
    expect(payantSansPrix(p)).toBe(false);
  });
  it('passe avant le prix de la source, même douteux, et compte pour le moins cher', () => {
    const source = { tarifs: [{ libelle: '1 h', prix: 5 }], tarifsAVerifier: { lignes: ['1 h'], heure: true, raison: 'x' } };
    const p = avec(prix(), source);
    expect(texte(p)).toBe('2,40 €/h');
    expect(p.tarifs).toEqual(source.tarifs);
    expect(peutEtreMoinsCher(p, resumeTarif(p), true)).toBe(true);
  });
  it('avec une hauteur corrigée ou un parking masqué', () => {
    const p = avec(avecPrix(hauteur, 2.4, LE));
    expect(p.hauteur).toMatchObject({ std: 1.9, source: 'utilisateur' });
    expect(texte(p)).toBe('2,40 €/h');
    expect(appliquerCorrections([parking()], [{ ...prix(), masque: true }]).masques[0].prixNote?.heure).toBe(2.4);
  });
});

describe('après 18 mois', () => {
  it('jour pour jour', () => {
    expect(prixAncien(LE, '2028-06-30')).toBe(false);
    expect(prixAncien(LE, '2028-07-01')).toBe(true);
  });
  it('plus de pastille du prix : la source reprend la main', () => {
    const p = avec(prix(), {}, '2028-07-01');
    expect(p.prixNote).toEqual({ heure: 2.4, le: LE, ancien: true });
    expect(resumeTarif(p)).toBeNull();
    expect(payantSansPrix(p)).toBe(true);
    expect(actionTarifs(p)?.type).toBe('recherche');
    expect(texte(avec(prix(), { tarifs: [{ libelle: '1 h', prix: 3 }] }, '2028-07-01'))).toBe('3,00 €/h');
    expect(payantSansPrix(avec(prix(), { gratuit: null }, '2028-07-01'))).toBe(false);
  });
});

describe('prix et hauteur, chacun à part', () => {
  it('noter un prix ne change pas la date de la hauteur corrigée', () => {
    expect(avecPrix(hauteur, 2.4, LE)).toMatchObject({ hauteurMm: 1900, modifieLe: c0.modifieLe, prixLe: LE });
    expect(prix().modifieLe).toBe(LE);
  });
  it('effacer l’un garde l’autre', () => {
    const deux = avecPrix({ ...hauteur, masque: true, note: 'vu' }, 2.4, LE);
    expect(sansPrix(deux)).toEqual({ ...hauteur, masque: true, note: 'vu' });
    expect(prixSeul(deux)).toEqual(prix());
    // La note va avec la hauteur ; le parking masqué le reste
    expect(sansHauteur(deux)).toEqual(avecPrix({ ...c0, masque: true }, 2.4, LE));
    expect(sansHauteur(avecPrix({ ...hauteur, note: 'vu' }, 2.4, LE))).toEqual(prix());
    expect(estVide(sansHauteur({ ...hauteur, note: 'vu' }))).toBe(true);
    expect(estVide(sansPrix(prix()))).toBe(true);
    expect(estVide(prixSeul(hauteur))).toBe(true);
    expect(estVide(prix(0))).toBe(false);
  });
  it('réunir deux corrections : un prix récent n’efface pas une hauteur plus ancienne, ni l’inverse', () => {
    for (const r of [fusionnerCorrections(hauteur, prix()), fusionnerCorrections(prix(), hauteur)]) expect(r).toMatchObject({ hauteurMm: 1900, modifieLe: c0.modifieLe, prixHeure: 2.4, prixLe: LE });
    const vieux = avecPrix({ ...hauteur, hauteurMm: 2000, modifieLe: '2026-12-20T12:00:00.000Z' }, 1, '2026-01-01T12:00:00.000Z');
    expect(fusionnerCorrections(vieux, avecPrix(hauteur, 2.4, LE))).toMatchObject({ hauteurMm: 2000, prixHeure: 2.4 });
  });
  it('résumé dans « Mes corrections »', () => {
    expect(resumeCorrection(avecPrix(hauteur, 2.4, LE)).replace('\u00a0€', ' €')).toMatch(/^hauteur : 1,90.m · prix : 2,40 €\/h$/);
    expect(resumeCorrection(prix(0))).toBe('prix : gratuit');
  });
});

describe('sauvegarde', () => {
  const vide: Donnees = { vehicules: [], vehiculeActif: null, favoris: [], corrections: [], villes: [] };
  const fichier = (corrections: unknown[]): Sauvegarde => creerSauvegarde({ ...vide, corrections: corrections as Correction[] }, new Date(LE), '0.7.1');
  const lue = (s: unknown) => {
    const l = lireSauvegarde(JSON.stringify(s));
    if (!l.ok) throw new Error(l.erreur);
    return l;
  };
  it('aller-retour, prix gratuit compris', () => {
    const s = fichier([avecPrix(hauteur, 2.4, LE), { ...prix(0), id: 'osm:way/2' }]);
    expect(lue(s)).toEqual({ ok: true, sauvegarde: s, ignores: 0 });
  });
  it('prix abîmé : ignoré, la hauteur reste', () => {
    const l = lue(fichier([{ ...hauteur, prixHeure: -3, prixLe: LE }, { ...c0, id: 'x', prixHeure: 2.4 }]));
    expect(l.sauvegarde.corrections).toEqual([hauteur]);
    expect(l.ignores).toBe(1);
  });
  it('compléter : le prix du téléphone et la hauteur de la sauvegarde sont réunis', () => {
    const { donnees, bilan } = importer({ ...vide, corrections: [prix()] }, lue(fichier([hauteur])).sauvegarde, 'fusion');
    expect(donnees.corrections).toHaveLength(1);
    expect(donnees.corrections[0]).toMatchObject({ hauteurMm: 1900, prixHeure: 2.4 });
    expect(bilan.correctionsRemplacees).toBe(1);
  });
  it('tout remplacer par une sauvegarde d’avant les prix : ceux du téléphone restent, pas ses hauteurs', () => {
    const { avecPrix: _, ...ancienne } = fichier([]);
    const actuel = { ...vide, corrections: [avecPrix(hauteur, 2.4, LE)] };
    expect(importer(actuel, lue(ancienne).sauvegarde, 'remplacement').donnees.corrections).toEqual([prix()]);
    expect(importer(actuel, lue(fichier([])).sauvegarde, 'remplacement').donnees.corrections).toEqual([]);
  });
});
