# Präsentationsvorschläge für das JobSearch Frontend

## Folie 1 - Titel und Projektziel
- **JobSearch Frontend**
- Webanwendung zur strukturierten Verwaltung einer Jobsuche
- Fokus auf Firmen, Jobs, Adressen und Kommunikation
- Ziel: Informationen nicht verstreut in Mails, Notizen und Links verwalten, sondern in einer zentralen Oberfläche
- Besonderheit: hierarchische Darstellung statt klassischer flacher CRUD-Masken

## Folie 2 - Problem und Nutzen
- Bewerbungsprozesse bestehen aus vielen zusammenhängenden Daten
- Pro Firma gibt es mehrere Jobs, pro Job wiederum Kontakt- und Kommunikationsdaten
- Ohne Struktur gehen Informationen leicht verloren oder werden doppelt gepflegt
- Das Frontend bündelt diese Daten in einer nachvollziehbaren Baumstruktur
- Dadurch wird die Jobsuche übersichtlicher, schneller und besser wartbar

## Folie 3 - Fachliches Datenmodell
- Eine **Firma** kann mehrere **Jobs** haben
- Eine Firma kann mehrere **Adressen** besitzen
- Ein **Job** kann eine Adresse referenzieren
- Ein Job besitzt zusätzlich eine **Kommunikationstimeline**
- Diese Domänenstruktur wird direkt in der UI und in der Komponentenarchitektur abgebildet

## Folie 4 - Tech Stack
- Vue 3 mit Composition API als Frontend-Framework
- Vite für schnellen Dev-Workflow und Builds
- Vue Router für Navigation und Zugriffsschutz
- Axios als zentraler API-Layer
- Bootstrap 5 kombiniert mit komponentenspezifischem CSS
- Cookie-basierte Sessions mit CSRF-Schutz

## Folie 5 - Architekturidee
- Die UI ist als hierarchischer Tree aufgebaut
- Top-Level-Orchestrierung erfolgt über `HierarchicalDataTree.vue`
- Darunter folgen `CompanyTree`, `JobTree`, `JobTimeline` und einzelne Detail-Komponenten
- So spiegelt die technische Struktur die fachliche Struktur sehr direkt wider
- Das vereinfacht Wartung, Debugging und Erweiterbarkeit

## Folie 6 - Components, Composables, Services, Store
- `components`: sichtbare UI-Bausteine und Interaktion
- `composables`: wiederverwendbare Logik wie Auth, Formverhalten und Datenmanagement
- `services`: gebündelte API-Aufrufe zum Backend
- `stores`: globaler UI-State für Filter, Expand/Collapse und Loading
- `utils`: Logging, Fehlerbehandlung, Validierung und technische Helfer

## Folie 7 - Feature 1: Authentifizierungsworkflow
- Das Frontend nutzt Sessions mit Cookies statt lokaler Token-Speicherung
- Vor dem Login wird ein CSRF-Token geholt
- Der Login wird als `application/x-www-form-urlencoded` gesendet
- Nach erfolgreichem Login wird ein neuer CSRF-Token geladen
- Danach wird `/auth/me` aufgerufen, um den aktuellen Benutzer zu laden
- Vorteil: sauberer Sicherheits- und Session-Flow mit klarer Kapselung in `useAuth.js` und `api.js`

## Folie 8 - Feature 2: Filter- und Tree-Interaktion
- Filter beeinflussen nicht nur die Liste, sondern auch die Sichtbarkeit im Tree
- Bei Job-Filtern werden relevante Firmen geöffnet und irrelevante Inhalte ausgeblendet
- Job-Status-Optionen werden dynamisch aus den aktuell relevanten Jobs berechnet
- Dadurch reagiert die Oberfläche fachlich sinnvoll statt nur technisch
- Das ergibt ein deutlich benutzerfreundlicheres Verhalten bei verschachtelten Daten

## Folie 9 - Feature 3: Kommunikationstimeline
- Jeder Job besitzt eine eigene Kommunikationstimeline
- Kommunikationsdaten können erstellt, bearbeitet und gelöscht werden
- Innerhalb der Timeline gibt es lokale Filter für Person, Typ, Status und Datum
- Der Personenfilter zeigt nur Personen an, die in genau dieser Timeline vorkommen
- So bleibt der Filter fachlich präzise und erzeugt keine irrelevanten Auswahloptionen

## Folie 10 - State Management
- Das Projekt verwendet einen eigenen zentralen Store statt Vuex oder Pinia
- Im Store liegen aktive Filter, Expand-Zustände, Loading-Maps und Editor-Sperren
- Dadurch bleibt der Zustand zwischen mehreren Komponenten konsistent
- Besonders bei einer verschachtelten Tree-UI ist das ein großer Vorteil
- Der Store fungiert als Single Source of Truth für den UI-Zustand

## Folie 11 - Datenfluss und Lazy Loading
- Firmen werden beim Start geladen
- Jobs werden erst geladen, wenn eine Firma geöffnet oder durch Filter relevant wird
- Timelines werden erst geladen, wenn ein Job geöffnet wird
- Dadurch werden unnötige Requests vermieden
- Das Frontend bleibt auch bei wachsender Datenmenge reaktionsfähig

## Folie 12 - API-Integration
- Alle API-Aufrufe sind zentral in `src/services/api.js` definiert
- Gemeinsame Konfiguration: Base URL, `withCredentials`, Content-Type, Interceptors
- Mutierende Requests erhalten automatisch den CSRF-Header
- Fehler wie `401`, Validierungsfehler oder Netzwerkprobleme werden zentral behandelt
- Das reduziert Duplikate und verbessert Wartbarkeit und Debugging

## Folie 13 - UI/UX-Aspekte
- Die Oberfläche arbeitet mit Expand/Collapse statt mit vielen separaten Seiten
- Filter und Aktionen greifen direkt im fachlichen Kontext
- Inline-Editing reduziert Kontextwechsel
- Bestätigungsdialoge schützen vor versehentlichem Löschen
- Kleine Komfortfunktionen wie `→ wie Firma` beschleunigen Dateneingabe

## Folie 14 - Eigene Beiträge / interessante Umsetzungen
- Erweiterung der Filterlogik für bessere fachliche Relevanz
- Anpassung der Readme und Dokumentation
- OpenAPI-Datei für die tatsächlich verwendeten Frontend-Endpunkte
- Diagramme und Präsentationsmaterial zur verständlichen Vermittlung der Architektur

## Folie 15 - Mögliche Live-Demo
- Login mit Demo-Benutzer
- Dashboard mit Firmen-Tree öffnen
- Job auswählen und Kommunikationstimeline zeigen
- Filter demonstrieren: Firma, Job, Job-Status
- Inline-Edit eines Jobs oder einer Kommunikation zeigen
- Optional: Reset der Filter und Rückkehr zum Ausgangszustand

## Folie 16 - Fazit
- Das Projekt zeigt nicht nur UI-Entwicklung, sondern auch Strukturierungs- und Architekturarbeit
- Die technische Architektur orientiert sich konsequent an der Fachdomäne
- Besonders stark sind Auth-Flow, Treeview-Ansatz, State-Management und Filterlogik
- Das Frontend ist damit sowohl funktional als auch gut erweiterbar
- Für die Präsentation bieten sich zusätzlich Screenshots der Tree-Ansicht und der Timeline an

## Hinweise für PowerPoint
- Verwende pro Folie lieber 3 bis 5 Hauptpunkte und erkläre mündlich ergänzend
- Setze die SVG-Dateien aus diesem Ordner als Architekturfolien ein
- Ergänze Screenshots von Login, Filterbar, Firmen-Tree und Kommunikationstimeline
- Für eine Live-Demo genügen 2 bis 4 Minuten mit einem klaren Ablauf
