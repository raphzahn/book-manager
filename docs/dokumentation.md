# Dokumentation

Ausführliche Beschreibung von Funktionen, Aufbau und Entwicklung. Eine Kurzfassung steht in der [README](../README.md), die Begründungen für wichtige Entscheidungen in [entscheidungen.md](entscheidungen.md).

## Inhalt

1. [Funktionen](#1-funktionen)
2. [Tech-Stack](#2-tech-stack)
3. [Architektur und Projektstruktur](#3-architektur-und-projektstruktur)
4. [Datenmodell](#4-datenmodell)
5. [Suche](#5-suche)
6. [ISBN nachschlagen](#6-isbn-nachschlagen)
7. [Barcode-Scan](#7-barcode-scan)
8. [Backup](#8-backup)
9. [Offline und PWA](#9-offline-und-pwa)
10. [Beta-Version](#10-beta-version)
11. [Entwicklung](#11-entwicklung)
12. [Tests](#12-tests)
13. [Deployment](#13-deployment)
14. [Auf dem Handy testen](#14-auf-dem-handy-testen)
15. [Buchdatenquellen und Spike-Skripte](#15-buchdatenquellen-und-spike-skripte)

---

## 1. Funktionen

### Flohmarkt (Startseite)
- **Barcode scannen**: Kamera auf den Barcode der Buchrückseite halten; zur erkannten ISBN erscheint sofort ✓ / ✗. Nach Titel, Autor oder eingetippter ISBN sucht man unter «Bücher». Details in [Abschnitt 7](#7-barcode-scan).
- Das gefundene Buch zeigt deutlich **✓ vorhanden** oder **✗ nicht vorhanden**. Gehört das Buch zu Serien, steht darunter pro Serie:
  - Name und Band, z. B. «Die Nebelgeborenen · Bd. 4» (Link zur Serie)
  - eine **Bandleiste** mit einem Kästchen pro Band (✓ vorhanden, ✗ fehlt, ? unbekannt); der Band dieses Buchs ist hervorgehoben
  - «3/7 vorhanden · Es fehlen: 3, 5, 6, 7» bzw. «Serie vollständig ✓»
- Ein erfasstes, aber nicht vorhandenes Buch einer Serie wird als **«★ Gesucht – dieser Band fehlt dir noch»** hervorgehoben.
- ISBN nicht erfasst: «✗ Nicht in deiner Sammlung» mit Knopf **Als neues Buch erfassen**; die ISBN wird ins Formular übernommen.
- **Unbekannte ISBN**: Die App schlägt sie im Internet nach, zeigt Titel und Autor und vergleicht die Serie mit deinen Serien:

  | Meldung | Bedeutung |
  |---|---|
  | ★ Bd. 5 deiner Serie «…» – fehlt dir noch! | Der Band fehlt in deiner Sammlung (unbekannt, gesucht oder neuer Band) |
  | ✓ Bd. 1 von «…» hast du schon (in einer anderen Ausgabe) | Ein Band zählt unabhängig von der Ausgabe |
  | Gehört zu deiner Serie «…» | Serie stimmt, Bandnummer unbekannt |
  | Teil der Serie «…» | Serie, die du nicht sammelst |

  Offline erscheint stattdessen ein Hinweis; die Prüfung der eigenen Sammlung funktioniert immer.
- Die gescannte ISBN steht in der Adresse (`#/?q=…`) und bleibt erhalten, wenn man ein Buch öffnet und zurückgeht.
- Hinweis **«Als App installieren»** mit Knopf, solange die App noch nicht installiert ist und der Browser die Installation anbietet; lässt sich mit ✕ dauerhaft ausblenden.

### Bücher
- Liste aller erfassten Bücher mit Autor, Jahr und Besitz-Status
- Zähler «X Bücher erfasst, Y vorhanden»
- Suchfeld als Filter nach Titel, Autor oder ISBN (Details in [Abschnitt 5](#5-suche))
- **Filter** «Alle», «Vorhanden» (mit Exemplar) und «Gesucht» (ohne Exemplar), jeweils mit Anzahl passend zur aktuellen Suche
- **Sortieren** nach Titel (Voreinstellung), Autor (Nachname = letztes Wort des ersten Autors), Jahr (neueste zuerst) oder «Zuletzt erfasst». Titel werden wie im Deutschen verglichen (Umlaute, Gross-/Kleinschreibung egal, «Band 2» vor «Band 10»); Bücher ohne Autor bzw. Jahr stehen am Ende, gleiche Werte nach Titel.
- Sortierung und Filter bleiben gespeichert, bis man sie ändert (pro Version, die Beta merkt sich ihre eigene Wahl)

### Buch erfassen und bearbeiten
| Feld | Pflicht | Prüfung |
|---|---|---|
| Titel | ja | darf nicht leer sein |
| Autor(en) | – | mehrere mit Komma, Semikolon oder Zeilenumbruch; Duplikate werden entfernt |
| Jahr | – | vier Ziffern, zwischen 1450 und nächstem Jahr |
| Format | – | Auswahl: Hardcover, Taschenbuch, Paperback, Broschur, Hörbuch, E-Book, Comic |
| ISBN | – | 10 oder 13 Stellen, Bindestriche und Leerzeichen egal, Prüfziffer wird geprüft; ISBN-10 wird in ISBN-13 umgewandelt |
| Verlag, Notizen | – | – |
| Genre | – | Vorschläge: Fantasy, Science-Fiction, Krimi & Thriller, Roman, Sachbuch, Kinder & Jugend sowie alle schon verwendeten Genres; eigene Genres frei eintippbar |
| Lesestatus | – | Ungelesen (vorausgewählt), Am Lesen, Gelesen |
| Ich besitze dieses Buch | – | vorausgewählt |

- Fehler erscheinen direkt am Feld, der Cursor springt ins erste fehlerhafte Feld.
- **ISBN scannen**: Knopf neben der ISBN öffnet die Kamera; die erkannte ISBN wird eingetragen und sofort nachgeschlagen (offline nur eingetragen).
- **Nachschlagen**: Knopf neben der ISBN, füllt leere Felder aus der Deutschen Nationalbibliothek und Open Library und schlägt Serien vor (Details in [Abschnitt 6](#6-isbn-nachschlagen)). Kommt die ISBN aus der Flohmarkt-Suche, wird automatisch nachgeschlagen.
- **Online nach Titel und Autor suchen**: Knopf unter dem Autor-Feld, sucht mit dem eingetippten Titel und/oder Autor in den Buchdatenbanken und zeigt die Treffer in einem Popup. Ein Tipp auf einen Treffer übernimmt ihn (Details in [Abschnitt 6](#6-isbn-nachschlagen)). Hilft bei Büchern, deren ISBN nirgends erfasst ist (z. B. viele E-Books von Indie-Autoren).
- **Duplikat-Warnung**: Ist die ISBN schon erfasst, erscheint ein Hinweis mit Link zum vorhandenen Buch. Speichern bleibt möglich (z. B. Zweitexemplar). Beim Bearbeiten wird das Buch selbst nicht als Duplikat gemeldet.

### Detailansicht
- Alle ausgefüllten Angaben (leere werden ausgeblendet), ISBN lesbar als `978-3492704793`
- **Lesestatus** direkt umschalten: Ungelesen, Am Lesen, Gelesen
- «Als vorhanden / nicht vorhanden markieren»
- Bearbeiten
- Löschen mit Bestätigung im Popup

### Einstellungen
- **App installieren**: Knopf, der den Installationsdialog des Browsers öffnet. Ist die App schon installiert, steht dort «✓ Die App ist installiert». Bietet der Browser keinen Knopf an (z. B. Samsung Internet, Firefox, Safari), erscheint eine Anleitung für die Installation über das Browsermenü.
- Anzahl Bücher, Serien, Ausgaben und Exemplare (ohne gelöschte Einträge)
- **Genres**: alle Genres, die Bücher haben, alphabetisch mit Anzahl Bücher. **Umbenennen** ändert das Genre bei allen Büchern auf einmal; heisst das neue Genre wie ein vorhandenes, werden beide zusammengelegt (das Popup weist darauf hin). **Entfernen** nimmt das Genre allen Büchern weg, die Bücher bleiben. Beides erst nach Bestätigung im Popup. Die sechs festen Vorschläge bleiben im Formular immer auswählbar.
- **Backup** (siehe [Abschnitt 8](#8-backup)): als Datei speichern, teilen, wiederherstellen; Anzeige des letzten Backups mit Erinnerung nach 30 Tagen
- Speicherstatus (belegt, verfügbar, dauerhaft) und Knopf **Dauerhaften Speicher anfordern**. Die Daten liegen nur im Speicher des Browsers auf dem Gerät. Ohne diese Freigabe darf der Browser sie von selbst löschen, etwa wenn der Gerätespeicher knapp wird oder die Seite lange nicht genutzt wurde; mit der Freigabe löscht er sie nie automatisch. Empfohlen: nach der Installation einmal antippen (bei installierten Apps erteilt Chrome die Freigabe meist ohne Rückfrage). Gegen Deinstallation oder das Löschen der Browserdaten schützt nur ein Backup.
- **Beta-Version** (siehe [Abschnitt 10](#10-beta-version)): zur Beta wechseln bzw. in der Beta zurück zur stabilen Version, mit dem Hinweis, dass Änderungen in der Beta bleiben; in der Beta zusätzlich «Sammlung erneut übernehmen …»
- **Datenbank leeren**: löscht alle Bücher, Serien, Ausgaben und Exemplare endgültig. Vorher erscheint ein **Popup** mit der Anzahl betroffener Bücher und Serien, das mit «Alles löschen» bestätigt werden muss; «Abbrechen», Esc oder ein Tipp neben das Popup brechen ab. Bei leerer Datenbank ist der Knopf gesperrt.
- **Version** der App (in der Beta mit dem Zusatz «(Beta)»)

### Serien
- **Übersicht**: alle Serien alphabetisch mit Autoren und Fortschrittsbalken («4/6»). Ist eine Serie vollständig, wird der Balken grün.
- **Serie anlegen und bearbeiten**: Name (Pflicht), Autoren, Anzahl Bände (optional, 1–999), Status (läuft noch, abgeschlossen, unbekannt), Notizen.
- **Detailansicht**: alle Bände der Reihe nach, jeweils mit Status:

  | Zeichen | Bedeutung |
  |---|---|
  | ✓ vorhanden | Mindestens ein Buch mit dieser Bandnummer ist vorhanden |
  | ✗ fehlt | Buch erfasst, aber nicht vorhanden (gesuchter Band) |
  | ? unbekannt | Bandnummer ohne erfasstes Buch, z. B. Bd. 3, wenn 1, 2 und 4 erfasst sind |

  Darüber steht «Es fehlen: 2, 3». Bei unbekannten Bänden führt **Erfassen** direkt zum Formular, mit Bandnummer und Autoren der Serie vorbelegt. Nach dem Speichern geht es zurück zur Serie.
- **Buch zuordnen**: ein bereits erfasstes Buch mit Bandnummer der Serie hinzufügen oder ein neues Buch für die Serie erfassen.
- **Fehlende Bände online suchen**: sucht die Serie bei Inventaire und schlägt ihre Bände mit Nummer und Titel vor (Details unter [Seriendaten online](#seriendaten-online)). Braucht eine Internetverbindung.
- **Löschen** mit Bestätigung im Popup. Die Bücher bleiben erhalten, nur die Zuordnungen werden entfernt.

### Serien in der Buch-Detailansicht
- Abschnitt **Serien** mit allen Serien des Buchs und Bandnummer, z. B. «Die Nebelgeborenen · Bd. 4». Ein Buch kann zu mehreren Serien gehören.
- Zuordnen zu einer weiteren Serie (Auswahl und Bandnummer) und Entfernen per ✕.

### Bandnummern
| Eingabe | wird gelesen als |
|---|---|
| `3`, `Band 3`, `Bd. 3`, `Nr. 3`, `Teil 3`, `Vol. 3`, `#3` | Band 3 |
| `2,5` oder `2.5` | Band 2,5 (Zwischenband, wird zwischen 2 und 3 einsortiert) |
| leer oder Text wie `Staffel 8` | ohne Nummer; der Text bleibt erhalten und wird angezeigt, der Band steht am Ende der Liste |

**Fortschritt** = vorhandene Bände ÷ alle Plätze. Alle Plätze sind die erfassten Bandnummern, die Lücken von 1 bis zur höchsten Nummer bzw. zur angegebenen Anzahl Bände und die Bände ohne Nummer. Zwischenbände (2,5) zählen mit, erzeugen aber keine Lücken. Gibt es mehrere Bücher mit derselben Nummer (z. B. zwei Ausgaben), reicht eines davon für «vorhanden».

---

## 2. Tech-Stack

| Bereich | Technologie |
|---|---|
| UI | [React](https://react.dev) 19, [TypeScript](https://www.typescriptlang.org) 7, [Tailwind CSS](https://tailwindcss.com) 4 |
| Build | [Vite](https://vite.dev) 8 |
| Lokale Datenbank | [Dexie.js](https://dexie.org) 4 (IndexedDB) mit `dexie-react-hooks` (`useLiveQuery`) |
| Barcode-Scan | Eingebaute `BarcodeDetector`-API des Browsers, sonst [barcode-detector](https://github.com/Sec-ant/barcode-detector) mit zxing-wasm (mit der App ausgeliefert) |
| PWA | [vite-plugin-pwa](https://vite-pwa-org.netlify.app) (Workbox), Icons generiert aus `public/icon.svg` |
| Routing | [React Router](https://reactrouter.com) mit Hash-Routing (`#/buecher`), funktioniert ohne Server-Konfiguration und offline |
| Tests | [Vitest](https://vitest.dev) 5, [Testing Library](https://testing-library.com), jsdom, fake-indexeddb, Coverage mit v8 |
| Hosting | GitHub Pages via GitHub Actions |
| Node.js | 26 LTS (`.nvmrc`), mindestens 22.22 |

Warum diese Wahl: Rein statische App ohne eigenes Backend, also keine Betriebskosten und nichts zu warten. Passt zu einem Nebenprojekt mit 5–10 Stunden pro Woche. Details in [entscheidungen.md](entscheidungen.md).

---

## 3. Architektur und Projektstruktur

Die Logik ist in Schichten getrennt. Nur die oberste Schicht kennt React.

```
pages/, components/   Oberfläche (React)
        │
db/books.ts           Datenzugriff: verbindet Buch, Ausgabe und Exemplar
        │
db/db.ts              Dexie-Datenbank (IndexedDB), Schema
        │
lookup/               Buchdaten aus dem Internet (DNB, Open Library)
        │
domain/               Reine Funktionen ohne Datenbank und ohne React:
                      ISBN-Prüfung, Suche, Formularprüfung
```

```
src/
  App.tsx               Routen (AppRoutes) und HashRouter
  components/
    Layout.tsx          Rahmen mit Navigation unten, scrollt bei Seitenwechsel nach oben
    BookForm.tsx        Formular zum Erfassen und Bearbeiten
    BookList.tsx        Bücherliste mit Besitz-Badge
    BookSeriesSection.tsx  Serien eines Buchs (Detailansicht)
    SeriesForm.tsx      Formular für Serien
    ClearDatabase.tsx   «Datenbank leeren» mit Sicherheitsabfrage
    GenreSection.tsx    Genres umbenennen, zusammenlegen, entfernen (Einstellungen)
    ConfirmDialog.tsx   Bestätigungs-Popup
    Modal.tsx           Popup mit Titelzeile und «Schliessen» (Suchergebnisse, Seriendaten)
    SeriesImport.tsx    Popup «Fehlende Bände online suchen»
    BarcodeScanner.tsx  Kamera-Scanner für ISBN-Barcodes
    InstallApp.tsx      Installations-Hinweis (Startseite) und -Bereich (Einstellungen)
    ChannelSection.tsx  Beta: Wechsel, Übernahme beim ersten Start, BETA-Schild
    BackupSection.tsx   Backup speichern, teilen, wiederherstellen
    ProgressBar.tsx     Fortschrittsbalken
    SeriesStrip.tsx     Bandleiste (ein Kästchen pro Band)
    ui.tsx              Suchfeld, Badges, Knöpfe, Zurück-Link
    PageHeader.tsx      Seitentitel, Hinweis bei leeren Listen
    Icons.tsx           SVG-Icons
  pages/                Flohmarkt, Bücher, Buch (neu/Detail/bearbeiten), Serien, Einstellungen
  db/
    types.ts            Datentypen
    db.ts               Dexie-Schema, createEntity(), isActive(), clearAllData()
    books.ts            listBooks, getBook, createBook, updateBook, setOwned, deleteBook, findBooksByIsbn
    backup.ts           exportAllData, replaceAllData (Backup)
    channelCopy.ts      Beta: Sammlung der stabilen Version lesen und kopieren
    series.ts           listSeries, getSeries, createSeries, updateSeries, deleteSeries,
                        addToSeries, removeFromSeries, getSeriesOfBook, findOrCreateSeries
  domain/
    isbn.ts             normalizeIsbn, Prüfziffern, ISBN-10 → 13
    search.ts           matchesQuery, filterBooks
    bookList.ts         Bücherliste sortieren (Titel, Autor, Jahr, zuletzt erfasst) und nach Besitz filtern
    bookForm.ts         parseBookForm, toFormValues, Formate
    seriesForm.ts       parseSeriesForm, Status-Bezeichnungen
    seriesStatus.ts     computeSeriesStatus (Bände, Lücken, Fortschritt), parseVolumeNumber
    seriesImport.ts     planImport: welche Online-Bände vorausgewählt werden
    fleaMarket.ts       Serien-Kontext zu Treffern, Abgleich mit eigenen Serien
    backup.ts           Backup-Format: erstellen, prüfen, lesen
  lookup/
    lookup.ts           lookupIsbn: beide Quellen abfragen und zusammenführen
    search.ts           searchBooks: nach Titel und Autor suchen (alle Quellen)
    googleBooks.ts      Google-Books-Abfrage (nur mit Schlüssel), Serie aus dem Titel
    dnb.ts              DNB-Abfrage, Auswertung der MARC-Datensätze
    openLibrary.ts      Open-Library-Abfrage
    marc.ts             Leser für MARC21-XML
    seriesSuggestions.ts  Serienvorschläge bereinigen, Verlagsreihen aussortieren
    inventaire.ts       Seriensuche und Bände einer Serie (Inventaire, Bandnummern ergänzt aus Wikidata)
    fixtures/           Echte Antworten der Quellen für die Tests
  lib/
    barcode.ts          Barcode-Erkennung (eingebaut oder zxing-wasm)
    install.ts          App-Installation: Angebot des Browsers abfangen, Installationsdialog
    storage.ts          Speicherstatus des Browsers
    useModal.ts         Verhalten der Popups: Fokus, Esc, Tab bleibt im Popup
    useOnline.ts        Online/Offline-Status als React-Hook
    useIsbnLookup.ts    Nachschlagen einer ISBN als React-Hook (verwirft veraltete Ergebnisse)
    backupFile.ts       Backup-Datei speichern und teilen, Datum des letzten Backups
    bookListPrefs.ts    Gewählte Sortierung und Filter der Bücherliste merken
    channel.ts          Kanal (stabil/Beta): Datenbank-Name, Adressen, gewählter Kanal, Weiterleitung
  test/                 Test-Setup und Helfer (renderApp, resetDb)
public/icon.svg         App-Icon (Quelle für alle PWA-Icons)
public/icon-beta.svg    Icon der Beta-Version
scripts/
  check-sw.mjs          Prüft den gebauten Service Worker
  spike/                Etappe-0-Skripte (Quellen-Vergleich, Barcode-Test)
docs/                   Dokumentation, Entscheidungen, Spike-Ergebnisse
start.md                Ursprüngliche Projektbeschreibung
```

### Seiten und Adressen

| Adresse | Seite |
|---|---|
| `#/` (optional `?q=<ISBN>`) | Flohmarkt |
| `#/buecher` (optional `?q=…`) | Bücherliste |
| `#/buecher/neu` (optional `?q=…` zum Vorbelegen) | Buch erfassen |
| `#/buecher/:id` | Detailansicht |
| `#/buecher/:id/bearbeiten` | Buch bearbeiten |
| `#/buecher/neu?serie=ID&band=N` | Buch erfassen und direkt einer Serie zuordnen |
| `#/serien` | Serienübersicht |
| `#/serien/neu` | Serie anlegen |
| `#/serien/:id` | Seriendetail mit allen Bänden |
| `#/serien/:id/bearbeiten` | Serie bearbeiten |
| `#/einstellungen` | Einstellungen |
| alles andere | Umleitung auf `#/` |

---

## 4. Datenmodell

Definition: [`src/db/types.ts`](../src/db/types.ts), Schema: [`src/db/db.ts`](../src/db/db.ts).

```
Series ──< SeriesEntry >── Work ──< Edition ──< Copy
(Serie)    (Band-Nr.)      (Buch)   (Ausgabe,   (eigenes
                                     ISBN)       Exemplar)
```

| Tabelle | Bedeutung | Wichtige Felder |
|---|---|---|
| `series` | Serie, z. B. «Die Nebelgeborenen» | `name`, `authors`, `totalVolumes`, `status` |
| `works` | Buch, unabhängig von der Ausgabe | `title`, `authors`, `year`, `notes`, `readingStatus` (unread, reading, read; fehlt bei älteren Daten = unread), `genre` (leer = kein Genre) |
| `seriesEntries` | Zuordnung Buch ↔ Serie (n:m) | `seriesId`, `workId`, `volumeNumber` (auch 2.5), `volumeLabel` |
| `editions` | Konkrete Ausgabe | `workId`, `isbn13`, `publisher`, `format`, `year`, `source` (manual, dnb, openlibrary, google, inventaire) |
| `copies` | Eigenes Exemplar | `editionId`, `acquiredAt`, `price`, `condition` |

Regeln:
- Ein Buch gilt als **vorhanden**, sobald mindestens ein aktives Exemplar existiert. Ein erfasstes Buch ohne Exemplar ist **nicht vorhanden** (z. B. ein gesuchter Band).
- Ein Buch kann zu **mehreren Serien** gehören: «Hüter des Gesetzes» ist Die Nebelgeborenen Bd. 4 und Wax & Wayne Bd. 1.
- Im MVP bearbeitet die Oberfläche pro Buch genau eine Ausgabe, die älteste («Hauptausgabe»). Das Modell erlaubt mehrere.
- **Sync-fähig**: Jeder Datensatz hat `id` (UUID), `createdAt`, `updatedAt` und `deletedAt`. `updatedAt` wird bei jeder Änderung automatisch gesetzt. Gelöscht wird nur weich (`deletedAt`), damit ein späterer Cloud-Sync Löschungen übertragen kann.
- Löschen eines Buchs markiert auch seine Ausgaben, Exemplare und Serienzuordnungen als gelöscht. Die Serie selbst bleibt bestehen.
- Schema-Änderungen immer als neue Version (`this.version(2)…`), nie Version 1 ändern.

---

## 5. Suche

Umgesetzt in [`src/domain/search.ts`](../src/domain/search.ts), genutzt auf der Bücher-Seite.

| Eingabe | Verhalten | Beispiel |
|---|---|---|
| Gültige ISBN (10 oder 13 Stellen) | nur exakter ISBN-Treffer; ISBN-10 wird umgewandelt | `978-3-492-70664-3`, `3-551-55167-7` |
| Nur Ziffern, mindestens 4 | Teil einer ISBN **oder** Text im Titel | `31691` findet «Der Marsianer» |
| Text | jedes Wort muss in Titel oder Autor vorkommen, Reihenfolge egal | `brandon hüter` |

- **Umlaute**: «hüter», «huter» und «hueter» finden dasselbe. ß wird wie «ss» behandelt, Akzente werden ignoriert (é → e).
- **Gross-/Kleinschreibung und Satzzeichen** spielen keine Rolle.
- **Wortteile** werden gefunden: «geborenen» findet «Nebelgeborenen». Dafür findet «der» auch «Sanderson». Das ist gewollt: Ein Treffer zu viel ist harmloser als ein übersehenes Buch.

---

## 6. ISBN nachschlagen

Umgesetzt in [`src/lookup/`](../src/lookup/). Beim Klick auf **Nachschlagen** fragt die App **gleichzeitig** alle Quellen ab (schneller bei schlechtem Empfang) und führt die Antworten zusammen:

| Quelle | Rolle | Liefert |
|---|---|---|
| Deutsche Nationalbibliothek (SRU, MARC21) | Vorrang | Titel, Autoren, Jahr, Verlag, Format, Serien |
| Open Library | füllt Lücken | z. B. Serie bei Harry Potter, Format «Taschenbuch» |
| Google Books | füllt weitere Lücken (nur mit Schlüssel, siehe unten) | Titel, Autoren, Jahr, Verlag, Serie aus dem Titel – kennt viele englische und Indie-Bücher, auch E-Books |

**Was übernommen wird**: Titel, Autor(en), Jahr, Format und Verlag – aber nur in **leere** Felder. Was schon eingetippt ist, bleibt. Die Meldung nennt die Quelle(n) und die übernommenen Felder.

**Auswertung der DNB-Daten** (MARC21):
- Autoren aus Feld 100/700 mit Rolle «aut» (Übersetzer und Originaltitel werden nicht übernommen), «Sanderson, Brandon» → «Brandon Sanderson»
- Jahr aus Steuerfeld 008 (zuverlässiger als die Angabe «10/15» im Impressum)
- Format: **E-Book** (Text als Online-Ressource), **Hörbuch** (Tonaufnahme), sonst aus der Einband-Angabe («Pp.» → Hardcover, «Broschur», «kart.» → Broschur, «Taschenbuchausgabe» → Taschenbuch)
- Zerlegte Umlaute der DNB («u» + Trema) werden in die übliche Form «ü» umgewandelt, damit Suche und Serienabgleich funktionieren

**Serienvorschläge**:
- Echte Buchreihen werden vorgeschlagen und sind vorausgewählt; beim Speichern wird das Buch zugeordnet. Gibt es die Serie noch nicht (Name ohne Rücksicht auf Gross-/Kleinschreibung), wird sie angelegt.
- **Verlagsreihen werden aussortiert**: Die DNB kennzeichnet fortlaufende Verlagsreihen («Goldmann 45739», «Oetinger-Taschenbuch 134») im Feld 800/830 $7 mit «as»; nicht verfolgte Reihenangaben (Feld 490, Indikator 0, z. B. «Hobbit-Presse») zählen nicht. Zusätzlich gelten Regeln: bekannte Verlagsreihen, Name ≈ Verlag, Bandnummer mit 3 oder mehr Stellen.
- Serie und Band im Titel werden erkannt («Die Tribute von Panem», «[Bd. 1]. Tödliche Spiele» → Titel «Tödliche Spiele», Serie mit Band 1).
- Wird ein Buch aus einer Serie heraus erfasst, gibt es keine Vorschläge (die Serie steht schon fest).

**Fehlerfälle**:

| Fall | Meldung |
|---|---|
| Keine Quelle kennt die ISBN | «Zu dieser ISBN wurde nichts gefunden …» |
| Gerät offline | Knopf gesperrt mit Hinweis; wird automatisch wieder aktiv, sobald das Netz zurück ist |
| Netzwerkfehler bei allen Quellen | «Keine Internetverbindung …» |
| Einzelne Quellen fallen aus, die übrigen finden nichts | «Nichts gefunden. Google Books antwortet gerade nicht. …» (mit den Namen der ausgefallenen Quellen) |
| Keine Antwort nach 10 Sekunden | «Zeitüberschreitung …» |
| Serverfehler bei allen Quellen | «Die Buchdatenbanken sind gerade nicht erreichbar …» |

Fällt nur eine Quelle aus, werden die Daten der anderen verwendet.

### Suche nach Titel und Autor

Umgesetzt in [`src/lookup/search.ts`](../src/lookup/search.ts). Alle Quellen werden gleichzeitig gefragt, je höchstens 20 Treffer:

| Quelle | Abfrage | Liefert |
|---|---|---|
| DNB | wortweise, z. B. `tit=Kinder and tit=Nebels and per=Sanderson` (ganze Wörter, Gross-/Kleinschreibung egal) | jede Ausgabe einzeln (Hardcover, Taschenbuch, E-Book, Hörbuch …) mit ISBN, Format und Serien – stark bei deutschen Büchern |
| Open Library | `search.json?title=…&author=…` | ein Eintrag pro Werk mit Autor, Jahr der Erstausgabe, Verlag und einer ISBN – findet auch englische Indie-Bücher (z. B. «Curse Breaker») |
| Google Books | `intitle:… inauthor:…` (nur mit Schlüssel) | einzelne Ausgaben mit ISBN, Verlag, Jahr; Serie aus dem Titel – findet z. B. «The Wandering Inn» |

- Reihenfolge: DNB, Open Library, Google Books. Kommt eine ISBN in mehreren Quellen vor, erscheint sie nur einmal; die späteren Quellen füllen nur Lücken (z. B. Verlag oder Serie).
- **Was übernommen wird**: Titel und Autor werden ersetzt (sie waren nur Suchbegriffe). Jahr, Format, Verlag und ISBN kommen nur in **leere** Felder – eine schon eingetragene ISBN (z. B. die eines E-Books, das keine Quelle kennt) bleibt also stehen. Serienvorschläge wie beim Nachschlagen.
- Findet das Nachschlagen eine ISBN nicht, weist die Meldung auf die Suche nach Titel und Autor hin.
- Die Treffer erscheinen als Popup über dem Formular. «Schliessen», Esc oder ein Tipp daneben schliesst es, ohne etwas zu ändern.
- Fällt eine Quelle aus, erscheinen die Treffer der übrigen mit dem Hinweis «… antwortet gerade nicht. Es können Treffer fehlen.».
- Fehlerfälle wie beim Nachschlagen; bei keinem Treffer: «Nichts gefunden. Weniger Wörter oder nur den Nachnamen versuchen …».
- Ohne Google-Schlüssel wird z. B. «The Wandering Inn» nicht gefunden (DNB und Open Library kennen es nicht oder ohne Angaben).

### Google Books

Umgesetzt in [`src/lookup/googleBooks.ts`](../src/lookup/googleBooks.ts). Google Books braucht einen eigenen API-Schlüssel. Ohne Schlüssel wird Google einfach übersprungen; alles andere funktioniert gleich.

- **Schlüssel**: Umgebungsvariable `VITE_GOOGLE_BOOKS_KEY` beim Build. Lokal in `.env.local` (wird nicht committet), auf GitHub als Repository-Secret `GOOGLE_BOOKS_API_KEY` (der Workflow gibt es an beide Builds weiter).
- **Der Schlüssel ist im App-Code lesbar** – wie bei jeder App, die nur im Browser läuft. Deshalb muss er in der Google Cloud Console eingeschränkt sein:
  - Anwendungseinschränkung «Websites»: die Domain der App **ohne Unterordner** (z. B. `https://<benutzer>.github.io/*`; Browser senden an Google nur die Domain, mit `/<repo>/*` antwortet Google deshalb mit HTTP 403) und für die Entwicklung `http://localhost:5173/*` und `http://localhost:4173/*`
  - API-Einschränkung: nur «Books API»
  - Kontingent: standardmässig 1000 Anfragen pro Tag; ist es aufgebraucht (HTTP 429), liefern DNB und Open Library weiter Ergebnisse, und die Suche weist auf den Ausfall hin.
- **Serie im Titel**: Google hängt die Serie oft an («Fae and Fare (The Wandering Inn Series, Book 3)»). Sie wird abgetrennt und als Serienvorschlag angeboten.
- **Datenschutz**: Mit Schlüssel gehen ISBN bzw. Suchbegriffe auch an Google.

### Seriendaten online

Umgesetzt in [`src/lookup/inventaire.ts`](../src/lookup/inventaire.ts), [`src/domain/seriesImport.ts`](../src/domain/seriesImport.ts) und [`src/components/SeriesImport.tsx`](../src/components/SeriesImport.tsx). In der Serienansicht öffnet **Fehlende Bände online suchen** ein Popup:

1. **Serie suchen**: Vorbelegt ist der Name der eigenen Serie. Inventaire liefert bis zu 10 Serien mit Kurzbeschreibung (z. B. «Fantasy-Romanreihe von Brandon Sanderson»). Findet die Suche nichts, hilft oft der Originaltitel.
2. **Serie wählen**: Die Bände erscheinen mit Nummer, Titel und Erscheinungsjahr. Titel kommen auf Deutsch, wenn vorhanden, sonst in einer anderen Sprache. Unterserien werden ausgelassen.
3. **Prüfen und übernehmen**: Vorausgewählt sind nur erschienene, nummerierte Bände, deren Nummer in der eigenen Serie noch frei ist. Nicht vorausgewählt (aber wählbar): Bände ohne Nummer, ohne Erscheinungsdatum, mit Datum in der Zukunft oder mit einer Nummer, die schon ein anderer Online-Band hat. Bereits belegte Nummern sind gesperrt («schon erfasst»).

Übernommene Bände werden als **gesuchte Bücher** (ohne Exemplar, ohne ISBN) mit den Autoren der Serie angelegt und zugeordnet; Quelle der Ausgabe ist `inventaire`. Eigene Bücher und Zuordnungen werden nie geändert. Das Speichern geschieht in einer Transaktion: Scheitert es, wird gar nichts angelegt.

- **Abfragen**: Inventaire `api/search?types=series` (Suche), `api/entities?action=serie-parts` (Bände) und `action=by-uris` (Titel, alle Bände in einer Abfrage). Kennt Inventaire die Nummer eines Bands nicht, fragt die App sie bei Wikidata ab (SPARQL, Qualifikator «Reihenfolge» P1545 bei «Teil der Serie» P179). Fällt Wikidata aus, gelten die Nummern von Inventaire.
- Beide Dienste brauchen keinen Schlüssel und erlauben Abfragen aus dem Browser. Die Daten stehen unter CC0.
- **Zeitlimit** 10 Sekunden pro Schritt. Fehlermeldungen: keine Verbindung, Zeitüberschreitung, Dienst nicht erreichbar.
- **Grenzen**: Die Nummern folgen der Originalausgabe; deutsche Ausgaben sind teils anders aufgeteilt (z. B. «Das Lied von Eis und Feuer»). Manche Serien gibt es nur unter dem englischen Namen, manche fehlen oder sind lückenhaft.
- **Datenschutz**: Der Suchbegriff (Serienname) geht an Inventaire, die Kennungen der Bände an Wikidata.

---

## 7. Barcode-Scan

Umgesetzt in [`src/components/BarcodeScanner.tsx`](../src/components/BarcodeScanner.tsx) und [`src/lib/barcode.ts`](../src/lib/barcode.ts).

- **Wo**: Knopf auf der Flohmarkt-Seite und neben dem ISBN-Feld beim Erfassen.
- **Ablauf**: Vollbild-Kamera (Rückkamera) mit Zielrahmen. Sobald ein Buch-Barcode erkannt ist, vibriert das Handy kurz, die Kamera geht aus und die ISBN wird übernommen.
- **Nur ISBNs**: Bücher tragen einen EAN-13-Barcode, der mit 978 oder 979 beginnt. Andere Barcodes (z. B. Preisetiketten) werden angezeigt («das ist keine ISBN»), der Scanner sucht weiter.
- **Licht**: Bietet das Handy eine Taschenlampe an, erscheint der Knopf «Taschenlampe ist aus», eingeschaltet orange mit «Taschenlampe ist an» – hilfreich bei schlechtem Licht.
- **Erkennung**: bevorzugt die im Browser eingebaute Barcode-Erkennung (Chrome auf Android). Fehlt sie (z. B. Firefox), übernimmt die Bibliothek zxing-wasm. Deren Erkennungsdatei (ca. 950 KB) wird **mit der App ausgeliefert** und offline vorgespeichert; es gehen keine Anfragen an fremde Server.
- **Fehlerfälle**: verständliche Meldungen, wenn der Kamerazugriff verweigert wurde, keine Kamera vorhanden ist, die Kamera belegt ist oder der Browser keinen Kamerazugriff kennt. Die ISBN lässt sich dann unter «Bücher» eintippen.
- **Datenschutz**: Das Kamerabild wird nur auf dem Gerät ausgewertet und nirgends gespeichert oder übertragen.
- Die Kamera funktioniert nur über HTTPS oder `localhost` (Vorgabe der Browser).

---

## 8. Backup

Alle Daten liegen nur auf dem Gerät. Ein Backup schützt vor Verlust (Handy kaputt, App gelöscht, Browserdaten gelöscht) und ermöglicht den Umzug auf ein neues Gerät. Umgesetzt in [`src/components/BackupSection.tsx`](../src/components/BackupSection.tsx), [`src/domain/backup.ts`](../src/domain/backup.ts) und [`src/db/backup.ts`](../src/db/backup.ts).

**Speichern** (Einstellungen → Backup):
- **Als Datei speichern**: lädt die Datei herunter, z. B. `buecher-2026-11-29.bookbackup` (Ordner «Downloads»). Von dort lässt sie sich in eine Cloud hochladen.
- **Teilen …**: öffnet das Teilen-Menü des Geräts (z. B. Google Drive, Mail). Der Knopf erscheint nur, wenn der Browser das Teilen dieser Datei erlaubt.
- Die App zeigt das Datum des letzten Backups und erinnert nach 30 Tagen an ein neues.

**Wiederherstellen**:
- **Backup wiederherstellen …** öffnet die Dateiauswahl. Die Datei wird vollständig geprüft; fremde oder beschädigte Dateien und Backups aus einer neueren App-Version werden abgelehnt, ohne etwas zu ändern.
- Ein Bestätigungs-Popup nennt beide Stände, z. B. «Der aktuelle Stand (1 Buch, 0 Serien) wird durch das Backup vom 28.11.2026 (2 Bücher, 1 Serie) ersetzt».
- Das Wiederherstellen **ersetzt** den gesamten Stand in einem Schritt. Schlägt es fehl, bleibt der bisherige Stand unverändert.

**Dateiformat** `.bookbackup` – JSON:

```json
{
 "format": "book-manager-backup",
 "version": 1,
 "appVersion": "1.0.0",
 "createdAt": "2026-11-29T12:00:00.000Z",
 "data": { "series": [], "works": [], "seriesEntries": [], "editions": [], "copies": [] }
}
```

`data` enthält alle Datensätze in der Form des [Datenmodells](#4-datenmodell), auch gelöschte (für einen späteren Abgleich zwischen Geräten). `version` ist die Version des Dateiformats; neuere App-Versionen können ältere Backups lesen.

---

## 9. Offline und PWA

- Der Service Worker (Workbox, erzeugt von vite-plugin-pwa) speichert beim ersten Aufruf alle Dateien der App vor: HTML, JS, CSS, Icons, Manifest und die Barcode-Erkennung (WASM). Danach startet die App ohne Netz, und auch der Scan funktioniert offline.
- Alle Daten liegen lokal in IndexedDB auf dem Gerät. Es gibt (noch) keinen eigenen Server. Nur das ISBN-Nachschlagen (beim Erfassen und bei unbekannten ISBNs auf dem Flohmarkt) braucht eine Internetverbindung (Anfragen direkt an DNB und Open Library); alles andere funktioniert offline.
- **Updates**: Neue Versionen werden automatisch geladen (`registerType: 'autoUpdate'`).
- **Prüfung nach jedem Build**: [`scripts/check-sw.mjs`](../scripts/check-sw.mjs) bricht den Build ab, wenn im Service Worker eine Datei doppelt vorkommt, eine Pflichtdatei fehlt oder eine Datei aus der Liste nicht existiert. Hintergrund: Ein doppelter Manifest-Eintrag hatte die Offline-Fähigkeit schon einmal unbemerkt zerstört (siehe Commit-Historie).
- **Hash-Routing** (`#/…`), damit jede Seite offline und auf GitHub Pages ohne Server-Regeln funktioniert.

---

## 10. Beta-Version

Neue Funktionen erscheinen zuerst in einer Beta-Version. Sie läuft neben der stabilen Version:

| | Stabile Version | Beta-Version |
|---|---|---|
| Adresse | `https://<benutzer>.github.io/<repo>/` | `https://<benutzer>.github.io/<repo>/beta/` |
| Branch | `main` | `beta` |
| Name beim Installieren | «Bücher» | «Bücher Beta» (eigenes, violettes Icon) |
| Datenbank (IndexedDB) | `book-manager` | `book-manager-beta` |
| Erkennungsmerkmal | – | Schild «BETA · Version …» oben auf jeder Seite, Version in den Einstellungen mit «(Beta)» |

**Wechseln**
- In den Einstellungen der stabilen Version: **«Zur Beta-Version wechseln»**. Die Wahl wird gespeichert: Wer danach die stabile Adresse oder die installierte stabile App öffnet, landet direkt in der Beta. Offline geschieht das nur, wenn die Beta schon einmal geladen wurde und offline verfügbar ist; sonst öffnet die stabile Version.
- In den Einstellungen der Beta: **«Zurück zur stabilen Version»** hebt die Wahl wieder auf.
- Notausgang: `…/<repo>/?kanal=stabil` öffnet immer die stabile Version und hebt die Wahl der Beta auf.
- Beide Versionen lassen sich auch getrennt als App installieren.

**Daten**
- Die Beta hat **eigene Daten**. Ändert eine Beta den Aufbau der Datenbank, bleibt die stabile Version davon unberührt.
- Beim **ersten Start** fragt die Beta per Popup, ob die Sammlung der stabilen Version kopiert werden soll («Übernehmen» oder «Leer starten»). Das Angebot erscheint nur, wenn die Beta leer ist und die stabile Version Bücher oder Serien hat, und nur einmal.
- Später ersetzt **«Sammlung erneut übernehmen …»** in den Einstellungen der Beta deren Daten durch eine frische Kopie, nach Bestätigung im Popup.
- Die Kopie läuft über dieselbe Prüfung wie ein Backup und wird in einem Schritt eingespielt; scheitert sie, bleiben die Daten der Beta unverändert. Die stabile Datenbank wird dabei nur gelesen, ohne ihr Schema zu verändern ([`src/db/channelCopy.ts`](../src/db/channelCopy.ts)).
- Änderungen in der Beta fliessen **nicht** zurück in die stabile Version. Gespeicherte Einstellungen wie das Datum des letzten Backups oder der ausgeblendete Installationshinweis gelten pro Version.

**Technik**
- Der Kanal wird beim Build festgelegt: `APP_CHANNEL=beta` (sonst stabil). Davon hängen Datenbank-Name, Speicher-Schlüssel, Manifest (Name, Icon aus `public/icon-beta.svg`) und das Beta-Schild ab ([`src/lib/channel.ts`](../src/lib/channel.ts)).
- Beide Versionen liegen unter derselben Adresse und damit im selben Browser-Speicher. Deshalb gelten für die Service Worker zwei Regeln, die `scripts/check-sw.mjs` nach jedem Build prüft:
  - Der stabile Service Worker beantwortet Seiten unter `beta/` nicht mit seiner eigenen `index.html` (`navigateFallbackDenylist`).
  - Kein Service Worker räumt fremde Caches auf (`cleanupOutdatedCaches: false`). Workbox würde sonst bei jedem Update der stabilen Version auch den Offline-Speicher der Beta löschen, weil deren Adresse mit der stabilen beginnt. Veraltete Dateien im eigenen Speicher entfernt Workbox trotzdem.

---

## 11. Entwicklung

Voraussetzung: **Node.js ≥ 22.22**, empfohlen Node 26 LTS. Mit nvm: `nvm use` (liest `.nvmrc`).

```bash
npm install
```

```bash
npm run dev
```

| Befehl | Zweck |
|---|---|
| `npm run dev` | Entwicklungsserver mit Hot Reload |
| `npm test` | Alle Tests einmal; jeder Test wird einzeln mit ✓/✗ aufgelistet |
| `npm run test:coverage` | Tests mit Abdeckungsbericht (Konsole und `coverage/index.html`) |
| `npm run test:watch` | Tests im Watch-Modus |
| `npm run typecheck` | TypeScript prüfen |
| `npm run build` | Produktions-Build nach `dist/`, danach Service-Worker-Prüfung |
| `npm run check:sw` | Service-Worker-Prüfung für einen bestehenden Build |
| `npm run preview` | Build lokal ansehen |
| `npm run spike:lookup` | Buchdatenquellen vergleichen (siehe Abschnitt 15) |

Hinweise:
- `BASE_PATH` setzt den Unterpfad für GitHub Pages, z. B. `BASE_PATH=/book-manager/ npm run build`. Ohne Angabe gilt `/`.
- `VITE_GOOGLE_BOOKS_KEY` (z. B. in `.env.local`) schaltet Google Books als dritte Quelle ein (siehe [Abschnitt 6](#6-isbn-nachschlagen)). Die Tests laufen immer ohne Schlüssel.
- `APP_CHANNEL=beta` baut die Beta-Version, z. B. `BASE_PATH=/book-manager/beta/ APP_CHANNEL=beta npm run build` (siehe [Abschnitt 10](#10-beta-version)). Die Tests laufen immer als stabile Version; Beta-Verhalten prüft `ChannelSection.beta.test.tsx`.
- ESLint ist vorerst nicht eingerichtet, weil typescript-eslint TypeScript 7 noch nicht offiziell unterstützt.

---

## 12. Tests

**Grundsatz**: Jede Logik und jede Seite hat Tests für Normal-, Grenz- und Fehlerfälle. Jeder behobene Fehler bekommt einen Test, der ihn künftig erkennt. Ziel ist eine vollständige Abdeckung.

**Aktueller Stand**: 847 Tests, 100 % Abdeckung (Anweisungen, Zweige, Funktionen, Zeilen).

| Datei | Prüft |
|---|---|
| `src/domain/isbn.test.ts` | ISBN-Bereinigung, Prüfziffern, Umwandlung ISBN-10 → 13, ISBN aus Barcode |
| `src/lib/barcode.test.ts` | Auswahl der Barcode-Erkennung, Erkennungsdatei von der App statt von fremden Servern |
| `src/components/BarcodeScanner.test.tsx` | Scanner: Treffer, andere Barcodes, Kamerafehler, Licht, Schliessen in jedem Moment |
| `src/pages/scan.pages.test.tsx` | Scannen auf dem Flohmarkt und beim Erfassen, offline |
| `src/domain/fleaMarket.test.ts` | Serien-Kontext, Abgleich unbekannter Bücher mit eigenen Serien |
| `src/lib/useIsbnLookup.test.ts` | Nachschlagen im Hintergrund, veraltete Ergebnisse verwerfen |
| `src/pages/fleamarket.pages.test.tsx` | Flohmarkt: Bandleiste, gesuchte Bände, «fehlt dir noch» |
| `src/domain/backup.test.ts` | Backup-Format: erstellen, verlustfrei lesen, fremde und beschädigte Dateien ablehnen |
| `src/db/backup.test.ts` | Alle Daten exportieren und ersetzen; bei Fehlern bleibt der alte Stand erhalten |
| `src/lib/backupFile.test.ts` | Datei speichern und teilen, Datum des letzten Backups |
| `src/pages/backup.pages.test.tsx` | Backup in den Einstellungen: speichern, teilen, wiederherstellen mit Popup, Erinnerung |
| `src/components/BackupSection.test.tsx` | Ladezustand und Fehler beim Wiederherstellen |
| `src/domain/bookList.test.ts` | Sortieren nach Titel, Autor, Jahr, Erfassung; leere Werte am Ende; Filter vorhanden/gesucht |
| `src/lib/bookListPrefs.test.ts` | Wahl merken, kaputte oder unbekannte Werte, ohne Speicher |
| `src/pages/bookList.pages.test.tsx` | Bücherliste: Sortieren, Filter mit Anzahl, zusammen mit der Suche, Hinweise, Wahl bleibt erhalten |
| `src/domain/search.test.ts` | Umlaute, Wortteile, ganze und teilweise ISBN |
| `src/domain/bookForm.test.ts` | Pflichtfeld Titel, Jahresgrenzen, ISBN-Meldungen, Autoren-Liste, Genre und Lesestatus |
| `src/db/db.test.ts` | UUIDs, Zeitstempel, Buch in mehreren Serien, Sortierung nach Bandnummer |
| `src/db/books.test.ts` | Anlegen, Ändern, Löschen, Besitz und Lesestatus umschalten, Genre umbenennen, ältere Daten ohne Lesestatus, Duplikate per ISBN |
| `src/domain/seriesStatus.test.ts` | Bandnummern lesen, Lücken, Zwischenbände, mehrere Ausgaben, Fortschritt |
| `src/domain/seriesForm.test.ts` | Pflichtfeld Name, Anzahl Bände 1–999 |
| `src/db/series.test.ts` | Serien anlegen, ändern, löschen, Zuordnungen, Buch in zwei Serien, Bände übernehmen (alles oder nichts) |
| `src/domain/seriesImport.test.ts` | Vorauswahl der Online-Bände: erfasst, ohne Nummer, ohne Datum, Zukunft, doppelte Nummer |
| `src/components/SeriesComponents.test.tsx` | Fortschrittsbalken, Serienformular |
| `src/lookup/dnb.test.ts` | DNB-Auswertung mit echten Datensätzen: Serien, Verlagsreihen, E-Book, Hörbuch, Umlaute |
| `src/lookup/openLibrary.test.ts` | Open-Library-Auswertung mit echten Antworten, Formate |
| `src/lookup/seriesSuggestions.test.ts` | Bereinigung und Verlagsreihen-Filter |
| `src/lookup/search.test.ts` | Suche nach Titel/Autor mit echten Antworten (DNB «Kinder des Nebels», Open Library «Curse Breaker»), Adressen, doppelte ISBNs, Fehler |
| `src/pages/titleSearch.pages.test.tsx` | Suche im Formular: Treffer übernehmen und speichern, eigene ISBN bleibt, Meldungen, Popup (Fokus, Schliessen) |
| `src/lookup/googleBooks.test.ts` | Google Books mit echten Antworten («The Wandering Inn», «Curse Breaker»): Schlüssel, Serie im Titel, ISBN-10/13, Kontingent aufgebraucht |
| `src/lookup/inventaire.test.ts` | Inventaire mit echten Antworten (Nebelgeborene, Eis und Feuer), Nummern aus Wikidata, Ausfall von Wikidata, Fehler |
| `src/lookup/lookup.test.ts` | Zusammenführen der Quellen, offline, Zeitüberschreitung, Fehler |
| `src/pages/seriesImport.pages.test.tsx` | Popup «Fehlende Bände online suchen»: Suche, Vorschau, Übernehmen, Fehler, Zeitlimit, offline, veraltete Antworten |
| `src/pages/lookup.pages.test.tsx` | Nachschlagen im Formular: Ausfüllen, Serienvorschläge, Meldungen, offline |
| `src/components/ConfirmDialog.test.tsx` | Bestätigungs-Popup: Fokus, Esc, Tippen daneben, Tab bleibt im Popup |
| `src/components/ClearDatabase.test.tsx` | Ladezustand beim Leeren der Datenbank |
| `src/components/GenreSection.test.tsx` | Genres mit Anzahl, umbenennen, zusammenlegen, entfernen, abbrechen |
| `src/pages/series.pages.test.tsx` | Ganze Abläufe: Serie anlegen, Bände zuordnen und erfassen, Serien im Buch |
| `src/lib/install.test.tsx` | App installieren: Angebot des Browsers, Dialog, Hinweis ausblenden, Anleitung |
| `src/lib/storage.test.ts` | Speicherstatus, auch ohne Browser-Unterstützung |
| `src/components/Layout.test.tsx` | Navigation, aktive Seite, Scrollen, Umleitung |
| `src/components/BookForm.test.tsx` | Formate, Speichern-Zustand, Hinweise und Fehler |
| `src/pages/books.pages.test.tsx` | Ganze Abläufe: Erfassen, Bearbeiten, Löschen, Genre und Lesestatus, Flohmarkt nur per Scan |
| `src/pages/pages.test.tsx` | Serienliste (Grundfälle), Einstellungen-Seite mit Genres, Datenbank leeren mit Bestätigungs-Popup |
| `src/App.test.tsx` | Start der App mit Hash-Routing |
| `src/lib/channel.test.ts` | Kanal, Adressen beider Versionen, gewählter Kanal, Weiterleitung zur Beta (auch offline), Notausgang |
| `src/db/channelCopy.test.ts` | Sammlung kopieren: vollständig, ersetzt die Beta, stabile Daten und Schema bleiben unverändert, beschädigte Daten |
| `src/components/ChannelSection.test.tsx` | Stabile Version: Wechsel zur Beta, offline, kein Beta-Schild |
| `src/components/ChannelSection.beta.test.tsx` | Beta-Version: eigene Datenbank und Schlüssel, Übernahme beim ersten Start, Rückweg, erneute Übernahme mit Popup, Fehler |

Aufbau:
- Komponententests laufen in jsdom (Kommentar `// @vitest-environment jsdom` am Dateianfang), alle anderen in Node.
- IndexedDB wird mit fake-indexeddb nachgebildet; `resetDb()` leert die Datenbank vor jedem Test.
- Das Nachschlagen und die Suche werden mit **echten, gespeicherten Antworten** von DNB, Open Library und Google Books getestet (`src/lookup/fixtures/`); im Test geht keine Anfrage ins Internet.
- `renderApp('/pfad')` rendert die ganze App mit einem Test-Router auf einer bestimmten Seite.
- Der Reporter `verbose` listet jeden Test einzeln auf.

---

## 13. Deployment


Der Workflow [`.github/workflows/deploy.yml`](../.github/workflows/deploy.yml) läuft bei jedem Push auf `main` oder `beta` und baut immer **beide** Versionen:

1. Branch `main`: Abhängigkeiten installieren (`npm ci`), alle Tests (`npm test`), Build mit Service-Worker-Prüfung (`BASE_PATH=/<repo>/`)
2. Branch `beta` (gibt es ihn nicht, nochmals `main`): Tests und Build mit `APP_CHANNEL=beta` und `BASE_PATH=/<repo>/beta/`, Ergebnis in den Unterordner `beta/`
3. Beides zusammen veröffentlichen auf GitHub Pages: `https://<benutzer>.github.io/<repo>/` und `…/<repo>/beta/`

Schlägt ein Test oder die Service-Worker-Prüfung in einer der beiden Versionen fehl, wird nichts veröffentlicht.

Einmalig nötig:
- Im Repository unter **Settings → Pages → Source** «GitHub Actions» wählen.
- Optional für Google Books: **Settings → Secrets and variables → Actions → New repository secret** `GOOGLE_BOOKS_API_KEY` (Schlüssel eingeschränkt wie in [Abschnitt 6](#6-isbn-nachschlagen) beschrieben).
- Damit auch ein Push auf `beta` veröffentlichen darf: **Settings → Environments → github-pages → Deployment branches and tags** zusätzlich den Branch `beta` erlauben.

---

## 14. Auf dem Handy testen

**Über GitHub Pages** (einfachster Weg):
1. Seite in Chrome auf Android öffnen und kurz warten, bis sie geladen ist.
2. Auf der Startseite **Installieren** tippen. Fehlt der Hinweis, über **⋮ → App installieren** bzw. **Zum Startbildschirm hinzufügen → Installieren** (Chrome zeigt nicht immer ein automatisches Angebot).
3. App über das Icon öffnen, dann Flugmodus einschalten und neu starten: Sie sollte normal laufen.
4. Unter Einstellungen «Dauerhaften Speicher anfordern».

**Lokal per USB** (Service Worker und Kamera brauchen HTTPS oder `localhost`):
1. `npm run build && npm run preview` startet auf Port 4173.
2. Android-Handy per USB verbinden, USB-Debugging aktivieren.
3. In Chrome am Rechner `chrome://inspect/#devices` öffnen, **Port forwarding** `4173 → localhost:4173` einrichten.
4. Auf dem Handy `http://localhost:4173` öffnen.

---

## 15. Buchdatenquellen und Spike-Skripte

Ergebnis des Vergleichs (Details und Begründung in [entscheidungen.md](entscheidungen.md)):
- **Deutsche Nationalbibliothek (SRU)**: Hauptquelle. Beste Abdeckung deutscher Ausgaben, Daten unter CC0, kein Schlüssel nötig, direkt aus dem Browser abrufbar.
- **Open Library**: Ergänzung bei fehlenden Angaben.
- **Google Books**: vorerst nicht. Braucht einen API-Schlüssel, hat kein Serienfeld, und die Nutzungsbedingungen erschweren ein späteres kostenpflichtiges Produkt.

### Quellen vergleichen
Die Skripte brauchen keine Abhängigkeiten. ISBNs in [`scripts/spike/isbns.txt`](../scripts/spike/isbns.txt) eintragen (eine pro Zeile, Kommentar nach `#`), dann:

```bash
npm run spike:lookup
```

Das Ergebnis landet in [`spike-ergebnisse.md`](spike-ergebnisse.md). Eine andere Liste lässt sich als Argument übergeben; aus `isbns-xyz.txt` wird `spike-ergebnisse-xyz.md`:

```bash
node scripts/spike/lookup.mjs scripts/spike/isbns-vorlaeufig.txt
```

Google Books nur mit eigenem Schlüssel: `GOOGLE_BOOKS_API_KEY=… npm run spike:lookup`.

### Barcode-Erkennung des Browsers prüfen
[`scripts/spike/barcode-test.html`](../scripts/spike/barcode-test.html) zeigt, ob ein Browser ISBN-Barcodes mit der eingebauten Erkennung lesen kann. Aufruf wie unter «Lokal per USB», z. B. mit `npx serve scripts/spike -l 3000` und Port forwarding auf 3000. Die App selbst funktioniert auch ohne eingebaute Erkennung.
