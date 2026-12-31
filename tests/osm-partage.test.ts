import { describe, expect, it } from 'vitest';
import { SERVEUR_TEST } from '../src/lib/osm/config.ts';
import type { JetonOsm } from '../src/lib/osm/connexion.ts';
import {
  echapperXml,
  ErreurOsm,
  lireGroupe,
  lireObjet,
  lireRef,
  xmlGroupe,
  xmlObjet,
  type ObjetOsm,
} from '../src/lib/osm/api.ts';
import {
  aUneHauteur,
  autresHauteurs,
  ciblesPartage,
  differe,
  erreurCommentaire,
  erreurSaisie,
  etiquettesGroupe,
  lireSaisie,
  objetAvecHauteur,
  phraseProposee,
  valeurMaxheight,
  verifierRelecture,
  type Cible,
} from '../src/lib/osm/partage.ts';
import { envoyerHauteur, messageErreur, verifierEnvoi, type EnvoiIncertain, type Journal } from '../src/lib/osm/envoi.ts';
import { chargerParkingsTest, parkingDeTest } from '../src/lib/osm/parkingsTest.ts';
import type { Parking } from '../src/lib/model.ts';

const API = 'https://master.apis.dev.openstreetmap.org/api/0.6';
const JETON: JetonOsm = { valeur: 'jeton-1', droits: 'write_api', serveur: SERVEUR_TEST.url, obtenuLe: '' };

const entree = (champs: Partial<ObjetOsm> = {}): ObjetOsm => ({
  type: 'node',
  id: 101,
  version: 3,
  changeset: 50,
  lat: 44.8375,
  lon: -0.58,
  tags: { amenity: 'parking_entrance', parking: 'underground', name: 'Rue & « Judaïque »' },
  ...champs,
});

const parkingOsm = (champs: Partial<ObjetOsm> = {}): ObjetOsm => ({
  type: 'way',
  id: 200,
  version: 7,
  changeset: 60,
  nodes: [1, 2, 3, 1],
  tags: { amenity: 'parking', parking: 'multi-storey', name: 'Silo', fee: 'yes' },
  ...champs,
});

const parking = (champs: Partial<Parking> = {}): Parking => ({
  id: 'bm:1',
  nom: 'Parking Victoire',
  lat: 44.83,
  lon: -0.57,
  type: 'souterrain',
  hauteur: { std: 1.9, max: null, source: 'bordeaux-metropole' },
  entrees: [
    { lat: 44.831, lon: -0.571, ref: 'node/101', hauteur: null },
    { lat: 44.832, lon: -0.572, ref: 'node/102', hauteur: 2.1, nom: 'Rue Elie Gintrac' },
  ],
  sorties: [{ lat: 44.833, lon: -0.573, ref: 'node/103', hauteur: 1.85 }],
  sources: [
    { id: 'bordeaux-metropole', ref: 'CUBPK1', date: null },
    { id: 'osm', ref: 'way/200', date: null },
  ],
  ...champs,
});

const json = (corps: unknown, status = 200) => new Response(JSON.stringify(corps), { status });
const texte = (t: string, status = 200) => new Response(t, { status });

type Reponse = Response | Error | ((init?: RequestInit) => Response | Error);

/** Faux serveur : une réponse par « MÉTHODE adresse », dans l'ordre des appels, et la liste des appels */
function fauxServeur(routes: Record<string, Reponse | Reponse[]>) {
  const appels: { cle: string; init?: RequestInit }[] = [];
  const restants = new Map(Object.entries(routes).map(([k, v]) => [k, Array.isArray(v) ? [...v] : [v]]));
  const f = (async (url: string | URL | Request, init?: RequestInit) => {
    const cle = `${init?.method ?? 'GET'} ${String(url).replace(API, '')}`;
    appels.push({ cle, init });
    const file = restants.get(cle);
    if (!file?.length) throw new Error(`Appel inattendu : ${cle}`);
    const r = file.length > 1 ? file.shift()! : file[0];
    const v = typeof r === 'function' ? r(init) : r;
    if (v instanceof Error) throw v;
    return v.clone();
  }) as typeof fetch;
  return { f, appels, cles: () => appels.map((a) => a.cle) };
}

const lecture = (o: ObjetOsm) => json({ version: '0.6', elements: [o] });

function journalMemoire() {
  const etat: { envoi: EnvoiIncertain | null; notes: EnvoiIncertain[] } = { envoi: null, notes: [] };
  const journal: Journal = {
    noter: async (e) => {
      etat.envoi = e;
      etat.notes.push(e);
    },
    effacer: async () => {
      etat.envoi = null;
    },
  };
  return { journal, etat };
}

const cibleEntree: Cible = { ref: 'node/101', genre: 'entree', libelle: 'Entrée 1', lat: 44.831, lon: -0.571 };

describe('API : références et XML', () => {
  it('lit une référence OSM', () => {
    expect(lireRef('node/12')).toEqual({ type: 'node', id: 12 });
    expect(lireRef('relation/3')).toEqual({ type: 'relation', id: 3 });
    expect(lireRef('CUBPK1')).toBeNull();
    expect(lireRef('node/12a')).toBeNull();
  });

  it('échappe les caractères spéciaux et garde les retours à la ligne', () => {
    expect(echapperXml(`a&b<c>"d"'e'\nf\tg`)).toBe('a&amp;b&lt;c&gt;&quot;d&quot;&apos;e&apos;&#10;f&#9;g');
  });

  it('reprend tout le nœud : coordonnées, version, toutes les étiquettes', () => {
    const xml = xmlObjet(entree({ tags: { ...entree().tags, maxheight: '1.9' } }), 999);
    expect(xml).toBe(
      '<?xml version="1.0" encoding="UTF-8"?><osm><node id="101" version="3" changeset="999" lat="44.8375000" lon="-0.5800000">' +
        '<tag k="amenity" v="parking_entrance"/><tag k="parking" v="underground"/>' +
        '<tag k="name" v="Rue &amp; « Judaïque »"/><tag k="maxheight" v="1.9"/></node></osm>',
    );
  });

  it('reprend les nœuds d’un chemin dans l’ordre', () => {
    expect(xmlObjet(parkingOsm(), 5)).toContain('<way id="200" version="7" changeset="5"><nd ref="1"/><nd ref="2"/><nd ref="3"/><nd ref="1"/><tag k="amenity"');
  });

  it('reprend les membres d’une relation dans l’ordre', () => {
    const rel: ObjetOsm = {
      type: 'relation',
      id: 9,
      version: 2,
      changeset: 1,
      members: [
        { type: 'way', ref: 1, role: 'outer' },
        { type: 'way', ref: 2, role: 'inner' },
      ],
      tags: { type: 'multipolygon', amenity: 'parking' },
    };
    expect(xmlObjet(rel, 5)).toContain('<member type="way" ref="1" role="outer"/><member type="way" ref="2" role="inner"/>');
  });

  it('refuse un objet incomplet plutôt que d’envoyer un objet abîmé', () => {
    expect(() => xmlObjet(parkingOsm({ nodes: [] }), 5)).toThrow();
    expect(() => xmlObjet(entree({ lat: undefined }), 5)).toThrow();
  });

  it('écrit les étiquettes du groupe', () => {
    expect(xmlGroupe({ comment: 'Ajout', source: 'survey' })).toBe(
      '<?xml version="1.0" encoding="UTF-8"?><osm><changeset><tag k="comment" v="Ajout"/><tag k="source" v="survey"/></changeset></osm>',
    );
  });

  it('relit un objet sans cache et sans jeton', async () => {
    const s = fauxServeur({ 'GET /node/101.json': lecture(entree()) });
    expect(await lireObjet(SERVEUR_TEST, 'node/101', s.f)).toEqual(entree());
    expect(s.appels[0].init?.cache).toBe('no-store');
    expect(s.appels[0].init?.headers).toBeUndefined();
  });

  it('signale un objet supprimé et le réseau absent', async () => {
    await expect(lireObjet(SERVEUR_TEST, 'node/101', fauxServeur({ 'GET /node/101.json': texte('', 410) }).f)).rejects.toMatchObject({ statut: 410 });
    await expect(lireObjet(SERVEUR_TEST, 'node/101', fauxServeur({ 'GET /node/101.json': new TypeError('x') }).f)).rejects.toMatchObject({ statut: null });
  });

  it('relit le pseudo dans le groupe', async () => {
    const s = fauxServeur({ 'GET /changeset/77.json': json({ changeset: { id: 77, user: 'contributeur-test', open: false, tags: { comment: 'x' } } }) });
    expect(await lireGroupe(SERVEUR_TEST, 77, s.f)).toEqual({ id: 77, user: 'contributeur-test', open: false, tags: { comment: 'x' } });
  });
});

describe('où va la hauteur', () => {
  it('parking avec entrées : seulement les entrées, jamais les sorties ni le parking', () => {
    const c = ciblesPartage(parking());
    expect(c.map((x) => [x.ref, x.genre, x.libelle])).toEqual([
      ['node/101', 'entree', 'Entrée 1'],
      ['node/102', 'entree', 'Entrée « Rue Elie Gintrac »'],
    ]);
  });

  it('signale une entrée au sens douteux', () => {
    const p = parking({ entrees: [{ lat: 1, lon: 2, ref: 'node/101', aVerifier: true }] });
    expect(ciblesPartage(p)).toEqual([{ ref: 'node/101', genre: 'entree', libelle: 'Entrée', lat: 1, lon: 2, aVerifier: true }]);
  });

  it('parking sans entrée : l’objet parking d’OSM', () => {
    const c = ciblesPartage(parking({ entrees: [], sorties: [] }));
    expect(c).toEqual([{ ref: 'way/200', genre: 'parking', libelle: 'Parking', lat: 44.83, lon: -0.57 }]);
  });

  it('parking connu de Bordeaux Métropole seul, sans entrée : rien, on ne crée jamais d’objet', () => {
    expect(ciblesPartage(parking({ entrees: [], sources: [{ id: 'bordeaux-metropole', ref: 'CUBPK1', date: null }] }))).toEqual([]);
  });

  it('parking connu de Bordeaux Métropole seul mais avec une entrée OSM : l’entrée', () => {
    const p = parking({ entrees: [{ lat: 1, lon: 2, ref: 'node/9', hauteur: null }], sources: [{ id: 'bordeaux-metropole', ref: 'X', date: null }] });
    expect(ciblesPartage(p).map((c) => c.ref)).toEqual(['node/9']);
  });
});

describe('autres hauteurs du même parking', () => {
  it('montre le parking, les autres entrées et les sorties, avec leur source', () => {
    expect(autresHauteurs(parking(), cibleEntree)).toEqual([
      { libelle: 'Parking', hauteur: 1.9, source: 'bordeaux-metropole' },
      { libelle: 'Entrée « Rue Elie Gintrac »', hauteur: 2.1, source: 'osm' },
      { libelle: 'Sortie', hauteur: 1.85, source: 'osm' },
    ]);
  });

  it('jamais la correction de l’utilisateur', () => {
    const p = parking({ hauteur: { std: 2, max: null, source: 'utilisateur' }, entrees: [], sorties: [] });
    expect(autresHauteurs(p, cibleEntree)).toEqual([]);
  });

  it('avertit si une hauteur diffère, au centimètre', () => {
    expect(differe(1.9, 190)).toBe(false);
    expect(differe(1.9, 191)).toBe(true);
    expect(differe(2.1, 190)).toBe(true);
  });
});

describe('saisie et valeur', () => {
  it('lit des centimètres, ou des mètres sous 10', () => {
    expect(lireSaisie('190')).toBe(190);
    expect(lireSaisie('190,5')).toBe(190.5);
    expect(lireSaisie('1,90')).toBe(190);
    expect(lireSaisie('2.05')).toBe(205);
    expect(lireSaisie('')).toBeNull();
    expect(lireSaisie('abc')).toBeNull();
  });

  it('refuse une hauteur absente ou invraisemblable', () => {
    expect(erreurSaisie(null)).toMatch(/Indique/);
    expect(erreurSaisie(80)).toMatch(/entre 120 et 600/);
    expect(erreurSaisie(190)).toBeNull();
  });

  it('écrit des mètres avec un point, au centimètre près', () => {
    expect(valeurMaxheight(190)).toBe('1.9');
    expect(valeurMaxheight(205)).toBe('2.05');
    expect(valeurMaxheight(200)).toBe('2');
    expect(valeurMaxheight(207)).toBe('2.07');
    expect(valeurMaxheight(190.4)).toBe('1.9');
    expect(() => valeurMaxheight(50)).toThrow();
  });
});

describe('commentaire et groupe', () => {
  it('exige un commentaire', () => {
    expect(erreurCommentaire('  ')).toMatch(/Écris un commentaire/);
    expect(erreurCommentaire('x'.repeat(256))).toMatch(/255/);
    expect(erreurCommentaire('Ajout')).toBeNull();
  });

  it('propose une phrase, sans la remplir d’office', () => {
    expect(phraseProposee(cibleEntree, 'Parking Victoire', 190)).toBe(
      'Ajout de la hauteur maximale (1,90 m) lue sur place, sur le panneau à l’entrée du parking Parking Victoire',
    );
    expect(phraseProposee({ ...cibleEntree, genre: 'parking' }, 'Parking', 205)).toBe(
      'Ajout de la hauteur maximale (2,05 m) lue sur place, sur le panneau au parking',
    );
    expect(phraseProposee(cibleEntree, 'x'.repeat(300), 190)).toHaveLength(255);
  });

  it('étiquettes du groupe : commentaire, source=survey, nom de l’appli', () => {
    expect(etiquettesGroupe('  Ajout  ', '0.8.0')).toEqual({ comment: 'Ajout', created_by: 'Portik 0.8.0', source: 'survey' });
    expect(() => etiquettesGroupe('', '0.8.0')).toThrow();
  });
});

describe('relecture avant l’envoi', () => {
  it('laisse passer le même objet, toujours sans hauteur', () => {
    expect(verifierRelecture(entree(), entree(), 'entree')).toBeNull();
  });

  it('s’arrête si une hauteur est apparue, quelle qu’elle soit', () => {
    expect(verifierRelecture(entree(), entree({ version: 4, tags: { amenity: 'parking_entrance', maxheight: '2' } }), 'entree')).toEqual({
      raison: 'deja',
      valeurs: [['maxheight', '2']],
    });
    expect(aUneHauteur({ 'maxheight:physical': '1.8' })).toBe(true);
    expect(aUneHauteur({ maxheight: 'default' })).toBe(true);
    expect(aUneHauteur({ 'maxheight:signed': 'no' })).toBe(true);
    expect(aUneHauteur({ maxweight: '3.5' })).toBe(false);
  });

  it('s’arrête si l’objet n’est plus une entrée ou un parking', () => {
    expect(verifierRelecture(entree(), entree({ tags: { barrier: 'gate' } }), 'entree')).toEqual({ raison: 'type' });
    expect(verifierRelecture(parkingOsm(), parkingOsm(), 'entree')).toEqual({ raison: 'type' });
    expect(verifierRelecture(parkingOsm(), parkingOsm(), 'parking')).toBeNull();
  });

  it('s’arrête si quelqu’un a modifié l’objet depuis l’affichage', () => {
    expect(verifierRelecture(entree(), entree({ version: 4 }), 'entree')).toEqual({ raison: 'modifie' });
  });

  it('ajoute maxheight, sans rien toucher d’autre ni rien écraser', () => {
    const o = objetAvecHauteur(entree(), '1.9');
    expect(o).toEqual({ ...entree(), tags: { ...entree().tags, maxheight: '1.9' } });
    expect(() => objetAvecHauteur(entree({ tags: { maxheight: 'none' } }), '1.9')).toThrow();
  });
});

describe('envoi', () => {
  const base = (requete: typeof fetch, journal: Journal) => ({
    serveur: SERVEUR_TEST,
    jeton: JETON,
    affiche: entree(),
    genre: 'entree' as const,
    valeur: '1.9',
    commentaire: 'Ajout de la hauteur lue sur place',
    versionAppli: '0.8.0',
    journal,
    maintenant: () => new Date('2026-12-26T10:00:00Z'),
    requete,
  });

  it('relit, ouvre le groupe, envoie l’objet relu avec maxheight, ferme, relit le pseudo', async () => {
    const s = fauxServeur({
      'GET /node/101.json': lecture(entree()),
      'PUT /changeset/create': texte('777'),
      'PUT /node/101': texte('4'),
      'PUT /changeset/777/close': texte(''),
      'GET /changeset/777.json': json({ changeset: { id: 777, user: 'contributeur-test', open: false } }),
    });
    const { journal, etat } = journalMemoire();
    expect(await envoyerHauteur(base(s.f, journal))).toEqual({ type: 'envoye', groupe: 777, version: 4, pseudo: 'contributeur-test' });
    expect(s.cles()).toEqual(['GET /node/101.json', 'PUT /changeset/create', 'PUT /node/101', 'PUT /changeset/777/close', 'GET /changeset/777.json']);

    const [, creation, envoi, fermeture] = s.appels;
    expect(creation.init?.headers).toMatchObject({ Authorization: 'Bearer jeton-1', 'Content-Type': 'text/xml; charset=utf-8' });
    expect(creation.init?.body).toBe(
      xmlGroupe({ comment: 'Ajout de la hauteur lue sur place', created_by: 'Portik 0.8.0', source: 'survey' }),
    );
    expect(envoi.init?.body).toBe(xmlObjet({ ...entree(), tags: { ...entree().tags, maxheight: '1.9' } }, 777));
    expect(fermeture.init?.headers).toMatchObject({ Authorization: 'Bearer jeton-1' });
    // Journal noté pendant l'envoi de l'objet, puis effacé
    expect(etat.notes).toEqual([{ ref: 'node/101', valeur: '1.9', groupe: 777, serveur: SERVEUR_TEST.url, le: '2026-12-26T10:00:00.000Z' }]);
    expect(etat.envoi).toBeNull();
  });

  it('pseudo illisible : l’envoi reste réussi', async () => {
    const s = fauxServeur({
      'GET /node/101.json': lecture(entree()),
      'PUT /changeset/create': texte('777'),
      'PUT /node/101': texte('4'),
      'PUT /changeset/777/close': new TypeError('x'),
      'GET /changeset/777.json': new TypeError('x'),
    });
    expect(await envoyerHauteur(base(s.f, journalMemoire().journal))).toEqual({ type: 'envoye', groupe: 777, version: 4, pseudo: null });
  });

  it('hauteur apparue à la relecture : arrêt, rien n’est ouvert ni envoyé', async () => {
    const relu = entree({ version: 4, tags: { ...entree().tags, maxheight: '2' } });
    const s = fauxServeur({ 'GET /node/101.json': lecture(relu) });
    const r = await envoyerHauteur(base(s.f, journalMemoire().journal));
    expect(r).toEqual({ type: 'arrete', arret: { raison: 'deja', valeurs: [['maxheight', '2']] }, relu });
    expect(s.cles()).toEqual(['GET /node/101.json']);
  });

  it('objet modifié depuis l’affichage : arrêt, à confirmer de nouveau', async () => {
    const s = fauxServeur({ 'GET /node/101.json': lecture(entree({ version: 5 })) });
    const r = await envoyerHauteur(base(s.f, journalMemoire().journal));
    expect(r).toMatchObject({ type: 'arrete', arret: { raison: 'modifie' } });
    expect(s.cles()).toEqual(['GET /node/101.json']);
  });

  it('objet supprimé : arrêt', async () => {
    const s = fauxServeur({ 'GET /node/101.json': texte('', 410) });
    expect(await envoyerHauteur(base(s.f, journalMemoire().journal))).toEqual({ type: 'arrete', arret: { raison: 'supprime' }, relu: null });
  });

  it('pas de réseau à la relecture ou à l’ouverture : rien n’est modifié, aucun renvoi', async () => {
    const s1 = fauxServeur({ 'GET /node/101.json': new TypeError('x') });
    expect(await envoyerHauteur(base(s1.f, journalMemoire().journal))).toEqual({ type: 'refuse', message: messageErreur(new ErreurOsm(null, '')) });
    const s2 = fauxServeur({ 'GET /node/101.json': lecture(entree()), 'PUT /changeset/create': new TypeError('x') });
    const { journal, etat } = journalMemoire();
    expect(await envoyerHauteur(base(s2.f, journal))).toMatchObject({ type: 'refuse' });
    expect(s2.cles()).toEqual(['GET /node/101.json', 'PUT /changeset/create']);
    expect(etat.notes).toEqual([]);
  });

  it('conflit de version (409) : arrêt, groupe fermé, aucun renvoi', async () => {
    const s = fauxServeur({
      'GET /node/101.json': lecture(entree()),
      'PUT /changeset/create': texte('777'),
      'PUT /node/101': texte('Version mismatch: Provided 3, server had: 4 of Node 101', 409),
      'PUT /changeset/777/close': texte(''),
    });
    const { journal, etat } = journalMemoire();
    expect(await envoyerHauteur(base(s.f, journal))).toEqual({ type: 'arrete', arret: { raison: 'modifie' }, relu: null });
    expect(s.cles()).toEqual(['GET /node/101.json', 'PUT /changeset/create', 'PUT /node/101', 'PUT /changeset/777/close']);
    expect(etat.envoi).toBeNull();
  });

  it('connexion révoquée (401) : refus expliqué', async () => {
    const s = fauxServeur({ 'GET /node/101.json': lecture(entree()), 'PUT /changeset/create': texte('', 401) });
    expect(await envoyerHauteur(base(s.f, journalMemoire().journal))).toEqual({ type: 'refuse', message: expect.stringMatching(/reconnecte-toi/) });
  });

  it('coupure pendant l’envoi de l’objet : doute noté dans le journal, aucun renvoi', async () => {
    const s = fauxServeur({
      'GET /node/101.json': lecture(entree()),
      'PUT /changeset/create': texte('777'),
      'PUT /node/101': new TypeError('Failed to fetch'),
      'PUT /changeset/777/close': new TypeError('Failed to fetch'),
    });
    const { journal, etat } = journalMemoire();
    expect(await envoyerHauteur(base(s.f, journal))).toMatchObject({ type: 'incertain', groupe: 777 });
    expect(s.cles().filter((c) => c === 'PUT /node/101')).toHaveLength(1);
    expect(etat.envoi).toMatchObject({ ref: 'node/101', valeur: '1.9', groupe: 777 });
  });

  it('refuse un commentaire vide avant tout appel', async () => {
    const s = fauxServeur({});
    await expect(envoyerHauteur({ ...base(s.f, journalMemoire().journal), commentaire: ' ' })).rejects.toThrow(/commentaire/);
    expect(s.appels).toHaveLength(0);
  });
});

describe('vérification d’un envoi incertain (relecture seule)', () => {
  const doute: EnvoiIncertain = { ref: 'node/101', valeur: '1.9', groupe: 777, serveur: SERVEUR_TEST.url, le: '' };

  it('la hauteur envoyée est là : envoyé', async () => {
    const relu = entree({ version: 4, changeset: 777, tags: { ...entree().tags, maxheight: '1.9' } });
    const s = fauxServeur({ 'GET /node/101.json': lecture(relu) });
    expect(await verifierEnvoi(SERVEUR_TEST, doute, s.f)).toEqual({ etat: 'envoye', relu });
    expect(s.cles()).toEqual(['GET /node/101.json']);
  });

  it('toujours sans hauteur : non envoyé', async () => {
    const s = fauxServeur({ 'GET /node/101.json': lecture(entree()) });
    expect((await verifierEnvoi(SERVEUR_TEST, doute, s.f)).etat).toBe('non-envoye');
  });

  it('une autre hauteur : rien n’est écrasé', async () => {
    const s = fauxServeur({ 'GET /node/101.json': lecture(entree({ tags: { maxheight: '2.1' } })) });
    expect((await verifierEnvoi(SERVEUR_TEST, doute, s.f)).etat).toBe('autre');
  });

  it('toujours le réseau absent : erreur, à réessayer plus tard', async () => {
    await expect(verifierEnvoi(SERVEUR_TEST, doute, fauxServeur({ 'GET /node/101.json': new TypeError('x') }).f)).rejects.toMatchObject({ statut: null });
  });
});

describe('parkings de test', () => {
  const noeud = (id: number, lat: number, lon: number, tags: Record<string, string> = {}): ObjetOsm => ({
    type: 'node',
    id,
    version: 1,
    changeset: 1,
    lat,
    lon,
    tags,
  });

  it('parking dessiné en contour : centre, entrées tirées de ses nœuds', () => {
    const elements = [
      noeud(1, 44.0, -0.5),
      noeud(2, 44.0, -0.4, { amenity: 'parking_entrance', maxheight: '2.1', name: 'Nord' }),
      noeud(3, 44.2, -0.4, { amenity: 'parking_entrance' }),
      parkingOsm({ nodes: [1, 2, 3, 1], tags: { amenity: 'parking', parking: 'underground', name: 'Portik test B' } }),
    ];
    const p = parkingDeTest('way/200', elements)!;
    expect(p).toMatchObject({ id: 'osm-test:way/200', nom: 'TEST · Portik test B', type: 'souterrain', hauteur: null });
    expect(p.lat).toBeCloseTo(44.0667, 3);
    expect(p.lon).toBeCloseTo(-0.4333, 3);
    expect(p.entrees).toEqual([
      { lat: 44.0, lon: -0.4, hauteur: 2.1, ref: 'node/2', nom: 'Nord' },
      { lat: 44.2, lon: -0.4, hauteur: null, ref: 'node/3' },
    ]);
    expect(p.sources).toEqual([{ id: 'osm', ref: 'way/200', date: null }]);
  });

  it('parking dessiné en point, avec sa hauteur', () => {
    const p = parkingDeTest('node/5', [noeud(5, 44.8, -0.6, { amenity: 'parking', maxheight: '1.9' })])!;
    expect(p).toMatchObject({ id: 'osm-test:node/5', lat: 44.8, lon: -0.6, entrees: [], hauteur: { std: 1.9, source: 'osm' } });
  });

  it('ignore ce qui n’est pas un parking', () => {
    expect(parkingDeTest('node/5', [noeud(5, 44.8, -0.6, { amenity: 'cafe' })])).toBeNull();
    expect(parkingDeTest('node/6', [noeud(5, 44.8, -0.6, { amenity: 'parking' })])).toBeNull();
  });

  it('lit les parkings sur le serveur de test et ignore un objet introuvable', async () => {
    const s = fauxServeur({
      'GET /node/5.json': lecture(noeud(5, 44.8, -0.6, { amenity: 'parking', name: 'A' })),
      'GET /way/200/full.json': texte('', 404),
    });
    const liste = await chargerParkingsTest(SERVEUR_TEST, ['node/5', 'way/200'], s.f);
    expect(liste.map((p) => p.nom)).toEqual(['TEST · A']);
  });
});
