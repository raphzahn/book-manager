# Book Manager

Eine Smartphone-App zur Verwaltung der eigenen Büchersammlung. Gemacht für den **Flohmarkt**: Unterwegs sofort sehen, ob man ein Buch schon besitzt und welche Bände einer Serie noch fehlen, auch ohne Internetempfang.

Die App läuft im Browser, lässt sich wie eine normale App installieren (PWA) und speichert alle Daten lokal auf dem Gerät.

**👉 [App öffnen](https://raphzahn.github.io/book-manager/)**

## Aktueller Stand

Die App verwaltet Bücher und Serien: Bücher erfassen, durchsuchen und Serien zuordnen. Jede Serie zeigt alle Bände mit **✓ vorhanden**, **✗ fehlt** oder **? unbekannt** und einen Fortschrittsbalken. Die App ist installierbar und offline nutzbar. Als Nächstes sollen Buchdaten per ISBN automatisch nachgeschlagen werden.

## Roadmap

| | Etappe | Inhalt |
|---|---|---|
| ✅ | 0 | Buchdatenquellen und Barcode-Scan geprüft |
| ✅ | 1 | Grundgerüst: installierbare Offline-App mit lokaler Datenbank |
| ✅ | 2 | Bücher erfassen, bearbeiten, löschen und suchen |
| ✅ | 3 | Serien mit Fortschritt und fehlenden Bänden |
| ⏳ | 4 | Buchdaten per ISBN automatisch nachschlagen |
| ⏳ | 5 | Barcode-Scan mit der Handykamera |
| ⏳ | 6 | Flohmarkt-Modus mit Scan und fehlenden Serienbänden |
| ⏳ | 7 | Backup und Feinschliff → erste vollständige Version |

**Später:** Konto und Synchronisation zwischen Geräten, Einkaufsliste fehlender Bände, Lieblingsautoren und Neuerscheinungen.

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

## Lizenz

Dieses Projekt steht unter der [MIT-Lizenz](LICENSE). Kurz gesagt:

- ✅ **Erlaubt:** Nutzen, kopieren, verändern, weitergeben und verkaufen, auch in eigenen und kommerziellen Projekten
- 📄 **Bedingung:** Der Copyright-Hinweis und der Lizenztext müssen in allen Kopien oder wesentlichen Teilen erhalten bleiben
- ⚠️ **Keine Gewährleistung:** Die Software wird «wie besehen» bereitgestellt; die Autoren haften nicht für Schäden

Verbindlich ist der vollständige Text in der Datei [LICENSE](LICENSE).
