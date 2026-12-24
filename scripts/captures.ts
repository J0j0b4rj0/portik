// Captures d'écran du README (docs/captures/*.webp), à refaire à chaque version.
//
// Usage : npm run captures   (Chrome ou Chromium requis ; variable CHROME pour son chemin)
//
// L'appli tourne sur un serveur Vite de développement, dans un Chrome sans interface au format
// téléphone, avec un profil vide créé pour l'occasion puis effacé : un véhicule d'exemple (Renault
// Kangoo, 1,83 m), aucun favori, aucune position. Les images vont dans docs/captures/, hors de
// l'appli : ni embarquées dans le build, ni téléchargées par les utilisateurs.
import { mkdirSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import sharp from 'sharp';
import { createServer } from 'vite';
import { lancerChrome, pause, type Page } from './lib/chrome.ts';

const DOSSIER = new URL('../docs/captures/', import.meta.url);
/** Largeur des images (px) : affichées à 180 px dans le README, nettes sur un écran ×2 */
const LARGEUR_IMAGE = 360;
const VEHICULE = {
  id: 'exemple',
  nom: 'Renault Kangoo',
  hauteurMm: 1830,
  source: 'manuel',
  wikidata: null,
  accessoiresCm: 0,
  ajouteLe: '2026-01-01T00:00:00.000Z',
};
/** Centre de Bordeaux, et le quartier de Camille Jullian pour la fiche */
const CENTRE = [-0.5762, 44.8414];
const QUARTIER = [-0.57, 44.838];

/** Attend qu'une expression soit vraie dans la page */
async function attendre(page: Page, expression: string, delaiMs = 20000): Promise<void> {
  for (const debut = Date.now(); Date.now() - debut < delaiMs; await pause(250)) {
    if (await page.eval<boolean>(`!!(${expression})`).catch(() => false)) return;
  }
  throw new Error(`Délai dépassé : ${expression}`);
}

/** Vue de la carte, puis attente du rendu complet (tuiles comprises) */
async function vue(page: Page, [lon, lat]: number[], zoom: number): Promise<void> {
  await page.eval(`new Promise((ok) => {
    const c = window.__carte;
    c.jumpTo({ center: [${lon}, ${lat}], zoom: ${zoom}, padding: { top: 0, right: 0, bottom: 0, left: 0 } });
    c.once('idle', () => ok(true));
  })`);
  await pause(1500);
}

async function enregistrer(page: Page, nom: string): Promise<void> {
  const fichier = new URL(`${nom}.webp`, DOSSIER);
  const info = await sharp(await page.capture()).resize({ width: LARGEUR_IMAGE }).webp({ quality: 80 }).toFile(fichier.pathname.replace(/^\/(\w:)/, '$1'));
  console.log(`docs/captures/${nom}.webp : ${Math.round(info.size / 1024)} Ko`);
}

mkdirSync(DOSSIER, { recursive: true });
const serveur = await createServer({ logLevel: 'error', server: { port: 5317 } });
await serveur.listen();
const adresse = serveur.resolvedUrls!.local[0];
const profil = mkdtempSync(join(tmpdir(), 'portik-captures-'));
const page = await lancerChrome({ profil, port: 9417, largeur: 393, hauteur: 851 });
try {
  // Premier lancement : l'appli crée sa base, où l'on range le véhicule d'exemple
  await page.aller(adresse);
  await attendre(page, `window.__carte && window.__carte.loaded()`);
  await page.eval(`new Promise((ok, ko) => {
    const r = indexedDB.open('portik');
    r.onerror = () => ko(r.error);
    r.onsuccess = () => {
      const db = r.result;
      const tx = db.transaction(['vehicules', 'reglages'], 'readwrite');
      tx.objectStore('vehicules').put(${JSON.stringify(VEHICULE)});
      tx.objectStore('reglages').put(${JSON.stringify(VEHICULE.id)}, 'vehiculeActif');
      tx.oncomplete = () => { db.close(); ok(true); };
      tx.onerror = () => ko(tx.error);
    };
  })`);
  await page.recharger();
  await pause(1000);
  await attendre(page, `window.__carte && window.__carte.loaded() && document.querySelector('[data-bandeau-carte]')`);

  // 1. La carte : hauteurs, tarifs, le moins cher en bleu
  await vue(page, CENTRE, 15);
  await enregistrer(page, 'carte');

  // 2. Une fiche à mi-hauteur, avec « Y aller »
  await vue(page, QUARTIER, 15);
  const point = await page.eval<[number, number]>(`(() => {
    const c = window.__carte;
    const f = c.queryRenderedFeatures({ layers: ['parkings'] }).find((f) => f.properties.nom === 'Camille Jullian');
    const q = c.project(f.geometry.coordinates);
    return [q.x, q.y];
  })()`);
  await page.appui(...point);
  await attendre(page, `document.querySelector('.feuille h2')?.textContent === 'Camille Jullian'`);
  await pause(3000);
  await enregistrer(page, 'fiche');
  await page.eval(`document.querySelector('.fermer').click()`);
  await pause(800);

  // 3. La Liste triée par « moins cher (1 h) »
  await page.eval(`location.hash = '#/liste'`);
  await attendre(page, `document.querySelector('.liste select')`);
  await page.eval(`(() => { const s = document.querySelector('.liste select'); s.value = 'prix'; s.dispatchEvent(new Event('change', { bubbles: true })); })()`);
  await pause(1000);
  await enregistrer(page, 'liste');

  // 4. Le garage
  await page.eval(`location.hash = '#/parametres/garage'`);
  await pause(1500);
  await enregistrer(page, 'garage');

  if (page.erreurs.length) console.warn('Erreurs dans la page :', page.erreurs);
} finally {
  page.fermer();
  await serveur.close();
  await pause(500);
  rmSync(profil, { recursive: true, force: true });
}
