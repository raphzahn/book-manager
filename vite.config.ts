/// <reference types="vitest/config" />
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { VitePWA } from 'vite-plugin-pwa';

// BASE_PATH wird beim Deploy auf GitHub Pages gesetzt (z. B. "/book-manager/")
const base = process.env.BASE_PATH ?? '/';

export default defineConfig({
  base,
  define: {
    __APP_VERSION__: JSON.stringify(process.env.npm_package_version ?? 'dev'),
  },
  plugins: [
    react(),
    tailwindcss(),
    VitePWA({
      registerType: 'autoUpdate',
      pwaAssets: { config: true, overrideManifestIcons: true },
      manifest: {
        name: 'Book Manager',
        short_name: 'Bücher',
        description: 'Persönliche Buchdatenbank & Serienverwaltung',
        lang: 'de',
        start_url: '.',
        scope: '.',
        display: 'standalone',
        orientation: 'portrait',
        background_color: '#1c1917',
        theme_color: '#1c1917',
      },
      workbox: {
        // Kein «webmanifest» hier: Das Plugin fügt das Manifest selbst hinzu. Ein doppelter Eintrag
        // lässt Workbox beim Start abbrechen, und die App wäre dann nicht offline-fähig.
        // scripts/check-sw.mjs prüft das nach jedem Build.
        globPatterns: ['**/*.{js,css,html,svg,png,ico}'],
        navigateFallback: 'index.html',
      },
    }),
  ],
  test: {
    environment: 'node',
    setupFiles: ['fake-indexeddb/auto'],
    include: ['src/**/*.test.ts'],
  },
});
