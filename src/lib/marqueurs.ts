// Images de la carte, dessinées sur canvas (aucun fichier à charger) :
// marqueurs de parking et pastilles de hauteur, une variante par statut.
import type { Statut } from './compatibilite.ts';
export type { Statut };

export const COULEURS: Record<Statut, string> = {
  vert: '#1a9e4b',
  orange: '#e8890c',
  rouge: '#d62d20',
  gris: '#7d8799',
};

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

/** Marqueur : carré arrondi coloré ; « P » blanc, ou voiture barrée si ça ne passe pas */
export function dessinerMarqueur(statut: Statut): ImageData {
  const t = 30 * RATIO;
  const g = canvas(t, t);
  const m = 2 * RATIO;
  g.beginPath();
  g.roundRect(m, m, t - 2 * m, t - 2 * m, 7 * RATIO);
  g.fillStyle = COULEURS[statut];
  g.fill();
  g.lineWidth = 2 * RATIO;
  g.strokeStyle = '#fff';
  g.stroke();
  if (statut === 'rouge') {
    voiture(g, t / 2, t / 2 + RATIO, 17 * RATIO);
    // Barre diagonale blanche, bordée de rouge pour se détacher de la voiture
    g.lineCap = 'round';
    g.strokeStyle = COULEURS.rouge;
    g.lineWidth = 6 * RATIO;
    g.beginPath();
    g.moveTo(8 * RATIO, 8 * RATIO);
    g.lineTo(t - 8 * RATIO, t - 8 * RATIO);
    g.stroke();
    g.strokeStyle = '#fff';
    g.lineWidth = 2.6 * RATIO;
    g.stroke();
  } else {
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

/** Pastille de hauteur : fond blanc, bordure épaisse à la couleur du statut */
export function dessinerPastille(statut: Statut): ImageEtirable {
  return dessinerBulle('#fff', COULEURS[statut], 9, 3);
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
