// Génère les icônes de la PWA.
//
// - Manifeste (icon-*, maskable-*), écran de chargement et « À propos » (icon-512) : logo complet assets/Portik.png
// - Favicon et apple-touch-icon : le « P » simple de assets/Portik_icone.png, plus lisible en petit
//
// Usage : npm run icons
import sharp from 'sharp';
import { mkdir, writeFile } from 'node:fs/promises';

const ICONE = 'assets/Portik_icone.png';
const LOGO = 'assets/Portik.png';
const OUT = 'public/icons';
// Fond de la version maskable : dégradé qui prolonge le logo (bleu ciel de son bord haut,
// bleu foncé de son bandeau bas), pour éviter l'effet « icône dans l'icône ».
const DEGRADE = ['#1da8fe', '#0b55b8', '#012a64'];
// Taille du logo dans la version maskable : le plus grand possible sans couper le texte.
// Le point à protéger le plus éloigné du centre est le bout gauche du soulignement orange,
// à 57,5 % du côté du logo (bas du « P » : 54,5 %). À 69 %, il est à 39,7 % du côté de
// l'icône, juste dans la zone sûre du W3C (cercle de rayon 40 %) que toutes les découpes
// respectent. À 72 %, la pointe du soulignement serait rognée par une découpe ronde.
const MASKABLE_ECHELLE = 0.69;

await mkdir(OUT, { recursive: true });

const png = (img) => img.png({ compressionLevel: 9, palette: true, quality: 90 });
const TRANSPARENT = { r: 0, g: 0, b: 0, alpha: 0 };

// Logo recadré au plus juste (sans la marge transparente), puis remis au carré
const logoRogne = await sharp(LOGO).trim({ threshold: 1 }).png().toBuffer();
const { width: lw, height: lh } = await sharp(logoRogne).metadata();
const cote = Math.max(lw, lh);
const logoCarre = await sharp(logoRogne)
  .extend({
    top: Math.floor((cote - lh) / 2),
    bottom: Math.ceil((cote - lh) / 2),
    left: Math.floor((cote - lw) / 2),
    right: Math.ceil((cote - lw) / 2),
    background: TRANSPARENT,
  })
  .png()
  .toBuffer();

const logo = (taille) => sharp(logoCarre).resize(taille, taille, { kernel: 'lanczos3' });
const icone = (taille) => sharp(ICONE).resize(taille, taille, { kernel: 'lanczos3' });

async function maskable(taille) {
  const interieur = Math.round(taille * MASKABLE_ECHELLE);
  const dessin = await logo(interieur).png().toBuffer();
  const stops = DEGRADE.map((c, i) => `<stop offset="${i / (DEGRADE.length - 1)}" stop-color="${c}"/>`).join('');
  const fond = Buffer.from(
    `<svg xmlns="http://www.w3.org/2000/svg" width="${taille}" height="${taille}">` +
      `<defs><linearGradient id="d" x2="0" y2="1">${stops}</linearGradient></defs>` +
      `<rect width="${taille}" height="${taille}" fill="url(#d)"/></svg>`,
  );
  return sharp(fond).composite([{ input: dessin, gravity: 'center' }]);
}

const sorties = {
  'icon-192.png': logo(192),
  'icon-512.png': logo(512),
  'maskable-192.png': await maskable(192),
  'maskable-512.png': await maskable(512),
  'apple-touch-icon-180.png': icone(180),
  'favicon-32.png': icone(32),
};
for (const [nom, img] of Object.entries(sorties)) await png(img).toFile(`${OUT}/${nom}`);

// favicon.ico : conteneur ICO avec des images PNG (16, 32, 48)
const tailles = [16, 32, 48];
const images = await Promise.all(tailles.map((t) => png(icone(t)).toBuffer()));
const entete = Buffer.alloc(6 + 16 * images.length);
entete.writeUInt16LE(0, 0);
entete.writeUInt16LE(1, 2);
entete.writeUInt16LE(images.length, 4);
let decalage = entete.length;
images.forEach((img, i) => {
  const o = 6 + 16 * i;
  entete.writeUInt8(tailles[i], o);
  entete.writeUInt8(tailles[i], o + 1);
  entete.writeUInt16LE(1, o + 4); // plans
  entete.writeUInt16LE(32, o + 6); // bits par pixel
  entete.writeUInt32LE(img.length, o + 8);
  entete.writeUInt32LE(decalage, o + 12);
  decalage += img.length;
});
await writeFile('public/favicon.ico', Buffer.concat([entete, ...images]));

console.log(`Icônes générées dans ${OUT}/ (logo ${lw}×${lh} px, maskable à ${MASKABLE_ECHELLE * 100} %)`);
