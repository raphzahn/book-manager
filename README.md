# Book Manager

Eine Smartphone-App zur Verwaltung der eigenen Büchersammlung. Gemacht für den **Flohmarkt**: Unterwegs sofort sehen, ob man ein Buch schon besitzt und welche Bände einer Serie noch fehlen, auch ohne Internetempfang.

Die App läuft im Browser, lässt sich wie eine normale App installieren (PWA) und speichert alle Daten lokal auf dem Gerät.

**👉 [App öffnen](https://raphzahn.github.io/book-manager/)**

## Aktueller Stand

**Version 0.5.0** · Die App verwaltet Bücher und Serien. Den Barcode auf der Buchrückseite scannt man mit der Handykamera und sieht sofort, ob man das Buch schon hat; neue Bücher werden per ISBN automatisch nachgeschlagen (Deutsche Nationalbibliothek, Open Library), inklusive Serienvorschlag. Jede Serie zeigt alle Bände mit **✓ vorhanden**, **✗ fehlt** oder **? unbekannt**. Die App ist installierbar und offline nutzbar. Als Nächstes zeigt der Flohmarkt-Modus bei einem Treffer gleich die fehlenden Bände der Serie.

Alle Änderungen pro Version: [CHANGELOG](CHANGELOG.md)

## Roadmap

| | Version | Etappe | Inhalt |
|---|---|---|---|
| ✅ | 0.1.0 | 0 + 1 | Buchdatenquellen geprüft, installierbare Offline-App mit lokaler Datenbank |
| ✅ | 0.2.0 | 2 | Bücher erfassen, bearbeiten, löschen und suchen |
| ✅ | 0.3.0 | 3 | Serien mit Fortschritt und fehlenden Bänden |
| ✅ | 0.4.0 | 4 | Buchdaten per ISBN automatisch nachschlagen |
| ✅ | 0.5.0 | 5 | Barcode-Scan mit der Handykamera |
| ⏳ | 0.6.0 | 6 | Flohmarkt-Modus mit Scan und fehlenden Serienbänden |
| ⏳ | 1.0.0 | 7 | Backup als Datei speichern (z. B. für die Cloud) und wiederherstellen, Feinschliff → erste vollständige Version |

**Nach 1.0.0 (Ideen):** Konto und Synchronisation zwischen Geräten, Einkaufsliste fehlender Bände, Lieblingsautoren und Neuerscheinungen.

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
