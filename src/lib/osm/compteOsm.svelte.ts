// Compte OpenStreetMap du mode test (étape 0 du partage) : se connecter au serveur de test, revenir dans
// Portik, se déconnecter en révoquant le jeton. Rien n'est envoyé à OSM en dehors de la connexion, et rien
// n'apparaît tant que le mode test n'a pas été activé par le paramètre caché de l'adresse.
import { SERVEUR_TEST } from './config.ts';
import {
  adresseNettoyee,
  demandeModeTest,
  lireRetour,
  obtenirJeton,
  pageApplicationsAutorisees,
  preparerConnexion,
  refusRetour,
  revoquerJeton,
  type Retour,
} from './connexion.ts';
import {
  activerModeTest,
  ecrireDemande,
  ecrireJeton,
  effacerJeton,
  effacerModeTest,
  lireJeton,
  modeTestActif,
  prendreDemande,
} from './stockageOsm.ts';

export const compteOsm = $state({
  modeTest: false,
  connecte: false,
  enCours: false,
  message: null as string | null,
  erreur: false,
  /** Page où retirer l'accès à la main, quand la révocation n'a pas abouti */
  lienRevocation: null as string | null,
});

export const serveurOsm = SERVEUR_TEST;

function afficher(message: string | null, erreur = false, lienRevocation: string | null = null) {
  compteOsm.message = message;
  compteOsm.erreur = erreur;
  compteOsm.lienRevocation = lienRevocation;
}

export const effacerMessage = () => afficher(null);

/**
 * Au démarrage : active le mode test si l'adresse le demande, termine une connexion au retour d'OSM, et
 * nettoie l'adresse aussitôt (avant toute attente) pour que le code n'y reste pas.
 */
export async function initialiserCompteOsm(): Promise<void> {
  const page = location.href;
  const activer = demandeModeTest(page);
  const retour = lireRetour(page);
  if (activer || retour) history.replaceState(history.state, '', adresseNettoyee(page));
  try {
    if (activer) await activerModeTest();
    if (!activer && !(await modeTestActif())) return;
    compteOsm.modeTest = true;
    if (retour) await terminerConnexion(retour);
    compteOsm.connecte = !!(await lireJeton());
  } catch (e) {
    console.error('Mode test OSM', e);
  }
}

async function terminerConnexion(retour: Retour): Promise<void> {
  compteOsm.enCours = true;
  try {
    const demande = await prendreDemande();
    const refus = refusRetour(retour, demande);
    if (refus || retour.type !== 'code' || !demande) return afficher(refus, true);
    await ecrireJeton(await obtenirJeton(serveurOsm, retour.code, demande));
    afficher(`Connecté au ${serveurOsm.nom}.`);
  } catch (e) {
    afficher((e as Error).message, true);
  } finally {
    compteOsm.enCours = false;
  }
}

/** Ouvre la page de connexion d'OSM dans la même fenêtre */
export async function connecter(): Promise<void> {
  if (!navigator.onLine) return afficher('Pas de réseau : il en faut pour te connecter.', true);
  compteOsm.enCours = true;
  afficher(null);
  try {
    const { adresse, demande } = await preparerConnexion(serveurOsm, location.href);
    await ecrireDemande(demande);
    location.assign(adresse);
  } catch (e) {
    compteOsm.enCours = false;
    afficher(`La connexion n’a pas pu commencer (${(e as Error).message}).`, true);
  }
}

/** Révoque le jeton auprès d'OSM, puis l'efface du téléphone dans tous les cas */
export async function deconnecter(): Promise<void> {
  compteOsm.enCours = true;
  try {
    const jeton = await lireJeton();
    const revoque = jeton ? await revoquerJeton(serveurOsm, jeton) : true;
    await effacerJeton();
    compteOsm.connecte = false;
    if (revoque) afficher('Déconnecté : l’accès de Portik est révoqué.');
    else
      afficher(
        'Déconnecté sur ce téléphone, mais OpenStreetMap n’a pas confirmé la révocation : retire « Portik (test) » de tes applications autorisées.',
        true,
        pageApplicationsAutorisees(serveurOsm),
      );
  } finally {
    compteOsm.enCours = false;
  }
}

/** Quitte le mode test (déconnecté seulement) : le bandeau disparaît, la base du mode test est effacée */
export async function quitterModeTest(): Promise<void> {
  if (compteOsm.connecte) return;
  await effacerModeTest();
  compteOsm.modeTest = false;
  afficher(null);
}
