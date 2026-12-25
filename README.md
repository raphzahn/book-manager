# Book Manager

Eine Smartphone-App zur Verwaltung der eigenen Büchersammlung. Gemacht für den **Flohmarkt**: Unterwegs sofort sehen, ob man ein Buch schon besitzt und welche Bände einer Serie noch fehlen, auch ohne Internetempfang.

Die App läuft im Browser, lässt sich wie eine normale App installieren (PWA) und speichert alle Daten lokal auf dem Gerät.

**👉 [App öffnen](https://raphzahn.github.io/book-manager/)**

## Aktueller Stand

**Version 1.4.0** · Die App verwaltet Bücher und Serien und ist für den Flohmarkt gemacht: Barcode scannen, und du siehst sofort, ob du das Buch hast – samt Serie und fehlenden Bänden. Bei einem unbekannten Buch schlägt die App im Internet nach und meldet z. B. «Bd. 5 deiner Serie fehlt dir noch!». Alle Daten bleiben auf dem Gerät und lassen sich als Backup-Datei sichern, z. B. in der Cloud. Die App ist installierbar und offline nutzbar.

Neu gibt es eine **[Beta-Version](https://raphzahn.github.io/book-manager/beta/)**, in der neue Funktionen zuerst erscheinen. Sie hat eigene Daten, übernimmt auf Wunsch eine Kopie deiner Sammlung und lässt sich in den Einstellungen ein- und ausschalten. Die Bücherliste lässt sich sortieren und filtern. Bücher findest du beim Erfassen auch online nach Titel und Autor, mit Google Books als weiterer Quelle für englische und Indie-Bücher. Neu schlägt die App fehlende Bände einer Serie mit Nummer und Titel vor. Als Nächstes kommen Lesestatus und Statistik.

Alle Änderungen pro Version: [CHANGELOG](CHANGELOG.md)

## Roadmap

| | Version | Inhalt |
|---|---|---|
| ✅ | 0.1.0 – 1.0.0 | Erste vollständige Version: Bücher und Serien erfassen, Suche, ISBN-Nachschlagen, Barcode-Scan, Flohmarkt-Modus, Backup ([Details](CHANGELOG.md)) |
| ✅ | 1.1.0 | **Beta-Kanal**: neue Funktionen zuerst in einer Beta-Version testen; Beta mit eigenen Daten und separat installierbar |
| ✅ | 1.2.0 | **Sortieren & Filtern** der Bücherliste |
| ✅ | 1.3.0 | **Bessere Suche**: Bücher online nach Titel und Autor finden, weitere Buchquellen auch für Indie-Bücher |
| ✅ | 1.4.0 | **Seriendaten online**: fehlende Bände einer Serie mit Titel und Nummer vorschlagen lassen |
| ⏳ | 1.5.0 | **Lesestatus & Statistik**: gelesen/ungelesen und Genre pro Buch, Übersicht als farbige Kästchen, Auswertungen nach Genre und Autor; dazu ein Lese-Modus mit Lesetimer |
| ⏳ | 2.0.0 | **Lieblingsautoren & Neuerscheinungen**: neue Bücher deiner Lieblingsautoren beim Öffnen der App; dazu ein Umschalter für helle und dunkle Darstellung |

**Ideen für später:** Mehrere Ausgaben pro Buch, Einkaufsliste fehlender Bände mit Notizen, Buchcover, Import aus Excel/CSV, Konto und Synchronisation zwischen Geräten.

## Schnellstart

```bash
npm install
```

```bash
npm run dev
```

Voraussetzung ist Node.js 26 LTS (mindestens 22.22).

## Mehr erfahren

- [Dokumentation](docs/dokumentation.md): Funktionen, Aufbau, Datenmodell, Entwicklung, Tests, Deployment
- [Entscheidungen](docs/entscheidungen.md): Was wurde warum so entschieden, geprüfte Fakten und Annahmen
- [Changelog](CHANGELOG.md): Änderungen pro Version

## Lizenz

Dieses Projekt steht unter der [MIT-Lizenz](LICENSE). Kurz gesagt:

- ✅ **Erlaubt:** Nutzen, kopieren, verändern, weitergeben und verkaufen, auch in eigenen und kommerziellen Projekten
- 📄 **Bedingung:** Der Copyright-Hinweis und der Lizenztext müssen in allen Kopien oder wesentlichen Teilen erhalten bleiben
- ⚠️ **Keine Gewährleistung:** Die Software wird «wie besehen» bereitgestellt; die Autoren haften nicht für Schäden

Verbindlich ist der vollständige Text in der Datei [LICENSE](LICENSE).
