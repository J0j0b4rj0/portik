// Rend transparent le cadre noir autour du logo (assets/Portik.png).
// Remplissage par diffusion depuis les bords : seuls les pixels quasi noirs
// reliés au bord sont effacés (le noir à l'intérieur du dessin est conservé).
// La bordure anticrénelée est « dé-mélangée » du noir pour éviter un liseré sombre.
// Idempotent : relancer le script sur un logo déjà traité ne change rien.
//
// Usage : node scripts/logo-transparent.mjs [entrée] [sortie]
import sharp from 'sharp';

const input = process.argv[2] ?? 'assets/Portik.png';
const output = process.argv[3] ?? input;
const NOIR = 40; // composante max en dessous de laquelle un pixel est « noir »

const { data, info } = await sharp(input)
  .ensureAlpha()
  .raw()
  .toBuffer({ resolveWithObject: true });
const { width: w, height: h } = info;
const at = (x, y) => (y * w + x) * 4;
const maxRGB = (i) => Math.max(data[i], data[i + 1], data[i + 2]);

// 1. Diffusion depuis tous les pixels du bord
const efface = new Uint8Array(w * h);
const pile = [];
for (let x = 0; x < w; x++) pile.push([x, 0], [x, h - 1]);
for (let y = 0; y < h; y++) pile.push([0, y], [w - 1, y]);
while (pile.length) {
  const [x, y] = pile.pop();
  if (x < 0 || y < 0 || x >= w || y >= h) continue;
  const k = y * w + x;
  if (efface[k]) continue;
  const i = k * 4;
  if (data[i + 3] !== 0 && maxRGB(i) > NOIR) continue;
  efface[k] = 1;
  pile.push([x + 1, y], [x - 1, y], [x, y + 1], [x, y - 1]);
}

// 2. Liseré : pixels opaques voisins d'une zone effacée (rayon 2 px).
//    Le pixel vaut a·C + (1−a)·noir ; on estime C par le pixel opaque le plus
//    lumineux à 3–4 px vers l'intérieur, puis a = lum(pixel) / lum(C).
const procheEfface = (x, y, r) => {
  for (let dy = -r; dy <= r; dy++)
    for (let dx = -r; dx <= r; dx++) {
      const xx = x + dx, yy = y + dy;
      if (xx >= 0 && yy >= 0 && xx < w && yy < h && efface[yy * w + xx]) return true;
    }
  return false;
};
const copie = Buffer.from(data);
let lisere = 0;
for (let y = 0; y < h; y++)
  for (let x = 0; x < w; x++) {
    const k = y * w + x;
    if (efface[k] || !procheEfface(x, y, 2)) continue;
    let ref = 0;
    for (let dy = -4; dy <= 4; dy++)
      for (let dx = -4; dx <= 4; dx++) {
        const xx = x + dx, yy = y + dy;
        if (xx < 0 || yy < 0 || xx >= w || yy >= h) continue;
        const kk = yy * w + xx;
        if (efface[kk] || procheEfface(xx, yy, 2)) continue;
        ref = Math.max(ref, maxRGB(kk * 4));
      }
    if (!ref) continue;
    const i = k * 4;
    const a = Math.min(1, maxRGB(i) / ref);
    if (a >= 1) continue;
    lisere++;
    copie[i + 3] = Math.round(a * 255);
    if (a > 0) for (let c = 0; c < 3; c++) copie[i + c] = Math.min(255, Math.round(data[i + c] / a));
  }
for (let k = 0; k < w * h; k++) if (efface[k]) copie[k * 4 + 3] = 0;

await sharp(copie, { raw: { width: w, height: h, channels: 4 } })
  .png({ compressionLevel: 9, palette: false })
  .toFile(output + '.tmp');
const { rename } = await import('node:fs/promises');
await rename(output + '.tmp', output);
const n = efface.reduce((s, v) => s + v, 0);
console.log(`${output} : ${n} px effacés, ${lisere} px de liseré adoucis`);
