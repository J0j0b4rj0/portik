// Entrée choisie dans la fiche (pastilles d'entrées), mise en évidence sur la carte.
export const entreeChoisie = $state({
  parkingId: null as string | null,
  /** Libellé de l'entrée (unique pour un parking), null sans entrée repérée */
  libelle: null as string | null,
  /** Augmente à chaque choix de l'utilisateur : la carte se centre alors sur l'entrée */
  demande: 0,
});
