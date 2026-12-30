import { defineConfig } from 'vite';
import { svelte } from '@sveltejs/vite-plugin-svelte';
import { VitePWA } from 'vite-plugin-pwa';
import { execSync } from 'node:child_process';
import { readFileSync } from 'node:fs';

const pkg = JSON.parse(readFileSync('./package.json', 'utf8'));
let commit = 'dev';
try {
  commit = execSync('git rev-parse --short HEAD', { stdio: ['ignore', 'pipe', 'ignore'] }).toString().trim();
} catch {
  /* hors dépôt git */
}

const BLEU = '#0147d4';
/** Fond de l'écran de lancement Android (background_color) et de l'écran de chargement de l'appli */
const FOND = '#ffffff';

export default defineConfig({
  // Chemins relatifs : fonctionne sur GitHub Pages (/portik/) comme dans un futur emballage Capacitor
  base: './',
  build: {
    // MapLibre pèse à lui seul ~1 Mo (330 Ko gzip) : inévitable pour une carte vectorielle
    chunkSizeWarningLimit: 1400,
  },
  define: {
    __APP_VERSION__: JSON.stringify(pkg.version),
    __APP_COMMIT__: JSON.stringify(commit),
    __BUILD_DATE__: JSON.stringify(new Date().toISOString()),
    __COMMUNES_DATE__: JSON.stringify(JSON.parse(readFileSync('./data/communes.json', 'utf8')).recupere),
  },
  plugins: [
    svelte(),
    {
      // Mêmes couleurs dans index.html que dans le manifeste
      name: 'portik-couleurs',
      transformIndexHtml: {
        order: 'pre',
        handler: (html) => html.replaceAll('__PORTIK_BLEU__', BLEU).replaceAll('__PORTIK_FOND__', FOND),
      },
    },
    VitePWA({
      // « prompt » : un bandeau propose la mise à jour, l'appli ne se recharge jamais seule
      registerType: 'prompt',
      includeAssets: ['favicon.ico', 'icons/apple-touch-icon-180.png', 'icons/icon-512.png'],
      manifest: {
        id: './',
        name: 'Portik — parkings où ta voiture passe',
        short_name: 'Portik',
        description: 'Trouve un parking compatible avec la hauteur de ta voiture.',
        lang: 'fr',
        start_url: './',
        scope: './',
        display: 'standalone',
        orientation: 'portrait',
        theme_color: BLEU,
        background_color: FOND,
        icons: [
          { src: 'icons/icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
          { src: 'icons/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
          { src: 'icons/maskable-192.png', sizes: '192x192', type: 'image/png', purpose: 'maskable' },
          { src: 'icons/maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: {
        globPatterns: ['**/*.{js,mjs,css,html,ico,png,svg,woff2}'],
        maximumFileSizeToCacheInBytes: 3 * 1024 * 1024,
        runtimeCaching: [
          {
            // Carreaux de la France : l'adresse change avec le contenu, donc cache d'abord. Limite : toute la
            // France et de quoi garder quelques versions (environ 2 Mo) ; les moins récemment vus partent
            urlPattern: ({ url }) => /\/data\/france\/-?\d+_-?\d+\.json$/.test(url.pathname),
            handler: 'CacheFirst',
            options: {
              cacheName: 'portik-carreaux',
              expiration: { maxEntries: 120, purgeOnQuotaError: true },
              cacheableResponse: { statuses: [200] },
            },
          },
          {
            // Communes, pour chercher une ville : téléchargées à la première recherche, l'adresse change avec le contenu
            urlPattern: ({ url }) => /\/assets\/communes-[^/]+\.json$/.test(url.pathname),
            handler: 'CacheFirst',
            options: { cacheName: 'portik-communes', expiration: { maxEntries: 1 }, cacheableResponse: { statuses: [200] } },
          },
          {
            // Données de parkings : réseau d'abord, cache si hors ligne
            urlPattern: ({ url }) => url.pathname.includes('/data/') && url.pathname.endsWith('.json'),
            handler: 'NetworkFirst',
            options: { cacheName: 'portik-donnees', networkTimeoutSeconds: 5 },
          },
          {
            // Fond de carte : cache d'abord, volume limité
            urlPattern: ({ url }) => url.hostname === 'tiles.openfreemap.org',
            handler: 'CacheFirst',
            options: {
              cacheName: 'portik-tuiles',
              expiration: { maxEntries: 3000, maxAgeSeconds: 30 * 24 * 3600 },
              cacheableResponse: { statuses: [0, 200] },
            },
          },
        ],
      },
    }),
  ],
});
