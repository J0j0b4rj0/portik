import { describe, expect, it, vi } from 'vitest';
import { adresseEvidente, chercherAdresses, lieuDAdresse, lireAdresses, texteCherchable, urlRecherche } from '../src/lib/adresses.ts';
import { departARetenir } from '../src/lib/carreaux.ts';
import type { Lieu } from '../src/lib/lieu.ts';

const POITIERS: Lieu = { type: 'ville', nom: 'Poitiers', detail: 'Vienne (86)', lat: 46.58, lon: 0.341 };
/** Résultat comme le service les donne (relevé du 2026-12-30) */
const f = (name: string, postcode: string, city: string, x: Record<string, unknown> = {}, lon = 0.339189, lat = 46.579672) => ({
  type: 'Feature',
  geometry: { type: 'Point', coordinates: [lon, lat] },
  properties: { label: `${name} ${postcode} ${city}`, name, postcode, city, depcode: postcode.slice(0, 2), type: 'housenumber', score: 0.97, ...x },
});
const rep = (...features: unknown[]) => ({ type: 'FeatureCollection', features });

describe('texte et requête', () => {
  it('de 3 à 200 caractères, en commençant par une lettre ou un chiffre', () => {
    expect(texteCherchable('  10  rue Carnot ')).toBe('10 rue Carnot');
    expect(texteCherchable('« École')).toBe('École');
    expect(texteCherchable('10')).toBeNull();
    expect(texteCherchable('a'.repeat(300))).toHaveLength(200);
  });

  it('la ville choisie, et rien d’autre', () => {
    expect(urlRecherche('10 rue Carnot', null)).toBe('https://data.geopf.fr/geocodage/search?q=10+rue+Carnot&limit=6');
    expect(urlRecherche('10 rue Carnot', POITIERS)).toContain('&lat=46.58&lon=0.341');
  });
});

describe('lireAdresses', () => {
  it('les adresses de la ville choisie d’abord, puis l’ordre du service', () => {
    const r = rep(f('10 Rue Carnot', '50100', 'Cherbourg-en-Cotentin'), f('10 Rue Carnot', '93100', 'Montreuil'), f('10 Rue Carnot', '86000', 'Poitiers'));
    expect(lireAdresses(r, '10 rue carnot', POITIERS).map((a) => a.detail)).toEqual(['86000 Poitiers', '50100 Cherbourg-en-Cotentin', '93100 Montreuil']);
    expect(lireAdresses(r, '10 rue carnot', null)[0].detail).toBe('50100 Cherbourg-en-Cotentin');
  });

  it('une ville de même nom ailleurs ne passe pas devant', () => {
    const denis: Lieu = { type: 'ville', nom: 'Saint-Denis', detail: 'Seine-Saint-Denis (93)', lat: 48.936, lon: 2.358 };
    const r = rep(f('Rue A', '11310', 'Saint-Denis'), f('Rue A', '93200', 'Saint-Denis'));
    expect(lireAdresses(r, 'rue a', denis).map((a) => a.detail)).toEqual(['93200 Saint-Denis', '11310 Saint-Denis']);
  });

  it('écarte communes seules, outre-mer, doublons et résultats abîmés', () => {
    const r = rep(f('Poitiers', '86000', 'Poitiers', { type: 'municipality' }), f('Rue A', '97400', 'Saint-Denis'), f('Rue A', '86000', 'Poitiers'), f('Rue A', '86000', 'Poitiers'), { properties: { name: 'X' } });
    expect(lireAdresses(r, 'rue a', null)).toHaveLength(1);
    expect(() => lireAdresses({ message: 'panne' }, 'rue a', null)).toThrow();
  });

  it('prise d’office seulement si elle est seule et sûre', () => {
    const une = lireAdresses(rep(f('10 Rue Carnot', '86000', 'Poitiers')), '10 rue carnot', null);
    expect(adresseEvidente(une)?.nom).toBe('10 Rue Carnot');
    expect(adresseEvidente([...une, ...une])).toBeNull();
    expect(adresseEvidente(lireAdresses(rep(f('Rue Carnot', '86000', 'Poitiers', { score: 0.4 })), 'ru karno', null))).toBeNull();
    // Numéro absent de la base : la rue seule, à confirmer
    const rue = lireAdresses(rep(f('Rue Carnot', '86000', 'Poitiers', { type: 'street' })), '999 rue carnot', null);
    expect(rue[0].sansNumero).toBe(true);
    expect(adresseEvidente(rue)).toBeNull();
  });
});

describe('chercherAdresses', () => {
  const reponse = (corps: unknown, status = 200) => new Response(JSON.stringify(corps), { status });

  it('sans cache, sans cookie ni page d’origine', async () => {
    const envoyer = vi.fn(async () => reponse(rep(f('10 Rue Carnot', '86000', 'Poitiers'))));
    const r = await chercherAdresses('10 rue carnot', null, { envoyer: envoyer as unknown as typeof fetch, enLigne: true });
    expect(r).toMatchObject({ ok: true, adresses: [{ nom: '10 Rue Carnot' }] });
    expect(envoyer).toHaveBeenCalledExactlyOnceWith(expect.any(String), expect.objectContaining({ cache: 'no-store', credentials: 'omit', referrerPolicy: 'no-referrer' }));
  });

  it('hors ligne : rien n’est envoyé', async () => {
    const envoyer = vi.fn();
    expect(await chercherAdresses('10 rue carnot', null, { envoyer, enLigne: false })).toEqual({ ok: false, raison: 'reseau' });
    expect(envoyer).not.toHaveBeenCalled();
  });

  it('service en panne, trop sollicité, réponse illisible ou trop lente', async () => {
    const service = { ok: false, raison: 'service' };
    const essai = (envoyer: () => Promise<Response>) => chercherAdresses('10 rue carnot', null, { envoyer: envoyer as unknown as typeof fetch, enLigne: true, delai: 20 });
    expect(await essai(async () => reponse({}, 503))).toEqual(service);
    expect(await essai(async () => reponse({}, 429))).toEqual(service);
    expect(await essai(async () => new Response('<html>'))).toEqual(service);
    expect(await essai(async () => reponse({ message: 'oups' }))).toEqual(service);
    expect(await essai(async () => Promise.reject(new TypeError('Failed to fetch')))).toEqual(service);
    const lente = (_: string, o: RequestInit) => new Promise<Response>((_ok, ko) => o.signal!.addEventListener('abort', () => ko(o.signal!.reason)));
    expect(await essai(lente as unknown as () => Promise<Response>)).toEqual(service);
  });
});

describe('dernière zone vue', () => {
  const adresse = lieuDAdresse({ nom: '10 Rue Carnot', detail: '86000 Poitiers', lat: 46.579672, lon: 0.339189, sansNumero: false, score: 1 }, POITIERS);

  it('près d’une adresse cherchée : à 1 km près seulement', () => {
    expect(departARetenir({ lat: 46.579672, lon: 0.339189, zoom: 14.5 }, [adresse])).toEqual({ centre: [0.34, 46.58], zoom: 13 });
  });

  it('ailleurs : exacte', () => {
    expect(departARetenir({ lat: 46.65, lon: 0.339189, zoom: 14.5 }, [adresse])).toEqual({ centre: [0.339189, 46.65], zoom: 14.5 });
  });
});
