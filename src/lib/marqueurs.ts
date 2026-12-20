// Images des marqueurs de la carte, dessinées sur canvas (aucun fichier à charger).
// Les statuts vert / orange / rouge serviront à l'étape 2 (garage).
export type Statut = 'vert' | 'orange' | 'rouge' | 'gris';

export const COULEURS: Record<Statut, string> = {
  vert: '#1a9e4b',
  orange: '#e8890c',
  rouge: '#d62d20',
  gris: '#7d8799',
};

export function dessinerMarqueur(statut: Statut, ratio = 2): ImageData {
  const t = 30 * ratio;
  const c = document.createElement('canvas');
  c.width = c.height = t;
  const g = c.getContext('2d')!;
  const r = 7 * ratio, m = 2 * ratio;
  g.beginPath();
  g.roundRect(m, m, t - 2 * m, t - 2 * m, r);
  g.fillStyle = COULEURS[statut];
  g.fill();
  g.lineWidth = 2 * ratio;
  g.strokeStyle = '#fff';
  g.stroke();
  g.fillStyle = '#fff';
  g.font = `700 ${17 * ratio}px system-ui, sans-serif`;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText('P', t / 2, t / 2 + ratio);
  return g.getImageData(0, 0, t, t);
}
