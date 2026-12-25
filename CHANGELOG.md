# Changelog

Alle wichtigen Änderungen an der App, neueste zuerst.

## [1.4.0] – 2026-12-26 · Seriendaten online

### Neu
- **Fehlende Bände online suchen** in der Serienansicht: Die App sucht die Serie bei Inventaire und zeigt ihre Bände mit Nummer, Titel und Erscheinungsjahr
- Vorschau vor dem Übernehmen: vorausgewählt sind nur erschienene, nummerierte Bände, die noch fehlen; vorhandene Nummern sind gesperrt, noch nicht erschienene Bände und Bände ohne Nummer lassen sich von Hand dazunehmen
- Übernommene Bände erscheinen als gesuchte Bücher («fehlt»); eigene Bücher und Zuordnungen bleiben unverändert
- Fehlende Bandnummern werden bei Wikidata ergänzt

### Geändert
- Im Popup der Suchergebnisse bleibt die Tab-Taste auch bei Eingabefeldern im Popup

## [1.3.0] – 2026-12-25 · Bessere Suche

### Neu
- **Bücher online nach Titel und Autor suchen** beim Erfassen: hilft bei Büchern, deren ISBN nirgends erfasst ist. Die Treffer erscheinen in einem Popup, ein Tipp übernimmt das Buch samt Serienvorschlag
- **Google Books** als dritte Quelle neben der Deutschen Nationalbibliothek und Open Library, beim Nachschlagen per ISBN und bei der Suche; findet viele englische und Indie-Bücher (z. B. «The Wandering Inn»)
- Bis zu 20 Treffer pro Quelle; doppelte Ausgaben erscheinen nur einmal und werden mit den Angaben der anderen Quellen ergänzt
- Hinweis, wenn eine Quelle gerade nicht antwortet («Google Books antwortet gerade nicht. Es können Treffer fehlen.»)

### Geändert
- Die Flohmarkt-Seite prüft nur noch gescannte Barcodes; nach Titel, Autor oder eingetippter ISBN sucht man unter «Bücher»

### Behoben
- Fiel nur eine Quelle aus und die anderen fanden nichts, meldete die App fälschlich «Keine Internetverbindung»

## [1.2.1] – 2026-12-19 · Taschenlampe beim Scannen

### Behoben
- Der Knopf für die Taschenlampe war im dunklen Modus nicht lesbar. Er hat jetzt ein Icon und zeigt mit Text und Farbe, ob das Licht an ist

## [1.2.0] – 2026-12-19 · Sortieren & Filtern

### Neu
- **Bücherliste sortieren** nach Titel, Autor (Nachname), Jahr (neueste zuerst) oder «Zuletzt erfasst»
- **Filter** «Alle», «Vorhanden» und «Gesucht», jeweils mit Anzahl; kombinierbar mit der Suche
- Sortierung und Filter bleiben gespeichert

### Geändert
- Beta: Vor dem Zurückwechseln zur stabilen Version weist ein Hinweis darauf hin, dass Änderungen in der Beta bleiben, und wie man sie per Backup mitnimmt

## [1.1.0] – 2026-12-19 · Beta-Kanal

### Neu
- **Beta-Version** unter `…/book-manager/beta/`: Neue Funktionen erscheinen zuerst dort
- In den Einstellungen **zur Beta wechseln** und zurück; die Wahl wird gespeichert, die App öffnet dann direkt die Beta
- Die Beta hat **eigene Daten**: Beim ersten Start bietet sie an, die Sammlung der stabilen Version zu kopieren; später lässt sich die Kopie in den Einstellungen erneuern
- Die Beta ist **separat installierbar** als «Bücher Beta» mit eigenem Icon und zeigt oben ein Schild «BETA · Version …»
- Notausgang: `…/book-manager/?kanal=stabil` öffnet immer die stabile Version

### Geändert
- Datum des letzten Backups und ausgeblendeter Installationshinweis werden pro Version gespeichert

## [1.0.0] – 2026-11-29 · Erste vollständige Version

### Neu
- **Backup als Datei** (`.bookbackup`) speichern – im Download-Ordner oder über «Teilen …» z. B. direkt in Google Drive
- **Backup wiederherstellen**: Die Datei wird geprüft, ein Popup zeigt aktuellen und gesicherten Stand, danach wird alles in einem Schritt ersetzt
- Anzeige des letzten Backups mit Erinnerung nach 30 Tagen

### Geändert
- «Datenbank leeren» empfiehlt, vorher ein Backup zu speichern

### Behoben
- Die Einstellungen zählten gelöschte Bücher, Serien, Ausgaben und Exemplare mit

## [0.6.0] – 2026-11-29 · Etappe 6: Flohmarkt-Modus

### Neu
- Treffer zeigen ihre **Serien** mit Band, **Bandleiste** (✓ / ✗ / ? pro Band) und den fehlenden Bänden
- Erfasste, aber nicht vorhandene Bände einer Serie werden als **«Gesucht»** hervorgehoben
- **Serien** lassen sich auf dem Flohmarkt suchen (mit Fortschritt und fehlenden Bänden)
- **Unbekannte ISBN** (z. B. gescannt) wird direkt nachgeschlagen und mit den eigenen Serien verglichen: «Bd. 5 deiner Serie fehlt dir noch!», «hast du schon (andere Ausgabe)» oder «Teil der Serie …»

## [0.5.0] – 2026-11-29 · Etappe 5: Barcode-Scan

### Neu
- **Barcode scannen** mit der Handykamera: auf der Flohmarkt-Seite (zeigt sofort ✓ vorhanden / ✗ nicht in der Sammlung) und beim Erfassen (ISBN wird eingetragen und gleich nachgeschlagen)
- Erkennt nur Buch-Barcodes (978/979) und weist auf andere Barcodes wie Preisetiketten hin
- Knopf «Licht an/aus», wenn das Handy eine Taschenlampe hat
- Verständliche Meldungen bei verweigertem Kamerazugriff, fehlender oder belegter Kamera
- Funktioniert auch in Browsern ohne eingebaute Barcode-Erkennung und offline, ohne Anfragen an fremde Server

### Behoben
- Beim Nachschlagen direkt nach dem Eintragen einer ISBN konnte die ISBN wieder verloren gehen

## [0.4.1] – 2026-11-28

### Neu
- **App installieren** direkt in der App: Hinweis mit Knopf auf der Startseite (lässt sich ausblenden) und ein eigener Bereich in den Einstellungen. Bietet der Browser keinen Knopf an, steht dort eine Anleitung für Chrome, Samsung Internet, Firefox und Safari.

## [0.4.0] – 2026-11-28 · Etappe 4: ISBN nachschlagen

### Neu
- **Buchdaten per ISBN nachschlagen**: Knopf «Nachschlagen» beim Erfassen. Fragt die Deutsche Nationalbibliothek und Open Library gleichzeitig ab und füllt Titel, Autoren, Jahr, Format und Verlag aus. Bereits Eingetipptes wird nicht überschrieben.
- **Automatisches Nachschlagen**, wenn eine ISBN aus der Flohmarkt-Suche übernommen wird
- **Serienvorschläge** aus den Datenquellen zum Ankreuzen; beim Speichern wird das Buch zugeordnet, fehlende Serien werden angelegt. Verlagsreihen (z. B. «Goldmann 45739», «Hobbit-Presse») werden aussortiert.
- **E-Books und Hörbücher** werden beim Nachschlagen erkannt
- Verständliche Meldungen bei «nicht gefunden», ohne Internet, bei Zeitüberschreitung und Serverfehlern
- **Einstellungen: Datenbank leeren** mit Bestätigung in einem Popup
- Die Herkunft der Buchdaten (von Hand, DNB, Open Library) wird gespeichert

### Geändert
- Lösch-Bestätigungen für Bücher und Serien erscheinen jetzt als Popup

### Behoben
- «Buch erfassen» behielt den alten Formularinhalt, wenn direkt von einer Erfassen-Adresse zur nächsten gewechselt wurde

## [0.3.0] – 2026-11-27 · Etappe 3: Serien

### Neu
- Serien anlegen, bearbeiten und löschen (Bücher bleiben erhalten)
- Seriendetail mit allen Bänden: ✓ vorhanden, ✗ fehlt, ? unbekannt, «Es fehlen: …» und Fortschrittsbalken
- Bücher Serien zuordnen, in der Serie und in der Buch-Detailansicht; ein Buch kann zu mehreren Serien gehören
- Fehlenden Band direkt aus der Serie erfassen (Band und Autoren vorbelegt)

### Dokumentation
- README gekürzt, ausführliche Dokumentation in `docs/dokumentation.md`, MIT-Lizenz

## [0.2.0] – 2026-11-27 · Etappe 2: Bücher erfassen und suchen

### Neu
- Bücher erfassen, bearbeiten, löschen; Detailansicht mit «vorhanden / nicht vorhanden»
- Duplikat-Warnung bei bereits erfasster ISBN
- Suche nach Titel, Autor und ISBN (tolerant bei Umlauten); Flohmarkt-Seite mit ✓ / ✗ pro Treffer

## [0.1.1] – 2026-11-27

### Behoben
- Die App war nicht offline-fähig: ein doppelter Eintrag im Service Worker verhinderte das Vorspeichern. Neue Prüfung nach jedem Build.

### Geändert
- GitHub Actions auf aktuelle Versionen aktualisiert
- Komponententests, Einzelausgabe aller Tests, Abdeckungsbericht

## [0.1.0] – 2026-11-27 · Etappen 0 und 1: Grundlagen

### Neu
- Prüfung der Buchdatenquellen (DNB, Open Library, Google Books) und Entscheidung für die DNB
- Installierbare Offline-App (PWA) mit lokaler Datenbank, Navigation und Einstellungen
- Automatische Veröffentlichung auf GitHub Pages

[1.0.0]: https://github.com/raphzahn/book-manager/compare/v0.6.0...v1.0.0
[0.6.0]: https://github.com/raphzahn/book-manager/compare/v0.5.0...v0.6.0
[0.5.0]: https://github.com/raphzahn/book-manager/compare/v0.4.1...v0.5.0
[0.4.1]: https://github.com/raphzahn/book-manager/compare/v0.4.0...v0.4.1
[0.4.0]: https://github.com/raphzahn/book-manager/compare/v0.3.0...v0.4.0
[0.3.0]: https://github.com/raphzahn/book-manager/compare/v0.2.0...v0.3.0
[0.2.0]: https://github.com/raphzahn/book-manager/compare/v0.1.1...v0.2.0
[0.1.1]: https://github.com/raphzahn/book-manager/compare/v0.1.0...v0.1.1
[0.1.0]: https://github.com/raphzahn/book-manager/releases/tag/v0.1.0
