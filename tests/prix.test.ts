import { describe, expect, it } from 'vitest';
import { appliquerCorrections, avecPrix, estVide, fusionnerCorrections, prixSeul, resumeCorrection, sansHauteur, sansPrix, type Correction } from '../src/lib/corrections.ts';
import { actionTarifs } from '../src/lib/liens.ts';
import { lireFormulaire, lirePrix, prixAncien, prixEtonnant, tarifsDe, type SaisiePrix } from '../src/lib/prix.ts';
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
const prix = (heure = 2.4, le = LE) => avecPrix(c0, { prixHeure: heure }, le);
const texte = (p: Parking) => resumeTarif(p)?.texte.replace('\u00a0', ' ') ?? null;
const avec = (c: Correction, champs: Partial<Parking> = {}, jour = '2026-12-31') => appliquerCorrections([parking(champs)], [c], jour).visibles[0];

describe('saisie d’un prix', () => {
  it.each([['2,40', 2.4], ['2.4', 2.4], [' 2,40 € ', 2.4], ['2€40', 2.4], ['3', 3], ['0', 0], [',5', 0.5], ['1,999', 2]])('%s → %s', (s, attendu) => expect(lirePrix(s)).toBe(attendu));
  it.each(['', 'gratuit', '-2', '2,4,0', '1e3', ',', '2 h'])('« %s » : illisible', (s) => expect(lirePrix(s)).toBeNull());
});

/** Prix d'essai de l'Hôtel de Ville de Poitiers */
const POITIERS = { '1 h': '2,00', '2 h': '4,00', '3 h': '6,00', '4 h': '7,60' };
const saisie: SaisiePrix = { prixHeure: 2, prixDurees: [{ libelle: '2 h', prix: 4 }, { libelle: '3 h', prix: 6 }, { libelle: '4 h', prix: 7.6 }] };

describe('formulaire', () => {
  const lire = (textes: Record<string, string>, remarque = '', gratuit = false) => lireFormulaire({ textes, remarque, gratuit });
  it('une heure seule, d’autres durées, une note : tout est facultatif sauf l’un des trois', () => {
    expect(lire({ '1 h': '2,40' })).toEqual({ saisie: { prixHeure: 2.4 }, erreurs: {} });
    expect(lire(POITIERS)).toEqual({ saisie, erreurs: {} });
    expect(lire({ '2 h': '4', '1 h': ' ' }, '  sauf Toumaï ')).toEqual({ saisie: { prixDurees: [{ libelle: '2 h', prix: 4 }], prixRemarque: 'sauf Toumaï' }, erreurs: {} });
    expect(lire({}, 'samedi : 1 h 30 gratuite')).toEqual({ saisie: { prixRemarque: 'samedi : 1 h 30 gratuite' }, erreurs: {} });
    expect(lire({}).erreurs['1 h']).toMatch(/Indique un prix/);
  });
  it('gratuit : les durées tapées avant ne comptent pas', () => {
    expect(lire(POITIERS, 'le soir', true)).toEqual({ saisie: { prixHeure: 0, prixRemarque: 'le soir' }, erreurs: {} });
  });
  it('erreur sur la bonne durée', () => {
    expect(Object.keys(lire({ '1 h': '2', '3 h': 'six', Nuit: '99999' }).erreurs)).toEqual(['3 h', 'Nuit']);
  });
  it('tout à 0 € : cocher « Gratuit » ; première heure offerte : accepté', () => {
    expect(lire({ '1 h': '0' }).erreurs['1 h']).toMatch(/coche « Gratuit »/);
    expect(lire({ '30 min': '0' }).erreurs['30 min']).toMatch(/coche « Gratuit »/);
    expect(lire({ '1 h': '0', '2 h': '2' })).toEqual({ saisie: { prixHeure: 0, prixDurees: [{ libelle: '2 h', prix: 2 }] }, erreurs: {} });
  });
  it('prix bizarre : signalé, jamais refusé', () => {
    const bizarre = (t: Record<string, string>) => {
      const l = lire(t);
      expect(l.erreurs).toEqual({});
      return prixEtonnant(tarifsDe(l.saisie))?.replace(/[\u00a0\u202f]/g, ' ') ?? null;
    };
    expect(bizarre(POITIERS)).toBeNull();
    expect(bizarre({ '1 h': '4', '2 h': '2' })).toBe('1 h à 4,00 € mais 2 h à 2,00 €');
    expect(bizarre({ '1 h': '240' })).toBe('1 h à 240,00 €');
    // La nuit et un plafond journalier n'ont rien de bizarre
    expect(bizarre({ '4 h': '7,60', '10 h': '12', '24 h': '12', Nuit: '3' })).toBeNull();
  });
});

describe('autres durées et note', () => {
  it('la pastille reste sur le prix d’une heure ; la fiche a tout, dans l’ordre', () => {
    const p = avec(avecPrix(c0, { ...saisie, prixDurees: [{ libelle: 'Nuit', prix: 3 }, ...saisie.prixDurees!, { libelle: '30 min', prix: 1 }], prixRemarque: 'sauf Toumaï' }, LE));
    expect(texte(p)).toBe('2,00 €/h');
    expect(p.prixNote!.tarifs.map((t) => t.libelle)).toEqual(['30 min', '1 h', '2 h', '3 h', '4 h', 'Nuit']);
    expect(p.prixNote!.remarque).toBe('sauf Toumaï');
  });
  // Grands Hommes, avec seulement la nuit notée
  const nuit = avecPrix(c0, { prixDurees: [{ libelle: 'Nuit', prix: 8 }] }, LE);
  it('sans prix d’une heure noté, la source en a un : le sien, avec sa pastille, et il compte pour le moins cher', () => {
    const tarifs = [{ libelle: '30 min', prix: 1.6 }, { libelle: '1 h', prix: 3.2 }, { libelle: 'Nuit', prix: 7 }];
    const p = avec(nuit, { tarifs });
    expect(texte(p)).toBe('3,20 €/h');
    expect(payantSansPrix(p)).toBe(false);
    expect(peutEtreMoinsCher(p, resumeTarif(p), true)).toBe(true);
    // Chacun ses prix : rien n'est mélangé
    expect(p.tarifs).toEqual(tarifs);
    expect(p.prixNote!.tarifs).toEqual([{ libelle: 'Nuit', prix: 8 }]);
    // Noté, le prix d'une heure de l'utilisateur passe devant
    expect(texte(avec(avecPrix(nuit, { prixHeure: 3, prixDurees: nuit.prixDurees }, LE), { tarifs }))).toBe('3,00 €/h');
  });
  it('sans prix d’une heure noté, ni dans la source : pas de prix, jamais calculé, « € » si c’est payant', () => {
    for (const c of [nuit, avecPrix(c0, { prixDurees: saisie.prixDurees }, LE)])
      for (const tarifs of [undefined, [{ libelle: '30 min', prix: 1 }, { libelle: '2 h', prix: 4 }]]) {
        expect(resumeTarif(avec(c, { tarifs }))).toBeNull();
        expect(payantSansPrix(avec(c, { tarifs }))).toBe(true);
        expect(payantSansPrix(avec(c, { tarifs, gratuit: null }))).toBe(false);
      }
    // Prix d'une heure douteux dans la source, ou « gratuit » sans aucun prix : pas de pastille non plus
    expect(resumeTarif(avec(nuit, { tarifs: [{ libelle: '1 h', prix: 3 }], tarifsAVerifier: { lignes: ['1 h'], heure: true, raison: 'x' } }))).toBeNull();
    expect(resumeTarif(avec(nuit, { gratuit: true }))).toBeNull();
  });
  it('une note seule ne change rien aux tarifs de la source', () => {
    expect(texte(avec(avecPrix(c0, { prixRemarque: 'x' }, LE), { tarifs: [{ libelle: '1 h', prix: 3 }] }))).toBe('3,00 €/h');
  });
  it('première heure offerte : « 1 h gratuite », comme pour les sources', () => {
    expect(texte(avec(avecPrix(c0, { prixHeure: 0, prixDurees: [{ libelle: '2 h', prix: 2 }] }, LE)))).toBe('1 h gratuite');
  });
  it('noter de nouveau remplace tout ; effacer enlève tout', () => {
    const c = avecPrix(hauteur, { ...saisie, prixRemarque: 'x' }, LE);
    expect(avecPrix(c, { prixHeure: 3 }, LE)).toEqual(avecPrix(hauteur, { prixHeure: 3 }, LE));
    expect(sansPrix(c)).toEqual(hauteur);
    expect(estVide(prixSeul(avecPrix(c0, { prixRemarque: 'x' }, LE)))).toBe(false);
  });
  it('réunir deux corrections : les prix les plus récents, en bloc', () => {
    const vieux = avecPrix(hauteur, { ...saisie, prixRemarque: 'vieux' }, '2026-01-01T12:00:00.000Z');
    expect(fusionnerCorrections(vieux, prix())).toEqual(avecPrix(hauteur, { prixHeure: 2.4 }, LE));
  });
  it('résumé', () => {
    expect(resumeCorrection(avecPrix(c0, saisie, LE)).replace(/\u00a0/g, ' ')).toBe('prix : 1 h 2,00 €, 2 h 4,00 €, 3 h 6,00 €, 4 h 7,60 €');
    expect(resumeCorrection(avecPrix(c0, { prixRemarque: 'x' }, LE))).toBe('note sur les prix');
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
    const p = avec(avecPrix(hauteur, { prixHeure: 2.4 }, LE));
    expect(p.hauteur).toMatchObject({ std: 1.9, source: 'utilisateur' });
    expect(texte(p)).toBe('2,40 €/h');
    expect(appliquerCorrections([parking()], [{ ...prix(), masque: true }]).masques[0].prixNote?.tarifs).toEqual([{ libelle: '1 h', prix: 2.4 }]);
  });
});

describe('après 18 mois', () => {
  it('jour pour jour', () => {
    expect(prixAncien(LE, '2028-06-30')).toBe(false);
    expect(prixAncien(LE, '2028-07-01')).toBe(true);
  });
  it('plus de pastille du prix : la source reprend la main', () => {
    const p = avec(prix(), {}, '2028-07-01');
    expect(p.prixNote).toEqual({ tarifs: [{ libelle: '1 h', prix: 2.4 }], le: LE, ancien: true });
    expect(resumeTarif(p)).toBeNull();
    expect(payantSansPrix(p)).toBe(true);
    expect(actionTarifs(p)?.type).toBe('recherche');
    expect(texte(avec(prix(), { tarifs: [{ libelle: '1 h', prix: 3 }] }, '2028-07-01'))).toBe('3,00 €/h');
    expect(payantSansPrix(avec(prix(), { gratuit: null }, '2028-07-01'))).toBe(false);
  });
});

describe('prix et hauteur, chacun à part', () => {
  it('noter un prix ne change pas la date de la hauteur corrigée', () => {
    expect(avecPrix(hauteur, { prixHeure: 2.4 }, LE)).toMatchObject({ hauteurMm: 1900, modifieLe: c0.modifieLe, prixLe: LE });
    expect(prix().modifieLe).toBe(LE);
  });
  it('effacer l’un garde l’autre', () => {
    const deux = avecPrix({ ...hauteur, masque: true, note: 'vu' }, { prixHeure: 2.4 }, LE);
    expect(sansPrix(deux)).toEqual({ ...hauteur, masque: true, note: 'vu' });
    expect(prixSeul(deux)).toEqual(prix());
    // La note va avec la hauteur ; le parking masqué le reste
    expect(sansHauteur(deux)).toEqual(avecPrix({ ...c0, masque: true }, { prixHeure: 2.4 }, LE));
    expect(sansHauteur(avecPrix({ ...hauteur, note: 'vu' }, { prixHeure: 2.4 }, LE))).toEqual(prix());
    expect(estVide(sansHauteur({ ...hauteur, note: 'vu' }))).toBe(true);
    expect(estVide(sansPrix(prix()))).toBe(true);
    expect(estVide(prixSeul(hauteur))).toBe(true);
    expect(estVide(prix(0))).toBe(false);
  });
  it('réunir deux corrections : un prix récent n’efface pas une hauteur plus ancienne, ni l’inverse', () => {
    for (const r of [fusionnerCorrections(hauteur, prix()), fusionnerCorrections(prix(), hauteur)]) expect(r).toMatchObject({ hauteurMm: 1900, modifieLe: c0.modifieLe, prixHeure: 2.4, prixLe: LE });
    const vieux = avecPrix({ ...hauteur, hauteurMm: 2000, modifieLe: '2026-12-20T12:00:00.000Z' }, { prixHeure: 1 }, '2026-01-01T12:00:00.000Z');
    expect(fusionnerCorrections(vieux, avecPrix(hauteur, { prixHeure: 2.4 }, LE))).toMatchObject({ hauteurMm: 2000, prixHeure: 2.4 });
  });
  it('résumé dans « Mes corrections »', () => {
    expect(resumeCorrection(avecPrix(hauteur, { prixHeure: 2.4 }, LE)).replace('\u00a0€', ' €')).toMatch(/^hauteur : 1,90.m · prix : 2,40 €\/h$/);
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
    const s = fichier([avecPrix(hauteur, { prixHeure: 2.4 }, LE), { ...prix(0), id: 'osm:way/2' }]);
    expect(lue(s)).toEqual({ ok: true, sauvegarde: s, ignores: 0 });
  });
  it('durées et note : aller-retour, sans ce qui est abîmé', () => {
    const c = avecPrix(c0, { ...saisie, prixRemarque: 'sauf Toumaï' }, LE);
    expect(lue(fichier([c])).sauvegarde.corrections).toEqual([c]);
    const abime = { ...c, prixDurees: [...c.prixDurees!, { libelle: '2 h', prix: 9 }, { libelle: '5 h', prix: 1 }, { libelle: 'Nuit', prix: '3' }, null], prixRemarque: 12 };
    expect(lue(fichier([abime])).sauvegarde.corrections).toEqual([avecPrix(c0, saisie, LE)]);
  });
  it('sauvegarde faite avec le seul prix d’une heure : importée telle quelle', () => {
    const avant = { id: 'osm:way/1', nom: 'Hôtel de Ville', prixHeure: 2.4, prixLe: LE, modifieLe: LE };
    const { corrections } = lue(fichier([avant])).sauvegarde;
    expect(corrections).toEqual([avant]);
    expect(texte(avec(corrections[0]))).toBe('2,40 €/h');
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
    const actuel = { ...vide, corrections: [avecPrix(hauteur, { prixHeure: 2.4 }, LE)] };
    expect(importer(actuel, lue(ancienne).sauvegarde, 'remplacement').donnees.corrections).toEqual([prix()]);
    expect(importer(actuel, lue(fichier([])).sauvegarde, 'remplacement').donnees.corrections).toEqual([]);
  });
});
