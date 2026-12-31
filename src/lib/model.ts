// Modèle commun d'un parking, quelle que soit la source.
// Inspiré du schéma Etalab « lieux de stationnement » (transport.data.gouv.fr),
// simplifié pour l'affichage. Partagé entre l'appli et les scripts de données.

/** « utilisateur » : correction saisie sur le téléphone, jamais publiée */
export type SourceId = 'bordeaux-metropole' | 'osm' | 'paris' | 'saemes' | 'indigo' | 'transport-data-gouv' | 'bnls' | 'utilisateur';

export interface SourceRef {
  id: SourceId;
  /** Identifiant dans la source (ex. « CUBPK14 », « way/123456 ») */
  ref: string;
  /** Date de dernière modification de l'enregistrement dans la source (ISO), si connue */
  date: string | null;
}

export interface Hauteur {
  /** Hauteur limite standard (m) : celle qui sert au code couleur */
  std: number | null;
  /** Hauteur max dans une zone haute (m), si différente */
  max: number | null;
  /** Nom de la zone haute (« rez-de-chaussée »), si la source le donne */
  zoneMax?: string;
  /**
   * Seule hauteur connue d'un parking couvert, élevée : elle ne vaut peut-être que pour une partie du parking.
   * Posé à la lecture des données France (hauteurPeutEtrePartielle, carreaux.ts) ; une correction l'efface.
   */
  peutEtrePartielle?: true;
  /** « none » côté OSM : pas de limite de hauteur */
  sansLimite?: boolean;
  source: SourceId;
  /** Remarque affichée (incohérence, valeur de repli…) */
  remarque?: string;
}

export interface Tarif {
  libelle: string;
  prix: number; // €
}

/** Prix notés par l'utilisateur, gardés sur le téléphone : jamais dans les données publiées */
export interface PrixNote {
  /** Du plus court au plus long, « Nuit » à la fin ; « 1 h » seul à 0 € : gratuit ; vide : une note seulement */
  tarifs: Tarif[];
  /** Note libre (« samedi : 1 h 30 gratuite ») */
  remarque?: string;
  /** Date où ils ont été notés (ISO) */
  le: string;
  /** Noté il y a plus de 18 mois : plus de pastille, à vérifier */
  ancien?: true;
}

/**
 * Incohérence repérée à la génération des données dans les tarifs publiés par la source
 * (un prix qui baisse quand la durée augmente, « gratuit » contredit par les prix). Rien n'est
 * corrigé : la fiche affiche « Tarif à vérifier ».
 */
export interface TarifsAVerifier {
  /** Lignes du tableau à marquer : le plus petit nombre de lignes qui explique l'incohérence */
  lignes: string[];
  /** Le tarif 1 h est en cause (ou tout le tarif) : pas de bulle, il ne gagne jamais */
  heure: boolean;
  /** Explication affichée dans la fiche (« 30 min à 62,00 € mais 1 h à 11,20 € ») */
  raison: string;
}

/**
 * Qui peut entrer : réservé aux abonnés, aux résidents, à la clientèle, sur réservation, fermé, ou réservé
 * aux autocars (toutes les places, ou la source le dit clairement : masqué par défaut sur le téléphone)
 */
export type TypeRestriction = 'abonnes' | 'residents' | 'clientele' | 'reservation' | 'ferme' | 'autocars';

/** Restriction d'accès d'un parking, avec ce que dit la source (cité dans la fiche) */
export interface Restriction {
  type: TypeRestriction;
  source: SourceId;
  /** Texte de la source (« Abonnés seulement ») ou tag OSM (« access=customers ») */
  texte: string;
  /**
   * Fermé : dernier jour annoncé fermé (AAAA-MM-JJ), souvent approximatif (« fin 2026 » = 31/12/2026).
   * Absent : fermé sans date de fin connue.
   */
  jusquau?: string;
  /** Fermé : la date telle que la source l'annonce (« fin 2026 », « le 02/07/2026 ») */
  annonce?: string;
  /** Fermé : parking pas encore ouvert (date d'ouverture), et non fermé pour travaux */
  ouverture?: boolean;
}

export interface Entree {
  lat: number;
  lon: number;
  nom?: string;
  /** Hauteur affichée à l'entrée (m), si taguée sur le nœud OSM */
  hauteur?: number | null;
  ref: string; // « node/123 »
  /**
   * Sens incertain : indices contradictoires, ou toutes les entrées du parking semblaient des
   * sorties (gardées par prudence). Affichée « Entrée à vérifier (peut-être une sortie) ».
   */
  aVerifier?: boolean;
  /**
   * Voie à sens unique vers l'intérieur : on ne ressort pas par là. Publié seulement si une sortie du parking a
   * une hauteur. Absent : on pourrait peut-être ressortir par cette entrée (double sens, sens inconnu ou douteux).
   */
  sensUnique?: true;
}

/**
 * Équipements et services publiés par les sources : nombre de places quand il est connu,
 * `true` quand seule la présence l'est. Absent : non renseigné (pas forcément absent).
 */
export interface Services {
  recharge?: number | true;
  velos?: number;
  velosElectriques?: number;
  motos?: number;
  covoiturage?: number;
  autopartage?: number;
  lavage?: number;
  carteBancaire?: true;
  surveille?: true;
}

/** Lien d'un parking : vers une page de tarifs, vers son site seulement, ou mort (jamais montré) */
export type GenreLien = 'tarifs' | 'site' | 'mort';

/** « couvert » : un ouvrage, sans savoir s'il est souterrain ou en étages (données des villes) */
export type TypeParking = 'souterrain' | 'silo' | 'surface' | 'mixte' | 'enclos' | 'toit' | 'couvert' | 'inconnu';

export interface Parking {
  /** Identifiant stable Portik : « bm:245 » (gid Bordeaux), « osm:way/123 » */
  id: string;
  nom: string;
  lat: number;
  lon: number;
  adresse?: string | null;
  type: TypeParking;
  hauteur: Hauteur | null;
  capacite?: number | null;
  placesPmr?: number | null;
  gratuit?: boolean | null;
  tarifs?: Tarif[];
  /** Source des tarifs et de « gratuit » ; leur date est celle de sa fiche dans `sources` */
  sourceTarifs?: SourceId | null;
  /** Prix notés par l'utilisateur, posés sur le téléphone (corrections.ts) : passe avant les tarifs des sources */
  prixNote?: PrixNote;
  /** Tarifs incohérents dans la source, repérés à la génération */
  tarifsAVerifier?: TarifsAVerifier | null;
  /**
   * Accès réservé (abonnés, résidents, clientèle, sur réservation) ou parking fermé, lu à la génération
   * des données : étiquette dans la liste et la fiche, cadenas sur la carte, jamais le moins cher
   */
  restriction?: Restriction | null;
  /**
   * Accès douteux (texte ambigu, accès « sur autorisation », parking d'autocars…) : pas d'étiquette, mais
   * jamais mis en avant comme le moins cher. Le texte dit pourquoi ; le cas est dans la liste à vérifier.
   */
  accesAVerifier?: string | null;
  /**
   * Parking connu d'OSM seul sans nom, ni exploitant, ni tarif ou gratuité, ni hauteur, ni tag access :
   * peut-être privé. Étiquette « accès non précisé » (liste, fiche), garde sa couleur, jamais le moins cher.
   */
  accesNonPrecise?: boolean;
  /** Ancien champ (jusqu'à la 0.6.0) : remplacé par `restriction`, encore lu dans un instantané ancien */
  clientele?: boolean;
  abonnementMois?: number | null;
  dureeMax?: string | null;
  horaires?: string | null;
  exploitant?: string | null;
  url?: string | null;
  /** Ce que vaut `url`, vérifié chaque lundi (scripts/liens/) ; absent : pas encore vérifié */
  lien?: GenreLien;
  /** Commune, pour la recherche web des tarifs (géocodage inverse, à la génération) */
  ville?: string;
  infos?: string | null;
  services?: Services | null;
  /** Entrées véhicules connues (OSM amenity=parking_entrance). Vide : utiliser lat/lon. */
  entrees: Entree[];
  /**
   * Sorties reconnues parmi les parking_entrance d'OSM (sens unique qui quitte le parking) :
   * jamais proposées comme entrée, gardées pour signaler une sortie plus basse que le parking
   */
  sorties?: Entree[];
  /** Où chercher les places libres en direct */
  tempsReel?: { fournisseur: 'bordeaux-metropole'; ref: string } | null;
  sources: SourceRef[];
}

export interface DatasetSource {
  id: SourceId;
  nom: string;
  licence: string;
  url: string;
  /** Date de récupération (ISO) */
  recupere: string;
}

export interface ParkingDataset {
  zone: string;
  genere: string;
  sources: DatasetSource[];
  parkings: Parking[];
}

/** État en direct d'un parking */
export interface EtatDirect {
  libres: number | null;
  total: number | null;
  etat: 'ouvert' | 'ferme' | 'complet' | 'inconnu';
  date: string | null;
}
