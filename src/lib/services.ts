// Services d'un parking à afficher en icônes dans la fiche, et cohérence de la capacité.
import type { EtatDirect, Parking } from './model.ts';

export interface ServiceAffiche {
  id: string;
  icone: string;
  libelle: string;
}

const places = (n: number, quoi: string) => `${n} place${n > 1 ? 's' : ''} ${quoi}`;

/** Horaires OSM (opening_hours) qui veulent dire « ouvert en permanence » */
export function ouvert24h(horaires: string | null | undefined): boolean {
  if (!horaires) return false;
  const h = horaires.replace(/\s+/g, '');
  return h === '24/7' || /^Mo-Su(,PH)?(00:00-(24:00|00:00|23:59))$/.test(h);
}

/** Icônes des services connus, dans un ordre stable ; les services inconnus n'apparaissent pas */
export function servicesDe(p: Parking): ServiceAffiche[] {
  const s = p.services ?? {};
  const liste: ServiceAffiche[] = [];
  const ajouter = (id: string, icone: string, libelle: string) => liste.push({ id, icone, libelle });

  if (p.type === 'souterrain') ajouter('couvert', '☂️', 'Couvert : parking souterrain');
  else if (p.type === 'silo') ajouter('couvert', '☂️', 'Couvert : parking à étages');
  if (ouvert24h(p.horaires)) ajouter('h24', '🕛', 'Ouvert 24 h/24, 7 j/7');
  if (p.placesPmr) ajouter('pmr', '♿', places(p.placesPmr, 'PMR'));
  if (s.recharge)
    ajouter('recharge', '🔌', s.recharge === true ? 'Bornes de recharge électrique' : places(s.recharge, 'avec borne de recharge'));
  if (s.carteBancaire) ajouter('cb', '💳', 'Paiement par carte bancaire');
  if (s.velos)
    ajouter('velos', '🚲', places(s.velos, 'vélo') + (s.velosElectriques ? `, dont ${s.velosElectriques} pour vélos électriques` : ''));
  if (s.motos) ajouter('motos', '🏍️', places(s.motos, 'deux-roues motorisés'));
  if (s.covoiturage) ajouter('covoiturage', '👥', places(s.covoiturage, 'covoiturage'));
  if (s.autopartage) ajouter('autopartage', '🔑', places(s.autopartage, 'autopartage'));
  if (s.lavage) ajouter('lavage', '🧽', 'Station de lavage');
  if (s.surveille) ajouter('surveille', '📹', 'Parking surveillé');
  return liste;
}

/**
 * Nombre de places du comptage en direct, quand il diffère de la capacité publiée.
 * Bordeaux Métropole publie les deux (« np_total » à l'inventaire, « total » du système
 * de comptage) et ils diffèrent pour la plupart des parkings connectés.
 */
export function totalComptageDifferent(capacite: number | null | undefined, etat: EtatDirect | undefined): number | null {
  const total = etat?.total;
  return total != null && total > 0 && total !== capacite ? total : null;
}
