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
 * 
 * ✨ Alle UI-States sind jetzt im Store:
 *    - Expand/Collapse States (Company, Job, Address)
 *    - Filter States (jobId, jobStatus, company)
 *    - Create/Edit Modes
 *    - Form States
 */
const store = useAppStore();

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
  'edit-company',           // (optional, nicht genutzt)
  'delete-company',         // (optional, nicht genutzt)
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
 * → TODO: ADD zu props.companies oder refresh
 */
const handleCompanyCreate = (newCompany) => {
  log.debug('✅ Company erstellt (neuer POST):', newCompany);

  // Optional: Zu props.companies hinzufügen
  // Aber: props.companies wird vom Parent (DashboardView) refreshed
  // Also: Einfach cancel und Parent macht refresh

  handleCancelCreateCompany();
};

/**
 * Handler: Company wurde gelöscht
 * → Entferne aus props.companies
 * → Cleanup: Cache (jobsMap, timelinesMap) aufräumen
 */
const handleCompanyDelete = async (companyId) => {
  try {
    log.debug('🗑️ Lösche Company:', companyId);

    // DELETE /api/companies/{companyId}
    // Backend macht Cascade-Delete der Jobs + Communications
    await companyApi.delete(companyId);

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

    // Timelines für alle betroffenen Jobs löschen
    // (Sie gehören allen Jobs dieser Company, aber wir kennen die Job-IDs nicht)
    // → Das Backend macht CASCADE anyway

    // ✅ UI aktualisieren: Company aus Liste entfernen
    const companyIndex = props.companies.findIndex(c => c.id === companyId);
    if (companyIndex >= 0) {
      props.companies.splice(companyIndex, 1);
      log.debug('✅ Company aus UI entfernt:', companyId);
    }

    // 🔄 Store Cleanup: Expand-States aufräumen
    if (store.state.expandedCompanies.has(companyId)) {
      store.state.expandedCompanies.delete(companyId);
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
 * Watcher: Filter jobId oder jobStatus geändert
 * → Auto-expand Company + Job + scroll
 */
watch(
  [() => store.state.filters?.jobId, () => store.state.filters?.jobStatus],
  ([newJobId, newStatus]) => {
    if (!newJobId && !newStatus) return;

    log.debug('🎯 Filter geändert - Auto-expand Logic triggered', {
      jobId: newJobId,
      status: newStatus,
    });

    if (!props.companies) return;

    /**
     * 1️⃣ FIND TARGET: Finde die Firma die diesen Job hat
     */
    const targetCompanyId = props.allJobsForFilter?.find(
      j => j.id === newJobId
    )?.companyId;

    if (!targetCompanyId) {
      log.warn('⚠️ Keine Company gefunden für Job:', newJobId);
      return;
    }

    /**
     * 2️⃣ EXPAND: Company + Jobs expandieren
     */
    store.expandCompany(targetCompanyId);
    store.showJobsList(targetCompanyId);

    if (newJobId) {
      store.expandJob(newJobId);
    }

    /**
     * 3️⃣ LOAD: Lade Jobs/Timeline falls nötig
     */
    if (!props.jobsMap?.[targetCompanyId]) {
      emit('load-jobs', targetCompanyId);
    }

    if (newJobId && !props.timelinesMap?.[newJobId]) {
      emit('load-timeline', newJobId);
    }

    /**
     * 4️⃣ SCROLL: Scrolle zum gefilterten Job
     */
    nextTick(() => {
      const jobElement = document.querySelector(`[data-job-id="${newJobId}"]`);
      if (jobElement) {
        jobElement.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
        log.debug('✅ Scrolled zu Job:', newJobId);
      }
    });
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

    <div v-if="companies && companies.length > 0" class="companies-list">
      <!-- Company Loop: Rendere mit CompanyTree -->
      <CompanyTree
        v-for="company in companies"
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
        @edit-company="$event"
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
         Wenn noch keine Companies vorhanden
         ============================================ -->

    <div v-else class="empty-state text-center py-5">
      <p class="text-muted">🏢 Noch keine Firmen vorhanden</p>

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
