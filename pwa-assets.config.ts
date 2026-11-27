import { defineConfig, minimal2023Preset } from '@vite-pwa/assets-generator/config';

// Erzeugt beim Build alle PWA-Icons aus public/icon.svg
export default defineConfig({
  headLinkOptions: { preset: '2023' },
  preset: minimal2023Preset,
  images: ['public/icon.svg'],
});
