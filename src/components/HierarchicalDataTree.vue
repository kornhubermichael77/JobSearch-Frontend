<script setup>
/**
 * ====================================================
 * HierarchicalDataTree.vue - REFACTORED ORCHESTRATOR
 * ====================================================
 * 
 * 🎯 PHASE 2.3: COMPONENT DECOMPOSITION
 * 
 * ⏰ BEFORE (OLD):
 *    - 2,294 Zeilen
 *    - Alles gemischt: Company + Adressen + Jobs + Timeline Rendering
 *    - Schwer zu debuggen und zu testen
 * 
 * ✅ AFTER (NEW):
 *    - ~350 Zeilen (Orchestrator)
 *    - Nur top-level Daten-Loading
 *    - Delegiert alles Sub-Komponenten
 *    - Viel einfacher zu verstehen und zu warten
 * 
 * ✨ ARCHITEKTUR:
 *    ┌─── HierarchicalDataTree.vue (Orchestrator)
 *    │
 *    ├─  [ Loop Companies ]
 *    │    └─→ CompanyTree.vue (1x pro Firma)
 *    │        ├─ CompanyItem.vue (Header)
 *    │        ├─ AddressItem.vue (Adressen)
 *    │        └─ [ Loop Jobs ]
 *    │             └─→ JobTree.vue (1x pro Job)
 *    │                 ├─ JobItem.vue (Header)
 *    │                 ├─ AddressItem.vue (Job-Adresse)
 *    │                 └─ JobTimeline.vue (Communications)
 * 
 * 📋 VERANTWORTUNG:
 *    ✅ Lade Companies
 *    ✅ Trigger Load-Jobs Events (wenn CompanyTree expandiert)
 *    ✅ Trigger Load-Timeline Events (wenn JobTree expandiert)
 *    ✅ Pagination Handler (next/prev)
 *    ✅ Company CRUD (Create/Update/Delete)
 *    ❌ Job/Address/Communication Rendering (→ Sub-Komponenten)
 * 
 * 🔗 DEPENDENCIES:
 *    - Store: Zentrale State-Verwaltung (Phase 2.2a)
 *    - CompanyTree: Sub-Komponente für Company-Level
 *    - JobTree: Sub-Komponente für Job-Level (lazy imported)
 */

import { ref, computed, nextTick, watch } from 'vue';
import CompanyItem from './CompanyItem.vue';
import CompanyTree from './CompanyTree.vue';
import { companyApi } from '@/services/api.js';
import { createLogger } from '@/utils/logger.js';
import { PropValidators } from '@/utils/propValidators.js';
import { useAppStore } from '@/stores';

const log = createLogger('[HierarchicalDataTree]');

/**
 * ============================================
 * STORE - Centralized State (Phase 2.2a)
 * ============================================
 */
const store = useAppStore();

/**
 * ============================================
 * COMPUTED: Sichtbare Companies (gefiltert)
 * ============================================
 * 
 * Wenn companyId Filter gesetzt:
 *   → Zeige NUR die gefilterte Firma
 * Wenn kein Filter:
 *   → Zeige ALLE Firmen
 */
const visibleCompanies = computed(() => {
  // Wenn kein companyId Filter → alle Firmen zeigen
  if (!store.state.filters?.companyId) {
    return props.companies || [];
  }

  // Filter aktiv: Nur die gefilterte Firma zeigen
  const filtered = (props.companies || []).filter(
    c => c.id === store.state.filters.companyId
  );

  log.debug('🔍 Companies gefiltert:', {
    totalAvailable: props.companies?.length || 0,
    filteredCount: filtered.length,
    companyIdFilter: store.state.filters.companyId,
  });

  return filtered;
});

/**
 * ============================================
 * PROPS - Daten vom Parent (DashboardView)
 * ============================================
 */
const props = defineProps({
  /** ✅ Alle Firmen */
  companies: PropValidators.arrayOfCompanies,

  /** ✅ Jobs per Firma: { companyId: [jobs...] } */
  jobsMap: PropValidators.loadingMap,

  /** ✅ Alle Jobs (für Filter-Dropdown) */
  allJobsForFilter: PropValidators.arrayOfJobs,

  /** ✅ Communications pro Job: { jobId: [communications...] } */
  timelinesMap: PropValidators.filters,

  /** ✅ Loading State pro Company */
  loadingJobsMap: PropValidators.loadingMap,

  /** ✅ Loading State pro Job */
  loadingTimelineMap: PropValidators.loadingMap,

  /** ✅ Filter State (jobId, jobStatus, companyId) */
  filters: PropValidators.filters,

  /** ✅ Enums + Config */
  communicationStatuses: PropValidators.arrayOfStrings,
  jobStatuses: PropValidators.arrayOfStrings,
  communicationTypes: PropValidators.arrayOfStrings,
  availablePeople: PropValidators.arrayOfStrings,
});

/**
 * ============================================
 * EMITS - Events zum Parent (DashboardView)
 * ============================================
 * 
 * Diese Events triggern Daten-Loading im Parent
 */
const emit = defineEmits([
  'load-jobs',              // Parent soll Jobs für Company laden
  'load-timeline',          // Parent soll Timeline für Job laden
  'next-page',              // Pagination Next
  'prev-page',              // Pagination Prev
  'edit-company',           // Company Edit Mode starten
  'delete-company',         // Company löschen
  'create-job',             // (optional, nicht genutzt)
  'filter-by-job',          // (optional, nicht genutzt)
  'filter-by-company',      // (optional, nicht genutzt)
  'create-communication',   // (optional, nicht genutzt)
  'reset',                  // Reset filters
]);

/**
 * ============================================
 * COMPANY HANDLERS - Create/Update/Delete
 * ============================================
 * 
 * Diese Handler sind NICHT delegiert!
 * Sie sind top-level Orchestrations-Logik
 */

/**
 * Handler: User klickt "+ Neue Firma"
 * → Starte Create Mode durch Store
 */
const handleStartCreateCompany = () => {
  store.state.creatingCompanyId = true;
  log.debug('🟢 START Create Company Mode');
};

/**
 * Handler: User klickt Discard/Cancel bei Company Create Form
 * → Beende Create Mode
 */
const handleCancelCreateCompany = () => {
  store.state.creatingCompanyId = null;
  log.debug('🔴 CANCEL Create Company Mode');
};

/**
 * Handler: Company wurde erstellt (POST /api/companies)
 * → Neue Company wurde vom Backend zurückgegeben
 * → Hinzufügen zu props.companies BEVOR Form geschlossen wird
 */
const handleCompanyCreate = (newCompany) => {
  log.debug('✅ Company erstellt (neuer POST):', newCompany);

  // Neue Company zur Liste hinzufügen (bevor Form geschlossen wird)
  if (props.companies && Array.isArray(props.companies)) {
    props.companies.push(newCompany);
    log.debug('✅ Company zu Liste hinzugefügt:', props.companies.length, 'Companies');
  }

  // Form schließen
  handleCancelCreateCompany();
};

/**
 * Handler: User klickt Edit-Button bei Company
 * → Starte Edit Mode durch Store
 */
const handleCompanyEdit = (companyId) => {
  store.state.editingCompanyId = companyId;
  log.debug('✏️ START Edit Mode für Company:', companyId);
};

/**
 * Handler: Company wurde gelöscht
 * → Entferne aus props.companies
 * → Cleanup: Cache (jobsMap, timelinesMap) aufräumen
 */
const handleCompanyDelete = async (companyId) => {
  try {
    log.debug('🗑️ Lösche Company:', companyId);

    // ✅ OPTIMISTIC DELETE: Company aus UI entfernen BEVOR API aufgerufen wird
    // Damit fühlt sich das App responsiv an, auch wenn die API 404 zurückgibt
    const companyIndex = props.companies.findIndex(c => c.id === companyId);
    const deletedCompany = companyIndex >= 0 ? props.companies[companyIndex] : null;
    
    if (deletedCompany) {
      props.companies.splice(companyIndex, 1);
      log.debug('✅ Company OptimisticDelete aus UI entfernt:', companyId);
    }

    // 🔄 Store Cleanup: Expand-States aufräumen
    if (store.state.expandedCompanies.has(companyId)) {
      store.state.expandedCompanies.delete(companyId);
    }

    // ⚠️ FILTER CLEANUP (optimistic): Wenn die gelöschte Company im Filter war, Filter zurücksetzen
    // Verhindert Auto-Refetch auf die nicht mehr existierend Ressource
    const wasInFilter = store.state.filters?.companyId === companyId;
    if (wasInFilter) {
      store.state.filters.companyId = null;
      store.state.filters.jobId = null; // Jobs sind auch weg (Cascade)
      log.debug('✅ Filter zurückgesetzt (optimistic): gelöschte Company war im Filter');
    }

    try {
      // DELETE /api/companies/{companyId}
      // Backend macht Cascade-Delete der Jobs + Communications
      await companyApi.delete(companyId);
      log.debug('✅ Company auf Backend gelöscht:', companyId);
    } catch (apiErr) {
      // ⚠️ API-Fehler: Company wieder in UI einfügen + Filter restaurieren (Rollback)
      log.warn('⚠️ API-Fehler beim Löschen, rollback LocalState:', apiErr.message);
      if (deletedCompany && companyIndex >= 0) {
        props.companies.splice(companyIndex, 0, deletedCompany);
        log.debug('✅ Company zurück in UI eingefügt (Rollback)');
      }
      if (wasInFilter && store.state.filters) {
        store.state.filters.companyId = companyId;
        log.debug('✅ Filter restauriert (Rollback):', companyId);
      }
      throw apiErr; // Re-throw für äußeren catch
    }

    // 🔄 CLEANUP: Lokale Caches aufräumen
    if (props.jobsMap?.[companyId]) {
      delete props.jobsMap[companyId];
      log.debug('✅ Jobs-Cache gelöscht für Company:', companyId);
    }

    // Jobs aus allJobsForFilter entfernen
    if (props.allJobsForFilter) {
      const originalLength = props.allJobsForFilter.length;
      const filtered = props.allJobsForFilter.filter(
        j => j.companyId !== companyId
      );
      if (filtered.length < originalLength) {
        props.allJobsForFilter.length = 0;
        props.allJobsForFilter.push(...filtered);
        log.debug(`✅ ${originalLength - filtered.length} Job(s) aus Filter-Liste entfernt`);
      }
    }

  } catch (err) {
    log.error('❌ Fehler beim Löschen der Company:', err);
    alert(`Fehler beim Löschen: ${err.message}`);
  }
};

/**
 * ============================================
 * FILTER WATCHERS
 * ============================================
 * 
 * Wenn sich Filter ändern (durch Store):
 * - Auto-expand Company wenn filter jobId gesetzt
 * - Auto-expand Job wenn filter aktiv ist
 * - Auto-scroll zum gefilterten Job
 */

/**
 * Watcher: Filter kompanyId / jobId / jobStatus geändert
 * → Auto-expand ONLY wenn jobId Filter gesetzt
 * → Company Filter zeigt nur die Firma, expandiert sie aber NICHT automatisch
 * 
 * SZENARIEN:
 * 1️⃣ Nur companyId: KEINE Auto-Expand (visibleCompanies zeigt sie an)
 * 2️⃣ companyId + jobId: Firma + Job auto-expandieren + scroll
 * 3️⃣ Nur jobId: Firma suchen → auto-expandieren + scroll
 */
watch(
  [() => store.state.filters?.companyId, () => store.state.filters?.jobId, () => store.state.filters?.jobStatus],
  ([newCompanyId, newJobId, newStatus]) => {
    // 🚪 EXIT: Kein Filter gesetzt
    if (!newCompanyId && !newJobId && !newStatus) return;

    log.debug('🎯 Filter geändert - Checking Auto-expand Logic', {
      companyId: newCompanyId,
      jobId: newJobId,
      status: newStatus,
    });

    // ⏸️ EXIT: Nur companyId Filter (keine jobId)
    // → User möchte Firma sehen, aber NICHT auto-expandieren
    if (newCompanyId && !newJobId) {
      log.debug('✋ Company Filter ohne Job - KEINE Auto-Expand (User klickt manuell)');
      return;
    }

    // ✅ Ab hier: jobId Filter ist gesetzt → Auto-expand triggern
    if (!newJobId) {
      log.debug('➡️ Weder jobId noch jobStatus Filter - beende');
      return;
    }

    if (!props.companies) return;

    /**
     * 1️⃣ FIND TARGET COMPANY
     */
    let targetCompanyId = newCompanyId;

    // Wenn nur jobId gesetzt (keine companyId), finde die Firma des Jobs
    if (!targetCompanyId && newJobId) {
      targetCompanyId = props.allJobsForFilter?.find(
        j => j.id === newJobId
      )?.companyId;

      if (!targetCompanyId) {
        log.warn('⚠️ Keine Company gefunden für Job:', newJobId);
        return;
      }
    }

    if (!targetCompanyId) {
      log.debug('⚠️ Kein Target Company gefunden');
      return;
    }

    /**
     * 2️⃣ EXPAND COMPANY (wenn jobId Filter)
     */
    store.expandCompany(targetCompanyId);
    log.debug('✅ Company Auto-Expandiert (wegen jobId Filter):', targetCompanyId);

    /**
     * 3️⃣ SHOW JOBS LIST (wenn jobId Filter)
     */
    store.showJobsList(targetCompanyId);
    log.debug('✅ Jobs-Liste Auto-Expandiert (wegen jobId Filter):', targetCompanyId);

    /**
     * 4️⃣ EXPAND JOB (wenn jobId Filter)
     */
    if (newJobId) {
      store.expandJob(newJobId);
      log.debug('✅ Job Auto-Expandiert:', newJobId);
    }

    /**
     * 5️⃣ LOAD DATA (falls nötig)
     */
    if (!props.jobsMap?.[targetCompanyId]) {
      emit('load-jobs', targetCompanyId);
      log.debug('📥 Lade Jobs für Company:', targetCompanyId);
    }

    if (newJobId && !props.timelinesMap?.[newJobId]) {
      emit('load-timeline', newJobId);
      log.debug('📥 Lade Timeline für Job:', newJobId);
    }

    /**
     * 6️⃣ SCROLL (wenn jobId Filter)
     * Scrolle zum gefilterten Job, aber mit Offset für fixed Header
     * 
     * PROBLEM: Ohne Offset würde der Job unter FilterBar verschwinden
     * LÖSUNG: Berechne die Höhe von Header + FilterBar
     * 
     * BROWSER-KOMPATIBILITÄT:
     * ✅ Modern (Chrome 69+, Firefox 68+): Nutze scroll-margin-top
     * ✅ Alt (IE, Safari <): Fallback zu window.scrollTo()
     */
    if (newJobId) {
      nextTick(() => {
        const jobElement = document.querySelector(`[data-job-id="${newJobId}"]`);
        if (!jobElement) {
          log.warn('⚠️ Job Element nicht gefunden:', newJobId);
          return;
        }

        /**
         * 1️⃣ BERECHNE OFFSET
         * Finde die Höhe aller nicht-scrollenden Elemente:
         * - .header-content (Logo, Buttons)
         * - .filter-bar (die 7 Filter Dropdowns)
         * + 20px Buffer für optische Abstände
         */
        const headerContent = document.querySelector('.header-content');
        const filterBar = document.querySelector('.filter-bar');
        
        const headerHeight = headerContent?.offsetHeight || 0;
        const filterBarHeight = filterBar?.offsetHeight || 0;
        const totalOffset = headerHeight + filterBarHeight + 20;

        log.debug('📏 Scroll Offset berechnet:', {
          headerHeight,
          filterBarHeight,
          totalOffset,
          jobId: newJobId
        });

        /**
         * 2️⃣ VERSUCHE MODERNE METHODE (scroll-margin-top)
         * Browser-Methode: CSS.supports() prüfen ob scroll-margin supported
         */
        let supportsScrollMargin = false;
        try {
          // CSS.supports() in modernen Browsern
          supportsScrollMargin = CSS.supports('scroll-margin-top', '1px');
        } catch (e) {
          // Falls CSS.supports() nicht verfügbar → automatisch Fallback
          supportsScrollMargin = false;
        }

        if (supportsScrollMargin) {
          // ✅ MODERN: Nutze scroll-margin-top (sauberer & performanter)
          jobElement.style.scrollMarginTop = totalOffset + 'px';
          jobElement.scrollIntoView({ behavior: 'smooth', block: 'start' });
          log.debug('🎯 Scrolle mit scroll-margin-top (modern browser):', {
            method: 'scroll-margin-top',
            offset: totalOffset,
            jobId: newJobId
          });
        } else {
          // ⏮️ FALLBACK: Manuelles Scroll mit window.scrollTo (IE kompatibel)
          // Berechne die absolute Position des Elements
          const elementTop = jobElement.offsetTop;
          const targetScrollTop = elementTop - totalOffset;
          
          window.scrollTo({
            top: targetScrollTop,
            behavior: 'smooth'
          });
          log.debug('🎯 Scrolle mit window.scrollTo (fallback):', {
            method: 'window.scrollTo',
            elementTop,
            targetScrollTop,
            jobId: newJobId
          });
        }
      });
    }
  },
  { immediate: true }
);

/**
 * Watcher: Companies geladen
 * → Initialize expanded states
 */
watch(
  () => props.companies?.length,
  (newLength) => {
    if (newLength && newLength > 0 && store.state.expandedCompanies.size === 0) {
      log.debug('✅ Companies geladen, initialize expanded states');
      // Optional: Erste Company auto-expand?
      // store.expandCompany(props.companies[0].id);
    }
  }
);

/**
 * Watcher: Job Filter gelöscht (auf "Alle Jobs" gesetzt)
 * → Alle aufgeklappten Jobs automatisch zuklappen
 * 
 * SZENARIO:
 * User klickt auf "— Alle Jobs —" Dropdown Option
 * → jobId Filter wird auf null gesetzt
 * → Diese Watcher triggert
 * → expandedJobs.clear() → alle Jobs collapse
 */
watch(
  () => store.state.filters?.jobId,
  (newJobId, oldJobId) => {
    /**
     * ✋ TRIGGER nur wenn:
     * - oldJobId war gesetzt (User hatte einen Job gefiltert)
     * - newJobId ist jetzt null (User klickte "Alle Jobs")
     */
    if (oldJobId && !newJobId) {
      log.debug('📭 Job Filter gelöscht (auf "Alle Jobs" gklickt) - Alle Jobs zuklappen', {
        oldJobId,
        newJobId,
        expandedJobsBefore: store.state.expandedJobs.size
      });

      /**
       * CLEAR: Alle Expanded Jobs
       * Das collapsed automatisch alle offen Jobs
       */
      store.state.expandedJobs.clear();

      log.debug('✅ Alle Jobs zugeklappt', {
        expandedJobsAfter: store.state.expandedJobs.size
      });
    }
  }
);
</script>

<template>
  <!-- ============================================
       HIERARCHICAL TREE ROOT - Orchestrator
       ============================================
       
       Einfach:
       - Loop Companies und rendere CompanyTree
       - Leite alle Events an Parent weiter
       - Create-Buttons für neue Companies
  -->

  <div class="hierarchical-tree">
    <!-- ============================================
         COMPANIES LIST
         ============================================ -->

    <div v-if="visibleCompanies && visibleCompanies.length > 0" class="companies-list">
      <!-- Company Loop: Rendere mit CompanyTree -->
      <CompanyTree
        v-for="company in visibleCompanies"
        :key="company.id"
        :company="company"
        :jobs-map="jobsMap"
        :all-jobs-for-filter="allJobsForFilter"
        :timelines-map="timelinesMap"
        :loading-jobs-map="loadingJobsMap"
        :loading-timeline-map="loadingTimelineMap"
        :filters="filters"
        :communication-statuses="communicationStatuses"
        :job-statuses="jobStatuses"
        :communication-types="communicationTypes"
        :available-people="availablePeople"
        @load-jobs="emit('load-jobs', $event)"
        @load-timeline="emit('load-timeline', $event)"
        @next-page="emit('next-page', $event)"
        @prev-page="emit('prev-page', $event)"
        @edit-company="handleCompanyEdit"
        @delete-company="handleCompanyDelete"
        @create-job="emit('create-job', $event)"
        @filter-by-job="emit('filter-by-job', $event)"
        @create-communication="emit('create-communication', $event)"
        @reset="store.resetFilters()"
      />

      <!-- ============================================
           CREATE COMPANY SECTION
           Button zum neue Firma erstellen
           ============================================ -->

      <div v-if="!store.state.creatingCompanyId" class="create-company-section mt-4">
        <button
          class="btn btn-primary"
          @click="handleStartCreateCompany"
        >
          🏢 + Neue Firma
        </button>
      </div>

      <!-- Create Company Form (wenn aktiv) -->
      <CompanyItem
        v-if="store.state.creatingCompanyId === true"
        :company="null"
        :mode="'create'"
        @update="handleCompanyCreate"
        @delete="handleCancelCreateCompany"
      />
    </div>

    <!-- ============================================
         EMPTY STATE
         Wenn noch keine Companies vorhanden oder Filter matcht keine
         ============================================ -->

    <div v-else class="empty-state text-center py-5">
      <p class="text-muted">
        {{ store.state.filters?.companyId 
          ? '🏢 Keine Firma mit diesem Filter gefunden' 
          : '🏢 Noch keine Firmen vorhanden' 
        }}
      </p>

      <CompanyItem
        v-if="store.state.creatingCompanyId === true"
        :company="null"
        :mode="'create'"
        @update="handleCompanyCreate"
        @delete="handleCancelCreateCompany"
      />
      <button
        v-else
        class="btn btn-primary"
        @click="handleStartCreateCompany"
      >
        🏢 + Erste Firma erstellen
      </button>
    </div>
  </div>
</template>

<style scoped>
/**
 * ============================================
 * HierarchicalDataTree Styling
 * ============================================
 * 
 * Minimalistisch, da Styling in Sub-Komponenten passiert:
 * - CompanyTree.vue: Company + Addresses styling
 * - JobTree.vue: Job + Timeline styling
 */

.hierarchical-tree {
  padding: 1rem 0;
}

.companies-list {
  display: flex;
  flex-direction: column;
  gap: 12px;
  width: 100%;
  min-width: 0;
  /* 🔒 Flex-Children respektieren diese Breite */
  /* min-width: 0 erlaubt Shrinking unter natural size */
}

.create-company-section {
  margin-top: 20px;
  padding-top: 20px;
  border-top: 2px solid #ddd;
}

.empty-state {
  padding: 40px 20px;
  background-color: #f5f5f5;
  border-radius: 4px;
  color: #999;
}

.empty-state p {
  font-size: 16px;
  margin-bottom: 20px;
}
</style>
