/// <reference types="vite/client" />
/// <reference types="vite-plugin-pwa/client" />

declare const __APP_VERSION__: string;
/** «stable» oder «beta», beim Build über die Umgebungsvariable APP_CHANNEL gesetzt */
declare const __APP_CHANNEL__: string;

interface ImportMetaEnv {
  /** API-Schlüssel für Google Books (eingeschränkt auf die Adresse der App); leer = ohne Google */
  readonly VITE_GOOGLE_BOOKS_KEY?: string;
}
