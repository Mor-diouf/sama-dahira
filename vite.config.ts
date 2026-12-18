import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';

export default defineConfig({
  plugins: [
    react(),
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['favicon.png', 'apple-touch-icon.png'],
      manifest: {
        id: '/',
        name: 'Dahira Tazawoudou Choubane',
        short_name: 'Tazawoudou',
        description: "L'application du Dahira : annonces, calendrier, projets, cotisations et membres.",
        lang: 'fr',
        dir: 'ltr',
        start_url: '/',
        scope: '/',
        display: 'standalone',
        orientation: 'portrait',
        background_color: '#0B3B2C',
        theme_color: '#0B3B2C',
        categories: ['lifestyle', 'social'],
        icons: [
          { src: 'pwa-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'pwa-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'pwa-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' }
        ]
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,svg,png,jpg,webp,woff2}'],
        // Le lecteur PDF n'est téléchargé que si l'on ouvre un PDF
        globIgnores: ['**/*cyrillic*', '**/*greek*', '**/*vietnamese*', '**/LecteurPdf-*.js', '**/pdf.worker*'],
        navigateFallback: '/index.html',
        // Réception et affichage des notifications
        importScripts: ['notifications-sw.js'],
        runtimeCaching: [
          {
            urlPattern: ({ url }) => url.hostname.endsWith('supabase.co') && url.pathname.startsWith('/rest/'),
            handler: 'NetworkFirst',
            options: { cacheName: 'supabase-data', networkTimeoutSeconds: 6, expiration: { maxEntries: 200, maxAgeSeconds: 60 * 60 * 24 * 7 } }
          },
          {
            // Affiches : chaque fichier a un nom unique, on le garde dans le téléphone (économie de données)
            urlPattern: ({ url }) => url.hostname.endsWith('supabase.co') && url.pathname.startsWith('/storage/v1/object/public/affiches/'),
            handler: 'CacheFirst',
            options: { cacheName: 'affiches', cacheableResponse: { statuses: [0, 200] }, expiration: { maxEntries: 60, maxAgeSeconds: 60 * 60 * 24 * 60 } }
          }
        ]
      }
    })
  ]
});
