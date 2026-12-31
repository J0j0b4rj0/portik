// Images de la carte, dessinées sur canvas (aucun fichier à charger) :
// marqueurs de parking et pastilles de hauteur, une variante par statut.
import type { Apparence, Statut } from './compatibilite.ts';
export type { Apparence, Statut };

export const COULEURS: Record<Statut, string> = {
  vert: '#1a9e4b',
  orange: '#e8890c',
  rouge: '#d62d20',
  gris: '#7d8799',
};

/** Gris foncé du petit bus des parkings réservés aux autocars */
export const GRIS_BUS = '#3d4452';

/**
 * Contour des pastilles de hauteur (carte, liste, fiche, favoris) : la couleur du verdict, gris pour un
 * parking réservé aux autocars où le véhicule passe en hauteur (jamais vert : ça donnerait envie d'y aller)
 */
export const COULEURS_PASTILLE: Record<Apparence, string> = { ...COULEURS, autocars: COULEURS.gris };

const RATIO = 2;

function canvas(l: number, h: number) {
  const c = document.createElement('canvas');
  c.width = l;
  c.height = h;
  return c.getContext('2d')!;
}

/** Voiture vue de face, en blanc, centrée en (cx, cy) ; t = largeur */
function voiture(g: CanvasRenderingContext2D, cx: number, cy: number, t: number) {
  const l = t, h = t * 0.62;
  const x = cx - l / 2, y = cy - h / 2;
  g.fillStyle = '#fff';
  // Toit et pare-brise
  g.beginPath();
  g.moveTo(x + l * 0.2, y + h * 0.42);
  g.lineTo(x + l * 0.3, y);
  g.lineTo(x + l * 0.7, y);
  g.lineTo(x + l * 0.8, y + h * 0.42);
  g.closePath();
  g.fill();
  // Caisse
  g.beginPath();
  g.roundRect(x, y + h * 0.38, l, h * 0.45, t * 0.08);
  g.fill();
  // Roues
  g.fillRect(x + l * 0.08, y + h * 0.78, l * 0.2, h * 0.22);
  g.fillRect(x + l * 0.72, y + h * 0.78, l * 0.2, h * 0.22);
}

/**
 * Accès indiqué sur le marqueur : cadenas (abonnés, résidents, clientèle, sur réservation) ou fermé (sens
 * interdit et contour rayé ; fermé ou réouverture à vérifier). La couleur reste celle du verdict.
 */
export type SymboleAcces = 'cadenas' | 'ferme';

/** Cadenas blanc centré en (cx, cy), trou de serrure à la couleur du marqueur ; t = hauteur */
function cadenas(g: CanvasRenderingContext2D, cx: number, cy: number, t: number, couleur: string) {
  const l = t * 0.78, hCorps = t * 0.56;
  const yCorps = cy + t / 2 - hCorps;
  // Anse : arc épais au-dessus du corps
  g.strokeStyle = '#fff';
  g.lineWidth = t * 0.15;
  g.beginPath();
  const r = l * 0.3;
  g.moveTo(cx - r, yCorps + 1);
  g.lineTo(cx - r, cy - t / 2 + r + g.lineWidth / 2);
  g.arc(cx, cy - t / 2 + r + g.lineWidth / 2, r, Math.PI, 0);
  g.lineTo(cx + r, yCorps + 1);
  g.stroke();
  // Corps
  g.fillStyle = '#fff';
  g.beginPath();
  g.roundRect(cx - l / 2, yCorps, l, hCorps, t * 0.1);
  g.fill();
  // Trou de serrure
  g.fillStyle = couleur;
  g.beginPath();
  g.arc(cx, yCorps + hCorps * 0.42, t * 0.08, 0, 2 * Math.PI);
  g.fill();
  g.fillRect(cx - t * 0.035, yCorps + hCorps * 0.42, t * 0.07, hCorps * 0.32);
}

/** Sens interdit : disque blanc, barre horizontale à la couleur du marqueur ; d = diamètre */
function sensInterdit(g: CanvasRenderingContext2D, cx: number, cy: number, d: number, couleur: string) {
  g.fillStyle = '#fff';
  g.beginPath();
  g.arc(cx, cy, d / 2, 0, 2 * Math.PI);
  g.fill();
  g.fillStyle = couleur;
  g.beginPath();
  g.roundRect(cx - d * 0.32, cy - d * 0.1, d * 0.64, d * 0.2, d * 0.03);
  g.fill();
}

/**
 * Rayures de chantier : jaune franc, bien distinct de l'orange des verdicts, et noir (repris dans app.css :
 * --jaune-chantier et --noir-chantier)
 */
export const JAUNE_CHANTIER = '#ffd60a';
export const NOIR_CHANTIER = '#1a1a1a';

/**
 * Remplit la forme courante (déjà tracée) de rayures de chantier diagonales, peu nombreuses et larges
 * pour rester lisibles en petit ; bande = largeur d'une bande (px de l'image)
 */
function rayures(g: CanvasRenderingContext2D, taille: number, bande: number) {
  g.save();
  g.clip();
  g.fillStyle = NOIR_CHANTIER;
  g.fillRect(0, 0, taille, taille);
  g.fillStyle = JAUNE_CHANTIER;
  for (let x = -taille; x < 2 * taille; x += 2 * bande) {
    g.beginPath();
    g.moveTo(x, 0);
    g.lineTo(x + bande, 0);
    g.lineTo(x + bande - taille, taille);
    g.lineTo(x - taille, taille);
    g.closePath();
    g.fill();
  }
  g.restore();
}

/** Voiture barrée (ça ne passe pas), centrée ; t = largeur de la voiture */
function voitureBarree(g: CanvasRenderingContext2D, taille: number, t: number) {
  const c = taille / 2;
  voiture(g, c, c + RATIO, t);
  // Barre diagonale blanche, bordée de rouge pour se détacher de la voiture
  const d = t * 0.41;
  g.lineCap = 'round';
  g.strokeStyle = COULEURS.rouge;
  g.lineWidth = t * 0.35;
  g.beginPath();
  g.moveTo(c - d, c - d);
  g.lineTo(c + d, c + d);
  g.stroke();
  g.strokeStyle = '#fff';
  g.lineWidth = t * 0.153;
  g.stroke();
}

/** Petit bus vu de côté, en gris foncé, centré en (cx, cy) ; t = largeur */
function bus(g: CanvasRenderingContext2D, cx: number, cy: number, t: number) {
  const l = t, h = t * 0.66;
  const x = cx - l / 2, y = cy - h / 2;
  const hCaisse = h * 0.8;
  // Caisse
  g.fillStyle = GRIS_BUS;
  g.beginPath();
  g.roundRect(x, y, l, hCaisse, t * 0.12);
  g.fill();
  // Vitres : trois fenêtres et le pare-brise à droite, découpées en blanc
  g.fillStyle = '#fff';
  const yVitre = y + hCaisse * 0.16, hVitre = hCaisse * 0.36;
  const marge = l * 0.08, espace = l * 0.05;
  const lVitre = (l - 2 * marge - 3 * espace) / 4;
  for (let i = 0; i < 4; i++) {
    g.beginPath();
    g.roundRect(x + marge + i * (lVitre + espace), yVitre, lVitre, hVitre, t * 0.03);
    g.fill();
  }
  // Roues : gris foncé cerclé de blanc, à cheval sur le bas de la caisse
  const rRoue = h * 0.17;
  for (const rx of [x + l * 0.24, x + l * 0.76]) {
    g.beginPath();
    g.arc(rx, y + hCaisse, rRoue + t * 0.05, 0, 2 * Math.PI);
    g.fillStyle = '#fff';
    g.fill();
    g.beginPath();
    g.arc(rx, y + hCaisse, rRoue, 0, 2 * Math.PI);
    g.fillStyle = GRIS_BUS;
    g.fill();
  }
}

/**
 * Parking réservé aux autocars où le véhicule passe en hauteur : carré blanc à contour gris épais, petit bus
 * gris foncé au centre. Bien distinct du gris plein « hauteur inconnue », et jamais vert.
 */
export function dessinerMarqueurAutocars(): ImageData {
  const t = 30 * RATIO;
  const g = canvas(t, t);
  const m = 2 * RATIO, bord = 3 * RATIO;
  // Liseré blanc extérieur, comme les autres marqueurs, puis contour gris
  g.beginPath();
  g.roundRect(m, m, t - 2 * m, t - 2 * m, 7 * RATIO);
  g.fillStyle = '#fff';
  g.fill();
  g.lineWidth = 2 * RATIO;
  g.strokeStyle = '#fff';
  g.stroke();
  g.beginPath();
  g.roundRect(m + bord / 2, m + bord / 2, t - 2 * m - bord, t - 2 * m - bord, 7 * RATIO - bord / 2);
  g.lineWidth = bord;
  g.strokeStyle = COULEURS.gris;
  g.stroke();
  bus(g, t / 2, t / 2, 17 * RATIO);
  return g.getImageData(0, 0, t, t);
}

/**
 * Marqueur : carré arrondi coloré, à la couleur du verdict.
 * - Au centre : voiture barrée si ça ne passe pas (la hauteur reste prioritaire, quel que soit l'accès) ;
 *   sinon cadenas pour un accès réservé, sens interdit pour un parking fermé, « P » pour les autres.
 * - Contour : blanc ; rayé noir et jaune (chantier) pour un parking fermé, ou dont la réouverture est à
 *   vérifier. Les rayures sont décoratives : la liste et la fiche disent « fermé » en toutes lettres.
 */
export function dessinerMarqueur(statut: Statut, symbole?: SymboleAcces): ImageData {
  const t = 30 * RATIO;
  const g = canvas(t, t);
  const couleur = COULEURS[statut];
  const ferme = symbole === 'ferme';
  if (ferme) {
    // Contour rayé de 4 px, à la place du contour blanc (même encombrement, 1 px du bord)
    const ext = RATIO, bord = 4 * RATIO;
    g.beginPath();
    g.roundRect(ext, ext, t - 2 * ext, t - 2 * ext, 8 * RATIO);
    rayures(g, t, 5 * RATIO);
    g.beginPath();
    g.roundRect(ext + bord, ext + bord, t - 2 * (ext + bord), t - 2 * (ext + bord), 4.5 * RATIO);
    g.fillStyle = couleur;
    g.fill();
  } else {
    const m = 2 * RATIO;
    g.beginPath();
    g.roundRect(m, m, t - 2 * m, t - 2 * m, 7 * RATIO);
    g.fillStyle = couleur;
    g.fill();
    g.lineWidth = 2 * RATIO;
    g.strokeStyle = '#fff';
    g.stroke();
  }
  // Intérieur plus petit derrière un contour rayé : symboles réduits d'autant
  const k = ferme ? 0.85 : 1;
  if (statut === 'rouge') voitureBarree(g, t, 17 * RATIO * k);
  else if (ferme) sensInterdit(g, t / 2, t / 2, 18 * RATIO * k, couleur);
  else if (symbole === 'cadenas') cadenas(g, t / 2, t / 2, 17 * RATIO, couleur);
  else {
    g.fillStyle = '#fff';
    g.font = `700 ${17 * RATIO}px system-ui, sans-serif`;
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText('P', t / 2, t / 2 + RATIO);
  }
  return g.getImageData(0, 0, t, t);
}

/** Petite étoile dorée des favoris, bordée de blanc, posée sur le coin d'un marqueur ou d'une bulle */
export function dessinerEtoile(): ImageData {
  const t = 18 * RATIO;
  const g = canvas(t, t);
  const c = t / 2, R = t / 2 - 2 * RATIO, r = R * 0.48;
  g.beginPath();
  for (let i = 0; i < 10; i++) {
    const a = -Math.PI / 2 + (i * Math.PI) / 5;
    const rayon = i % 2 ? r : R;
    g.lineTo(c + rayon * Math.cos(a), c + 0.6 * RATIO + rayon * Math.sin(a));
  }
  g.closePath();
  g.lineJoin = 'round';
  g.lineWidth = 3 * RATIO;
  g.strokeStyle = '#fff';
  g.stroke();
  g.fillStyle = '#f5b400';
  g.fill();
  g.lineWidth = 1 * RATIO;
  g.strokeStyle = '#b07d00';
  g.stroke();
  return g.getImageData(0, 0, t, t);
}

/** Bleu de l'appli (var(--bleu)) : pastilles de tarif, jamais une couleur de verdict */
export const BLEU_TARIF = '#0147d4';
/** Fond bleu clair d'un tarif gratuit (repris dans app.css : --tarif-gratuit-fond et --tarif-gratuit-bord) */
export const FOND_TARIF_GRATUIT = '#dce7fd';
const BORD_TARIF_GRATUIT = '#b9cdf5';

type ImageEtirable = {
  image: ImageData;
  options: { pixelRatio: number; stretchX: [number, number][]; stretchY: [number, number][]; content: [number, number, number, number] };
};

/**
 * Bulle arrondie, image « étirable » : MapLibre l'agrandit autour du texte (icon-text-fit)
 * sans déformer les coins ni la bordure. Rayon et épaisseur en pixels CSS.
 */
function dessinerBulle(fond: string, bordure: string, rayon: number, epaisseur: number): ImageEtirable {
  const r = rayon * RATIO;
  const b = epaisseur * RATIO;
  const t = 2 * r + 2 * RATIO; // taille minimale de l'image
  const g = canvas(t, t);
  g.beginPath();
  g.roundRect(b / 2, b / 2, t - b, t - b, r - b / 2);
  g.fillStyle = fond;
  g.fill();
  g.lineWidth = b;
  g.strokeStyle = bordure;
  g.stroke();
  return {
    image: g.getImageData(0, 0, t, t),
    options: {
      pixelRatio: RATIO,
      stretchX: [[r, t - r]],
      stretchY: [[r, t - r]],
      content: [b, b, t - b, t - b],
    },
  };
}

/** Pastille de hauteur : fond blanc, bordure épaisse à la couleur du statut (grise pour « autocars ») */
export function dessinerPastille(apparence: Apparence): ImageEtirable {
  return dessinerBulle('#fff', COULEURS_PASTILLE[apparence], 9, 3);
}

/** Gris de la pastille « € » (repris dans app.css) : ni le bleu des tarifs, ni une couleur de verdict */
export const GRIS_PAYANT = '#44506a';

/**
 * « € » seul dans un petit rond gris : payant, prix inconnu. Rien d'une pastille de tarif (bleue, allongée, avec un
 * montant ou « Gratuit »).
 */
export function dessinerPayant(): ImageData {
  const t = 22 * RATIO;
  const g = canvas(t, t);
  g.beginPath();
  g.arc(t / 2, t / 2, t / 2 - 1.75 * RATIO, 0, 2 * Math.PI);
  g.fillStyle = '#fff';
  g.fill();
  g.lineWidth = 1.5 * RATIO;
  g.strokeStyle = GRIS_PAYANT;
  g.stroke();
  g.fillStyle = GRIS_PAYANT;
  g.font = `700 ${13 * RATIO}px system-ui, sans-serif`;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText('€', t / 2, t / 2 + 0.5 * RATIO);
  return g.getImageData(0, 0, t, t);
}

export type SorteTarif = 'payant' | 'gratuit' | 'moins-cher';

/**
 * Pastille du tarif, de la taille de celle de la hauteur, tout en bleu avec trois intensités :
 * payant (fond blanc, contour bleu), gratuit (fond bleu clair), le moins cher (bleu plein)
 */
export function dessinerPastilleTarif(sorte: SorteTarif): ImageEtirable {
  if (sorte === 'moins-cher') return dessinerBulle(BLEU_TARIF, BLEU_TARIF, 9, 3);
  if (sorte === 'gratuit') return dessinerBulle(FOND_TARIF_GRATUIT, BORD_TARIF_GRATUIT, 9, 3);
  return dessinerBulle('#fff', BLEU_TARIF, 9, 3);
}
