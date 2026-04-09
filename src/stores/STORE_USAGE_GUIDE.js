/**
 * ============================================
 * STORE INTEGRATION GUIDE
 * ============================================
 * 
 * HOW TO USE THE STORE IN COMPONENTS
 */

/**
 * ============================================
 * EXAMPLE 1: Basic Store Usage in Setup
 * ============================================
 */

import { useAppStore } from '@/stores/appStore.js';

export default {
  setup() {
    const store = useAppStore();

    // ✅ Lese State aus
    const isCompanyExpanded = (companyId) => store.getters.isCompanyExpanded(companyId);
    
    // ✅ Nutze Getter Properties
    const filterActive = store.getters.isFilterActive.value;
    
    // ✅ Ändere State über Actions
    const toggleCompany = (companyId) => {
      store.toggleCompany(companyId); // oder: store.actions.toggleCompany(companyId)
    };
    
    // ✅ Setze Filter
    const applyFilter = () => {
      store.setFilter('jobId', 42);
      // oder mehrere auf einmal:
      // store.setFilters({ jobId: 42, person: 'John' });
    };
    
    // ✅ Reset
    const reset = () => {
      store.resetFilters(); // nur Filter reset
      // oder: store.actions.resetAll(); // ALLES reset
    };

    return {
      isCompanyExpanded,
      toggleCompany,
      applyFilter,
      reset,
      filterActive,
    };
  }
};

/**
 * ============================================
 * EXAMPLE 2: Reactive Usage in Template
 * ============================================
 */

/* Vue Template:
<template>
  <!-- Nutze State direkt im Template -->
  <div v-if="store.state.filters.jobId">
    Filter aktiv: JobId = {{ store.state.filters.jobId }}
  </div>

  <!-- Nutze Getter Properties -->
  <div v-if="store.getters.isFilterActive.value">
    {{ store.getters.activeFilterCount.value }} Filter(s) aktiv
  </div>

  <!-- Nutze Actions via Event Handler -->
  <button @click="store.toggleCompany(5)">Toggle Company 5</button>
  
  <!-- Check ob Company expanded -->
  <div v-if="store.getters.isCompanyExpanded(5)">
    Company 5 ist aufgeklappt!
  </div>
</template>
*/

/**
 * ============================================
 * EXAMPLE 3: Migration from Props/Local State
 * ============================================
 */

// BEFORE: State in Komponente
export default {
  setup(props) {
    const expandedCompanies = ref(new Set());
    const filters = ref({ jobId: null, jobStatus: null });

    const toggleCompany = (companyId) => {
      if (expandedCompanies.value.has(companyId)) {
        expandedCompanies.value.delete(companyId);
      } else {
        expandedCompanies.value.add(companyId);
      }
    };

    return { expandedCompanies, toggleCompany, filters };
  }
};

// AFTER: State im Store
export default {
  setup() {
    const store = useAppStore();
    
    // ✅ Einfacher, kürzer, zentralisiert!
    const toggleCompany = (companyId) => store.toggleCompany(companyId);
    const isCompanyExpanded = (companyId) => store.getters.isCompanyExpanded(companyId);
    const setFilter = (key, value) => store.setFilter(key, value);

    return { toggleCompany, isCompanyExpanded, setFilter, store };
  }
};

/**
 * ============================================
 * BEST PRACTICES
 * ============================================
 */

/**
 * ✅ DO - Diese Store-Patterns sind gut
 */
const goodPatterns = {
  // 1. Nutze Actions statt State direkt zu ändern
  good1: () => store.toggleCompany(5), // ✅ Good
  notGood1: () => store.state.expandedCompanies.add(5), // ❌ Bad

  // 2. Nutze Getter statt State Logik in Komponenten
  good2: () => store.getters.isFilterActive.value, // ✅ Good
  notGood2: () => store.state.filters.jobId !== null || store.state.filters.jobStatus !== null, // ❌ Bad

  // 3. Nutze Actions für mehrere Changes zusammen
  good3: () => store.setFilters({ jobId: 42, person: 'John' }), // ✅ Good
  notGood3: () => {
    // ❌ Bad: Mehrere einzelne Änderungen
    store.setFilter('jobId', 42);
    store.setFilter('person', 'John');
  },
};

/**
 * ============================================
 * WICHTIG: REACTIVE UPDATES IM TEMPLATE
 * ============================================
 */

/**
const store = useAppStore();

return {
  // ✅ Diese werden reactive updated
  isExpanded: () => store.getters.isCompanyExpanded(5),
  filterActive: store.getters.isFilterActive,
  
  // ⚠️ VORSICHT: state properties müssen sonst nicht reactive sein
  // Nutze lieber Getter oder computed()!
  filters: store.state.filters, // ✅ Dieser wird reactive, weil reactive()
};
*/

/**
 * ============================================
 * DEBUGGING: Store State Inspizieren
 * ============================================
 */

// Im Browser Console:
/*
const store = useAppStore();
console.log(store.state); // Alle State Properties
console.log(store.getters.isFilterActive.value); // Ein bestimmtes Getter
console.log(store.state.expandedCompanies); // Ein bestimmtes Set
store.toggleCompany(5); // Teste eine Action
console.log(store.state.expandedCompanies); // Kontrolliere Änderung
*/

/**
 * ============================================
 * PERFORMANCE TIPS
 * ============================================
 */

/**
 * 1. SETS sind schneller als Arrays für:
 *    - Checking if item exists: has() ist O(1)
 *    - Adding/removing items
 *    Nutze Sets für IDs in expandedCompanies, expandedJobs, etc.
 *
 * 2. Computed Properties werden gecacht
 *    - getters.isFilterActive wird nur neuberechnet wenn sich Dependencies ändern
 *    - Nutze sie statt Funktionen die jedesmal alles neu berechnen
 *
 * 3. Avoid inline Object.assign()
 *    - Nutze setFilters({...}) statt mehreren setFilter() calls
 *    - Das spart Reactivity Trigger Events
 */
