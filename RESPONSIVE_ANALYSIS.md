# Analyse: Responsive Layout & Main-Breite Strategie

## 1. PROBLEM-STATEMENT

**Symptom:** Die `<main class="dashboard-content">` Breite variiert je nachdem was geladen/expandiert/eingeblendet ist.

**Auswirkungen:**
- Unterschiedliche Breite bei verschiedenen Inhalten
- Möglicherweise ungewollte Scrollbars auf manchen Breiten
- Responsive Breakpoints nicht optimal aufeinander abgestimmt
- Descendents beeinflussen unbeabsichtigt Container-Breiten

---

## 2. AKTUELLE ARCHITEKTUR

### 2.1 Layout-Hierarchie
```
<body>
  └─ <div id="app">  
     └─ <App.vue>
        └─ <DashboardView.vue>
           ├─ <div class="dashboard-wrapper">
           │  ├─ <header class="dashboard-header">
           │  ├─ <div class="filter-section sticky-top">
           │  │  └─ <div class="container-fluid">
           │  │     └─ <FilterBar />
           │  └─ <main class="dashboard-content">
           │     └─ <div class="container-fluid">  ← BREITEN-PROBLEM HIER
           │        └─ <HierarchicalDataTree />
           │           └─ <CompanyTree ... />
           │              ├─ <JobTree ... />
           │              │  ├─ <JobItem />
           │              │  ├─ <AddressItem />
           │              │  └─ <TimelineItem />
           │              └─ <CommunicationsList />
```

### 2.2 Breiten-Definitionen (Vererbung)

**Level 1: Global (style.css)**
```css
body {
  min-width: 320px;  /* Minimum für Mobile */
  /* Kein max-width definiert */
}

#app {
  max-width: 1280px;  ⚠️ KONFLIKT: Nur in style.css definiert
  margin: 0 auto;
  padding: 2rem;     /* 32px padding left+right */
  /* Nicht scrollbar-aware! */
}
```

**Level 2: DashboardView (dashboard-content)**
```css
.dashboard-content {
  flex: 1;
  overflow-y: auto;
  padding: 2rem 1rem;  /* 32px top/bottom, 16px left/right */
  background: #f8f9fa;
}

/* Mit container-fluid von Bootstrap */
.dashboard-content .container-fluid {
  width: 100%;
  max-width: 1600px !important;
  margin-left: auto;
  margin-right: auto;
}
```

**Level 3: HierarchicalDataTree**
```css
.hierarchical-tree {
  padding: 1rem 0;  /* 16px top/bottom nur */
}

.companies-list {
  display: flex;
  flex-direction: column;
  gap: 12px;
}
```

---

## 3. DESCENDENTS MIT BREITEN-EINFLUSS

### 3.1 Komponenten die Breite beeinflussen

**CompanyItem / JobItem / AddressItem:**
```css
.company-item {
  padding: 1rem;
  gap: 0.5rem;
  /* Kein width:100% explizit */
}
```

**TimelineItem:**
```css
.timeline-item {
  border-radius: 6px;
  border: 1px solid #ddd;
  padding: 0.75rem;
  background: white;
  /* Kein width definiert */
}
```

**FilterBar:**
```css
.filter-container {
  padding: 0 1rem;
}

.filter-grid {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(140px, 1fr));
  gap: 1rem;
}
```

**Details-Sections (expanded content):**
- `.job-details-section` - margin-left: 20px
- `.timeline-section` - margin-left: 20px (Level 3 indent)
- `.timeline-details` - padding: 1rem

### 3.2 Potenzielle Breiten-Probleme

| Element | Problem | Effekt |
|---------|---------|--------|
| `.detail-field` mit langen Text | `word-break: break-word` nur in manchen | Kann aus Box rausgehen |
| `<a href>` (contact links) | `word-break: break-all` | Line-Break in URL |
| `.job-header` flex layout | Keine max-width auf items | Items können zu breit sein |
| `.timeline-controls` | `flex-wrap: wrap` aber kein `gap` handling | Buttons mögen sich überlagern |
| Nested indent (`margin-left: 20px`) | Mehrfache Nesting = 40px, 60px margins | Auf Mobile verschwindet Platz |

---

## 4. RESPONSIVE BREAKPOINTS (Aktuell)

```css
/* Desktop (1920px) */
@media (max-width: 1024px) {
  .job-address-inline { flex-basis: 100%; }
}

/* Tablet */
@media (max-width: 768px) {
  .hierarchical-tree { padding: 0.5rem; }
  .dashboard-header { padding: 0.75rem 0; }
  .dashboard-content { padding: 1rem 0; }
  .job-actions { width: 100%; }
}

/* Mobile */
@media (max-width: 480px) {
  .company-header { flex-direction: column; }
  .job-title { font-size: 0.85rem; }
}
```

**Probleme mit aktuellen Breakpoints:**
1. ❌ Zu wenige Breakpoints (nur 3: 1024px, 768px, 480px)
2. ❌ 1920px → 1024px = RIESIGER Sprung (896px!)
3. ❌ Kein Breakpoint für tablet-landscape (1366px ist nicht getroffen)
4. ❌ Kein Breakpoint zwischen 480px und 768px (z.B. large-mobile 600px)

---

## 5. URSACHEN FÜR BREITEN-VARIABILITÄT

### 5.1 Trigger 1: Expand/Collapse (Content Height → Width via Scroll)
```
Wenn Timeline expandiert:
  → Mehr Content vertikal
  → Scrollbar erscheint
  → Scrollbar-Breite wird von Content abgezogen (~17px)
  → Alle Layout-Items verschieben sich
```

### 5.2 Trigger 2: Padding/Margin Akkumulation
```
main + container-fluid + hierarchical-tree + companies-list
  = 2rem + 0 + 1rem padding/margin
  
Bei Nested Details:
  = 2rem + margin-left: 20px + margin-left: 20px
  = Außen: 32px, Innen: 40-60px!
```

### 5.3 Trigger 3: Grid/Flex Content Wrapping
```
FilterBar: grid-template-columns: repeat(auto-fit, minmax(140px, 1fr))
  → Bei verschiedenen Viewport-Breiten anderen Spaltenzahl
  → Unterschiedliche Gesamthöhe von Filter-Section  
  → Aber nicht direkt Breite!
```

### 5.4 Trigger 4: Long Content (Links, Text)
```
TimelineItem mit langen Datum/Links:
  → Werden umgebrochen oder brechen Layout
  → Details können über Container hinausgehen
  → Container macht breiter um Platz zu geben? (NO - overflow:auto/hidden)
```

---

## 6. BOOTSTRAP CONTAINER-FLUID ROLLE

```css
.container-fluid {
  width: 100%;
  max-width: 1600px !important;    ← Überschreibt Bootstrap Default (100%)
  margin-left: auto;
  margin-right: auto; 
}
```

**Bootstrap Standardwerte:**
- `container-fluid`: `width: 100%` für alle Breakpoints
- Aber WIR setzen `max-width: 1600px`

**Problem:**
- Wir verwenden `container-fluid` NICHT von Bootstrap
- Sondern als "max-width Container mit center"
- Besser: Eigene klasse verwenden, z.B. `.max-content-container`

---

## 7. SCROLLBAR-BREITE PROBLEM

```css
html {
  scrollbar-gutter: stable;  ← GUT! Reserviert Platz für Scrollbar
}
```

**Aktuell ist das bereits gelöst ✅** durch `scrollbar-gutter: stable;`

---

## 8. GEPLANTE STRATEGIE ZUM BEHEBEN

### 8.1 Phases

**Phase 1: Constraint-Definition (CSS Layer)**
```
- Explizit width:100% auf allen flex/block children wo nötig
- Overflow: hidden oder auto wo nötig (nicht wrap!)
- Padding/Margin standardisieren
```

**Phase 2: Spacing-System** 
```
- Unified spacing scale (0.5rem, 1rem, 1.5rem, 2rem)
- Keine aribiträren margin-left: 20px (nutze rem-based)
- Spacing-tokens dokumentieren
```

**Phase 3: Responsive Breakpoints überdenken**
```
Vorschlag:
  - 320px  (Mobile Small)
  - 480px  (Mobile Large)
  - 768px  (Tablet Portrait)
  - 1024px (Tablet Landscape / Small Desktop)
  - 1366px (Laptop)
  - 1920px (Desktop)

Statt aktuell: 480px, 768px, 1024px
```

**Phase 4: Container Queries (Optional, Modern)**
```
CSS Container Queries können besser sein als Media Queries
wenn wir nur auf Container-Breite reagieren wollen (nicht Viewport)
```

---

## 9. DETAILIERTE ANALYSE-PUNKTE

### 0️⃣ Wo ist das `<main>`?
- **In:** `DashboardView.vue` Zeile ~220
- **Class:** `dashboard-content`
- **Children:**
  - Error Alert (dynamisch)
  - SkeletonCard (dynamisch)
  - `.container-fluid` → `<HierarchicalDataTree />`

### 1️⃣ Padding/Margin-Kette
```
<main class="dashboard-content">
  padding: 2rem 1rem (32px top/bottom, 16px left/right)
  
  <div class="container-fluid">
    width: 100%
    max-width: 1600px
    margin: 0 auto
    
    <div class="hierarchical-tree">
      padding: 1rem 0  (16px top/bottom ONLY)
      
      <div class="companies-list">
        gap: 12px;
        [No padding/margin]
        
        <CompanyTree>
          [Company mit padding: 1rem]
```

**Netto-Breite verfügbar:**
- Desktop 1920px: `1920 - 32 (padding) = 1888px` → clamped to `1600px max-width`
- Tablet 768px: `768 - 32 = 736px` → full width
- Mobile 375px: `375 - 32 = 343px` → full width

### 2️⃣ Scroll-Trigger Analyse
```
SCROLLBAR TRIGGER:
  1. Timeline-Details expandieren → Content größer → Scrollbar on main
  2. Multiple Companies + Jobs gleichzeitig geöffnet → Höhe > Viewport

ABER: scrollbar-gutter: stable berücksichtigt schon Platz!
```

### 3️⃣ Grid/Flex Wrapping
```
FilterBar Grid:
  grid-template-columns: repeat(auto-fit, minmax(140px, 1fr));
  
  1920px: ? Spalten (1920 / 140 ≈ 13-14 col)
  768px:  ? Spalten (768 / 140 ≈ 5-6 col)
  375px:  ? Spalten (375 / 140 ≈ 2-3 col)
  
  → Ändert Höhe des Filter-Section, nicht Breite von main
```

### 4️⃣ Long Content Handling
```
TimelineItem Details mit Links:
  .detail-field {
    display: inline-flex;
    align-items: flex-start;
    gap: 0.5rem;
  }
  
  .detail-field a {
    word-break: break-all;  ← Aggressiv
  }
  
  PROBLEM: "break-all" bricht in Mitte von Wort
  BESSER: "break-word" + "hyphens: auto"
```

---

## 10. VORGESCHLAGENE VERBESSERUNGEN (SUMMARY)

| # | Bereich | Aktuell | Problem | Lösung |
|---|---------|---------|---------|--------|
| 1 | Main-Width | Keine Max-Width | Kann zu breit werden | `max-width: 1600px auf main` |
| 2 | Padding | `2rem 1rem` + `1rem 0` | Asynchrone Spacing | Unified `1.5rem` überall |
| 3 | Scrollbar | `scrollbar-gutter: stable` ✅ | Bereits gelöst | Beibehalten |
| 4 | Nested-Margin | `margin-left: 20px` | Akkumuliert auf Mobile | `margin-left: 1rem` (rem-based) |
| 5 | Flex-Children | `flex: 1` ohne width | Können rauswachsen | `width: 100%; min-width: 0` |
| 6 | Long Text | `word-break: break-all` | Schaut hässlich | `word-break: break-word` |
| 7 | Breakpoints | 480px, 768px, 1024px | Zu wenige | 320px, 480px, 768px, 1024px, 1366px, 1920px |
| 8 | Container-fluid | Bootstrap-Klasse aber custom | Verwirrrend | `.max-content-container` eigene Klasse |

---

## 11. PRIORISIERUNG

**🔴 CRITICAL (Main-Breite stabilisieren):**
1. Explizite max-width auf main
2. Konsistente width:100% auf flex children
3. Padding standardisieren

**🟡 HIGH (Responsive verbesern):**
1. Breakpoints erweitern (6 statt 3)
2. Nested margins auf rem standardisieren
3. Text wrapping verbesern (word-break)

**🟢 MEDIUM (Quality of Life):**
1. Container Query umwechseln
2. CSS-Variables für Spacing (--spacing-unit)
3. Dokumentation (Spacing-System)

---

## 12. NÄCHSTE SCHRITTE

Nach dieser Planung würde ich:
1. **CSS-Reset Datei** erstellen mit Spacing-System
2. **HierarchicalDataTree-Familie** durchgehen und width:100% + min-width:0 hinzufügen
3. **Breakpoints einheitlich** überall verwenden
4. **Visual Testing** auf verschiedene Breite

Sollen wir mit Phase 1 starten? 🚀
