# Book Manager – Persönliche Buchdatenbank & Serienverwaltung

Eine Smartphone-App (PWA) zur Verwaltung der eigenen Büchersammlung. Der Hauptzweck ist der **Flohmarkt**: Unterwegs soll man schnell sehen, welche Bände einer Serie man schon besitzt und welche noch fehlen, auch ohne Internetempfang.

```
Die Nebelgeborenen   ██████░░░░  4/6
Bd. 1 ✓  Bd. 2 ✓  Bd. 3 ✗  Bd. 4 ✓  Bd. 5 ✓  Bd. 6 ✗
```

## Status

🚧 **Etappe 2 abgeschlossen:** Bücher erfassen, bearbeiten, löschen und durchsuchen – auf dem Flohmarkt mit ✓ vorhanden / ✗ nicht in Sammlung. Als PWA installierbar und offline nutzbar.

| Etappe | Inhalt | Status |
|---|---|---|
| 0 | Datenquellen und Barcode-Scan prüfen → [Entscheidungen](docs/entscheidungen.md) | ✅ (Barcode-Test auf dem Gerät offen) |
| 1 | Gerüst: Vite, React, TS, PWA, Dexie, Deploy | ✅ |
| 2 | Bücher erfassen, bearbeiten, löschen + Suche (Titel, Autor, ISBN) | ✅ |
| 3 | Serien mit Fortschritt und fehlenden Bänden | ⏳ |
| 4 | ISBN-Nachschlagen (DNB, Open Library) | ⏳ |
| 5 | Barcode-Scan | ⏳ |
| 6 | Flohmarkt-Modus ausbauen (Scan, fehlende Bände der Serie) | ⏳ |
| 7 | Backup/Export und Feinschliff → MVP | ⏳ |

Später: Konto und Cloud-Sync, Einkaufsliste fehlender Bände, Lieblingsautoren und Neuerscheinungen.

## Tech-Stack

| Bereich | Technologie |
|---|---|
| UI | [React](https://react.dev) 19, [TypeScript](https://www.typescriptlang.org), [Tailwind CSS](https://tailwindcss.com) 4 |
| Build | [Vite](https://vite.dev) 8 |
| Lokale Datenbank | [Dexie.js](https://dexie.org) (IndexedDB), offline-first |
| PWA | [vite-plugin-pwa](https://vite-pwa-org.netlify.app) (Workbox), Icons generiert aus `public/icon.svg` |
| Routing | [React Router](https://reactrouter.com) (Hash-Routing, funktioniert auf GitHub Pages und offline) |
| Tests | [Vitest](https://vitest.dev) mit [fake-indexeddb](https://github.com/dumbmatter/fakeIndexedDB) |
| Hosting | GitHub Pages via GitHub Actions |
| Buchdaten | [Deutsche Nationalbibliothek (SRU)](https://www.dnb.de/sru) (CC0), [Open Library](https://openlibrary.org/developers/api) |

## Entwicklung

Voraussetzung: **Node.js ≥ 22.22**, empfohlen Node 26 LTS (siehe `.nvmrc`; mit nvm: `nvm use`).

```bash
npm install
```

```bash
npm run dev
```

| Befehl | Zweck |
|---|---|
| `npm run dev` | Entwicklungsserver mit Hot Reload |
| `npm test` | Alle Tests einmal ausführen, jeder Test wird einzeln mit ✓/✗ aufgelistet |
| `npm run test:coverage` | Tests mit Abdeckungsbericht (Konsole und `coverage/index.html`) |
| `npm run test:watch` | Tests im Watch-Modus |
| `npm run typecheck` | TypeScript prüfen |
| `npm run build` | Produktions-Build nach `dist/`, prüft danach den Service Worker (`scripts/check-sw.mjs`) |
| `npm run check:sw` | Service Worker im bestehenden Build prüfen (Duplikate, fehlende Dateien) |
| `npm run preview` | Build lokal ansehen (inkl. Service Worker) |

### Auf dem Handy testen

Der Service Worker und die Kamera funktionieren nur über HTTPS oder `localhost`. Am einfachsten ist die über GitHub Pages veröffentlichte Version. Lokal geht es per USB:

1. `npm run build && npm run preview`, das startet auf Port 4173.
2. Android-Handy per USB verbinden, USB-Debugging aktivieren.
3. In Chrome am Rechner `chrome://inspect/#devices` öffnen, **Port forwarding** `4173 → localhost:4173` einrichten.
4. Auf dem Handy `http://localhost:4173` öffnen.

## Tests

Jede Logik und jede Seite hat Unit- bzw. Komponententests (Vitest, Testing Library, jsdom). Ziel ist eine vollständige Abdeckung. Aktuell sind es **172 Tests mit 100 % Abdeckung** (Anweisungen, Zweige, Funktionen, Zeilen).

| Datei | Prüft |
|---|---|
| `src/domain/isbn.test.ts` | ISBN-Bereinigung, Prüfziffern, Umwandlung ISBN-10 → 13 |
| `src/domain/search.test.ts` | Suche: Umlaute (hüter/huter/hueter), Wortteile, ISBN ganz oder teilweise |
| `src/domain/bookForm.test.ts` | Formularprüfung: Pflichtfeld Titel, Jahr, ISBN, Autoren-Liste |
| `src/db/books.test.ts` | Bücher anlegen, ändern, löschen, Besitz umschalten, Duplikate per ISBN |
| `src/components/BookForm.test.tsx` | Formular: Formate, Speichern-Zustand, Hinweise und Fehler |
| `src/pages/books.pages.test.tsx` | Bücherliste, Erfassen, Detailansicht, Bearbeiten, Flohmarkt-Suche |
| `src/db/db.test.ts` | Datenbank: UUIDs, Zeitstempel, Buch in mehreren Serien, Sortierung nach Bandnummer |
| `src/lib/storage.test.ts` | Speicheranzeige und dauerhafter Speicher, auch ohne Browser-Unterstützung |
| `src/components/Layout.test.tsx` | Navigation, aktive Seite, Scrollen nach oben, Umleitung unbekannter Adressen |
| `src/pages/pages.test.tsx` | Serien- und Einstellungen-Seite |
| `src/App.test.tsx` | Start der App mit Hash-Routing |

Komponententests laufen in jsdom (Kommentar `// @vitest-environment jsdom` am Dateianfang), alle anderen in Node. Gemeinsame Helfer stehen in `src/test/`.

## Deployment (GitHub Pages)

Der Workflow [`.github/workflows/deploy.yml`](.github/workflows/deploy.yml) baut und testet die App bei jedem Push auf `main` und veröffentlicht sie unter `https://<benutzer>.github.io/<repo>/`.

Einmalig einrichten: Im Repository unter **Settings → Pages → Source** «GitHub Actions» wählen.

Danach die Seite auf dem Handy in Chrome öffnen und über **⋮ → Zum Startbildschirm hinzufügen** installieren.

## Datenmodell

Alle Datensätze haben `id` (UUID), `createdAt`, `updatedAt` und `deletedAt` (Soft-Delete). So ist ein späterer Cloud-Sync möglich. Definition: [`src/db/types.ts`](src/db/types.ts), Schema: [`src/db/db.ts`](src/db/db.ts).

```
Series ──< SeriesEntry >── Work ──< Edition ──< Copy
(Serie)    (Band-Nr.)      (Buch)   (Ausgabe,   (eigenes
                                     ISBN)       Exemplar)
```

- **Work** ist das Buch unabhängig von der Ausgabe. Es gilt als **vorhanden**, sobald mindestens ein Exemplar (Copy) existiert.
- **SeriesEntry** verbindet Buch und Serie mit Bandnummer. Ein Buch kann zu mehreren Serien gehören (z. B. Die Nebelgeborenen Bd. 4 = Wax & Wayne Bd. 1).

## Projektstruktur

```
src/
  components/           Layout, Navigation, gemeinsame UI-Bausteine
  db/                   Dexie-Datenbank, Datentypen (+ Tests)
  domain/               Reine Logik, z. B. ISBN-Prüfung (+ Tests)
  lib/                  Browser-Hilfsfunktionen (Speicher)
  test/                 Test-Setup und Helfer (renderApp, resetDb)
  pages/                Flohmarkt, Bücher, Serien, Einstellungen
public/icon.svg         App-Icon (Quelle für alle PWA-Icons)
docs/
  entscheidungen.md     Entscheidungen, geprüfte Fakten vs. Annahmen
  spike-ergebnisse*.md  Ergebnisse des Quellen-Vergleichs (generiert)
scripts/spike/          Etappe-0-Skripte (Quellen-Vergleich, Barcode-Test)
start.md                Ursprüngliche Projektbeschreibung
```

## Spike-Skripte (Etappe 0)

Diese Skripte brauchen keine Abhängigkeiten.

**Buchquellen vergleichen:** ISBNs in [`scripts/spike/isbns.txt`](scripts/spike/isbns.txt) eintragen (eine pro Zeile, Kommentar nach `#`), dann:

```bash
npm run spike:lookup
```

Das Ergebnis landet in [`docs/spike-ergebnisse.md`](docs/spike-ergebnisse.md). Eine andere Liste lässt sich als Argument übergeben, aus `isbns-xyz.txt` wird `docs/spike-ergebnisse-xyz.md`:

```bash
node scripts/spike/lookup.mjs scripts/spike/isbns-vorlaeufig.txt
```

Google Books wird nur mit eigenem Key sinnvoll abgefragt (`GOOGLE_BOOKS_API_KEY=… npm run spike:lookup`).

**Barcode-Scan testen:** [`scripts/spike/barcode-test.html`](scripts/spike/barcode-test.html) zeigt, ob der Browser ISBN-Barcodes nativ erkennt. Aufrufen wie oben unter «Auf dem Handy testen» beschrieben, z. B. mit `npx serve scripts/spike -l 3000` und Port forwarding auf 3000.

## Lizenz

Noch offen.
