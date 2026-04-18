<script setup>
/**
 * ====================================================
 * JobTree.vue - Level 2 des hierarchischen Baums
 * ====================================================
 * 
 * ZWECK:
 * Rendert EINEN Job mit seiner Adresse und Timeline
 * 
 * VERANTWORTUNG:
 * ✅ Job Header (mit expand/edit/delete Buttons)
 * ✅ Job Address Toggle und Rendering
 * ✅ Timeline Toggle und Delegation an JobTimeline
 * ✅ Job CRUD (Update/Delete durch JobItem)
 * ✅ Delegation an JobTimeline für Timeline-Rendering
 * 
 * ARCHITEKTUR:
 * CompanyTree.vue
 *   └─ JobTree.vue (1x pro Job)
 *      ├─ JobItem.vue (Header)
 *      ├─ AddressItem.vue (wenn Job-Adresse expandiert)
 *      └─ JobTimeline.vue (wenn Timeline expandiert)
 */

import { computed, ref } from 'vue';
import JobItem from './JobItem.vue';
import AddressItem from './AddressItem.vue';
import JobTimeline from './JobTimeline.vue';
import { useAppStore } from '@/stores';
import { communicationApi, jobApi } from '@/services/api.js';
import { createLogger } from '@/utils/logger.js';
import { PropValidators } from '@/utils/propValidators.js';

const log = createLogger('[JobTree]');

/**
 * =====================================
 * Props: Daten vom Parent (CompanyTree)
 * =====================================
 */
const props = defineProps({
  /**
   * Der Job der diese Komponente rendert
   */
  job: {
    type: Object,
    required: true,
  },

  /**
   * Die Firma zu der dieser Job gehört
   * Wird weitergeleitet an JobItem für Update-Logik
   */
  company: {
    type: Object,
    required: true,
  },

  /**
   * Timelines: { jobId: [communications...] }
   * Wird weitergeleitet an JobTimeline
   */
  timelinesMap: PropValidators.filters,

  /**
   * Loading states für Timelines: { jobId: boolean }
   * Wird weitergeleitet an JobTimeline
   */
  loadingTimelineMap: PropValidators.loadingMap,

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
 * Emits: Events die zum Parent (CompanyTree) gehen
 * =====================================
 * Diese werden von hier entweder emittiert oder vom Job weitergeleitet
 */
const emit = defineEmits([
  'load-timeline',            // Lade Timeline wenn Job expandiert
  'next-page',                // Pagination User klickt Next
  'prev-page',                // Pagination User klickt Prev
  'create-job',               // Neuen Job erstellen (Button in JobItem)
  'delete-job',               // Job loeschen
  'filter-by-job',            // Nach Job filtern (Klick auf Filter)
  'filter-by-company',        // Nach Firma filtern (Klick auf Filter)
  'create-communication',     // Kommunikation erstellen (Button in JobTimeline)
]);

/**
 * =====================================
 * Store Integration
 * =====================================
 * 
 * Nutze centralized App Store für UI-State:
 * - expand/collapse states für Job
 * - expand/collapse states für Address
 * - expand/collapse states für Timeline
 * - creating/editing modes
 */
const store = useAppStore();

/**
 * Local State für Address Dropdown
 */
const showAddressDropdown = ref(false);
const isAddressExpanded = ref(false);

/**
 * =====================================
 * Computed Properties
 * =====================================
 */

/**
 * Ist dieser Job expandiert?
 * Lese aus Store statt lokales ref()
 */
const isJobExpanded = computed(() => {
  return store.getters.isJobExpanded(props.job.id);
});

/**
 * Ist die Adresse dieses Jobs angezeigt?
 */
const isAddressShown = computed(() => {
  return store.state.expandedAddressListsByJobId.has(props.job.id);
});

/**
 * Ist die Timeline dieses Jobs angezeigt?
 */
const isTimelineShown = computed(() => {
  return store.getters.isCommunicationsListShown(props.job.id);
});

/**
 * Kommunikationsanzahl fuer Badge:
 * - bevorzuge geladene Timeline-Daten, damit Create/Delete sofort sichtbar sind
 * - fallback auf Backend-Wert am Job
 */
const communicationsCount = computed(() => {
  const timeline = props.timelinesMap?.[props.job.id];
  if (timeline && Array.isArray(timeline.content)) {
    return timeline.content.length;
  }
  return props.job.communicationCount || 0;
});

/**
 * Hat dieser Job überhaupt eine Adresse zum anzeigen?
 */
const hasJobAddress = computed(() => {
  return !!(props.job.addressId || props.job.city || props.job.street || props.job.postcode);
});

/**
 * Adressen der zugehörigen Firma für Dropdown
 */
const companyAddresses = computed(() => {
  return props.company?.addresses || [];
});

/**
 * =====================================
 * Methoden: Event Handler
 * =====================================
 */

/**
 * Handler: JobItem emittiert toggle event
 * → Toggle Job durch Store und lade Timeline falls nötig
 */
const handleToggleJob = () => {
  if (isJobExpanded.value) {
    store.collapseJob(props.job.id);
  } else {
    store.expandJob(props.job.id);
    // Wenn Job expandiert, lade Timeline falls noch nicht cached
    if (!props.timelinesMap?.[props.job.id]) {
      emit('load-timeline', props.job.id);
    }
  }
};

/**
 * Handler: JobItem emittiert update event
 * → Hier nichts zu tun, JobItem managed sich selbst
 * Aber wir könnten hier weitere Logik hinzufügen wenn nötig
 */
const handleUpdateJob = (updatedJob) => {
  log.debug('✏️ Job aktualisiert', { jobId: props.job.id, job: updatedJob });
  // Update job properties von parent
  Object.assign(props.job, updatedJob);
};

/**
 * Handler: Kommunikation in der Timeline wurde gespeichert
 * → Aktualisiere das passende Item in timelinesMap direkt (reaktive Mutation)
 */
const handleCommunicationUpdate = (updatedCommunication) => {
  const timeline = props.timelinesMap?.[props.job.id];
  if (timeline?.content) {
    const idx = timeline.content.findIndex(c => c.id === updatedCommunication.id);
    if (idx !== -1) {
      Object.assign(timeline.content[idx], updatedCommunication);
      log.debug('✏️ Kommunikation aktualisiert', { id: updatedCommunication.id });
    }
  }
};

/**
 * Handler: JobItem emittiert delete event
 * → Leite an CompanyTree weiter um aus jobs-Array zu entfernen
 */
const handleDeleteJob = () => {
  emit('delete-job', props.job.id);
  log.debug('Job Delete an CompanyTree weitergeleitet', { jobId: props.job.id, companyId: props.company.id });
};

const handleDeleteCommunication = async (communicationId) => {
  if (!communicationId) return;

  try {
    await communicationApi.delete(communicationId);

    const timeline = props.timelinesMap?.[props.job.id];
    if (timeline?.content) {
      const idx = timeline.content.findIndex(c => c.id === communicationId);
      if (idx !== -1) {
        timeline.content.splice(idx, 1);
      }
    }

    if (typeof props.job.communicationCount === 'number') {
      props.job.communicationCount = Math.max(0, props.job.communicationCount - 1);
    }

    log.debug('Kommunikation geloescht', { communicationId, jobId: props.job.id });
  } catch (err) {
    log.error('Fehler beim Loeschen der Kommunikation', {
      communicationId,
      jobId: props.job.id,
      message: err.message,
    });
  }
};

/**
 * Handler: JobItem emittiert toggle-addresses event
 * → Toggle Address List
 */
const handleToggleAddresses = () => {
  if (store.state.expandedAddressListsByJobId.has(props.job.id)) {
    store.state.expandedAddressListsByJobId.delete(props.job.id);
  } else {
    store.state.expandedAddressListsByJobId.add(props.job.id);
  }
};

/**
 * Handler: JobItem emittiert toggle-communications event
 * → Toggle Timeline und lade falls nötig
 */
const handleToggleCommunications = () => {
  if (isTimelineShown.value) {
    store.state.expandedCommunicationsListsByJobId.delete(props.job.id);
  } else {
    store.showCommunicationsList(props.job.id);
    // Wenn Timeline expandiert, lade Communications falls noch nicht cached
    if (!props.timelinesMap?.[props.job.id]) {
      emit('load-timeline', props.job.id);
    }
  }
};

/**
 * =====================================
 * Forwarded Events: vom JobTimeline zum Parent
 * =====================================
 */

const handleNextPage = () => {
  emit('next-page', props.job.id);
};

const handlePrevPage = () => {
  emit('prev-page', props.job.id);
};

const handleCreateCommunication = () => {
  emit('create-communication', props.job.id);
};

/**
 * Handler: Adresse aus Dropdown ausgewählt
 * → Weise Adresse der Firma diesem Job zu und persiste zu DB
 */
const handleSelectAddressFromDropdown = async (address) => {
  try {
    log.debug('✅ Adresse zum Job wird zugewiesen', { jobId: props.job.id, addressId: address.id });
    
    // 1. API-Request: Speichere Adressänderung in DB
    await jobApi.updateAddress(props.job.id, address.id);
    
    // 2. Update lokales Job-Objekt mit neuen Adressdaten
    Object.assign(props.job, {
      addressId: address.id,
      street: address.street,
      number: address.number,
      postcode: address.postcode,
      city: address.city,
      country: address.country,
      traveltime: address.traveltime || null,
      distance: address.distance || null,
    });
    
    log.debug('✅ Adresse erfolgreich zum Job zugewiesen und in DB gespeichert', { jobId: props.job.id, addressId: address.id });
  } catch (err) {
    log.error('❌ Fehler beim Zuweisen der Adresse:', err);
  }
};

/**
 * Handler: Adresse auf "Adresse unbekannt" setzen (addressId = null)
 */
const handleRemoveAddress = async () => {
  try {
    log.debug('❌ Adresse wird entfernt', { jobId: props.job.id });
    await jobApi.updateAddress(props.job.id, null);
    Object.assign(props.job, {
      addressId: null,
      street: null,
      number: null,
      postcode: null,
      city: null,
      country: null,
      traveltime: null,
      distance: null,
    });
    isAddressExpanded.value = false;
    log.debug('✅ Adresse erfolgreich entfernt', { jobId: props.job.id });
  } catch (err) {
    log.error('❌ Fehler beim Entfernen der Adresse:', err);
  }
};
</script>

<template>
  <div class="job-tree" :data-job-id="job.id">
    <!-- ============================================
         JOB HEADER
         Rendert JobItem in View oder Edit Modus
         ============================================ -->

    <JobItem
      :job="job"
      :company-id="company.id"
      :company="company"
      :is-expanded="isJobExpanded"
      :mode="'view'"
      :job-statuses="jobStatuses"
      :has-address="hasJobAddress"
      :communications-count="communicationsCount"
      :are-addresses-expanded="isAddressShown"
      :are-communications-expanded="isTimelineShown"
      @toggle="handleToggleJob"
      @update="handleUpdateJob"
      @delete="handleDeleteJob"
      @toggle-addresses="handleToggleAddresses"
      @toggle-communications="handleToggleCommunications"
      @filter-by-job="emit('filter-by-job', $event)"
      @filter-by-company="emit('filter-by-company', $event)"
    />

    <!-- ============================================
         JOB ADDRESS SECTION
         Nur angezeigt wenn Address-Toggle aktiv
         ============================================ -->
    <div v-if="isAddressShown" class="job-address-section">
      <!-- Existierende Adresse anzeigen -->
      <template v-if="hasJobAddress">
        <AddressItem
          :key="`address-${job.addressId}`"
          :address="{
            id: job.addressId,
            street: job.street || null,
            number: job.number || null,
            postcode: job.postcode || null,
            city: job.city || null,
            country: job.country || null,
            traveltime: job.traveltime || null,
            distance: job.distance || null,
          }"
          :parent-type="'job'"
          :parent-id="job.id"
          :is-expanded="isAddressExpanded"
          :mode="'view'"
          @toggle="isAddressExpanded = !isAddressExpanded"
          @update="(address) => Object.assign(job, address)"
          @delete="() => {}"
        />
      </template>

      <!-- Dropdown zum Adresse der Firma zuordnen -->
      <div class="assign-address-dropdown">
        <div class="dropdown">
            <button
              class="btn btn-sm btn-info dropdown-toggle job-address-assign-btn address-new-choose-buttons"
              type="button"
              @click="showAddressDropdown = !showAddressDropdown"
              :aria-expanded="showAddressDropdown"
            >
            {{ hasJobAddress ? '🔄 Adresse ändern' : '➕ Adresse aus Firma zuordnen' }}
          </button>
          <ul class="dropdown-menu" :class="{ show: showAddressDropdown }" @click.stop="showAddressDropdown = false">
            <li v-for="address in companyAddresses" :key="address.id">
              <a
                href="#"
                class="dropdown-item"
                @click.prevent="handleSelectAddressFromDropdown(address)"
              >
                {{ address.street }} {{ address.number }}, {{ address.postcode }} {{ address.city }}
              </a>
            </li>
            <li v-if="companyAddresses.length === 0">
              <span class="dropdown-item-text">Keine Adressen in der Firma</span>
            </li>
            <li><hr class="dropdown-divider"></li>
            <li>
              <a href="#" class="dropdown-item text-muted" @click.prevent="handleRemoveAddress">
                ❓ Adresse unbekannt
              </a>
            </li>
          </ul>
        </div>
      </div>
    </div>

    <!-- ============================================
         TIMELINE SECTION
         Delegiert an JobTimeline für Timeline-Rendering
         
         JobTimeline handelt:
         - Filter Panel (Person, Type, Status, FromDate)
         - Kommunikations-Listing mit Pagination
         - TimelineItem für jede Kommunikation
         ============================================ -->
    <div v-if="isTimelineShown" class="timeline-section">
      <JobTimeline
        :job-id="job.id"
        :timeline-data="timelinesMap?.[job.id]"
        :is-loading="loadingTimelineMap?.[job.id]"
        :communication-statuses="communicationStatuses"
        :communication-types="communicationTypes"
        :available-people="availablePeople"
        @load-page="(page) => emit('load-page', { jobId: job.id, page })"
        @update="handleCommunicationUpdate"
        @delete="handleDeleteCommunication"
      />
    </div>
  </div>
</template>

<style scoped>
/**
 * ============================================
 * JobTree Styling
 * ============================================
 * 
 * Struktur:
 * - job-tree: Wrapper für einen Job
 *   - job-header: Job wird angezeigt
 *   - job-address-section: Adresse (eingerückt)
 *   - timeline-section: Timeline (eingerückt)
 */

.address-new-choose-buttons,
.job-address-assign-btn {
  background-color: rgb(224, 152, 152);
  color: #000000;
  border-color: rgb(75, 75, 75);
}

.address-new-choose-buttons:hover:not(:disabled),
.job-address-assign-btn:hover:not(:disabled) {
  background-color: rgb(224, 152, 152);
  border-color: rgb(224, 152, 152);
}

.job-tree {
  /* Root container für einen Job */
  width: 100%;            /* 🔒 CRITICAL: Prevent children from expanding container */
  min-width: 0;           /* 🔒 CRITICAL: Allow shrinking children below natural size */
  
}

.job-address-section {
  /**
   * Visuelle Hierarchie durch Einrücken
   * Nur die Adresse wird hier angezeigt,
   * nicht in komplettem "expanded" Mode
   */
  margin-top: 0;
  margin-bottom: 0;
  margin-left: 1rem;      /* 🔒 20px → 1rem */
  padding: 8px 0px;
  border-left: 2px solid #ddd;
  padding-left: 0.75rem;  /* 🔒 12px → 0.75rem */
  min-width: 0;
  overflow: visible;      /* Dropdown muss über nachfolgende Elemente ragen können */
}

.assign-address-dropdown {
  /* Dropdown für Adresszuweisung */
  margin-top: 8px;
  margin-bottom: 8px;
}

.assign-address-dropdown .dropdown {
  position: relative;
  width: 100%;
}

.assign-address-dropdown .dropdown-toggle {
  font-size: 0.875rem;
  padding: 0.375rem 0.75rem;
}

.assign-address-dropdown .dropdown-menu {
  /* Dropdown-Menü Styling */
  max-height: 250px;
  overflow-y: auto;
  position: absolute;
  top: 100%;
  left: 0;
  z-index: 1000;
  display: none;
  width: 100%;
  border: 1px solid rgb(224, 152, 152);
  border-radius: 0.375rem;
  box-shadow: 0 0.5rem 1rem rgba(0, 0, 0, 0.15);
  background-color: rgb(224, 152, 152);
  min-width: auto;
}

.assign-address-dropdown .dropdown-menu.show {
  display: block;
}

.assign-address-dropdown .dropdown-item {
  /* Dropdown Items */
  font-size: 0.9rem;
  padding: 0.5rem 0.75rem;
  white-space: normal;
  word-wrap: break-word;
  background-color: rgb(224, 152, 152);
  color: #000000;
}

.assign-address-dropdown .dropdown-item:hover,
.assign-address-dropdown .dropdown-item:focus {
  background-color: rgb(232, 170, 170);
  color: #000000;
}

.assign-address-dropdown .dropdown-item-text {
  background-color: rgb(224, 152, 152);
  color: #000000;
  padding: 0.5rem 0.75rem;
}

.assign-address-dropdown .dropdown-divider {
  border-top-color: rgba(0, 0, 0, 0.2);
}

.timeline-section {
  /**
   * Visuelle Hierarchie durch Einrücken
   * Die JobTimeline Komponente wird hier renderiert
   * Sie managed selbst ihre Filterung und Pagination
   */
  margin-top: 0px;
  margin-left: 1rem;      /* 🔒 20px → 1rem */
  margin-bottom: 0.5rem;
  padding: 0.5rem 0;      /* 🔒 8px → 0.5rem */
  border-left: 2px solid #e0e0e0;
  padding-left: 0.75rem;  /* 🔒 12px → 0.75rem */
  min-width: 0;
  overflow: visible;
}
</style>
