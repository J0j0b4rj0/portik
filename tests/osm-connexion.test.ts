import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { adresseRetour, DROITS, SERVEUR_TEST } from '../src/lib/osm/config.ts';
import { auHasard, base64url, defiPkce } from '../src/lib/osm/pkce.ts';
import {
  adresseConnexion,
  adresseNettoyee,
  demandeModeTest,
  DUREE_DEMANDE_MS,
  lireRetour,
  obtenirJeton,
  preparerConnexion,
  refusRetour,
  revoquerJeton,
  type DemandeConnexion,
} from '../src/lib/osm/connexion.ts';

const PAGES = 'https://j0j0b4rj0.github.io/portik/';

const demande = (champs: Partial<DemandeConnexion> = {}): DemandeConnexion => ({
  etat: 'etat-1',
  verificateur: 'dBjftJeZ4CVP-mB92K27uhbUJU1p1r_wW1gFWFOEjXk',
  adresseRetour: PAGES,
  serveur: SERVEUR_TEST.url,
  creeLe: 1_000_000,
  ...champs,
});

/** Faux fetch : garde les requêtes et rend la réponse donnée (ou lève une erreur réseau) */
function fauxFetch(reponse: Response | Error) {
  const appels: { url: string; init: RequestInit | undefined }[] = [];
  const f = (async (url: string | URL | Request, init?: RequestInit) => {
    appels.push({ url: String(url), init });
    if (reponse instanceof Error) throw reponse;
    return reponse;
  }) as typeof fetch;
  return { f, appels, corps: (i = 0) => new URLSearchParams(String(appels[i].init?.body)) };
}

const json = (corps: unknown, status = 200) =>
  new Response(JSON.stringify(corps), { status, headers: { 'Content-Type': 'application/json' } });

describe('adresse de retour', () => {
  it('suit le dossier de l’appli, sans paramètres ni ancre', () => {
    expect(adresseRetour(PAGES)).toBe(PAGES);
    expect(adresseRetour(`${PAGES}index.html`)).toBe(PAGES);
    expect(adresseRetour(`${PAGES}?osm-test#/parametres`)).toBe(PAGES);
    expect(adresseRetour(`${PAGES}?code=abc&state=x`)).toBe(PAGES);
  });

  it('change toute seule avec l’adresse de Portik', () => {
    expect(adresseRetour('https://portik.exemple.fr/')).toBe('https://portik.exemple.fr/');
    expect(adresseRetour('https://portik.exemple.fr/index.html#/liste')).toBe('https://portik.exemple.fr/');
    expect(adresseRetour('http://127.0.0.1:5173/?osm-test')).toBe('http://127.0.0.1:5173/');
  });
});

describe('PKCE', () => {
  it('donne le défi de l’exemple de la RFC 7636', async () => {
    expect(await defiPkce('dBjftJeZ4CVP-mB92K27uhbUJU1p1r_wW1gFWFOEjXk')).toBe('E9Melhoa2OwvFrEMTJguCHaoeK1t8URWbuGJSstw-cM');
  });

  it('tire des valeurs base64url de 43 caractères, différentes à chaque fois', () => {
    const a = auHasard();
    expect(a).toMatch(/^[A-Za-z0-9_-]{43}$/);
    expect(auHasard()).not.toBe(a);
  });

  it('encode en base64url sans « = »', () => {
    expect(base64url(new Uint8Array([0xfb, 0xff]))).toBe('-_8');
  });
});

describe('adresse de connexion', () => {
  it('demande write_api seul, en PKCE S256, avec l’adresse de retour calculée', async () => {
    const { adresse, demande: d } = await preparerConnexion(SERVEUR_TEST, `${PAGES}#/parametres`, 42);
    const u = new URL(adresse);
    expect(u.origin + u.pathname).toBe('https://master.apis.dev.openstreetmap.org/oauth2/authorize');
    const p = u.searchParams;
    expect(p.get('response_type')).toBe('code');
    expect(p.get('client_id')).toBe(SERVEUR_TEST.identifiantClient);
    expect(p.get('redirect_uri')).toBe(PAGES);
    expect(p.get('scope')).toBe('write_api');
    expect(p.get('state')).toBe(d.etat);
    expect(p.get('code_challenge_method')).toBe('S256');
    expect(p.get('code_challenge')).toBe(await defiPkce(d.verificateur));
    // Le vérificateur ne part jamais dans l'adresse
    expect(adresse).not.toContain(d.verificateur);
    expect(d).toMatchObject({ adresseRetour: PAGES, serveur: SERVEUR_TEST.url, creeLe: 42 });
  });

  it('n’ajoute aucun autre droit', () => {
    expect(DROITS).toBe('write_api');
    const p = new URL(adresseConnexion(SERVEUR_TEST, demande(), 'defi')).searchParams;
    expect([...p.keys()].sort()).toEqual(
      ['client_id', 'code_challenge', 'code_challenge_method', 'redirect_uri', 'response_type', 'scope', 'state'],
    );
  });
});

describe('retour d’OSM', () => {
  it('lit le code et l’état', () => {
    expect(lireRetour(`${PAGES}?code=abc&state=etat-1`)).toEqual({ type: 'code', code: 'abc', etat: 'etat-1' });
  });

  it('lit une erreur', () => {
    expect(lireRetour(`${PAGES}?error=access_denied&error_description=Refus&state=etat-1`)).toEqual({
      type: 'erreur',
      erreur: 'access_denied',
      description: 'Refus',
      etat: 'etat-1',
    });
  });

  it('ignore une adresse ordinaire', () => {
    expect(lireRetour(PAGES)).toBeNull();
    expect(lireRetour(`${PAGES}#/liste`)).toBeNull();
    expect(lireRetour(`${PAGES}?code=abc`)).toBeNull();
  });

  it('repère le paramètre caché du mode test', () => {
    expect(demandeModeTest(`${PAGES}?osm-test`)).toBe(true);
    expect(demandeModeTest(`${PAGES}?osm-test=1#/liste`)).toBe(true);
    expect(demandeModeTest(PAGES)).toBe(false);
    expect(demandeModeTest(`${PAGES}#/osm-test`)).toBe(false);
  });

  it('nettoie l’adresse : plus de code, d’état, d’erreur ni de mode test, le reste est gardé', () => {
    expect(adresseNettoyee(`${PAGES}?code=abc&state=etat-1`)).toBe(PAGES);
    expect(adresseNettoyee(`${PAGES}?osm-test`)).toBe(PAGES);
    expect(adresseNettoyee(`${PAGES}?error=access_denied&error_description=x&state=y#/parametres`)).toBe(`${PAGES}#/parametres`);
    expect(adresseNettoyee(`${PAGES}?code=abc&state=e&autre=1#/liste`)).toBe(`${PAGES}?autre=1#/liste`);
  });

  it('accepte le retour qui répond à la demande gardée', () => {
    expect(refusRetour({ type: 'code', code: 'abc', etat: 'etat-1' }, demande(), 1_000_000 + 60_000)).toBeNull();
  });

  it('refuse un retour sans demande, d’une autre demande ou trop tardif', () => {
    const r = { type: 'code', code: 'abc', etat: 'etat-1' } as const;
    expect(refusRetour(r, undefined)).toMatch(/Aucune demande/);
    expect(refusRetour({ ...r, etat: 'autre' }, demande(), 1_000_000)).toMatch(/ne correspond pas/);
    expect(refusRetour(r, demande(), 1_000_000 + DUREE_DEMANDE_MS + 1)).toMatch(/expiré/);
  });

  it('explique un refus d’OSM', () => {
    const refus = { type: 'erreur', erreur: 'access_denied', description: null, etat: 'etat-1' } as const;
    expect(refusRetour(refus, demande(), 1_000_000)).toBe('Connexion refusée sur OpenStreetMap.');
    expect(refusRetour({ ...refus, erreur: 'invalid_scope', description: 'Droit inconnu' }, demande(), 1_000_000)).toMatch(
      /Droit inconnu/,
    );
  });
});

describe('jeton', () => {
  it('échange le code contre un jeton auprès du serveur de test', async () => {
    const { f, appels, corps } = fauxFetch(json({ access_token: 'jeton-1', token_type: 'Bearer', scope: 'write_api' }));
    const j = await obtenirJeton(SERVEUR_TEST, 'abc', demande(), new Date('2026-12-25T20:00:00Z'), f);
    expect(j).toEqual({ valeur: 'jeton-1', droits: 'write_api', serveur: SERVEUR_TEST.url, obtenuLe: '2026-12-25T20:00:00.000Z' });
    expect(appels[0].url).toBe('https://master.apis.dev.openstreetmap.org/oauth2/token');
    expect(appels[0].init?.method).toBe('POST');
    expect(Object.fromEntries(corps())).toEqual({
      grant_type: 'authorization_code',
      code: 'abc',
      redirect_uri: PAGES,
      client_id: SERVEUR_TEST.identifiantClient,
      code_verifier: demande().verificateur,
    });
  });

  it('explique un refus du serveur', async () => {
    const { f } = fauxFetch(json({ error: 'invalid_grant', error_description: 'Code expiré' }, 400));
    await expect(obtenirJeton(SERVEUR_TEST, 'abc', demande(), new Date(), f)).rejects.toThrow(/Code expiré/);
  });

  it('explique une réponse sans jeton ou illisible', async () => {
    await expect(obtenirJeton(SERVEUR_TEST, 'abc', demande(), new Date(), fauxFetch(json({})).f)).rejects.toThrow(/erreur 200/);
    const html = new Response('<html>', { status: 502 });
    await expect(obtenirJeton(SERVEUR_TEST, 'abc', demande(), new Date(), fauxFetch(html).f)).rejects.toThrow(/erreur 502/);
  });

  it('dit quand le réseau manque', async () => {
    const { f } = fauxFetch(new TypeError('Failed to fetch'));
    await expect(obtenirJeton(SERVEUR_TEST, 'abc', demande(), new Date(), f)).rejects.toThrow(/Pas de réseau/);
  });

  it('refuse une demande faite pour un autre serveur, sans rien envoyer', async () => {
    const { f, appels } = fauxFetch(json({ access_token: 'x' }));
    await expect(
      obtenirJeton(SERVEUR_TEST, 'abc', demande({ serveur: 'https://www.openstreetmap.org' }), new Date(), f),
    ).rejects.toThrow(/autre serveur/);
    expect(appels).toHaveLength(0);
  });

  it('révoque le jeton auprès du serveur de test', async () => {
    const { f, appels, corps } = fauxFetch(new Response('{}', { status: 200 }));
    const jeton = { valeur: 'jeton-1', droits: 'write_api', serveur: SERVEUR_TEST.url, obtenuLe: '' };
    expect(await revoquerJeton(SERVEUR_TEST, jeton, f)).toBe(true);
    expect(appels[0].url).toBe('https://master.apis.dev.openstreetmap.org/oauth2/revoke');
    expect(Object.fromEntries(corps())).toEqual({
      token: 'jeton-1',
      token_type_hint: 'access_token',
      client_id: SERVEUR_TEST.identifiantClient,
    });
  });

  it('signale une révocation qui n’aboutit pas', async () => {
    const jeton = { valeur: 'jeton-1', droits: 'write_api', serveur: SERVEUR_TEST.url, obtenuLe: '' };
    expect(await revoquerJeton(SERVEUR_TEST, jeton, fauxFetch(new Response('', { status: 401 })).f)).toBe(false);
    expect(await revoquerJeton(SERVEUR_TEST, jeton, fauxFetch(new TypeError('Failed to fetch')).f)).toBe(false);
  });
});

describe('jamais les vraies données', () => {
  it('seul le serveur de test est branché', () => {
    expect(new URL(SERVEUR_TEST.url).hostname).toBe('master.apis.dev.openstreetmap.org');
  });

  it('aucun fichier du partage ne vise le vrai serveur', () => {
    const dossier = join(import.meta.dirname, '../src/lib/osm');
    for (const nom of readdirSync(dossier)) {
      const texte = readFileSync(join(dossier, nom), 'utf8');
      expect(texte, nom).not.toMatch(/(?:www|api)\.openstreetmap\.org/);
    }
  });
});
