import { describe, expect, it } from 'vitest';
import {
  creerSauvegarde,
  importer,
  lireSauvegarde,
  nomFichier,
  resumeBilan,
  resumeContenu,
  VERSION_FORMAT,
  type Donnees,
  type Sauvegarde,
} from '../src/lib/sauvegarde.ts';
import type { Vehicule } from '../src/lib/vehicule.ts';
import type { Favori } from '../src/lib/favoris.ts';
import type { Correction } from '../src/lib/corrections.ts';
import type { Ville } from '../src/lib/villes.ts';
import { plateforme } from '../src/lib/platform.ts';

const vehicule = (id: string, nom = 'Kangoo'): Vehicule => ({
  id,
  nom,
  hauteurMm: 1836,
  source: 'complement',
  wikidata: 'Q26208439',
  accessoiresCm: 8,
  ajouteLe: '2026-12-01T10:00:00.000Z',
});
const empreinte = { nom: 'Victoire', lat: 44.83, lon: -0.57, refs: ['bordeaux-metropole:CUBPK29'] };
const favori = (id: string, ajouteLe = '2026-12-01T10:00:00.000Z'): Favori => ({ id, type: 'parking', nom: 'Victoire', empreinte, ajouteLe });
const correction = (id: string, modifieLe: string, hauteurMm = 1900): Correction => ({ id, nom: 'Victoire', hauteurMm, modifieLe, empreinte });

const ville = (nom: string, ajouteLe = '2026-12-01T10:00:00.000Z'): Ville => ({ id: `${nom}, Vienne (86)`, nom, detail: 'Vienne (86)', lat: 46.58, lon: 0.341, ajouteLe });

const vide: Donnees = { vehicules: [], vehiculeActif: null, favoris: [], corrections: [], villes: [] };
const sauvegarde = (d: Partial<Donnees>): Sauvegarde => creerSauvegarde({ ...vide, ...d }, new Date('2026-12-21T18:00:00Z'), '0.4.0');

describe('fichier', () => {
  it('nom daté', () => {
    expect(nomFichier(new Date(2026, 11, 21, 23, 30))).toBe('portik-sauvegarde-2026-12-21.json');
    expect(nomFichier(new Date(2026, 11, 21, 23, 30), 'txt')).toBe('portik-sauvegarde-2026-12-21.txt');
  });

  it('aller-retour : ce qui est exporté se relit à l’identique', () => {
    const s = sauvegarde({ vehicules: [vehicule('v1')], vehiculeActif: 'v1', favoris: [favori('bm:216')], corrections: [correction('bm:216', '2026-12-20T10:00:00.000Z')], villes: [ville('Poitiers')] });
    const l = lireSauvegarde(JSON.stringify(s));
    expect(l).toEqual({ ok: true, sauvegarde: s, ignores: 0 });
  });
});

describe('lireSauvegarde', () => {
  it('refuse un fichier illisible ou d’un autre format', () => {
    expect(lireSauvegarde('{pas du json')).toMatchObject({ ok: false });
    expect(lireSauvegarde('{"format":"autre","version":1}')).toMatchObject({ ok: false, erreur: 'Ce fichier n’est pas une sauvegarde Portik.' });
    expect(lireSauvegarde('[]')).toMatchObject({ ok: false });
  });

  it('refuse une sauvegarde d’une version plus récente', () => {
    const l = lireSauvegarde(JSON.stringify({ format: 'portik-sauvegarde', version: VERSION_FORMAT + 1 }));
    expect(l.ok).toBe(false);
    if (!l.ok) expect(l.erreur).toMatch(/plus récente/);
  });

  it('ignore les éléments abîmés et garde les autres', () => {
    const l = lireSauvegarde(
      JSON.stringify({
        format: 'portik-sauvegarde',
        version: 1,
        vehicules: [vehicule('v1'), { id: 'v2', nom: 'Trop haut', hauteurMm: 9000 }, 'n’importe quoi'],
        vehiculeActif: 'v2',
        favoris: [favori('bm:216'), { id: 'bm:1', nom: 'Sans empreinte' }],
        corrections: [correction('bm:216', '2026-12-20T10:00:00Z'), { id: 'bm:2', nom: 'Vide', modifieLe: '2026-12-20T10:00:00Z' }],
      }),
    );
    expect(l.ok).toBe(true);
    if (!l.ok) return;
    expect(l.ignores).toBe(4);
    expect(l.sauvegarde.vehicules.map((v) => v.id)).toEqual(['v1']);
    // Véhicule actif absent de la sauvegarde : ignoré
    expect(l.sauvegarde.vehiculeActif).toBeNull();
    expect(l.sauvegarde.favoris).toHaveLength(1);
    expect(l.sauvegarde.corrections).toHaveLength(1);
  });
});

describe('importer', () => {
  const actuel: Donnees = {
    vehicules: [vehicule('v1', 'Kangoo du téléphone')],
    vehiculeActif: 'v1',
    favoris: [favori('bm:216', '2026-12-10T00:00:00Z')],
    corrections: [correction('bm:216', '2026-12-15T00:00:00Z', 1900), correction('bm:217', '2026-12-15T00:00:00Z', 2000)],
    villes: [],
  };
  const s = sauvegarde({
    vehicules: [vehicule('v1', 'Kangoo de la sauvegarde'), vehicule('v2', 'Clio')],
    vehiculeActif: 'v2',
    favoris: [favori('bm:216', '2026-12-01T00:00:00Z'), favori('bm:239')],
    corrections: [correction('bm:216', '2026-12-20T00:00:00Z', 1850), correction('bm:217', '2026-12-01T00:00:00Z', 2100), correction('bm:300', '2026-12-01T00:00:00Z')],
  });

  it('fusion : ajoute ce qui manque, garde les véhicules du téléphone, la correction la plus récente l’emporte', () => {
    const { donnees, bilan } = importer(actuel, s, 'fusion');
    expect(donnees.vehicules.map((v) => v.nom)).toEqual(['Kangoo du téléphone', 'Clio']);
    expect(donnees.vehiculeActif).toBe('v1');
    expect(donnees.favoris.map((f) => f.id)).toEqual(['bm:216', 'bm:239']);
    expect(donnees.favoris[0].ajouteLe).toBe('2026-12-01T00:00:00Z');
    const h = Object.fromEntries(donnees.corrections.map((c) => [c.id, c.hauteurMm]));
    expect(h).toEqual({ 'bm:216': 1850, 'bm:217': 2000, 'bm:300': 1900 });
    expect(bilan).toEqual({
      vehiculesAjoutes: 1,
      vehiculesGardes: 1,
      favorisAjoutes: 1,
      favorisDeja: 1,
      correctionsAjoutees: 1,
      correctionsRemplacees: 1,
      correctionsGardees: 1,
      villesAjoutees: 0,
      villesDeja: 0,
    });
  });

  it('fusion sur un téléphone vide : reprend le véhicule actif de la sauvegarde', () => {
    expect(importer(vide, s, 'fusion').donnees.vehiculeActif).toBe('v2');
  });

  it('remplacement : les données de la sauvegarde remplacent tout', () => {
    const { donnees } = importer(actuel, s, 'remplacement');
    expect(donnees.vehicules.map((v) => v.nom)).toEqual(['Kangoo de la sauvegarde', 'Clio']);
    expect(donnees.vehiculeActif).toBe('v2');
    expect(donnees.corrections.find((c) => c.id === 'bm:217')?.hauteurMm).toBe(2100);
  });

  it('textes du résumé et du bilan', () => {
    expect(resumeContenu(actuel)).toBe('1 véhicule, 1 favori, 2 corrections');
    expect(resumeContenu(vide)).toBe('aucun véhicule, aucun favori, aucune correction');
    expect(resumeBilan(importer(actuel, s, 'fusion').bilan)).toContain('1 véhicule ajouté');
    expect(resumeBilan(importer(vide, sauvegarde({}), 'fusion').bilan)).toEqual(['Rien à importer : la sauvegarde est vide.']);
  });
});

describe('plateforme', () => {
  it.each([
    ['Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 Chrome/131 Mobile Safari/537.36', 0, 'android'],
    ['Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 Mobile/15E148', 5, 'ios'],
    ['Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 Version/18.0 Safari/605.1.15', 5, 'ios'],
    ['Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 Version/18.0 Safari/605.1.15', 0, 'autre'],
    ['Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/131 Safari/537.36', 0, 'autre'],
  ])('%s → %s', (userAgent, maxTouchPoints, attendu) => {
    expect(plateforme({ userAgent, maxTouchPoints })).toBe(attendu);
  });
});

describe('villes enregistrées', () => {
  const lue = (x: unknown) => {
    const l = lireSauvegarde(JSON.stringify(x));
    if (!l.ok) throw new Error(l.erreur);
    return l;
  };
  /** Sauvegarde faite avant les villes : le champ n'existe pas */
  const ancienne = () => {
    const { villes: _, ...s } = sauvegarde({ vehicules: [vehicule('v1')] });
    return lue(s).sauvegarde;
  };

  it('fusion : ajoute celles qui manquent, sans doublon, avec la date la plus ancienne', () => {
    const actuel = { ...vide, villes: [ville('Poitiers', '2026-12-20T10:00:00.000Z'), ville('Buxerolles')] };
    const s = lue(sauvegarde({ villes: [ville('Poitiers', '2026-12-02T10:00:00.000Z'), ville('Vouillé')] })).sauvegarde;
    const { donnees, bilan } = importer(actuel, s, 'fusion');
    expect(donnees.villes.map((v) => v.nom)).toEqual(['Poitiers', 'Buxerolles', 'Vouillé']);
    expect(donnees.villes[0].ajouteLe).toBe('2026-12-02T10:00:00.000Z');
    expect(resumeBilan(bilan)).toEqual(['1 ville ajoutée', '1 ville déjà présente']);
  });

  it('remplacement : celles de la sauvegarde, même s’il n’y en a aucune', () => {
    const actuel = { ...vide, villes: [ville('Buxerolles')] };
    expect(importer(actuel, lue(sauvegarde({ villes: [ville('Poitiers')] })).sauvegarde, 'remplacement').donnees.villes.map((v) => v.nom)).toEqual(['Poitiers']);
    expect(importer(actuel, lue(sauvegarde({})).sauvegarde, 'remplacement').donnees.villes).toEqual([]);
  });

  it('une sauvegarde d’avant les villes n’efface pas celles du téléphone', () => {
    const actuel = { ...vide, villes: [ville('Poitiers')] };
    for (const mode of ['fusion', 'remplacement'] as const) expect(importer(actuel, ancienne(), mode).donnees.villes).toEqual(actuel.villes);
  });

  it('ignore une ville abîmée, et les compte dans le résumé', () => {
    const l = lue({ ...sauvegarde({}), villes: [ville('Poitiers'), { nom: 'Sans position' }, null] });
    expect(l.ignores).toBe(2);
    expect(resumeContenu(l.sauvegarde)).toBe('aucun véhicule, aucun favori, aucune correction, 1 ville');
  });
});
