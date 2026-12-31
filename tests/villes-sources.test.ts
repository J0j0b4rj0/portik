import { describe, expect, it } from 'vitest';
import { poserAcces } from '../scripts/parkings/acces.ts';
import { plusBasse, rapprocherVilles, reunirFiches } from '../scripts/parkings/rapprocher.ts';
import { convertirParis, convertirSaemes, nomLisible, nomSaemes, refusVille, type EnregistrementParis, type EnregistrementSaemes, type FicheVille } from '../scripts/parkings/sources/villes.ts';
import type { EntreeOSM } from '../scripts/parkings/sources/osm.ts';
import { evaluerAcces } from '../src/lib/acces.ts';
import { hauteurPeutEtrePartielle } from '../src/lib/carreaux.ts';
import type { Hauteur, Parking, SourceId } from '../src/lib/model.ts';
import { etiquetteRestriction, sourceRestriction, symboleAcces } from '../src/lib/restriction.ts';

const h = (std: number, source: SourceId = 'osm'): Hauteur => ({ std, max: null, source });
/** Mètres vers le nord, en degrés */
const m = (n: number) => n / 111_195;
const LAT = 48.86, LON = 2.34;

let n = 0;
const fiche = (o: Partial<FicheVille> = {}, source: 'paris' | 'saemes' = 'paris'): FicheVille => {
  const ref = `F${++n}`;
  return {
    id: `${source}:${ref}`, nom: 'Bourse', lat: LAT, lon: LON, type: 'couvert', hauteur: h(1.9, source), capacite: null, exploitant: null,
    entrees: [], sources: [{ id: source, ref, date: null }], abonnes: false, ...o,
  };
};
const osm = (o: Partial<Parking> = {}): Parking => {
  const ref = `node/${++n}`;
  return { id: `osm:${ref}`, nom: 'Bourse', lat: LAT, lon: LON, type: 'souterrain', hauteur: null, entrees: [], sources: [{ id: 'osm', ref, date: null }], ...o };
};
const rapprocher = (ps: Parking[], fs: FicheVille[], libres: EntreeOSM[] = []) => rapprocherVilles(ps, fs, () => [], libres);

describe('lecture des sources', () => {
  const paris: EnregistrementParis = {
    id: '75114-P-051', nom: 'PORTE D ORLEANS', adresse: '8 avenue de la porte d orleans, 75014, Paris', url: 'https://www.saemes.fr/fr/parking/parking-porte-dorleans',
    type_usagers: ['tous'], nb_places: 657, nb_pmr: 0, hauteur_max: 185, deleg: 'SAEMES', xlong: 2.32, ylat: 48.82,
  };
  const saemes: EnregistrementSaemes = {
    code_parking: 'PMO29', nom_parking: 'Parking de la Gare de Houilles', type_de_parc: 'public', geo: { lat: 48.92, lon: 2.18 },
    adresse_principale_d_acces_vehicules: '1 place Michelet', code_postal: '78800', ville: 'HOUILLES', lien_web_parking: null, nombre_de_places: 400, hauteur_maximum: '1.9',
  };

  it('Paris : centimètres en mètres, nom en écriture normale', () => {
    expect(convertirParis(paris)).toMatchObject({
      id: 'paris:75114-P-051', nom: 'Porte d’Orléans', hauteur: { std: 1.85, source: 'paris' }, capacite: 657, exploitant: 'Saemes', abonnes: false,
      adresse: '8 avenue de la Porte d’Orléans, 75014 Paris',
    });
  });
  it('0, vide, « N/A » ou hauteur invraisemblable : inconnue', () => {
    for (const v of [0, null, 'N/A', 19, 1900]) expect(convertirParis({ ...paris, hauteur_max: v })!.hauteur, String(v)).toBeNull();
    for (const v of [0, null, 'N/A', 190]) expect(convertirSaemes({ ...saemes, hauteur_maximum: v })!.hauteur, String(v)).toBeNull();
  });
  it('réservés aux abonnés : « abonnés » à Paris, « résidentiel » chez Saemes', () => {
    expect(convertirParis({ ...paris, type_usagers: ['abonnés'] })!.abonnes).toBe(true);
    expect(convertirSaemes({ ...saemes, type_de_parc: 'résidentiel' })!.abonnes).toBe(true);
    expect(convertirSaemes(saemes)).toMatchObject({ abonnes: false, nom: 'Gare de Houilles', hauteur: { std: 1.9 }, adresse: '1 place Michelet, 78800 Houilles' });
  });
  it('un lien vers une simple page d’accueil n’est pas gardé', () => {
    expect(convertirParis({ ...paris, url: 'https://fr.parkindigo.com' })!.url).toBeNull();
    expect(convertirParis({ ...paris, url: '?' })!.url).toBeNull();
  });
  it('noms', () => {
    expect(nomLisible('MAIRIE DU 15 EME LECOURBE')).toBe('Mairie du 15e Lecourbe');
    expect(nomLisible('MAGENTA GARE DE L EST')).toBe('Magenta Gare de l’Est');
    expect(nomLisible('FRANCOIS 1ER')).toBe('François 1er');
    expect(nomLisible('LES HALLES ST EUSTACHE')).toBe('Les Halles Saint Eustache');
    expect(nomLisible('MEYERBEER (OPERA)')).toBe('Meyerbeer (Opéra)');
    expect(nomSaemes('Parking Mairie du 17ème')).toBe('Mairie du 17e');
  });
  it('export vide, en forte baisse ou sans abonnés : les dernières fiches valides restent', () => {
    const bonnes = [...Array.from({ length: 20 }, () => fiche()), fiche({ abonnes: true })];
    expect(refusVille(bonnes, null)).toBeNull();
    expect(refusVille([], bonnes)).toMatch(/0 hauteurs/);
    expect(refusVille([...bonnes.slice(0, 12), fiche({ abonnes: true })], bonnes)).toMatch(/12 hauteurs au lieu de 20/);
    expect(refusVille(bonnes.slice(0, 20), bonnes)).toMatch(/abonnés/);
  });
});

describe('la plus basse des hauteurs', () => {
  it('les deux sources sont dites quand elles diffèrent', () => {
    expect(plusBasse([h(1.85), h(1.8, 'paris')])).toEqual({ ...h(1.8, 'paris'), remarque: 'Les sources diffèrent : 1,85 m selon OpenStreetMap, 1,80 m selon la Ville de Paris. La plus basse est retenue.' });
    expect(plusBasse([h(1.9), h(1.95, 'paris')])).toMatchObject({ std: 1.9, source: 'osm' });
  });
  it('égales : rien à signaler, OpenStreetMap reste la source', () => {
    expect(plusBasse([h(1.9), h(1.9, 'paris')])).toEqual(h(1.9));
    expect(plusBasse([null, h(1.9, 'paris')])).toEqual(h(1.9, 'paris'));
    expect(plusBasse([null, null])).toBeNull();
  });
  it('« sans limite » dans OSM ne l’emporte jamais sur une hauteur', () => {
    expect(plusBasse([{ std: null, max: null, sansLimite: true, source: 'osm' }, h(1.9, 'paris')])).toMatchObject({ std: 1.9, source: 'paris' });
  });
});

describe('Ville de Paris et Saemes', () => {
  it('Reuilly-Diderot : 3,50 m chez Saemes, 1,85 m à Paris', () => {
    const [f, ...reste] = reunirFiches([
      fiche({ nom: 'Reuilly Diderot', hauteur: h(1.85, 'paris'), exploitant: 'Saemes' }),
      fiche({ nom: 'Reuilly-Diderot', lat: LAT + m(52), hauteur: h(3.5, 'saemes'), exploitant: 'Saemes' }, 'saemes'),
    ]);
    expect(reste).toEqual([]);
    expect(f.hauteur).toMatchObject({ std: 1.85, source: 'paris' });
    expect(f.sources.map((s) => s.id)).toEqual(['paris', 'saemes']);
  });
  it('même nom à 6 km : la fiche mal placée est écartée', () => {
    const r = rapprocher([], [
      fiche({ nom: 'Porte d’Orléans', exploitant: 'Saemes' }),
      fiche({ nom: "Porte d'Orléans", lat: LAT + m(6600), exploitant: 'Saemes' }, 'saemes'),
    ]);
    expect(r.nouveaux).toHaveLength(1);
    expect(r.douteux[0].raison).toMatch(/position douteuse : à 6,6 km/);
  });
  it('les fiches reçues ne sont pas modifiées : elles servent de secours la fois suivante', () => {
    const a = fiche({ hauteur: h(1.9, 'paris') }), b = fiche({ hauteur: h(1.8, 'saemes') }, 'saemes');
    const avant = JSON.stringify([a, b]);
    rapprocher([osm()], [a, b]);
    expect(JSON.stringify([a, b])).toBe(avant);
  });
});

describe('rapprochement avec OpenStreetMap', () => {
  it('même nom : un parking gris est complété, sans changer d’identifiant', () => {
    const p = osm({ nom: 'Parking de la Bourse' });
    const r = rapprocher([p], [fiche({ lat: LAT + m(80), capacite: 300 })]);
    expect(r.parkings).toHaveLength(1);
    expect(r.parkings[0]).toMatchObject({ id: p.id, nom: p.nom, lat: p.lat, capacite: 300, hauteur: { std: 1.9, source: 'paris' } });
    expect(r.parkings[0].sources.map((s) => s.id)).toEqual(['osm', 'paris']);
    expect(p.hauteur).toBeNull();
  });
  it('hauteur plus basse dans la fiche : elle l’emporte ; plus haute : rien ne change', () => {
    expect(rapprocher([osm({ hauteur: h(1.85) })], [fiche({ hauteur: h(1.8, 'paris') })]).parkings[0].hauteur!.std).toBe(1.8);
    expect(rapprocher([osm({ hauteur: h(1.85) })], [fiche()]).parkings[0].hauteur).toMatchObject({ std: 1.85, source: 'osm' });
  });
  it('trois sources différentes : une seule remarque, qui les dit toutes (Hôtel de Ville)', () => {
    const [p] = rapprocher([osm({ hauteur: h(1.85) })], [fiche({ hauteur: h(1.8, 'paris') }), fiche({ hauteur: h(1.9, 'saemes') }, 'saemes')]).parkings;
    expect(p.hauteur).toEqual({ ...h(1.8, 'paris'), remarque: 'Les sources diffèrent : 1,85 m selon OpenStreetMap, 1,80 m selon la Ville de Paris, 1,90 m selon Saemes. La plus basse est retenue.' });
    expect(p).not.toHaveProperty('hauteurs');
  });
  it('trop loin (plus de 200 m) : un autre parking', () => {
    const r = rapprocher([osm()], [fiche({ lat: LAT + m(210) })]);
    expect(r.rapprochements).toEqual([]);
    expect(r.nouveaux).toHaveLength(1);
  });
  it('« Université Diderot » et « Grands Moulins » : même endroit, même capacité, Vinci Park devenu Indigo', () => {
    const p = osm({ nom: 'Grands Moulins', capacite: 518, exploitant: 'Vinci Park' });
    const f = fiche({ nom: 'Université Diderot', lat: LAT + m(6), capacite: 494, exploitant: 'Indigo' });
    expect(rapprocher([p], [f]).rapprochements[0]?.motif).toBe('même endroit, même capacité');
    // Capacité inconnue : on ne sait pas
    const r = rapprocher([{ ...p, capacite: null }], [f]);
    expect(r.rapprochements).toEqual([]);
    expect(r.nouveaux).toEqual([]);
    expect(r.douteux).toHaveLength(1);
  });
  it('OSM sans nom : seulement tout près, et sans autre parking à côté', () => {
    const sansNom = osm({ nom: 'Parking' });
    const f = fiche({ lat: LAT + m(25) });
    const [p] = rapprocher([sansNom], [f]).parkings;
    expect(p).toMatchObject({ id: sansNom.id, nom: 'Bourse', hauteur: { std: 1.9 } });
    const deux = rapprocher([sansNom, osm({ nom: 'Parking', lat: LAT + m(55) })], [f]);
    expect(deux.rapprochements).toEqual([]);
    expect(deux.douteux[0].raison).toBe('plusieurs parkings tout près');
  });
  it('noms qui se ressemblent sans se contenir : ni complété, ni ajouté', () => {
    const r = rapprocher([osm({ nom: 'Paris Bercy Seine' })], [fiche({ nom: 'Gare Bercy Seine', hauteur: h(4, 'saemes') }, 'saemes')]);
    expect(r.parkings).toHaveLength(1);
    expect(r.parkings[0].hauteur).toBeNull();
    expect(r.douteux[0].raison).toContain('bercy seine');
  });
  it('un parking ne reçoit qu’une fiche, celle de son nom exact', () => {
    const p = osm({ nom: 'Champs-Élysées' });
    const r = rapprocher([p], [fiche({ nom: 'Champs Élysées Pierre Charron', lat: LAT + m(5), hauteur: h(1.95, 'paris') }), fiche({ nom: 'Champs Élysées', lat: LAT + m(90) })]);
    expect(r.rapprochements.map((x) => x.fiche.nom)).toEqual(['Champs Élysées']);
    expect(r.nouveaux.map((x) => x.fiche.nom)).toEqual(['Champs Élysées Pierre Charron']);
  });
  it('réservé aux abonnés : jamais ajouté ; déjà connu, il reçoit l’étiquette mais pas la hauteur, et laisse le parking public à sa fiche', () => {
    expect(rapprocher([], [fiche({ abonnes: true })]).parkings).toEqual([]);
    const p = osm();
    const r = rapprocher([p], [fiche({ abonnes: true })]);
    expect(r.abonnes[0].parking).toBe(p);
    const [q] = r.parkings;
    expect(q).toMatchObject({ id: p.id, nom: p.nom, hauteur: null });
    expect(q.sources.map((s) => s.id)).toEqual(['osm', 'paris']);
    poserAcces([q], new Map(), new Map(), '2026-12-31', r.restrictions);
    expect(etiquetteRestriction(q.restriction!, 'active')).toBe('abonnés');
    expect(sourceRestriction(q.restriction!)).toBe('Selon la Ville de Paris (type d’usagers « abonnés »)');
    expect(symboleAcces(q, '2026-12-31')).toBe('cadenas');
    // Fermé d'après OSM : c'est ce qui compte d'abord
    const ferme = { ...osm(), ...{ id: q.id, sources: q.sources } };
    poserAcces([ferme], new Map(), new Map([[q.sources[0].ref, { ref: q.sources[0].ref, date: null, conditionnel: 'no @ (2026 Dec 01-2027 Feb 28)' }]]), '2026-12-31', r.restrictions);
    expect(ferme.restriction?.type).toBe('ferme');
    const deux = rapprocher([p], [fiche({ nom: 'Bourse (Garage)', abonnes: true }), fiche({ lat: LAT + m(20) })]);
    expect(deux.parkings[0].hauteur?.std).toBe(1.9);
  });
  it('sans hauteur, une fiche n’est pas ajoutée ; dans le rectangle de Bordeaux, rien', () => {
    expect(rapprocher([], [fiche({ hauteur: null })]).parkings).toEqual([]);
    expect(rapprocher([], [fiche({ lat: 44.84, lon: -0.57 })]).parkings).toEqual([]);
  });
});

describe('nouveau parking', () => {
  const entree = (o: Partial<EntreeOSM>): EntreeOSM => ({ lat: LAT + m(17), lon: LON, ref: `node/${++n}`, hauteur: null, voies: [], ...o });

  it('reprend les entrées d’OSM qui portent son nom ; la plus basse l’emporte (Montholon)', () => {
    const r = rapprocher([], [fiche({ nom: 'Montholon' })], [
      entree({ nom: 'Montholon', hauteur: 1.85 }),
      entree({ nom: 'Lutèce', hauteur: 1.7 }),
      entree({ hauteur: 1.6 }),
      entree({ nom: 'Montholon', hauteur: 1.5, lat: LAT + m(400) }),
    ]);
    const [p] = r.parkings;
    expect(p.entrees.map((e) => e.hauteur)).toEqual([1.85]);
    expect(p.entrees[0]).not.toHaveProperty('voies');
    expect(p).not.toHaveProperty('abonnes');
    expect(p).not.toHaveProperty('hauteurs');
    expect(evaluerAcces(p, 1870).statut).toBe('rouge');
  });
  it('une sortie d’après son nom n’est pas proposée comme entrée', () => {
    const [p] = rapprocher([], [fiche({ nom: 'Foch' })], [entree({ nom: 'Foch' }), entree({ nom: 'Sortie Foch', sortieTaguee: true })]).parkings;
    expect(p.entrees.map((e) => e.nom)).toEqual(['Foch']);
    expect(p.sorties?.map((e) => e.nom)).toEqual(['Sortie Foch']);
  });
  it('hauteur de plus de 2 m : peut-être une partie du parking seulement', () => {
    expect(hauteurPeutEtrePartielle({ type: 'couvert', hauteur: h(2.3, 'paris') })).toBe(true);
    expect(hauteurPeutEtrePartielle({ type: 'couvert', hauteur: h(1.9, 'paris') })).toBe(false);
  });
  it('public d’après la ville : ni « accès non précisé », ni « clientèle »', () => {
    const p = rapprocher([osm({ nom: 'Parking' })], [fiche()]).parkings[0];
    const seul = osm({ nom: 'Parking' });
    const vide = { nom: false, exploitant: false, tarif: false, hauteur: false };
    const signaux = new Map([
      [p.sources[0].ref, { ref: p.sources[0].ref, date: null, access: 'customers', renseigne: vide }],
      [seul.sources[0].ref, { ref: seul.sources[0].ref, date: null, renseigne: vide }],
    ]);
    poserAcces([p, seul], new Map(), signaux, '2026-12-31');
    expect(p.restriction).toBeUndefined();
    expect(p.accesNonPrecise).toBeUndefined();
    expect(seul.accesNonPrecise).toBe(true);
  });
});
