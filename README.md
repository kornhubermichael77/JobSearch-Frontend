# JobSearch Frontend

Ein modernes Frontend zur strukturierten Verwaltung einer Jobsuche mit Firmen, Jobs, Adressen und Kommunikationstimeline. Die Anwendung ist als hierarchische Tree-UI aufgebaut und kombiniert eine klare fachliche Struktur mit zentralem State-Management, sicherem Session-Handling und einer gut wartbaren Komponentenarchitektur.

## Überblick

Mit dem Frontend lassen sich Firmen verwalten, zugehörige Jobs erfassen und Kommunikationsverläufe pro Job dokumentieren. Die Oberfläche ist auf eine arbeitsnahe Nutzung ausgelegt: Filter, Expand/Collapse-Logik, Lazy Loading und editierbare Detailbereiche greifen direkt ineinander.

Neben dem Dashboard enthält das Projekt auch einen Login-, Registrierungs- und Passwort-Reset-Flow. Die Authentifizierung basiert auf Cookie-gestützten Sessions mit CSRF-Schutz.

## Features

- Login mit Session-Cookie, CSRF-Flow und optionalem `remember me`
- Registrierung und Passwort-Reset
- Hierarchische Darstellung von Firmen, Jobs, Adressen und Kommunikation
- Zentrale Filter für Firma, Job und Job-Status
- Timeline-Filter für Person, Typ, Status und Datum
- Lazy Loading für Jobs und Kommunikationstimeline
- CRUD-Workflows für Firmen, Jobs, Adressen und Kommunikation
- Zentrale UI-State-Verwaltung für Expand/Collapse, Filter, Loading und Editierkonflikte
- OpenAPI-Datei für die tatsächlich vom Frontend verwendeten Endpunkte: [openapi.frontend-used.yaml](./openapi.frontend-used.yaml)

## Tech Stack

- `Vue 3` mit Composition API
- `Vite` als Dev-Server und Build-Tool
- `Vue Router` für Navigation, Route Guards und Lazy Loading
- `Axios` als zentraler API-Layer
- `Bootstrap 5` kombiniert mit komponentenspezifischem CSS
- Cookie-basierte Sessions mit CSRF-Schutz
- ESM-Modulstruktur mit Alias-Auflösung über `@ -> src/`

## Architektur

Die Anwendung orientiert sich eng an der Fachdomäne. Auf UI-Ebene ergibt sich eine klare Baumstruktur:

- Firma / ev. Adresse
- Job / ev. Adresse
- Kommunikation

Top-Level orchestriert [src/components/HierarchicalDataTree.vue](./src/components/HierarchicalDataTree.vue) das Laden und Anzeigen der Daten. Darunter kapseln Komponenten wie `CompanyTree`, `JobTree`, `JobTimeline`, `CompanyItem`, `JobItem` und `AddressItem` jeweils genau eine Verantwortungsstufe.

Die Architektur trennt bewusst zwischen:

- `components` für UI und Interaktion
- `composables` für wiederverwendbare Anwendungslogik
- `services` für API-Zugriffe
- `stores` für globalen UI-State
- `utils` für Hilfsfunktionen wie Logging, Fehlerverarbeitung und Validierung

Diese Schichtung macht das Projekt vergleichsweise leicht erweiterbar, obwohl die Oberfläche fachlich bereits mehrere Ebenen und Zustandsübergänge abbildet.

## State Management

Statt Vuex oder Pinia verwendet das Projekt einen eigenen zentralen Store in [src/stores/appStore.js](./src/stores/appStore.js). Er dient als Single Source of Truth für:

- aktive Filter
- Expand/Collapse-Zustände
- Loading-Maps
- Create-/Edit-Modi
- aktive Editor-Sperren
- gecachte Enum- und Filterdaten

Gerade bei der verschachtelten Tree-UI ist dieser Ansatz hilfreich, weil UI-Zustände nicht lokal auseinanderlaufen, sondern zentral koordiniert werden.

## Authentifizierung und Sicherheit

Die API-Kommunikation läuft über eine zentrale Axios-Instanz in [src/services/api.js](./src/services/api.js). Dort sind `withCredentials`, CSRF-Header-Injektion, Request-/Response-Interceptor und zentrales Fehlerhandling gebündelt.

Der Login-Flow ist explizit mehrstufig aufgebaut:

1. `GET /api/auth/csrf`
2. `POST /api/auth/login`
3. erneut `GET /api/auth/csrf`
4. `GET /api/auth/me`

Dieser Ablauf ist in [src/composables/useAuth.js](./src/composables/useAuth.js) gekapselt und wird vom Frontend direkt verwendet.

## Routing

Das Routing ist in [src/router/index.js](./src/router/index.js) umgesetzt. Öffentliche Routen wie Login und Passwort-Reset sind von geschützten Bereichen wie dem Dashboard getrennt, und Route Guards prüfen vor Navigation, ob ein Benutzer eingeloggt ist.

Zusätzlich werden Views lazy geladen, um den initialen Bundle-Load klein zu halten.

## Datenfluss

Das Dashboard lädt beim Start zunächst Enum-Daten und Firmen. Jobs werden erst dann geladen, wenn eine Firma geöffnet oder durch Filter relevant wird; Kommunikationstimeline werden erst geladen, wenn ein Job geöffnet wird.

Dieser Lazy-Loading-Ansatz reduziert unnötige Requests und passt gut zur hierarchischen Natur der Anwendung.

## Projektstruktur

```text
frontend/
├─ public/
├─ src/
│  ├─ assets/
│  ├─ components/
│  ├─ composables/
│  ├─ router/
│  ├─ services/
│  ├─ stores/
│  ├─ utils/
│  ├─ views/
│  ├─ App.vue
│  └─ main.js
├─ openapi.frontend-used.yaml
├─ package.json
└─ vite.config.js
```

## Lokale Entwicklung

### Voraussetzungen

- `Node.js`
- `npm`
- ein laufendes Backend auf `http://localhost:8080`

### Installation

```bash
npm install
```

### Entwicklungsserver starten

```bash
npm run dev
```

Das Frontend läuft im Development standardmäßig über Vite. API-Requests gegen `/api` werden per Proxy an `http://localhost:8080` weitergeleitet, siehe [vite.config.js](./vite.config.js).

### Production Build

```bash
npm run build
```

### Preview

```bash
npm run preview
```

## API und Postman

Im Projekt-Root liegt mit [openapi.frontend-used.yaml](./openapi.frontend-used.yaml) eine OpenAPI-Datei, die nur die tatsächlich vom Frontend verwendeten Endpunkte enthält. Sie ist speziell dafür gedacht, in Postman importiert und für Tests verwendet zu werden.

Besonders wichtig für manuelle Tests ist der Auth-Flow mit CSRF-Cookie und Session-Cookie. Mutierende Requests wie `POST`, `PUT`, `PATCH` und `DELETE` benötigen den `X-XSRF-TOKEN` Header mit dem Wert aus dem `XSRF-TOKEN` Cookie.

## Präsentations-Highlights

- Moderne SPA mit `Vue 3`, `Vite` und `Vue Router`
- Fachlich saubere Treeview-Architektur statt flacher CRUD-Masken
- Eigener zentraler Store für komplexen UI-State
- Sichere Session-basierte Authentifizierung mit CSRF-Schutz
- Zentrale API-Schicht mit Axios und globalem Error-Handling
- Lazy Loading für verschachtelte Datenbereiche
- Gute Erweiterbarkeit durch klare Trennung von UI, Logik und Datenzugriff

## Weiterführende Projektdateien

Im Repository liegen zusätzlich einige projektspezifische Dokumente, unter anderem:

- [QUICKSTART.md](./QUICKSTART.md)
- [TESTING.md](./TESTING.md)
- [PROJECT_STATUS.md](./PROJECT_STATUS.md)
- [SESSION_SUMMARY.md](./SESSION_SUMMARY.md)

## Hinweis

Diese README beschreibt das Frontend auf Basis der im Repository vorhandenen Implementierung. Backend-Technologien oder Infrastrukturthemen werden hier nur insoweit erwähnt, wie sie im Frontend direkt sichtbar oder relevant sind.
