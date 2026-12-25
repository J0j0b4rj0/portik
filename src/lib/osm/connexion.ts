// Connexion à un compte OpenStreetMap par OAuth 2.0 avec PKCE, sans serveur ni secret : tout se passe sur le
// téléphone. La page d'OSM s'ouvre dans la même fenêtre (une fenêtre surgissante devient un onglet séparé
// dans l'appli installée sur Android), puis OSM renvoie vers Portik avec un code à échanger contre un jeton.
import { adresseRetour, DROITS, PARAMETRE_MODE_TEST, type ServeurOsm } from './config.ts';
import { auHasard, defiPkce } from './pkce.ts';

/** Demande de connexion en cours, gardée sur le téléphone le temps de l'aller-retour vers OSM */
export interface DemandeConnexion {
  /** Valeur au hasard renvoyée par OSM : prouve que le retour répond à cette demande */
  etat: string;
  verificateur: string;
  /** Adresse de retour envoyée à OSM : la même est exigée pour obtenir le jeton */
  adresseRetour: string;
  /** Serveur OSM visé (son adresse) */
  serveur: string;
  /** Date de la demande (ms) */
  creeLe: number;
}

/** Jeton d'accès obtenu (il n'expire pas tout seul : seule la révocation l'annule) */
export interface JetonOsm {
  valeur: string;
  /** Droits accordés, tels qu'OSM les renvoie (« write_api ») */
  droits: string;
  serveur: string;
  obtenuLe: string;
}

/** Au-delà, une demande de connexion n'est plus acceptée au retour */
export const DUREE_DEMANDE_MS = 15 * 60 * 1000;

/** Paramètres qu'OSM ajoute à l'adresse de retour */
const PARAMETRES_RETOUR = ['code', 'state', 'error', 'error_description', 'error_uri', 'iss'];

export type Retour =
  | { type: 'code'; code: string; etat: string }
  | { type: 'erreur'; erreur: string; description: string | null; etat: string | null };

/** Prépare une demande : adresse de la page de connexion d'OSM et ce qu'il faut garder pour le retour */
export async function preparerConnexion(
  serveur: ServeurOsm,
  adressePage: string,
  maintenant = Date.now(),
): Promise<{ adresse: string; demande: DemandeConnexion }> {
  const demande: DemandeConnexion = {
    etat: auHasard(),
    verificateur: auHasard(),
    adresseRetour: adresseRetour(adressePage),
    serveur: serveur.url,
    creeLe: maintenant,
  };
  return { adresse: adresseConnexion(serveur, demande, await defiPkce(demande.verificateur)), demande };
}

export function adresseConnexion(serveur: ServeurOsm, demande: DemandeConnexion, defi: string): string {
  const u = new URL(`${serveur.url}/oauth2/authorize`);
  u.search = new URLSearchParams({
    response_type: 'code',
    client_id: serveur.identifiantClient,
    redirect_uri: demande.adresseRetour,
    scope: DROITS,
    state: demande.etat,
    code_challenge: defi,
    code_challenge_method: 'S256',
  }).toString();
  return u.href;
}

/** Retour d'OSM lu dans l'adresse de la page, ou null si l'adresse n'en porte pas */
export function lireRetour(adressePage: string): Retour | null {
  const p = new URL(adressePage).searchParams;
  const erreur = p.get('error');
  if (erreur) return { type: 'erreur', erreur, description: p.get('error_description'), etat: p.get('state') };
  const code = p.get('code');
  const etat = p.get('state');
  return code && etat ? { type: 'code', code, etat } : null;
}

/** Le paramètre caché du mode test est dans l'adresse */
export const demandeModeTest = (adressePage: string) => new URL(adressePage).searchParams.has(PARAMETRE_MODE_TEST);

/**
 * Adresse à afficher après le retour : sans le code, l'état, l'erreur ni le paramètre du mode test, pour que
 * rien ne reste dans l'historique ni dans un favori. Les autres paramètres et l'ancre sont gardés.
 */
export function adresseNettoyee(adressePage: string): string {
  const u = new URL(adressePage);
  for (const p of [...PARAMETRES_RETOUR, PARAMETRE_MODE_TEST]) u.searchParams.delete(p);
  return u.href;
}

/** Raison de refuser un retour d'OSM, ou null s'il répond bien à la demande gardée */
export function refusRetour(retour: Retour, demande: DemandeConnexion | null | undefined, maintenant = Date.now()): string | null {
  if (!demande) return 'Aucune demande de connexion en cours sur ce téléphone.';
  if (retour.etat !== demande.etat) return 'La réponse d’OpenStreetMap ne correspond pas à la demande de connexion.';
  if (maintenant - demande.creeLe > DUREE_DEMANDE_MS) return 'La demande de connexion a expiré, recommence.';
  if (retour.type === 'erreur') {
    return retour.erreur === 'access_denied'
      ? 'Connexion refusée sur OpenStreetMap.'
      : `OpenStreetMap a refusé la connexion (${retour.description ?? retour.erreur}).`;
  }
  return null;
}

type Fetch = typeof fetch;

const formulaire = (champs: Record<string, string>): RequestInit => ({
  method: 'POST',
  headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
  body: new URLSearchParams(champs).toString(),
});

/** Échange le code du retour contre un jeton d'accès */
export async function obtenirJeton(
  serveur: ServeurOsm,
  code: string,
  demande: DemandeConnexion,
  maintenant = new Date(),
  requete: Fetch = fetch,
): Promise<JetonOsm> {
  if (demande.serveur !== serveur.url) throw new Error('La demande de connexion visait un autre serveur.');
  let rep: Response;
  try {
    rep = await requete(
      `${serveur.url}/oauth2/token`,
      formulaire({
        grant_type: 'authorization_code',
        code,
        redirect_uri: demande.adresseRetour,
        client_id: serveur.identifiantClient,
        code_verifier: demande.verificateur,
      }),
    );
  } catch {
    throw new Error('Pas de réseau : la connexion n’a pas pu aboutir.');
  }
  const corps = (await rep.json().catch(() => null)) as Record<string, unknown> | null;
  if (!rep.ok || typeof corps?.access_token !== 'string') {
    const detail = typeof corps?.error_description === 'string' ? corps.error_description : `erreur ${rep.status}`;
    throw new Error(`OpenStreetMap n’a pas donné d’accès (${detail}).`);
  }
  return {
    valeur: corps.access_token,
    droits: typeof corps.scope === 'string' ? corps.scope : '',
    serveur: serveur.url,
    obtenuLe: maintenant.toISOString(),
  };
}

/** Révoque le jeton auprès d'OSM : true si OSM l'a accepté */
export async function revoquerJeton(serveur: ServeurOsm, jeton: JetonOsm, requete: Fetch = fetch): Promise<boolean> {
  try {
    const rep = await requete(
      `${serveur.url}/oauth2/revoke`,
      formulaire({ token: jeton.valeur, token_type_hint: 'access_token', client_id: serveur.identifiantClient }),
    );
    return rep.ok;
  } catch {
    return false;
  }
}

/** Page du compte OSM où retirer l'accès donné à Portik, si la révocation n'a pas abouti */
export const pageApplicationsAutorisees = (serveur: ServeurOsm) => `${serveur.url}/oauth2/authorized_applications`;
