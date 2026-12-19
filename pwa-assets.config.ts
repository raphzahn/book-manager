import { defineConfig, minimal2023Preset } from '@vite-pwa/assets-generator/config';

// Erzeugt beim Build alle PWA-Icons aus public/icon.svg (Beta: public/icon-beta.svg)
export default defineConfig({
  headLinkOptions: { preset: '2023' },
  preset: minimal2023Preset,
  // Die Beta bekommt ein eigenes Icon, damit man die beiden installierten Apps unterscheiden kann
  images: [process.env.APP_CHANNEL === 'beta' ? 'public/icon-beta.svg' : 'public/icon.svg'],
});
