// Génère les icônes de la PWA à partir de assets/Portik_icone.png
// et une version allégée du logo pour l'écran de démarrage.
//
// Usage : npm run icons
import sharp from 'sharp';
import { mkdir, writeFile } from 'node:fs/promises';

const SOURCE = 'assets/Portik_icone.png';
const LOGO = 'assets/Portik.png';
const OUT = 'public/icons';
const MASKABLE_ECHELLE = 0.7; // dessin réduit à 70 % : reste dans la zone sûre (cercle de 80 %)

await mkdir(OUT, { recursive: true });

// Couleur du fond, lue dans le coin de l'icône (fond uni)
const data = await sharp(SOURCE).extract({ left: 4, top: 4, width: 1, height: 1 }).raw().toBuffer();
const fond = { r: data[0], g: data[1], b: data[2], alpha: 1 };
const hex = '#' + [data[0], data[1], data[2]].map((v) => v.toString(16).padStart(2, '0')).join('');

const png = (img) => img.png({ compressionLevel: 9, palette: true, quality: 90 });
const carre = (taille) => sharp(SOURCE).resize(taille, taille, { kernel: 'lanczos3' });

async function maskable(taille) {
  const interieur = Math.round(taille * MASKABLE_ECHELLE);
  const dessin = await carre(interieur).png().toBuffer();
  return sharp({ create: { width: taille, height: taille, channels: 4, background: fond } })
    .composite([{ input: dessin, gravity: 'center' }]);
}

const sorties = {
  'icon-192.png': carre(192),
  'icon-512.png': carre(512),
  'apple-touch-icon-180.png': carre(180),
  'favicon-32.png': carre(32),
  'maskable-192.png': await maskable(192),
  'maskable-512.png': await maskable(512),
};
for (const [nom, img] of Object.entries(sorties)) await png(img).toFile(`${OUT}/${nom}`);

// favicon.ico : conteneur ICO avec des images PNG (16, 32, 48)
const tailles = [16, 32, 48];
const images = await Promise.all(tailles.map((t) => png(carre(t)).toBuffer()));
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

// Logo complet allégé (écran de démarrage, à propos)
await sharp(LOGO).resize(512, 512).png({ compressionLevel: 9, palette: true, quality: 90 }).toFile(`${OUT}/logo-512.png`);

console.log(`Icônes générées dans ${OUT}/ (fond ${hex})`);
