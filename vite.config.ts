/// <reference types="vitest/config" />
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { VitePWA } from 'vite-plugin-pwa';

// BASE_PATH wird beim Deploy auf GitHub Pages gesetzt (z. B. "/book-manager/")
const base = process.env.BASE_PATH ?? '/';
// APP_CHANNEL=beta baut die Beta-Version (eigener Name, eigenes Icon, eigene Daten)
const beta = process.env.APP_CHANNEL === 'beta';

export default defineConfig({
  base,
  define: {
    __APP_VERSION__: JSON.stringify(process.env.npm_package_version ?? 'dev'),
    __APP_CHANNEL__: JSON.stringify(beta ? 'beta' : 'stable'),
  },
  plugins: [
    react(),
    tailwindcss(),
    VitePWA({
      registerType: 'autoUpdate',
      pwaAssets: { config: true, overrideManifestIcons: true },
      manifest: {
        name: beta ? 'Book Manager Beta' : 'Book Manager',
        short_name: beta ? 'Bücher Beta' : 'Bücher',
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
        // wasm: Ersatz-Barcode-Erkennung (zxing), damit der Scan auch offline in Browsern ohne eingebaute Erkennung geht
        globPatterns: ['**/*.{js,css,html,svg,png,ico,wasm}'],
        navigateFallback: 'index.html',
        // Die Beta liegt im Unterordner «beta/» und damit im Bereich des stabilen Service Workers.
        // Dieser darf Beta-Seiten nicht mit seiner eigenen index.html beantworten …
        navigateFallbackDenylist: beta ? [] : [new RegExp(`^${base}beta/`)],
        // … und beim Aktualisieren nicht den Offline-Speicher der Beta löschen: Workbox räumt sonst alle
        // Caches weg, deren Name die eigene Adresse enthält – und die Adresse der Beta beginnt genauso.
        // Veraltete Dateien im eigenen Cache entfernt Workbox trotzdem bei jedem Update.
        cleanupOutdatedCaches: false,
      },
    }),
  ],
  test: {
    // Standard: Node. Komponententests wählen jsdom per Kommentar «// @vitest-environment jsdom».
    environment: 'node',
    setupFiles: ['src/test/setup.ts'],
    // Tests laufen immer ohne echten Google-Schlüssel (auch im Workflow, wo er gesetzt ist)
    env: { VITE_GOOGLE_BOOKS_KEY: '' },
    include: ['src/**/*.test.{ts,tsx}'],
    // Jeden Test einzeln ausgeben (Name + ✓/✗), nicht nur die Zusammenfassung
    reporters: ['verbose'],
    coverage: {
      provider: 'v8',
      include: ['src/**/*.{ts,tsx}'],
      exclude: ['src/**/*.test.{ts,tsx}', 'src/test/**', 'src/main.tsx', 'src/vite-env.d.ts', 'src/db/types.ts'],
      reporter: ['text', 'html'],
    },
  },
});
