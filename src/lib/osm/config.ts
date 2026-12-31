// Serveurs OpenStreetMap où Portik peut se connecter. Seul le serveur de test est branché : le vrai serveur
// le sera après le passage de Portik sur son sous-domaine, avec l'accord de l'utilisateur.
//
// L'identifiant client n'est pas un secret : l'appli est déclarée « non confidentielle » (connexion PKCE,
// sans secret), et l'identifiant apparaît de toute façon dans l'adresse de connexion.

export interface ServeurOsm {
  /** Affiché dans l'appli */
  nom: string;
  /** Adresse du serveur, sans barre finale */
  url: string;
  /** Identifiant client de l'appli déclarée sur ce serveur */
  identifiantClient: string;
}

/** Serveur de test d'OSM : base séparée, compte séparé, jamais les vraies données */
export const SERVEUR_TEST: ServeurOsm = {
  nom: 'serveur de test OpenStreetMap',
  url: 'https://master.apis.dev.openstreetmap.org',
  identifiantClient: '7jHG1VGOPGtjf7Tf6xbPIBejQrt_qugLxSxzf9WcSQQ',
};

/**
 * Parkings de test dessinés sur le serveur de test (« way/123 », « node/456 ») : les objets des données de
 * Bordeaux n'y existent pas. Ajoutés à la carte en mode test seulement.
 */
export const OBJETS_TEST: string[] = [];

/** Droits demandés : modifier la carte, rien d'autre (ni préférences, ni messages, ni traces) */
export const DROITS = 'write_api';

/** Paramètre caché de l'adresse qui active le mode test (« …/portik/?osm-test ») */
export const PARAMETRE_MODE_TEST = 'osm-test';

/**
 * Adresse de retour après la connexion : le dossier de l'appli, calculé depuis l'adresse de la page, sans
 * paramètres ni ancre. Rien n'est écrit en dur : sous /portik/ sur GitHub Pages, à la racine d'un
 * sous-domaine ou en local, elle suit. Elle doit être déclarée telle quelle sur le serveur OSM.
 */
export function adresseRetour(adressePage: string): string {
  return new URL('./', adressePage).href;
}
