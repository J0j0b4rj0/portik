// Lecture des hauteurs limites (tag OSM maxheight et variantes).
// Retourne des mètres, Infinity pour « pas de limite », null si inconnu.

const PIED = 0.3048;
const POUCE = 0.0254;

export function parseMaxheight(brut: string | null | undefined): number | null {
  if (brut == null) return null;
  const v = String(brut).trim().toLowerCase();
  if (!v) return null;
  if (v === 'none' || v === 'no') return Infinity;
  // « default », « below_default », « unsigned »… : pas de valeur exploitable
  if (/^[a-z_]+$/.test(v)) return null;

  // Pieds et pouces : 6'6", 6' 6'', 12 ft 6 in
  const imp = v.match(/^(\d+(?:\.\d+)?)\s*(?:'|ft|’)\s*(?:(\d+(?:\.\d+)?)\s*(?:"|''|in|”)?)?$/);
  if (imp) {
    const m = Number(imp[1]) * PIED + (imp[2] ? Number(imp[2]) * POUCE : 0);
    return arrondi(m);
  }

  const num = v.replace(',', '.').match(/^(\d+(?:\.\d+)?)\s*(m|cm|mm)?$/);
  if (!num) return null;
  let m = Number(num[1]);
  const unite = num[2];
  if (unite === 'cm') m /= 100;
  else if (unite === 'mm') m /= 1000;
  else if (!unite && m > 10) m /= 100; // « 190 » saisi en cm
  if (!(m > 0.5 && m < 10)) return null; // valeur aberrante
  return arrondi(m);
}

const arrondi = (m: number) => Math.round(m * 100) / 100;

/** Formate une hauteur en mètres pour l'affichage : « 1,90 m » */
export function formatHauteur(m: number | null | undefined): string {
  if (m == null) return 'inconnue';
  if (m === Infinity) return 'sans limite';
  return m.toLocaleString('fr-FR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + ' m';
}

/**
 * Hauteur qui sert au code couleur : la standard. Si la source est incohérente
 * (max < std), on retient la plus petite par prudence.
 */
export function hauteurReference(h: { std: number | null; max: number | null } | null): number | null {
  if (!h) return null;
  if (h.std != null && h.max != null) return Math.min(h.std, h.max);
  return h.std ?? h.max ?? null;
}
