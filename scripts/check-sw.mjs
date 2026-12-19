#!/usr/bin/env node
// Prüft den gebauten Service Worker (dist/sw.js) auf Fehler, die die Offline-Fähigkeit
// still zerstören würden:
//  - doppelte URLs in der Precache-Liste (Workbox bricht dann beim Start ab)
//  - fehlende Pflichtdateien (index.html, JS, CSS, Manifest)
//  - Dateien in der Liste, die im Build gar nicht existieren
//  - Aufräumen fremder Caches (würde den Offline-Speicher der Beta löschen)
//  - stabile Version: Beta-Seiten dürfen nicht mit der stabilen index.html beantwortet werden
// Aufruf nach dem Build: node scripts/check-sw.mjs

import { readFile, access } from 'node:fs/promises';
import { resolve } from 'node:path';

const dist = resolve(import.meta.dirname, '../dist');
const sw = await readFile(resolve(dist, 'sw.js'), 'utf8');

const listMatch = sw.match(/precacheAndRoute\(\s*(\[[\s\S]*?\])\s*,/);
if (!listMatch) fail('Keine precacheAndRoute-Liste in dist/sw.js gefunden.');

const urls = [...listMatch[1].matchAll(/url:\s*"([^"]+)"/g)].map((m) => m[1]);
const errors = [];

const seen = new Set();
for (const url of urls) {
  if (seen.has(url)) errors.push(`Doppelter Eintrag in der Precache-Liste: ${url}`);
  seen.add(url);
}

const required = [/^index\.html$/, /^assets\/.+\.js$/, /^assets\/.+\.css$/, /^manifest\.webmanifest$/, /^assets\/zxing_reader-.+\.wasm$/];
for (const pattern of required) {
  if (!urls.some((u) => pattern.test(u))) errors.push(`Pflichtdatei fehlt in der Precache-Liste: ${pattern}`);
}

for (const url of seen) {
  try {
    await access(resolve(dist, url));
  } catch {
    errors.push(`Datei aus der Precache-Liste fehlt im Build: ${url}`);
  }
}

if (/cleanupOutdatedCaches\s*\(/.test(sw)) {
  errors.push('Der Service Worker räumt fremde Caches auf (cleanupOutdatedCaches) und würde damit den Offline-Speicher der Beta löschen.');
}
const beta = process.env.APP_CHANNEL === 'beta';
if (!beta && !/denylist:\s*\[[^\]]*beta/.test(sw)) {
  errors.push('Der stabile Service Worker schliesst die Beta nicht aus (navigateFallbackDenylist für «beta/» fehlt).');
}

if (errors.length) fail(errors.join('\n'));
console.log(`✓ Service Worker ok (${beta ? 'Beta' : 'stabil'}): ${urls.length} Dateien vorgespeichert, keine Duplikate.`);

function fail(message) {
  console.error(`✗ Service-Worker-Prüfung fehlgeschlagen:\n${message}`);
  process.exit(1);
}
