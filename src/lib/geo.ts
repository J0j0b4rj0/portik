// Petits outils géographiques (distances en mètres).

const R = 6371008.8;
const rad = (d: number) => (d * Math.PI) / 180;

export function distance(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const dLat = rad(lat2 - lat1);
  const dLon = rad(lon2 - lon1);
  const a = Math.sin(dLat / 2) ** 2 + Math.cos(rad(lat1)) * Math.cos(rad(lat2)) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(a));
}

export type Point = { lat: number; lon: number };

/** Distance d'un point à un segment [a, b] (approximation plane locale, suffisante < 1 km) */
function distanceSegment(p: Point, a: Point, b: Point): number {
  const k = Math.cos(rad(p.lat));
  const ax = (a.lon - p.lon) * k, ay = a.lat - p.lat;
  const bx = (b.lon - p.lon) * k, by = b.lat - p.lat;
  const dx = bx - ax, dy = by - ay;
  const l2 = dx * dx + dy * dy;
  const t = l2 ? Math.max(0, Math.min(1, -(ax * dx + ay * dy) / l2)) : 0;
  const x = ax + t * dx, y = ay + t * dy;
  return rad(Math.sqrt(x * x + y * y)) * R;
}

function dedans(p: Point, poly: Point[]): boolean {
  let c = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const a = poly[i], b = poly[j];
    if (a.lat > p.lat !== b.lat > p.lat && p.lon < ((b.lon - a.lon) * (p.lat - a.lat)) / (b.lat - a.lat) + a.lon) c = !c;
  }
  return c;
}

/** Distance d'un point à un contour (0 si à l'intérieur) */
export function distanceContour(p: Point, contour: Point[]): number {
  if (contour.length > 2 && dedans(p, contour)) return 0;
  let min = Infinity;
  for (let i = 1; i < contour.length; i++) min = Math.min(min, distanceSegment(p, contour[i - 1], contour[i]));
  return min;
}

/** Similarité grossière de deux noms (mots communs significatifs), entre 0 et 1 */
export function similariteNoms(a: string | null | undefined, b: string | null | undefined): number {
  const mots = (s: string) =>
    new Set(
      s
        .toLowerCase()
        .normalize('NFD')
        .replace(/[̀-ͯ]/g, '')
        .split(/[^a-z0-9]+/)
        .filter((m) => m.length > 2 && !['parking', 'parc', 'relais', 'les', 'des', 'rue', 'place'].includes(m)),
    );
  if (!a || !b) return 0;
  const A = mots(a), B = mots(b);
  if (!A.size || !B.size) return 0;
  let n = 0;
  for (const m of A) if (B.has(m)) n++;
  return n / Math.min(A.size, B.size);
}
