# Projekt A-006 – Persönliche Buchdatenbank & Serienverwaltung

## Ziel
Eine App, mit der ich meine eigene Büchersammlung verwalte. Hauptzweck ist der Flohmarkt:
Ich will unterwegs schnell sehen, welche Bände einer Serie ich schon besitze und welche
mir noch fehlen. Die App ist primär für den eigenen Gebrauch gedacht. Ob später ein
kommerzielles Produkt daraus wird, ist noch offen.

## Rahmen
- Nebenprojekt, 5–10 Stunden pro Woche
- Smartphone-first, weil die App unterwegs genutzt wird
- Plattform (Web-App/PWA oder native App) und Tech-Stack sind noch nicht festgelegt

## MVP (Kernfunktionen)
1. Buchdatenbank: Bücher mit Titel, Autor, ISBN und Erscheinungsjahr erfassen
2. Serienverwaltung: Bücher einer Serie mit Bandnummer zuordnen, alle Bände anzeigen,
   vorhandene und fehlende Bände markieren, Sammlungsfortschritt zeigen
3. Flohmarkt-Modus: schnelle Suche nach Titel, Autor oder ISBN; auf einen Blick
   «vorhanden / fehlt»; fehlende Bände einer Serie anzeigen

Beispiel: Serie mit 5 Bänden → Bd. 1 ✓, Bd. 2 ✓, Bd. 3 ✗, Bd. 4 ✓, Bd. 5 ✗

## Später (nicht im MVP)
- Lieblingsautoren speichern und über Neuerscheinungen informiert werden
- Einkaufsliste aller fehlenden Bände (eventuell mit Notizen)

## Offene Entscheidungen (vor der Umsetzung klären)
- Nur für mich oder später ein Produkt? (Konten, Datenschutz, Aufwand)
- Erfassung: Barcode-Scan, ISBN-Eingabe oder manuell?
- Editionen/Auflagen: Zählt ein Band unabhängig von der Ausgabe als vorhanden?
- Offline-Nutzung auf dem Flohmarkt nötig? (Empfang oft schlecht)
- Web-App/PWA oder native App; Tech-Stack
- Externe Datenquellen für Buch- und Serieninfos (z. B. Open Library, Google Books,
  Deutsche Nationalbibliothek). Noch NICHT geprüft: Abdeckung deutscher Ausgaben,
  Qualität der Seriendaten, Nutzungsbedingungen, Limits
- Serienreihenfolge: automatisch aus einer Quelle oder manuell pflegbar?
  (vermutlich der schwierigste Teil)

## Vorgehen
Bitte nicht sofort mit dem Coden beginnen. Zuerst:
1. Die offenen Entscheidungen mit mir durchgehen
2. Einen Tech-Stack vorschlagen, der zu 5–10 h/Woche passt (mit Begründung)
3. Ein Datenmodell (Buch, Serie, Band, Besitz) skizzieren
4. Einen MVP-Plan in kleinen Etappen erstellen

Annahmen bitte klar von geprüften Fakten trennen.