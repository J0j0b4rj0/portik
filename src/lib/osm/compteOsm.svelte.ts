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
  ecrirePseudo,
  lirePseudo,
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
  /** Pseudo OSM, connu après le premier envoi (lu dans le groupe de modifications) */
  pseudo: null as string | null,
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
  addEventListener('pageshow', pageRestauree);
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
    compteOsm.pseudo = (compteOsm.connecte && (await lirePseudo())) || null;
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

/**
 * Page restaurée telle quelle par le navigateur (bouton Retour d'Android depuis la page d'OSM, cache
 * « back/forward ») : la connexion n'a pas eu lieu, le bouton « Se connecter » doit redevenir utilisable.
 */
export function pageRestauree(e: { persisted: boolean }): void {
  if (e.persisted) compteOsm.enCours = false;
}

/** Retient le pseudo lu dans le groupe de modifications après un envoi */
export async function retenirPseudo(pseudo: string | null): Promise<void> {
  if (!pseudo) return;
  compteOsm.pseudo = pseudo;
  await ecrirePseudo(pseudo);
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
    await ecrirePseudo(null);
    compteOsm.connecte = false;
    compteOsm.pseudo = null;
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
