<script setup>
/**
 * ====================================================
 * CompanyTree.vue - Level 1 des hierarchischen Baums
 * ====================================================
 * 
 * ZWECK:
 * Rendert EINE Firma mit ihren Adressen und Jobs-Liste
 * 
 * VERANTWORTUNG:
 * ✅ Firma Header (mit expand/edit/delete Buttons)
 * ✅ Adressen Toggle und Rendering
 * ✅ Adressen CRUD (Create/Update/Delete)
 * ✅ Jobs-Liste Toggle
 * ✅ Delegation an JobTree für Job-Rendering
 * 
 * ARCHITEKTUR:
 * HierarchicalDataTree.vue
 *   └─ CompanyTree.vue (1x pro Firma)
 *      ├─ CompanyItem.vue (Header)
 *      ├─ AddressItem.vue (wenn Adressen expandiert)
 *      └─ JobTree.vue (wenn Jobs expandiert, 1x pro Job)
 */

import { computed } from 'vue';
import CompanyItem from './CompanyItem.vue';
import AddressItem from './AddressItem.vue';
import JobTree from './JobTree.vue';
import JobItem from './JobItem.vue';
import { useAppStore } from '@/stores';
import { createLogger } from '@/utils/logger.js';
import { PropValidators } from '@/utils/propValidators.js';
import { useEditorConflict } from '@/composables/useEditorConflict.js';
import { jobApi } from '@/services/api.js';

const log = createLogger('[CompanyTree]');

/**
 * =====================================
 * Props: Daten vom Parent (HierarchicalDataTree)
 * =====================================
 */
const props = defineProps({
  /**
   * Die Firma die diese Komponente rendert
   */
  company: {
    type: Object,
    required: true,
  },

  /**
   * Jobs für diese Firma: { companyId: [jobs...] }
   * Wird genutzt um zu checken ob Jobs vorhanden sind
   */
  jobsMap: PropValidators.loadingMap,

  /**
   * Alle Jobs (für Filter-Matching)
   */
  allJobsForFilter: PropValidators.arrayOfJobs,

  /**
   * Timelines für Jobs: { jobId: [communications...] }
   */
  timelinesMap: PropValidators.filters,

  /**
   * Loading states für Jobs: { companyId: boolean }
   */
  loadingJobsMap: PropValidators.loadingMap,

  /**
   * Loading states für Timelines: { jobId: boolean }
   */
  loadingTimelineMap: PropValidators.loadingMap,

  /**
   * Aktuelle Filter
   */
  filters: PropValidators.filters,

  /**
   * Enums und Config
   */
  communicationStatuses: PropValidators.arrayOfStrings,
  jobStatuses: PropValidators.arrayOfStrings,
  communicationTypes: PropValidators.arrayOfStrings,
  availablePeople: PropValidators.arrayOfStrings,
});

/**
 * =====================================
 * Emits: Events die zum Parent gehen
 * =====================================
 */
const emit = defineEmits([
  'load-jobs',              // Lade Jobs wenn Company expandiert
  'load-timeline',          // Lade Timeline wenn Job expandiert
  'next-page',              // Pagination
  'prev-page',              // Pagination
  'edit-company',           // Company bearbeiten
  'delete-company',         // Company löschen
  'create-job',             // Neuen Job erstellen
  'filter-by-job',          // Nach Job filtern
  'filter-by-company',      // Nach Firma filtern
  'create-communication',   // Kommunikation erstellen
  'reset',                  // Filter zurücksetzen
]);

/**
 * =====================================
 * Store Integration
 * =====================================
 * 
 * Nutze centralized App Store für UI-State:
 * - expand/collapse states
 * - creating/editing modes
 * - filter state
 */
const store = useAppStore();
const editorConflict = useEditorConflict();

/**
 * Computed Properties
 * =====================================
 */

/**
 * Stelle sicher, dass company.addresses immer ein Array ist
 * Fallback: Leeres Array wenn undefined
 */
const companyAddresses = computed(() => {
  return props.company?.addresses || [];
});

/**
 * Ist diese Firma expandiert?
 * Lese aus Store statt lokales ref()
 */
const isCompanyExpanded = computed(() => {
  return store.getters.isCompanyExpanded(props.company.id);
});

/**
 * Sind die Adressen dieser Firma angezeigt?
 */
const areAddressesShown = computed(() => {
  const shown = store.getters.isAddressListShown(props.company.id);
  // Debug: Log wenn es gezeigt wird
  if (shown) {
    log.debug(`📍 Adressen gezeigt für ${props.company.name}`, {
      hasAddresses: !!props.company.addresses,
      addressCount: props.company.addresses?.length || 0
    });
  }
  return shown;
});

/**
 * Sind die Jobs dieser Firma angezeigt?
 */
const areJobsShown = computed(() => {
  return store.getters.isJobsListShown(props.company.id);
});

/**
 * Nutzen wir gerade eine neue Adresse für diese Firma?
 * Nutze Store statt lokales ref()
 */
const isCreatingAddress = computed(() => {
  return store.state.creatingAddressForCompanyId === props.company.id;
});

/**
 * Jobs die zu dieser Firma gehören (gefiltert nach Namen + Filter)
 */
const companiesJobs = computed(() => {
  const jobsForCompany = props.jobsMap?.[props.company.id] || [];
  let filteredJobs = jobsForCompany;

  if (store.state.filters?.jobId) {
    filteredJobs = filteredJobs.filter(job => job.id === store.state.filters.jobId);
  }

  if (store.state.filters?.jobStatus) {
    filteredJobs = filteredJobs.filter(job => job.status === store.state.filters.jobStatus);
  }

  return filteredJobs;
});

/**
 * Job Count für Badge
 * Nutze props.company.jobCount vom Backend (initial vorhanden)
 * Fallback zu companiesJobs.length wenn nicht vorhanden
 */
const jobCountForDisplay = computed(() => {
  // Wenn Jobs bereits geladen wurden, ist companiesJobs immer aktuell (auch nach Job-Erstellung)
  if (props.jobsMap?.[props.company.id] !== undefined) {
    return companiesJobs.value.length;
  }
  // Fallback: Backend-Wert aus initialem GET (Jobs noch nicht geladen)
  if (props.company?.jobCount !== undefined && props.company?.jobCount !== null) {
    return props.company.jobCount;
  }
  return 0;
});

/**
 * =====================================
 * Methoden: Event Handler
 * =====================================
 */

/**
 * Handler: CompanyItem emittiert toggle event
 * → Toggle Company durch Store
 */
const handleToggleCompany = () => {
  if (isCompanyExpanded.value) {
    store.collapseCompany(props.company.id);
  } else {
    store.expandCompany(props.company.id);
    // Wenn Firma expandiert, lade Jobs falls noch nicht cached
    if (!props.jobsMap?.[props.company.id]) {
      emit('load-jobs', props.company.id);
    }
  }
};

/**
 * Handler: CompanyItem emittiert edit-request event
 * → Starte Edit Mode durch HierarchicalDataTree
 */
const handleEditCompany = () => {
  emit('edit-company', props.company.id);
};

/**
 * Handler: CompanyItem emittiert update event (nach erfolgreichem Save)
 * → Beende Edit Mode durch Store
 */
const handleCompanyUpdated = (updatedCompany) => {
  // Update company data
  Object.assign(props.company, updatedCompany);
  // Beende Edit Mode
  store.state.editingCompanyId = null;
  log.debug('✏️ Edit Mode beendet nach Company Update:', props.company.id);
};

/**
 * Handler: CompanyItem emittiert delete event
 * → Leite an Parent weiter
 */
const handleDeleteCompany = () => {
  emit('delete-company', props.company.id);
};

/**
 * Handler: CompanyItem emittiert toggle-addresses event
 * → Toggle Address List durch Store
 */
const handleToggleAddresses = () => {
  store.toggleAddressList(props.company.id);
};

/**
 * Handler: CompanyItem emittiert toggle-jobs event
 * → Toggle Jobs List und lade Jobs falls nötig
 */
const handleToggleJobs = () => {
  if (areJobsShown.value) {
    store.state.expandedJobsListsByCompanyId.delete(props.company.id);
  } else {
    store.showJobsList(props.company.id);
    // Lade Jobs wenn noch nicht im Cache
    if (!props.jobsMap?.[props.company.id]) {
      emit('load-jobs', props.company.id);
    }
  }
};

/**
 * Handler: Adresse erstellen Button
 * → Setze create mode
 */
const handleStartCreateAddress = () => {
  const elementId = `address-create-company-${props.company.id}`;
  if (editorConflict.canStartEdit(elementId)) {
    store.state.creatingAddressForCompanyId = props.company.id;
  }
};

/**
 * Handler: Adresse erstellen abbrechen
 * → Beende create mode
 */
const handleCancelCreateAddress = () => {
  editorConflict.stopEdit(`address-create-company-${props.company.id}`);
  store.state.creatingAddressForCompanyId = null;
};

/**
 * Handler: Adresse wurde erstellt
 * → Füge zur Firma hinzu und beende create mode
 */
const handleAddressCreated = (newAddress) => {
  // Stelle sicher, dass addresses ein Array ist
  if (!props.company.addresses) {
    props.company.addresses = [];
  }
  props.company.addresses.push(newAddress);
  handleCancelCreateAddress();
};

/**
 * Handler: Adresse aktualisiert
 * → Update lokal (RPC-Fehler sind bereits in AddressItem behandelt)
 */
const handleUpdateAddress = (address) => {
  log.debug('✏️ Adresse aktualisiert', { companyId: props.company.id, address });
};

/**
 * Handler: Adresse gelöscht
 * → Entferne aus Array
 */
const handleDeleteAddress = (addressId) => {
  if (!props.company.addresses) {
    log.warn('⚠️ Keine Adressen-Array für Company', props.company.id);
    return;
  }
  const idx = props.company.addresses.findIndex(a => a.id === addressId);
  if (idx >= 0) {
    props.company.addresses.splice(idx, 1);
    log.debug('🗑️ Adresse gelöscht', { companyId: props.company.id, addressId });
  }
};

/**
 * Handler: Toggle einzelne Adresse expand/collapse
 * → Nutze Store
 */
const handleToggleAddress = (addressId) => {
  if (store.state.expandedAddresses.has(addressId)) {
    store.state.expandedAddresses.delete(addressId);
  } else {
    store.state.expandedAddresses.add(addressId);
  }
};

/**
 * =====================================
 * Forwarded Events: zum Parent
 * =====================================
 * Diese Events kommen von JobTree oder tieferen Komponenten
 * und werden direkt weitergeleitet an HierarchicalDataTree
 */

const handleLoadTimeline = (jobId) => {
  emit('load-timeline', jobId);
};

const handleNextPage = (jobId) => {
  emit('next-page', jobId);
};

const handlePrevPage = (jobId) => {
  emit('prev-page', jobId);
};

const handleCreateJob = (companyId) => {
  emit('create-job', companyId);
};

const handleStartCreateJob = () => {
  const elementId = `job-create-${props.company.id}`;
  if (editorConflict.canStartEdit(elementId)) {
    store.startCreateJob(props.company.id);
  }
};

const handleCancelCreateJob = () => {
  editorConflict.stopEdit(`job-create-${props.company.id}`);
  store.cancelCreateJob();
};

const handleJobCreated = (newJob) => {
  store.cancelCreateJob();
  // Jobs-Map wird beim nächsten Load aktualisiert
  emit('load-jobs', props.company.id);
};

const handleDeleteJob = async (jobId) => {
  try {
    await jobApi.delete(jobId);

    const jobsForCompany = props.jobsMap?.[props.company.id];
    if (Array.isArray(jobsForCompany)) {
      const idx = jobsForCompany.findIndex(job => job.id === jobId);
      if (idx !== -1) {
        jobsForCompany.splice(idx, 1);
      }
    }

    if (props.timelinesMap?.[jobId]) {
      delete props.timelinesMap[jobId];
    }

    store.state.expandedJobs.delete(jobId);
    store.state.expandedAddressListsByJobId.delete(jobId);
    store.state.expandedCommunicationsListsByJobId.delete(jobId);

    log.debug('Job gel?scht', { jobId, companyId: props.company.id });
  } catch (err) {
    log.error('Fehler beim L?schen des Jobs', { jobId, message: err.message });
  }
};

const handleFilterByJob = (jobId) => {
  emit('filter-by-job', jobId);
};

const handleFilterByCompany = (companyId) => {
  emit('filter-by-company', companyId);
};

const handleCreateCommunication = (jobId) => {
  emit('create-communication', jobId);
};

const handleReset = () => {
  emit('reset');
};
</script>

<template>
  <div class="company-tree">
    <!-- ============================================
         COMPANY HEADER
         Rendert CompanyItem in View oder Edit Modus
         ============================================ -->

    <!-- EDIT MODE: Company wird gerade bearbeitet -->
    <CompanyItem
      v-if="store.state.editingCompanyId === company.id"
      :company="company"
      :mode="'edit'"
      @update="handleCompanyUpdated"
      @delete="handleDeleteCompany"
      @cancel="store.state.editingCompanyId = null"
    />

    <!-- VIEW MODE: Company wird angezeigt -->
    <CompanyItem
      v-else
      :company="company"
      :mode="'view'"
      :is-expanded="isCompanyExpanded"
      :job-count="jobCountForDisplay"
      :are-addresses-expanded="areAddressesShown"
      :are-jobs-expanded="areJobsShown"
      @toggle="handleToggleCompany"
      @edit-request="handleEditCompany"
      @delete="handleDeleteCompany"
      @toggle-addresses="handleToggleAddresses"
      @toggle-jobs="handleToggleJobs"
    />

    <!-- ============================================
         ADRESSEN SECTION
         Nur angezeigt wenn Adressen-Toggle aktiv
         ============================================ -->
    <div v-show="areAddressesShown" class="addresses-section">
      <!-- Mit Adressen -->
      <template v-if="companyAddresses.length > 0">
        <!-- Bestehende Adressen (v-for) -->
        <AddressItem
          v-for="address in companyAddresses"
          :key="address.id"
          :address="address"
          :parent-type="'company'"
          :parent-id="company.id"
          :is-expanded="store.state.expandedAddresses.has(address.id)"
          :mode="'view'"
          @toggle="() => handleToggleAddress(address.id)"
          @update="(addr) => handleUpdateAddress(addr)"
          @delete="() => handleDeleteAddress(address.id)"
        />
      </template>

      <!-- Ohne Adressen: Empty State -->
      <div v-else class="text-muted text-center py-2">
        <em>Keine Adressen vorhanden</em>
      </div>

      <!-- Button zum neue Adresse erstellen (wenn nicht gerade eine erstellt wird) -->
      <div v-if="!isCreatingAddress" class="create-address-button">
          <button
            class="btn btn-sm btn-info company-address-create-btn address-new-choose-buttons"
            @click.stop="handleStartCreateAddress"
          >
            + Neue Adresse für {{ company.name }}
          </button>
      </div>

      <!-- Form zum neue Adresse erstellen (wenn aktiv) -->
      <AddressItem
        v-if="isCreatingAddress"
        :key="`create-${company.id}`"
        :address="null"
        :parent-type="'company'"
        :parent-id="company.id"
        :is-expanded="true"
        :mode="'create'"
        @update="handleAddressCreated"
        @delete="handleCancelCreateAddress"
      />
    </div>

    <!-- ============================================
         JOBS SECTION
         Nur angezeigt wenn Jobs-Toggle aktiv
         Delegiert an JobTree für Job-Level Rendering
         ============================================ -->
    <div v-if="areJobsShown" class="jobs-section">
      <!-- Mit Jobs -->
      <template v-if="companiesJobs.length > 0">
        <!-- Jobs Loop: Rendert JEDEN Job mit JobTree -->
        <JobTree
          v-for="job in companiesJobs"
          :key="`job-${job.id}`"
          :job="job"
          :company="company"
          :timelines-map="timelinesMap"
          :loading-timeline-map="loadingTimelineMap"
          :communication-statuses="communicationStatuses"
          :job-statuses="jobStatuses"
          :communication-types="communicationTypes"
          :available-people="availablePeople"
          @load-timeline="handleLoadTimeline"
          @next-page="handleNextPage"
          @prev-page="handlePrevPage"
          @delete-job="handleDeleteJob"
          @create-job="handleCreateJob"
          @filter-by-job="handleFilterByJob"
          @filter-by-company="handleFilterByCompany"
          @create-communication="handleCreateCommunication"
        />
      </template>

      <!-- Empty State wenn keine Jobs -->
      <div v-else class="text-muted text-center py-2">
        <em>Keine Jobs vorhanden</em>
      </div>

      <!-- + Job Button -->
      <div v-if="store.state.creatingJobForCompanyId !== company.id" class="mt-2 create-job-button">
        <button class="btn btn-sm btn-outline-success company-job-create-btn" @click="handleStartCreateJob">
          ➕ Neuen Job bei {{ company.name }}
        </button>
      </div>

      <!-- Create Job Form (wenn aktiv) -->
      <JobItem
        v-if="store.state.creatingJobForCompanyId === company.id"
        :job="null"
        :company-id="company.id"
        :company="company"
        :mode="'create'"
        :job-statuses="jobStatuses"
        :is-expanded="true"
        @update="handleJobCreated"
        @delete="handleCancelCreateJob"
      />
    </div>
  </div>
</template>

<style scoped>
/**
 * ============================================
 * CompanyTree Styling
 * ============================================
 * 
 * Struktur:
 * - company-tree: Wrapper
 *   - company-header: Firma
 *   - addresses-section: Adressen (eingerückt)
 *   - jobs-section: Jobs (eingerückt)
 */

.address-new-choose-buttons,
.company-address-create-btn {
  background-color: rgb(224, 152, 152);
  color: #000000;
  border-color: rgb(75, 75, 75);
}

.address-new-choose-buttons:hover:not(:disabled),
.company-address-create-btn:hover:not(:disabled) {
  background-color:rgb(224, 152, 152);
  border-color: rgb(224, 152, 152);
}

.company-tree {
  /* Root Container */
 
}

.addresses-section {
  /* Einrücken für visual Hierarchie - rem-based für responsive */
  margin-left: 1rem;      /* 🔒 20px → 1rem */
  padding: 0.5rem 0;      /* 🔒 8px → 0.5rem */
  border-left: 2px solid #ddd;
  padding-left: 0.75rem;  /* 🔒 12px → 0.75rem */
  min-width: 0;           /* 🔒 CRITICAL: Allow shrinking children below natural size */
  overflow: hidden;       /* 🔒 Prevent children from overflowing */

  /**
   * Visual Trennung der Adressen-Section
   * von der Jobs-Section
   */
}

.create-address-button {
  margin: 0.5rem 0;   /* 🔒 8px → 0.5rem */
  padding: 0.25rem 0; /* 🔒 4px → 0.25rem */
}

.create-job-button {
  text-align: left;
}

.company-job-create-btn {
  background-color: #94c1ee;
  color: #17344f;
  box-shadow: 0 0 0 0 transparent;
  transition: all 0.2s ease;
}

.company-job-create-btn:hover:not(:disabled) {
  background-color: #94c1ee !important;
  color: #17344f;
  box-shadow: 0 0 0 1px #adb5bd;
}

.jobs-section {
  /* Einrücken für visual Hierarchie - rem-based für responsive */
  margin-left: 1rem;      /* 🔒 20px → 1rem */
  padding: 8px 8px;      /* 🔒 8px → 0.5rem */
  border-left: 2px solid #ddd;
  padding-left: 0.75rem;  /* 🔒 12px → 0.75rem */
  min-width: 0;           /* 🔒 CRITICAL: Allow shrinking children below natural size */
  overflow: visible;      /* Dropdown muss über nachfolgende Elemente ragen können */

  /**
   * Die JobTree Komponenten werden hier
   * als direkte Children renderiert
   */
}
</style>
