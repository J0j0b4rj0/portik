// Envoi d'une hauteur sur OpenStreetMap, en une seule fois et sans aucun renvoi automatique :
// 1. relecture de l'objet juste avant l'envoi (arrêt s'il a changé, s'il a une hauteur, s'il n'existe plus) ;
// 2. ouverture d'un groupe de modifications (commentaire, source=survey, created_by) ;
// 3. envoi de l'objet relu, avec `maxheight` en plus et la version relue (refus 409 si quelqu'un est passé
//    entre-temps) ;
// 4. fermeture du groupe, puis relecture du groupe pour afficher le pseudo.
// Une coupure pendant l'étape 3 laisse un doute : l'envoi est noté dans un journal, et la vérification se fait
// plus tard en relisant l'objet, jamais en le renvoyant.
import {
  ErreurOsm,
  fermerGroupe,
  lireGroupe,
  lireObjet,
  modifierObjet,
  ouvrirGroupe,
  refObjet,
  type ObjetOsm,
} from './api.ts';
import type { ServeurOsm } from './config.ts';
import type { JetonOsm } from './connexion.ts';
import { aUneHauteur, etiquettesGroupe, objetAvecHauteur, verifierRelecture, type Arret, type Cible } from './partage.ts';

type Fetch = typeof fetch;

/** Envoi dont on ne sait pas s'il a abouti (coupure pendant l'envoi de l'objet) */
export interface EnvoiIncertain {
  ref: string;
  valeur: string;
  groupe: number;
  serveur: string;
  le: string;
}

export interface Journal {
  noter(e: EnvoiIncertain): Promise<void>;
  effacer(): Promise<void>;
}

export type ResultatEnvoi =
  | { type: 'envoye'; groupe: number; version: number; pseudo: string | null }
  /** Arrêt à la relecture (ou conflit de version) : rien n'a été modifié */
  | { type: 'arrete'; arret: Arret; relu: ObjetOsm | null }
  /** Refus du serveur ou réseau absent avant l'envoi de l'objet : rien n'a été modifié */
  | { type: 'refuse'; message: string }
  /** Coupure pendant l'envoi de l'objet : à vérifier en relisant l'objet */
  | { type: 'incertain'; groupe: number; message: string };

/** Message à afficher pour une erreur de l'API */
export function messageErreur(e: unknown): string {
  if (!(e instanceof ErreurOsm)) return `Erreur inattendue (${(e as Error)?.message ?? e}).`;
  if (e.statut === null) return 'Pas de réseau, ou OpenStreetMap ne répond pas.';
  if (e.statut === 401) return 'OpenStreetMap ne reconnaît plus ta connexion : déconnecte-toi, puis reconnecte-toi.';
  if (e.statut === 403) return 'OpenStreetMap refuse la modification avec ce compte.';
  if (e.statut === 404 || e.statut === 410) return 'L’objet n’existe plus dans OpenStreetMap.';
  if (e.statut === 409) return 'L’objet a été modifié par quelqu’un d’autre entre-temps.';
  if (e.statut === 412) return 'L’objet a été modifié entre-temps (une partie a été supprimée).';
  if (e.statut === 429) return 'Trop de demandes : réessaie dans quelques minutes.';
  if (e.statut >= 500) return `OpenStreetMap ne répond pas correctement (erreur ${e.statut}). Réessaie plus tard.`;
  return `OpenStreetMap a refusé la modification (erreur ${e.statut} : ${e.message}).`;
}

export interface Envoi {
  serveur: ServeurOsm;
  jeton: JetonOsm;
  /** Objet tel qu'il a été montré dans l'écran de confirmation */
  affiche: ObjetOsm;
  genre: Cible['genre'];
  /** Valeur de `maxheight` (« 1.9 ») */
  valeur: string;
  commentaire: string;
  versionAppli: string;
  journal: Journal;
  maintenant?: () => Date;
  requete?: Fetch;
}

export async function envoyerHauteur(o: Envoi): Promise<ResultatEnvoi> {
  const { serveur, jeton, journal, requete = fetch } = o;
  const etiquettes = etiquettesGroupe(o.commentaire, o.versionAppli);
  const ref = refObjet(o.affiche);

  // 1. Relecture juste avant l'envoi
  let relu: ObjetOsm;
  try {
    relu = await lireObjet(serveur, ref, requete);
  } catch (e) {
    if (e instanceof ErreurOsm && (e.statut === 404 || e.statut === 410)) return { type: 'arrete', arret: { raison: 'supprime' }, relu: null };
    return { type: 'refuse', message: messageErreur(e) };
  }
  const arret = verifierRelecture(o.affiche, relu, o.genre);
  if (arret) return { type: 'arrete', arret, relu };

  // 2. Groupe de modifications
  let groupe: number;
  try {
    groupe = await ouvrirGroupe(serveur, jeton, etiquettes, requete);
  } catch (e) {
    return { type: 'refuse', message: messageErreur(e) };
  }
  const fermer = () => fermerGroupe(serveur, jeton, groupe, requete).catch(() => undefined);

  // 3. Objet relu + maxheight, à la version relue
  await journal.noter({ ref, valeur: o.valeur, groupe, serveur: serveur.url, le: (o.maintenant?.() ?? new Date()).toISOString() });
  let version: number;
  try {
    version = await modifierObjet(serveur, jeton, objetAvecHauteur(relu, o.valeur), groupe, requete);
  } catch (e) {
    await fermer();
    if (e instanceof ErreurOsm && e.statut === null) return { type: 'incertain', groupe, message: messageErreur(e) };
    await journal.effacer();
    if (e instanceof ErreurOsm && e.statut === 409) return { type: 'arrete', arret: { raison: 'modifie' }, relu: null };
    return { type: 'refuse', message: messageErreur(e) };
  }
  await journal.effacer();

  // 4. Fermeture (sinon OSM ferme le groupe seul au bout d'une heure) et pseudo
  await fermer();
  const pseudo = await lireGroupe(serveur, groupe, requete).then((g) => g.user, () => null);
  return { type: 'envoye', groupe, version, pseudo };
}

export type EtatVerification =
  /** La hauteur envoyée est dans OSM (posée par ce groupe, ou la même par quelqu'un d'autre) */
  | 'envoye'
  /** Toujours aucune hauteur : l'envoi n'a pas abouti, rien n'a changé */
  | 'non-envoye'
  /** Une autre hauteur est là : rien n'est écrasé */
  | 'autre';

/** Vérifie un envoi incertain en relisant l'objet : ne renvoie jamais rien */
export async function verifierEnvoi(
  serveur: ServeurOsm,
  envoi: EnvoiIncertain,
  requete: Fetch = fetch,
): Promise<{ etat: EtatVerification; relu: ObjetOsm | null }> {
  if (envoi.serveur !== serveur.url) throw new Error('Cet envoi visait un autre serveur.');
  let relu: ObjetOsm;
  try {
    relu = await lireObjet(serveur, envoi.ref, requete);
  } catch (e) {
    if (e instanceof ErreurOsm && (e.statut === 404 || e.statut === 410)) return { etat: 'non-envoye', relu: null };
    throw e;
  }
  if (relu.tags.maxheight === envoi.valeur) return { etat: 'envoye', relu };
  return { etat: aUneHauteur(relu.tags) ? 'autre' : 'non-envoye', relu };
}
