import { describe, expect, it } from 'vitest';
import {
  estAccueil,
  genreDePage,
  genrePublie,
  observerErreur,
  observerStatut,
  plusMontre,
  recent,
  suivre,
  visiteAnormale,
  type Observation,
  type SuiviLien,
} from '../scripts/liens/regles.ts';
import { lireVilles } from '../scripts/liens/villes.ts';

const L1 = '2027-01-04', L2 = '2027-01-11', L3 = '2027-01-18';
const mort: Observation = { etat: 'mort' };
const vivant: Observation = { etat: 'vivant', genre: 'tarifs' };
/** Visites successives, une par lundi */
const suite = (...o: Observation[]) => o.reduce<SuiviLien | undefined>((s, x, i) => suivre(s, x, [L1, L2, L3][i]), undefined)!;

describe('ce que dit une réponse', () => {
  it('404 et 410 : mort ; site qui refuse les robots ou en panne : pas mort', () => {
    expect([404, 410].map(observerStatut)).toEqual(['mort', 'mort']);
    expect([401, 403, 405, 429].map(observerStatut)).toEqual(['bloque', 'bloque', 'bloque', 'bloque']);
    expect([500, 503].map(observerStatut)).toEqual(['indecis', 'indecis']);
    expect(observerStatut(200)).toBe('vivant');
  });
  it('nom de site inexistant : mort ; délai, certificat, panne passagère du DNS : on ne sait pas', () => {
    expect(observerErreur('ENOTFOUND')).toBe('mort');
    for (const code of ['EAI_AGAIN', 'ETIMEDOUT', 'UNABLE_TO_VERIFY_LEAF_SIGNATURE', undefined]) expect(observerErreur(code)).toBe('indecis');
  });
});

describe('deux semaines de suite', () => {
  it('mort une fois : plus de bouton, lien gardé ; la semaine suivante aussi : lien retiré', () => {
    for (const s of [suite(mort), suite(vivant, mort)]) {
      expect(genrePublie(s)).toBe('mort');
      expect(s.confirme).toBeUndefined();
    }
    expect(suite(mort, mort)).toMatchObject({ etat: 'mort', confirme: true });
    expect(genrePublie(suite(mort, mort))).toBe('mort');
  });
  it('mort une fois, puis la page remarche : le bouton revient', () => {
    expect(genrePublie(suite(mort, vivant))).toBe('tarifs');
    expect(genrePublie(suite(mort, { etat: 'bloque' }))).toBe('site');
  });
  it('mort une fois, puis une panne : le bouton ne revient pas, et le lien n’est pas retiré', () => {
    const s = suite(mort, { etat: 'indecis' });
    expect(plusMontre(s)).toBe(true);
    expect(s.confirme).toBeUndefined();
    expect(genrePublie(suite(mort, { etat: 'indecis' }, vivant))).toBe('tarifs');
  });
  it('panne sans mort avant : le bouton reste', () => {
    expect(genrePublie(suite({ etat: 'indecis' }))).toBe('site');
    expect(genrePublie(suite(vivant, { etat: 'indecis' }))).toBe('tarifs');
  });
  it('deux générations à la main dans la même semaine ne comptent pas pour deux', () => {
    expect(suivre(suivre(undefined, mort, L1), mort, '2027-01-06').confirme).toBeUndefined();
  });
  it('une autre réponse entre les deux rompt la série', () => {
    for (const o of [vivant, { etat: 'bloque' }, { etat: 'indecis' }] as Observation[]) expect(suite(mort, o, mort).confirme).toBeUndefined();
  });
  it('retiré : une panne n’y change rien, une réponse du site le ramène', () => {
    expect(suite(mort, mort, { etat: 'indecis' }).confirme).toBe(true);
    expect(genrePublie(suite(mort, mort, { etat: 'indecis' }))).toBe('mort');
    expect(genrePublie(suite(mort, mort, vivant))).toBe('tarifs');
    expect(genrePublie(suite(mort, mort, { etat: 'bloque' }))).toBe('site');
  });
  it('robots refusés : le lien reste, avec ce qu’on en savait', () => {
    expect(genrePublie(suite(vivant, { etat: 'bloque' }, { etat: 'bloque' }))).toBe('tarifs');
    expect(genrePublie(suite({ etat: 'bloque' }))).toBe('site');
  });
  it('la raison n’est gardée que pour la dernière visite', () => {
    expect(suite({ ...mort, detail: 'HTTP 404' }).detail).toBe('HTTP 404');
    expect(suite({ ...mort, detail: 'HTTP 404' }, vivant).detail).toBeUndefined();
  });
  it('pas de nouvelle visite avant une semaine', () => {
    expect(recent(suite(vivant), '2027-01-06')).toBe(true);
    expect(recent(suite(vivant), L2)).toBe(false);
    expect(recent(undefined, L1)).toBe(false);
  });
  it('presque rien ne répond : c’est notre réseau, la visite ne compte pas', () => {
    const n = (nb: number, o: Observation) => Array.from({ length: nb }, () => o);
    expect(visiteAnormale([...n(60, mort), ...n(40, vivant)])).toBe(true);
    expect(visiteAnormale([...n(20, mort), ...n(80, vivant)])).toBe(false);
  });
});

describe('des tarifs, ou seulement le site', () => {
  const page = '<h1>Parking de la Gare</h1><p>Tarifs : 1 h&nbsp;: 2,40&nbsp;&euro;</p>';
  it('page d’accueil', () => {
    for (const u of ['https://a.fr', 'https://a.fr/', 'https://a.fr/fr/', 'https://a.fr/fr-FR/', 'https://a.fr/index.php']) expect(estAccueil(u)).toBe(true);
    for (const u of ['https://a.fr/parkings/', 'https://a.fr/?article35', 'https://a.fr/fr/gare']) expect(estAccueil(u)).toBe(false);
  });
  it('des montants et le mot tarif, sur la page d’un parking', () => {
    expect(genreDePage('https://a.fr/parkings/gare', page)).toBe('tarifs');
    expect(genreDePage('https://a.fr/parkings/gare', '<h1>Parking de la Gare</h1><p>Nos tarifs</p>')).toBe('site');
    expect(genreDePage('https://a.fr/bus', '<p>Tarif du ticket : 1,60 €</p>')).toBe('site');
    expect(genreDePage('https://a.fr/parkings/gare', '<h1>Parking</h1><script>prix = "2 €" // tarif</script>')).toBe('site');
  });
  it('renvoyé à l’accueil : « Site du parking », même si un montant y figure', () => {
    expect(genreDePage('https://a.fr/', page)).toBe('site');
  });
});

describe('communes', () => {
  it('lit la réponse, sans les points introuvables', () => {
    const csv = 'id,lat,lon,result_city\nosm:way/1,46.58,0.34,Poitiers\nosm:node/2,45,3,\nbm:3,44.8,-0.6,"Ville, avec virgule"\n';
    expect([...lireVilles(csv)]).toEqual([['osm:way/1', 'Poitiers'], ['bm:3', 'Ville, avec virgule']]);
  });
});
