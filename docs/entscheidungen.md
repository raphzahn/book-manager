# Entscheidungen

Stand: 27.11.2026 · Etappe 0 (Quellen-Spike, inkl. Test mit eigenen Büchern)

Legende: **✔ geprüft**, d. h. selbst getestet oder in der offiziellen Doku gelesen (Quelle angegeben). **? Annahme**, d. h. noch nicht geprüft.

## 1. Projektentscheidungen

| Thema | Entscheidung |
|---|---|
| Zielgruppe | Zuerst nur für mich, Produkt offenhalten. Konto und Sync kommen **nach** dem MVP, das Datenmodell ist aber sync-fähig (UUIDs, Zeitstempel, Soft-Delete). |
| Plattform | PWA, Zielgerät Android (Chrome) |
| Erfassung | Barcode-Scan im MVP, dazu ISBN-Eingabe und manuelle Erfassung |
| Offline | Suchen, Abhaken und Erfassen voll offline, das ISBN-Nachschlagen braucht Netz |
| Editionen | Ein Band zählt unabhängig von der Ausgabe als vorhanden, die ISBN der Ausgabe wird gespeichert |
| Serien | Manuell gepflegt, die Quellen liefern nur **Vorschläge** |
| Tech-Stack | Vite 8 + React 19 + TypeScript 7, Dexie 4 (IndexedDB), vite-plugin-pwa, Tailwind 4, React Router (Hash-Routing), Vitest |
| Hosting | **GitHub Pages** via GitHub Actions statt Cloudflare Pages: Das Projekt liegt ohnehin auf GitHub, so braucht es kein zweites Konto (Etappe 1) |
| Node.js | 26 LTS (`.nvmrc`), mindestens 22.22 |
| Linting | ESLint vorerst weggelassen: typescript-eslint unterstützt TypeScript 7 noch nicht offiziell (Stand 27.11.2026) |

## 2. Buchdatenquellen: Ergebnis

Erzeugt mit `node scripts/spike/lookup.mjs [liste.txt]`.

### Testlauf A: eigene Bücher (8 ISBNs, 27.11.2026) ✔

Rohdaten: [spike-ergebnisse.md](spike-ergebnisse.md), Liste `scripts/spike/isbns.txt`: 6× Sanderson «Die Nebelgeborenen» (Piper), dazu zwei Einzelromane, «Der Marsianer» (Heyne) und «Der Hobbit» (Klett-Cotta).

| Quelle | gefunden | Autor | Jahr | Serie korrekt | falsche «Serie» |
|---|---|---|---|---|---|
| DNB (SRU) | **8/8** | 8 | 8 | **6/6** | 1 («Hobbit-Presse») |
| Open Library | 5/8 | 2 | 5 | 2/6 (ohne Band) | 1 («Heyne TB 31691») |
| Google Books | nicht testbar, ohne API-Key HTTP 429 | – | – | – | – |

Beobachtungen:
- Bei Einzelromanen melden **beide** Quellen teils eine Verlagsreihe als Serie. Bei Open Library steckt die Nummer der Verlagsreihe sogar in der ISBN (Heyne TB **31691** ↔ 978-3-453-**31691**-1).
- «Hobbit-Presse» (Klett-Cotta) steht nur in MARC 490, **ohne** Bandnummer und **ohne** Gegenstück in 800/830. Echte Romanserien hatten in allen Tests ein 800- oder 830-Feld.
- Das Jahr steht in 264 $c teils als Kurzform («10/15»). Verlässlich ist das Steuerfeld 008 (Pos. 7–10). Das Skript nutzt jetzt 008.
- Die DNB liefert zusätzlich die Unterserie «Wax und Wayne» (Band 1 und 2), aber **nicht** bei «Bänder der Trauer». Unterserien sind also lückenhaft.
- Ein Datensatz nutzt die Klammer-Schreibweise `[Die Nebelgeborenen] ; [5]`. Eckige Klammern und `; [n]` müssen beim Einlesen bereinigt werden.
- **Erscheinungsjahr ≠ Bandreihenfolge**: «Hüter des Gesetzes» (Bd. 4) ist von 2023, «Schatten über Elantel» (Bd. 5) von 2017, vermutlich eine Neuauflage. Sortiert wird deshalb **nur nach Bandnummer**, nie nach Jahr oder ISBN.
- Der Verlag (Piper) ist hier nicht Teil des Reihennamens. Die Verlagsreihen-Filterung (siehe unten) verwirft also nichts Falsches.

### Testlauf B: vorläufiges Set (20 ISBNs, 27.11.2026) ✔

Rohdaten: [spike-ergebnisse-vorlaeufig.md](spike-ergebnisse-vorlaeufig.md), Liste `scripts/spike/isbns-vorlaeufig.txt`.

| Quelle | gefunden | Autor | Jahr | korrekte Serie |
|---|---|---|---|---|
| DNB (SRU) | 20/20 | 18 | 20 | 12 (davon 2 nur im Titel) |
| Open Library | 6/20 | 3 | 5 | 1 |
| Google Books | nicht testbar, ohne API-Key HTTP 429 | – | – | – (kein Serienfeld) |

⚠️ **Verzerrung**: Dieses Set wurde aus DNB-Suchen zusammengestellt, deshalb ist 20/20 für die DNB zu optimistisch.

### Gesamtbild

- ✔ Die DNB findet alle 28 Testbücher, Open Library 11/28.
- ? Ob das für die **ganze** eigene Sammlung gilt, ist mit 8 eigenen Büchern (drei Verlage, 2012–2023) noch nicht belastbar. Bücher vor 2000 fehlen im eigenen Test.

### Fakten pro Quelle

**DNB, Deutsche Nationalbibliothek (SRU-Schnittstelle)**
- ✔ Kostenlos und ohne Registrierung. Quelle: dnb.de, Seite SRU-Schnittstelle.
- ✔ Titeldaten unter **CC0 1.0**, frei nutzbar, auch kommerziell. Quelle: dnb.de, Seite Geschäftsmodell.
- ✔ Keine Anfragelimits dokumentiert, max. 100 Datensätze pro Antwort.
- ✔ Sendet `Access-Control-Allow-Origin: *` und ist damit **direkt aus der PWA abrufbar, ohne Proxy** (getestet mit curl).
- ✔ Seriendaten in MARC 490/800/830, aber uneinheitlich:
  - oft korrekt mit Bandnummer (Gregs Tagebuch, Warrior Cats, Die drei ??? 130)
  - verschachtelt (Warrior Cats: «Warrior cats (Staffel 8)» + «Ein sternenloser Clan (Band 1)»)
  - nur im Titel, Feld 245 $n/$p (Tribute von Panem: «Bd. 1. Tödliche Spiele»)
  - **nur Verlagsreihe** statt Romanserie («Piper 8517», «Goldmann 45739», «Carlsen 903», «Oetinger-Taschenbuch 134») → muss herausgefiltert werden
  - teils gar nichts (Harry Potter, Asterix)
- ✔ Titel enthalten MARC-Nichtsortierzeichen (`&#152;Die&#156;`), die entfernt werden müssen.

**Open Library**
- ✔ Kein API-Key. Limit 1 Anfrage/s anonym, 3/s mit User-Agent inkl. Kontakt. Keine Bulk-Downloads über die API. Quelle: openlibrary.org/developers/api.
- ✔ CORS `*` (getestet).
- ✔ Schwache Abdeckung deutscher Ausgaben (6/20), hatte aber als einzige Quelle «Harry Potter, Band 1».
- ? Lizenz: Laut Doku erhebt das Internet Archive keine Rechte an den Daten, eine konkrete Lizenz wird nicht genannt.

**Google Books**
- ✔ Braucht einen API-Key (oder OAuth). Ohne Key kam HTTP 429 (gemeinsames anonymes Tageskontingent aufgebraucht). Quelle: developers.google.com/books/docs/v1/using.
- ✔ CORS erlaubt (getestet).
- ✔ **Kein Serienfeld** in der API.
- ✔ Nutzungsbedingungen: Für die App darf **keine Gebühr** verlangt werden, ausser mit separater Vereinbarung mit Google. Das ist relevant, falls ein Produkt daraus wird. Quelle: developers.google.com/books/terms.
- ? Höhe des Tageskontingents mit eigenem Key nicht dokumentiert, steht in der Google Cloud Console.
- ? Abdeckung deutscher ISBNs ungetestet.

### Entscheidung: Reihenfolge beim ISBN-Nachschlagen

1. **DNB**: Hauptquelle (beste Abdeckung deutscher Ausgaben, CC0, kein Key, kein Proxy)
2. **Open Library**: Ergänzung bei fehlender Serie, fehlendem Autor oder fehlendem Cover
3. **Google Books**: vorerst **nicht** im MVP. Wird nur nachgerüstet, falls der Test mit eigenen Büchern Lücken zeigt (braucht Key, die Gebührenklausel ist für ein Produkt hinderlich).

### Entscheidung: Serienvorschläge (Heuristik für Etappe 4)

- Kandidaten aus 800/830 und 490 ($a = Name, $v = Band), dazu Bandnummer aus 245 $n («Bd. 1»).
- **Verlagsreihen verwerfen**, wenn eine dieser Regeln greift:
  1. Nur MARC 490 ohne passendes 800/830 und ohne Bandnummer (z. B. «Hobbit-Presse»)
  2. Der Reihenname entspricht dem Verlag oder einem Eintrag der Liste bekannter Verlagsreihen/Imprints (Piper, Piper Fantasy, Goldmann, Heyne, Heyne TB, Carlsen, Oetinger-Taschenbuch, Hobbit-Presse, dtv …)
  3. Die Band- oder Reihennummer ist eine Verlagsnummer: ≥ 3-stellig oder identisch mit der Titelnummer in der ISBN
  4. Open-Library-Reihen nur übernehmen, wenn die DNB keine Reihe liefert, und nach denselben Regeln filtern
- Bei verschachtelten Reihen die spezifischste vorschlagen und die übergeordnete als Hinweis zeigen.
- Der Vorschlag wird **nie automatisch übernommen**, der Nutzer bestätigt oder ändert ihn.
- Bandnummern als Text roh speichern, numerischen Wert extrahieren («Band 1» → 1, «Staffel 9» ≠ Bandnummer).
- Notation `[Name] ; [5]` bereinigen: Klammern entfernen, `; n` als Band lesen.
- Mehrere Reihen pro Buch (Hauptserie + Unterserie, z. B. «Die Nebelgeborenen» + «Wax und Wayne») werden alle vorgeschlagen. Ein Buch kann deshalb im Datenmodell zu **mehreren Serien** gehören (Zuordnung Buch ↔ Serie mit Bandnummer statt eines einzelnen `seriesId`-Feldes).

## 3. Barcode-Scan (Etappe 5, 29.11.2026)

- ? Android Chrome unterstützt `BarcodeDetector` mit EAN-13 nativ (noch auf dem eigenen Gerät zu bestätigen).
- ✔ Ende-zu-Ende geprüft in Chromium mit simulierter Kamera (Bild eines echten EAN-13-Barcodes): eingebaute Erkennung ✓, Ersatz zxing-wasm ✓, jeweils ohne Anfragen an fremde Server.
- **Eingebaut zuerst, zxing-wasm als Ersatz** (Paket `barcode-detector`), nur bei Bedarf nachgeladen; die Haupt-App wird dadurch nicht grösser.
- **Erkennungsdatei selbst ausliefern** ✔: zxing-wasm lädt sie standardmässig von jsdelivr.net. Das ginge offline nicht und würde jede Nutzung einem Dritten melden. Die Datei (ca. 950 KB) wird deshalb mit der App ausgeliefert und vorgespeichert; die Build-Prüfung stellt sicher, dass sie im Offline-Speicher liegt.
- **Nur EAN-13 mit 978/979** gilt als ISBN; andere Barcodes werden als «keine ISBN» angezeigt, statt still ignoriert zu werden.
- **Scan auf dem Flohmarkt füllt nur das Suchfeld**: Ergebnis (✓/✗) und «Als neues Buch erfassen» samt automatischem Nachschlagen kommen aus der bestehenden Suche – kein zweiter Ablauf.

## 4. Etappe 2: Erfassen und Suche (27.11.2026)

- **Suche vorgezogen**: Eine einfache Suche (Titel, Autor, ISBN) kommt bereits in Etappe 2 statt erst mit dem Flohmarkt-Modus (Etappe 6). So ist die App ab dem ersten erfassten Buch nützlich. Etappe 6 ergänzt Scan und fehlende Serienbände.
- **Wortteil-Suche bewusst**: «geborenen» findet «Nebelgeborenen». Dafür findet «der» auch «Sanderson». Auf dem Flohmarkt ist ein Treffer zu viel harmloser als ein übersehenes Buch.
- **Umlaute tolerant**: «hüter», «huter» und «hueter» finden dasselbe Buch.
- **Eine Ausgabe pro Buch im MVP**: Die Oberfläche bearbeitet die älteste Ausgabe («Hauptausgabe»). Das Datenmodell erlaubt weiterhin mehrere.
- **Duplikat-Warnung statt Sperre**: Eine bereits erfasste ISBN löst eine Warnung mit Link aus. Speichern bleibt möglich, z. B. für ein Zweitexemplar.
- **«Nicht vorhanden» = kein aktives Exemplar**: Beim Abwählen werden Exemplare als gelöscht markiert (bleiben für einen späteren Sync erhalten).

## 5. Etappe 3: Serien (27.11.2026)

- **Drei Zustände pro Band** statt nur vorhanden/fehlt: ✓ vorhanden, ✗ fehlt (erfasst, nicht im Besitz) und ? unbekannt (keine Angaben zum Band). So sieht man auf dem Flohmarkt, welche Titel man sucht, und wo noch Informationen fehlen.
- **Lücken werden berechnet, nicht gespeichert**: Für unbekannte Bände entstehen keine Platzhalter-Bücher in der Datenbank. Lücken ergeben sich aus den Bandnummern und der Anzahl Bände.
- **Zwischenbände** (z. B. 2,5) werden einsortiert, erzeugen aber keine Lücken (es gibt keinen «Bd. 2,4»).
- **Mehrere Bücher pro Bandnummer** (z. B. Taschenbuch und Hardcover als getrennte Einträge): Der Band gilt als vorhanden, wenn eines davon vorhanden ist (passt zu «ein Band zählt unabhängig von der Ausgabe»).
- **Bandangaben ohne Zahl** (z. B. «Staffel 8») werden im Wortlaut gespeichert und am Ende angezeigt; verschachtelte Serien wie Warrior Cats bildet man als zwei Serien ab.
- **Serie löschen lässt die Bücher stehen**: Nur die Serie und ihre Zuordnungen werden entfernt.
- **Automatische Seriendaten** (Vorschläge aus der DNB) folgen in Etappe 4 beim ISBN-Nachschlagen.

## 6. Etappe 4: ISBN nachschlagen (28.11.2026)

- **Beide Quellen gleichzeitig** statt nacheinander: schneller bei schlechtem Empfang auf dem Flohmarkt; DNB hat Vorrang, Open Library füllt Lücken.
- **Verlagsreihen über das DNB-Kennzeichen erkennen** ✔: In echten Datensätzen markiert Feld 800/830 $7 Buchreihen mit «am» und fortlaufende Verlagsreihen mit «as»; Feld 490 mit Indikator 0 ist keine verfolgte Reihe. Das ist zuverlässiger als die ursprünglich geplante Namensliste, die als zweite Absicherung bleibt (vor allem für Open Library).
- **Nur leere Felder füllen**: Nachgeschlagene Daten überschreiben nie, was der Benutzer schon eingetippt hat.
- **Serienvorschläge vorausgewählt**: Die DNB-Seriendaten waren in allen Tests mit eigenen Büchern korrekt; abwählen ist ein Klick.
- **Unicode-Normalisierung** ✔: Die DNB liefert Umlaute zerlegt («u» + Trema). Ohne Umwandlung in die übliche Form hätten nachgeschlagene und getippte Texte nicht übereingestimmt (Suche, Serienabgleich).
- **E-Books und Hörbücher** ✔ werden am MARC-Datensatzkopf erkannt (Position 6: «a» Text, «i» Tonaufnahme; Steuerfeld 007 «cr» = Online-Ressource).
- **Kein Cover**: Die Nutzungsbedingungen der Cover-Dienste sind ungeprüft; Cover kommen frühestens nach 1.0.0.
- **Datenbank leeren**: löscht endgültig (kein Soft-Delete); deshalb muss die Löschung in einem Bestätigungs-Popup bestätigt werden. Der Fokus startet auf «Abbrechen».

## 7. Etappe 6: Flohmarkt-Modus (29.11.2026)

- **Treffer zeigen ihre Serien** mit kompakter Bandleiste statt nur «vorhanden/fehlt»: Auf dem Flohmarkt interessiert nicht nur das einzelne Buch, sondern was in der Reihe noch fehlt.
- **Unbekannte ISBNs werden auf dem Flohmarkt direkt nachgeschlagen** und mit den eigenen Serien verglichen. Das ist der eigentliche Flohmarkt-Fall: ein nie erfasstes Buch, das eine Lücke in einer eigenen Serie füllt.
- **Ein Band zählt unabhängig von der Ausgabe** (Entscheidung aus Etappe 0) auch beim Abgleich: Hat man Bd. 1 als Taschenbuch, meldet der Scan des Hardcovers «hast du schon».
- **Seriennamen werden tolerant verglichen** (Gross-/Kleinschreibung, Leerzeichen, Umlaut-Form), damit «Die Nebelgeborenen» aus der DNB die selbst angelegte Serie findet.
- Eine passende **Serie zählt als Treffer**: Wer «wax» sucht und die Serie hat, sieht nicht «Nicht in deiner Sammlung».

## 8. Etappe 7: Backup (geplant 28.11., umgesetzt 29.11.2026)

- **Backup als Datei** mit eigener Endung **`.bookbackup`**, damit sie klar als Backup dieser App erkennbar ist. Inhalt: JSON mit allen Büchern, Ausgaben, Exemplaren, Serien und Zuordnungen, dazu Format-Version und Erstellungsdatum.
- **Speichern auf zwei Wegen**: «Als Datei speichern» (Downloads) und «Teilen …» (auf Android z. B. direkt zu Google Drive oder per Mail). Dateiname z. B. `buecher-2026-11-28.bookbackup`.
- **Import ersetzt** den aktuellen Stand vollständig (eindeutig, ideal für Gerätewechsel und Wiederherstellung). Vorher erscheint ein Bestätigungs-Popup mit den Zahlen (aktueller Stand und Inhalt des Backups). Ungültige oder beschädigte Dateien werden abgelehnt, ohne etwas zu verändern.
- ? Annahme: Android-Dateiauswahl filtert eigene Endungen nicht zuverlässig; der Import akzeptiert deshalb `.bookbackup`, `.json` und JSON-Dateien und prüft den **Inhalt** (Kennung `book-manager-backup`) statt nur der Endung.
- ? Annahme: Chrome auf Android erlaubt das Teilen nur für bestimmte Dateitypen. Der Knopf «Teilen …» erscheint deshalb nur, wenn der Browser das Teilen dieser Datei zusagt (`navigator.canShare`); sonst bleibt «Als Datei speichern».
- **Auch gelöschte Datensätze** kommen ins Backup: Ein späterer Abgleich zwischen Geräten braucht die Löschungen.
- **Ersetzen in einer Transaktion** ✔: Scheitert das Einspielen, bleibt der alte Stand vollständig erhalten (getestet).
- **Erinnerung nach 30 Tagen**, damit das Backup nicht vergessen wird; das Datum wird pro Gerät gemerkt.
- ✔ Ende-zu-Ende geprüft in Chromium: Buch erfassen → Backup herunterladen → Datenbank leeren → Backup einlesen → Buch wieder da; danach Netz aus und Neustart: App und Flohmarkt-Suche funktionieren offline.
- **Feinschliff**: Die Einstellungen zählten gelöschte Einträge mit und zeigten dadurch andere Zahlen als die übrigen Seiten – behoben.

## 9. Roadmap bis 2.0.0 (29.11.2026)

| Version | Inhalt |
|---|---|
| 1.1.0 | Beta-Kanal |
| 1.2.0 | Sortieren & Filtern |
| 1.3.0 | Bessere Suche (geändert am 19.12.2026) |
| 1.4.0 | Seriendaten online (neu am 19.12.2026) |
| 1.5.0 | Lesestatus & Statistik, Lese-Modus (ergänzt am 25.12.2026) |
| 2.0.0 | Lieblingsautoren & Neuerscheinungen, Umschalter Hell/Dunkel (ergänzt am 19.12.2026) |

**Beta-Kanal**
- Zwei Kanäle auf GitHub Pages: stabil unter `/book-manager/` (Branch `main`), Beta unter `/book-manager/beta/` (Branch `beta`). Neue Funktionen erscheinen zuerst als z. B. `1.2.0-beta.1`.
- **Eigene Daten für die Beta**: Beide Kanäle liegen unter derselben Adresse und könnten dieselbe Datenbank nutzen. Ändert eine Beta aber den Aufbau der Datenbank, könnte die stabile Version sie nicht mehr öffnen. Die Beta nutzt deshalb eine eigene Datenbank und bietet beim Umschalten an, eine Kopie der stabilen Sammlung zu übernehmen. Änderungen in der Beta fliessen nicht zurück.
- **Umschalten in den Einstellungen** («Beta-Version verwenden» / «Zurück zur stabilen Version») und zusätzlich **separat installierbar** mit eigenem Namen und Icon («Bücher Beta»).
- ✔ Der Offline-Speicher der stabilen Version fängt die Beta-Seiten nicht ab (`navigateFallbackDenylist` für `beta/`), und die beiden Versionen stören sich beim Aktualisieren nicht (umgesetzt in 1.1.0, 19.12.2026).
- ✔ **Gefunden beim Umsetzen**: Workbox räumt beim Aktivieren eines neuen Service Workers alle Caches weg, deren Name die eigene Adresse enthält (`cleanupOutdatedCaches`, bei vite-plugin-pwa standardmässig an). Weil die Beta-Adresse mit der stabilen beginnt, hätte jedes Update der stabilen Version den Offline-Speicher der Beta gelöscht. Im Browser nachgestellt (mit der Einstellung gelöscht, ohne sie erhalten); deshalb `cleanupOutdatedCaches: false`, geprüft von `scripts/check-sw.mjs`.
- **Wahl merken**: Die Wahl der Beta wird im gemeinsamen localStorage gespeichert; die stabile Version leitet beim Start dorthin weiter. Offline nur, wenn die Beta schon offline gespeichert ist, sonst bliebe man vor einer leeren Seite stehen. Notausgang `?kanal=stabil`.
- **Kopie ohne Schema-Änderung**: Die Beta öffnet die stabile Datenbank ohne eigenes Schema (Dexie im dynamischen Modus) und liest sie nur. Die Kopie durchläuft die Backup-Prüfung und wird in einer Transaktion eingespielt.
- **Deploy**: Der Workflow baut bei jedem Push auf `main` oder `beta` beide Versionen in ein Pages-Artefakt (ohne Branch `beta` wird `main` als Beta gebaut, damit `…/beta/` immer existiert). GitHub erlaubt Deployments in die Umgebung `github-pages` standardmässig nur vom Standard-Branch; `beta` muss dort einmal freigegeben werden.

**Lieblingsautoren & Neuerscheinungen**
- Neuerscheinungen werden **beim Öffnen der App** geprüft (höchstens einmal pro Tag, nur online) und als Hinweis mit Zähler angezeigt. Keine Push-Benachrichtigungen: Die bräuchten einen eigenen Server und laufende Kosten.
- ? Vorher zu prüfen (kleiner Spike wie in Etappe 0): Wie zuverlässig findet die DNB Neuerscheinungen nach Autor (Namensvarianten, Neuauflagen, Hörbücher)?

**Änderung vom 19.12.2026**
- «Mehrere Ausgaben pro Buch» ist vorerst gestrichen und wieder eine Idee für später.
- **1.3.0 Bessere Suche**: Findet die ISBN nichts, lässt sich online nach Titel und Autor suchen und eine Ausgabe aus einer Trefferliste übernehmen. Dazu kommen weitere Quellen für Indie-Bücher, zuerst Google Books (vorher ein Test mit eigenen Indie-Büchern; braucht einen API-Schlüssel). Grund: Englische Indie-Bücher (z. B. «Curse Breaker», «The Wandering Inn») kennt die DNB nicht, Open Library nur lückenhaft.
- **1.5.0 Lesestatus & Statistik**: Lesestatus pro Buch (ungelesen, am Lesen, gelesen) und ein Genre aus einer festen Liste mit eigenen Ergänzungen (die DNB liefert nur grobe Sachgruppen). Hauptgrafik: ein Kästchen pro vorhandenem Buch, Farbe nach Genre, gelesen ausgefüllt, ungelesen umrandet («am Lesen» zählt als ungelesen); Ansichten «Alle», «Nach Serie», «Nach Genre». Dazu Kennzahlen, Lesestatus-Ring und Auswertungen nach Genre und Autor. Fehlende Bände erscheinen nicht in den Kästchen, sondern wie bisher in der Serienansicht.
- Die Reihenfolge stellt die Suche vor die Statistik, weil sie ein bestehendes Problem löst und 2.0.0 dieselben Quellen für die Autorensuche nutzt.

**Flohmarkt nur per Scan** (1.3.0, entschieden am 19.12.2026)
- Die Flohmarkt-Seite prüft nur noch gescannte Barcodes, das Suchfeld für Titel, Autor und Serie entfällt. Die Suche nach Text gibt es unter «Bücher».

**1.4.0 Seriendaten online** (entschieden am 19.12.2026)
- Die Serienansicht schlägt fehlende Bände mit Nummer und Titel vor. Quellen sind Inventaire und die dort eingebundenen Daten von Wikidata. Lesestatus & Statistik rückt auf 1.5.0.
- ✔ Test mit 13 Serien aus dem Browser (beide Quellen ohne Schlüssel erreichbar): 11 unter dem deutschen Namen gefunden, meist mit deutschen Titeln. Die Sturmlicht-Chroniken gibt es nur unter dem englischen Namen, «Curse Breaker» gar nicht, bei «The Wandering Inn» fehlen Band 6–11.
- **Nur als Vorschlag mit Vorschau**, nie automatisch: Die Quellen zählen nach der Originalausgabe. Deutsche Ausgaben sind teils anders aufgeteilt (z. B. «Das Lied von Eis und Feuer»), noch nicht erschienene Bände sind enthalten, und die Suche liefert teils zuerst eine falsche Serie.
- **Goodreads und LovelyBooks werden nicht eingebaut**: Goodreads gibt seit Dezember 2020 keine neuen API-Schlüssel aus, bei LovelyBooks war keine öffentliche Schnittstelle zu finden.
- ✔ Geprüft am 25.12.2026: Die Daten von Inventaire und Wikidata stehen unter CC0, beide erlauben Abfragen aus dem Browser (CORS) ohne Schlüssel. Ein Rate-Limit von Inventaire war nicht dokumentiert; Wikidata antwortete bei vielen schnellen Testabfragen mit HTTP 429. Die App fragt nur auf Knopfdruck ab, pro Serie höchstens drei Anfragen (Teile, Titel, Nummern).
- **Bandnummern zusätzlich aus Wikidata** (25.12.2026): Inventaire liefert die Nummer nur, wenn sie direkt am Werk steht. Bei den Nebelgeborenen fehlten so Band 1–4, bei der Scheibenwelt 28 von 38 Nummern. Eine SPARQL-Abfrage bei Wikidata ergänzt sie (wenige KB statt rund 1 MB für ganze Datensätze).
- **Übernommene Bände sind gesuchte Bücher** ohne ISBN; die Quelle der Ausgabe ist `inventaire`. Ältere App-Versionen lesen Backups damit weiterhin, weil die Backup-Prüfung die Quelle nur als Text prüft.

**Umschalter Hell/Dunkel** (2.0.0, entschieden am 19.12.2026)
- Die App folgt bisher nur der Einstellung des Geräts. In 2.0.0 kommt ein Umschalter dazu, mit dem man die Darstellung in der App selbst wählt.

**1.5.0 in drei Schritten** (entschieden am 26.12.2026)
- Die Beta kommt in drei Teilen: zuerst Lesestatus und Genre pro Buch, dann die Statistik-Seite, zuletzt der Lese-Modus. So lässt sich jeder Teil einzeln testen.
- **Kurze Genre-Liste**: Fantasy, Science-Fiction, Krimi & Thriller, Roman, Sachbuch, Kinder & Jugend. Eigene Genres lassen sich eintippen und werden danach ebenfalls vorgeschlagen. Wenige Genres halten die Farben der Kästchen-Grafik unterscheidbar.
- **Genre-Verwaltung in den Einstellungen** (26.12.2026, Wunsch nach dem Test von beta.1): Genres umbenennen, zusammenlegen und entfernen, jeweils für alle Bücher auf einmal. Die Genres bleiben Text am Buch, eine eigene Genre-Tabelle ist nicht nötig.
- Lesestatus und Genre sind optionale Felder am Buch: ältere Daten und Backups bleiben gültig (fehlt = ungelesen, kein Genre), ein neuer Datenbank-Stand ist nicht nötig.

**Lese-Modus** (1.5.0, entschieden am 25.12.2026)
- Ruhige Vollbild-Ansicht für das Buch, das man gerade liest: Bildschirm bleibt an, Lesetimer, die Lesezeit pro Buch fliesst in die Statistik.
- **Benachrichtigungen werden nicht unterdrückt**: Eine Web-App darf das nicht. Beim Start erinnert die App daran, «Nicht stören» am Handy einzuschalten. Echtes Blockieren wäre erst mit einer nativen App möglich.
- ? Vor dem Bau zu prüfen: Hält das Handy den Bildschirm an (Screen Wake Lock), auch als installierte App?

## 10. Noch offen

- [x] Eigene ISBNs testen: 8 Bücher → DNB 8/8, Serien 6/6 korrekt, 1 Verlagsreihe herauszufiltern
- [ ] Optional: weitere eigene ISBNs, v. a. Bücher vor 2000
- [ ] Barcode-Scan auf dem eigenen Android-Handy ausprobieren (Version 0.5.0)
- [ ] Optional: Google-Books-Key anlegen und Abdeckung vergleichen
