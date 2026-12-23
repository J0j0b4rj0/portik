// Entrée choisie dans la fiche (pastilles d'entrées), mise en évidence sur la carte.
export const entreeChoisie = $state({
  parkingId: null as string | null,
  /** Libellé de l'entrée (unique pour un parking), null sans entrée repérée */
  libelle: null as string | null,
  /** Augmente à chaque choix de l'utilisateur : la carte se centre alors sur l'entrée */
  demande: 0,
  /**
   * Choix de l'utilisateur, gardé hors de la fiche : fermer puis rouvrir la fiche du même
   * parking (elle est alors recréée) ne le perd pas. Oublié à l'ouverture d'un autre parking.
   */
  choix: null as { parkingId: string; libelle: string } | null,
});

/** Un parking s'ouvre : le choix d'entrée fait sur un autre parking est oublié */
export function ouvrirParking(id: string): void {
  if (entreeChoisie.choix && entreeChoisie.choix.parkingId !== id) entreeChoisie.choix = null;
}

/** L'utilisateur choisit une entrée dans la fiche : retenue, et la carte se centre dessus */
export function choisirEntree(parkingId: string, libelle: string): void {
  entreeChoisie.choix = { parkingId, libelle };
  // Mis à jour tout de suite (sans attendre la fiche) : la carte se centre sur cette entrée
  entreeChoisie.parkingId = parkingId;
  entreeChoisie.libelle = libelle;
  entreeChoisie.demande++;
}
