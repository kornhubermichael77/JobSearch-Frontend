<script setup>
/**
 * FilterBar.vue - Die 7 Filter-Dropdowns oben im Dashboard
 * 
 * Filter:
 * 1. Firma (select) - bestimmt verfügbare Jobs
 * 2. Job-Status (select) - filtert Jobs
 * 3. Person (select) - aus Timeline-Daten
 * 4. Kommunikations-Typ (select) - hardcoded Enum
 * 5. Kommunikations-Status (select) - aus Backend Enum
 * 6. Datum (date picker) - "from" Parameter
 * 7. (Pagination ist in Timeline-Komponente)
 * 
 * Props/Emit:
 * - Data kommt von useData() Composable
 * - Änderungen triggern Filter-Methoden
 */

import { computed, ref, onMounted, onUnmounted, watch } from 'vue';
import JobFilterOption from './JobFilterOption.vue';
import { createLogger } from '@/utils/logger.js';
import { FILTER_LABELS } from '@/constants';
import { PropValidators } from '@/utils/propValidators.js';
import { useAppStore } from '@/stores';

const log = createLogger('[FilterBar]');

/**
 * ============================================
 * Store Integration
 * ============================================
 * 
 * WICHTIG: FilterBar nutzt jetzt den centralized Store!
 * - Alle Filter-Änderungen → store.setFilter()
 * - Kein emit mehr nötig
 * - Keine Props für filters mehr nötig (nutzen store.state.filters)
 * 
 * Das bedeutet: Alle Komponenten die FilterBar benutzen, erhalten
 * Filter-Updates automatisch über den Store - ohne Props/Emit
 */
const store = useAppStore();

/**
 * Props jetzt nur noch für Read-Only Daten (Companies, JobStatuses, etc.)
 * NOT für Filters - die kommen vom Store!
 */
const props = defineProps({
  companies: PropValidators.arrayOfCompanies,
  currentCompany: {
    type: Object,
    required: false,
  },
  jobs: PropValidators.arrayOfJobs,
  allJobsForFilter: PropValidators.arrayOfJobs,
  jobStatuses: PropValidators.arrayOfStrings,
});

/**
 * ✅ EMIT ENTFERNT! Nutzen jetzt Store direkt
 * 
 * Alte Emits:
 * - 'update:companyId'
 * - 'update:jobId'
 * - 'update:jobStatus'
 * - 'reset'
 * 
 * Neue Approach:
 * - store.setFilter('jobId', value)
 * - store.setFilter('jobStatus', value)
 * - store.resetFilters()
 */

/**
 * Smart Job-Filtering - JETZT MIT STORE!
 * - Wenn companyId Filter aktiv: nur Jobs dieser Firma
 * - Wenn jobStatus Filter aktiv: nur Jobs mit diesem Status
 * - Kombiniert beide Filter (AND-Logic)
 * 
 * Priority:
 * 1. Verwende allJobsForFilter wenn vorhanden
 * 2. Fallback zu props.jobs wenn allJobsForFilter leer/undefined ist
 */
const visibleJobsForDropdown = computed(() => {
  // Nutze ALLE Jobs wenn verfügbar, sonst fallback zu filtered Jobs
  const availableJobs = (props.allJobsForFilter && props.allJobsForFilter.length > 0) 
    ? props.allJobsForFilter 
    : (props.jobs && props.jobs.length > 0)
      ? props.jobs 
      : [];

  if (!availableJobs.length) {
    log.debug('[FilterBar] ⚠️ Keine Jobs verfügbar:', {
      allJobsForFilter: props.allJobsForFilter?.length,
      jobs: props.jobs?.length,
    });
    return [];
  }

  let filtered = availableJobs;

  /**
   * 1️⃣ FILTER NACH COMPANY
   * Wenn eine Company gefiltert ist → zeige NUR ihre Jobs
   * Das ist der HAUPTFILTER für das Dropdown
   */
  if (store.state.filters.companyId) {
    filtered = filtered.filter(job => job.companyId === store.state.filters.companyId);
    log.debug('[FilterBar] 🏢 Nach Company gefiltert (Dropdown):', {
      companyId: store.state.filters.companyId,
      before: availableJobs.length,
      after: filtered.length
    });
  }

  /**
   * 2️⃣ IGNORIERE jobId FILTER IM DROPDOWN
   * Job Filter bestimmt NICHT welche Jobs im Dropdown sichtbar sind
   * Nur Company Filter bestimmt das!
   * 
   * Der jobId Filter wird nur verwendet um zu zeigen welcher Job SELEKTIERT ist,
   * aber nicht um die LISTE zu filtern!
   */

  /**
   * 3️⃣ OPTIONAL: FILTER NACH JOB-STATUS
   * Wenn Status Filter gesetzt ist, zeige nur Jobs mit diesem Status
   */
  if (store.state.filters.jobStatus) {
    filtered = filtered.filter(job => job.status === store.state.filters.jobStatus);
    log.debug('[FilterBar] 📊 Nach Status gefiltert (Dropdown):', {
      jobStatus: store.state.filters.jobStatus,
      before: availableJobs.length,
      after: filtered.length
    });
  }

  log.debug('[FilterBar] ✅ visibleJobsForDropdown berechnet:', {
    source: props.allJobsForFilter?.length > 0 ? 'allJobsForFilter' : 'jobs fallback',
    totalAvailable: availableJobs.length,
    companyFilter: store.state.filters.companyId ? `${store.state.filters.companyId}` : 'none',
    jobIdFilter: store.state.filters.jobId ? `${store.state.filters.jobId}` : 'none (ignored)',
    statusFilter: store.state.filters.jobStatus ? `${store.state.filters.jobStatus}` : 'none',
    resultCount: filtered.length,
    samples: filtered.slice(0, 3).map(j => ({ id: j.id, source: j.source }))
  });

  return filtered;
});

const jobsRelevantForStatusFilter = computed(() => {
  const availableJobs = (props.allJobsForFilter && props.allJobsForFilter.length > 0)
    ? props.allJobsForFilter
    : (props.jobs && props.jobs.length > 0)
      ? props.jobs
      : [];

  if (!availableJobs.length) {
    return [];
  }

  if (store.state.filters.companyId) {
    return availableJobs.filter(job => job.companyId === store.state.filters.companyId);
  }

  return availableJobs;
});

const visibleJobStatusOptions = computed(() => {
  const statusCounts = new Map();

  jobsRelevantForStatusFilter.value.forEach((job) => {
    if (!job?.status) return;
    statusCounts.set(job.status, (statusCounts.get(job.status) || 0) + 1);
  });

  const orderedStatuses = [];

  (props.jobStatuses || []).forEach((status) => {
    const statusValue = status?.id || status;
    if (statusCounts.has(statusValue)) {
      orderedStatuses.push({
        value: statusValue,
        count: statusCounts.get(statusValue),
      });
      statusCounts.delete(statusValue);
    }
  });

  Array.from(statusCounts.entries())
    .sort(([a], [b]) => String(a).localeCompare(String(b), 'de'))
    .forEach(([value, count]) => {
      orderedStatuses.push({ value, count });
    });

  return orderedStatuses;
});

watch(
  [
    () => store.state.filters.jobId,
    () => visibleJobsForDropdown.value.map(job => job.id).join('|'),
  ],
  ([selectedJobId]) => {
    if (!selectedJobId) {
      return;
    }

    const selectedJobStillVisible = visibleJobsForDropdown.value.some(job => job.id === selectedJobId);
    if (!selectedJobStillVisible) {
      log.debug('[FilterBar] Aktueller Job ist nicht mehr gueltig, setze auf Alle Jobs zurueck', {
        previousJobId: selectedJobId,
        visibleJobCount: visibleJobsForDropdown.value.length,
      });
      store.setFilter('jobId', null);
    }
  }
);

/**
 * ============================================
 * Filter Handler - JETZT MIT STORE!
 * ============================================
 * 
 * Diese Methoden setzen Filter direkt im Store
 * statt über emit Events nach oben zu bubbler
 * 
 * Vorteil: Alle Komponenten die den Store nutzen,
 * kriegen Updates automatisch!
 */

/**
 * Company Filter setzen
 * 
 * Wenn User eine Company auswählt:
 * 1. Setze companyId Filter im Store
 * 2. Jobsliste wird automatisch gefiltert (via computed)
 * 3. Alle Komponenten sehen die Änderung
 */
const handleCompanyChange = (companyId) => {
  log.debug(`🏢 Company Filter geändert: ${companyId}`);
  const availableJobs = (props.allJobsForFilter && props.allJobsForFilter.length > 0)
    ? props.allJobsForFilter
    : (props.jobs && props.jobs.length > 0)
      ? props.jobs
      : [];

  const selectedJob = availableJobs.find(job => job.id === store.state.filters.jobId);

  store.setFilter('companyId', companyId);

  if (selectedJob && companyId && selectedJob.companyId !== companyId) {
    log.debug('[FilterBar] Aktueller Job passt nicht zur neuen Firma, setze auf Alle Jobs zurück', {
      previousJobId: selectedJob.id,
      previousJobCompanyId: selectedJob.companyId,
      nextCompanyId: companyId,
    });
    store.setFilter('jobId', null);
  }
};

/**
 * Job Filter setzen
 * 
 * Wenn User einen Job auswählt:
 * 1. Setze jobId Filter im Store
 * 2. Dies wird vom Parent triggern, die Jobs für diese Company zu laden
 */
const handleJobChange = (jobId) => {
  log.debug(`💼 Job Filter geändert: ${jobId}`);
  store.setFilter('jobId', jobId);
};

/**
 * Job-Status Filter setzen
 */
const handleJobStatusChange = (status) => {
  log.debug(`📊 Job-Status Filter geändert: ${status}`);
  store.setFilter('jobStatus', status);
};

/**
 * Styling Klassen für Dropdowns
 */
const filterClass = 'form-select form-select-sm';

/**
 * State für Bootstrap Dropdown (Job)
 */
const showJobDropdown = ref(false);
const jobDropdownRef = ref(null);

/**
 * Click-Away Handler - schließe Dropdown wenn daneben geklickt
 */
const handleClickOutside = (event) => {
  if (jobDropdownRef.value && !jobDropdownRef.value.contains(event.target)) {
    showJobDropdown.value = false;
  }
};

onMounted(() => {
  document.addEventListener('click', handleClickOutside);
  log.debug('[FilterBar] 🎬 Mounted, Props beim Mount:', {
    allJobsForFilter: props.allJobsForFilter?.length || 0,
    jobs: props.jobs?.length || 0,
    filters: props.filters
  });
});

onUnmounted(() => {
  document.removeEventListener('click', handleClickOutside);
  log.debug('[FilterBar] 🛑 Unmounted');
});

</script>

<template>
  <div class="filter-bar">
    <!-- Container mit Grid Layout -->
    <div class="filter-container">
      <!-- Filter Inputs (Grid 7 Spalten) -->
      <div class="filter-grid">
        <!-- 1️⃣ Firma -->
        <div class="filter-row">
          <label for="filter-company" class="form-label small">{{ FILTER_LABELS.global.company.icon }} {{ FILTER_LABELS.global.company.label }}</label>
          <select
            id="filter-company"
            :class="filterClass"
            :value="store.state.filters.companyId || ''"
            :placeholder="FILTER_LABELS.global.company.placeholder"
            @change="(e) => handleCompanyChange(e.target.value ? Number(e.target.value) : null)"
          >
            <option value="">{{ FILTER_LABELS.global.company.placeholder }}</option>
            <option v-for="company in companies" :key="company.id" :value="company.id">
              {{ company.name }}
            </option>
          </select>
        </div>

        <!-- 2️⃣ Job-Status -->
        <div class="filter-row">
          <label for="filter-job-status" class="form-label small">{{ FILTER_LABELS.global.jobStatus.icon }} {{ FILTER_LABELS.global.jobStatus.label }}</label>
          <select
            id="filter-job-status"
            :class="filterClass"
            :value="store.state.filters.jobStatus || ''"
            :placeholder="FILTER_LABELS.global.jobStatus.placeholder"
            @change="(e) => handleJobStatusChange(e.target.value || null)"
          >
            <option value="">{{ FILTER_LABELS.global.jobStatus.placeholder }}</option>
            <option v-for="status in visibleJobStatusOptions" :key="status.value" :value="status.value">
              {{ status.value }} ({{ status.count }})
            </option>
          </select>
        </div>

        <!-- 1️⃣.5️⃣ Job (Bootstrap Dropdown mit Custom-Items) -->
        <div class="filter-row">
          <label class="form-label small">{{ FILTER_LABELS.global.job.icon }} {{ FILTER_LABELS.global.job.label }}</label>
          <div 
            ref="jobDropdownRef"
            class="dropdown filter-dropdown"
          >
            <button
              class="btn btn-sm btn-outline-secondary dropdown-toggle w-100 text-start"
              type="button"
              @click="showJobDropdown = !showJobDropdown"
              :aria-expanded="showJobDropdown"
            >
              <span v-if="!store.state.filters.jobId" class="text-muted">— Alle Jobs —</span>
              <span v-else>
                {{
                  String(visibleJobsForDropdown.find(j => j.id === store.state.filters.jobId)?.text || '')
                    .split('\n')[0] ||
                  '— Alle Jobs —'
                }}
              </span>
            </button>

            <!-- Dropdown Menu (Bootstrap) -->
            <ul
              class="dropdown-menu w-100"
              :class="{ show: showJobDropdown }"
              @click.stop="showJobDropdown = false"
            >
              <!-- "Alle Jobs" Option -->
              <li>
                <a
                  href="#"
                  class="dropdown-item"
                  :class="{ active: !store.state.filters.jobId }"
                  @click.prevent="handleJobChange(null)"
                >
                  — Alle Jobs —
                </a>
              </li>

              <li><hr class="dropdown-divider" /></li>

              <!-- Job Items mit Custom Component -->
              <li v-for="job in visibleJobsForDropdown" :key="job.id">
                <a
                  href="#"
                  class="dropdown-item job-option"
                  :class="{ active: store.state.filters.jobId === job.id }"
                  @click.prevent="handleJobChange(job.id)"
                >
                  <JobFilterOption :job="job" />
                </a>
              </li>
            </ul>
          </div>
        </div>

      </div>
    </div>
  </div>
</template>

<style scoped>
/**
 * Filter Bar - sticky oben unter Header
 */

.filter-bar {
  background-color: #6e6e6f;
  background-image: url('@/assets/textures/irongrip.png');
  background-repeat: repeat;
  border-bottom: 1px solid #dee2e6;
  padding: 0.5rem 0;
}

.filter-container {
  padding: 0 0.2rem;
}

/**
 * Grid Layout: 7 Spalten (responsive)
 */
.filter-grid {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  gap: 0.75rem;
  align-items: stretch;
}

.filter-row {
  display: grid;
  grid-template-columns: max-content minmax(0, 1fr);
  gap: 0.75rem;
  align-items: center;
}

.filter-row label {
  font-weight: 500;
  color: #fff;
  margin-bottom: 0;
  white-space: nowrap;
}

.form-select-sm {
  width: 100%;
  padding: 0.375rem 0.75rem;
  font-size: 0.875rem;
  border-radius: 4px;
  border: 1px solid #dee2e6;
  background-color: #f1f3f5;
  transition: border-color 0.2s, box-shadow 0.2s;
}

.form-select-sm:focus {
  background-color: #fff;
  border-color: #8f3b3b;
  box-shadow: 0 0 0 0.2rem rgba(143, 59, 59, 0.25);
}

.form-control-sm {
  padding: 0.375rem 0.75rem;
  font-size: 0.875rem;
}

/**
 * Job Filter Dropdown (Bootstrap Dropdown mit Custom Items)
 */
.filter-dropdown {
  position: relative;
  width: 100%;
}

.filter-dropdown .dropdown-toggle {
  background-color: #f1f3f5;
  color: #212529;
  font-size: 0.875rem;
  padding: 0.375rem 0.75rem;
  border-color: #dee2e6;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 0.5rem;
  white-space: nowrap;
}

.filter-dropdown .dropdown-toggle::after {
  margin-left: auto;
  flex-shrink: 0;
}

.filter-dropdown .dropdown-toggle > span {
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
}

.filter-dropdown .dropdown-menu {
  max-height: 300px;
  overflow-y: auto;
  font-size: 0.875rem;
  min-width: auto;
  width: 100%;
  border: 1px solid #dee2e6;
  border-radius: 0.375rem;
  box-shadow: 0 0.5rem 1rem rgba(0, 0, 0, 0.15);
}

.filter-dropdown .dropdown-item {
  padding: 0.375rem 0.75rem;
  white-space: normal;
  word-wrap: break-word;
}

.filter-dropdown .dropdown-item.job-option {
  padding: 0.5rem 0.75rem;
  display: block;
}

.filter-dropdown .dropdown-item:hover,
.filter-dropdown .dropdown-item.active {
  background-color: #e7f3ff;
  color: #0066cc;
}

/**
 * === RESPONSIVE BREAKPOINTS ===
 */

/* 🔴 320px: Mobile Small */
@media (max-width: 320px) {
  .filter-grid {
    gap: 0.5rem;
  }

  .filter-row {
    gap: 0.5rem;
  }

  .filter-container {
    padding: 0 0.5rem;
  }

  .form-select-sm,
  .form-control-sm {
    font-size: 0.75rem;
    padding: 0.25rem 0.375rem;
  }

  .filter-row label {
    font-size: 0.8rem;
  }
}

/* 🟠 480px: Mobile Large */
@media (max-width: 480px) {
  .filter-grid {
    gap: 0.625rem;
  }

  .filter-row {
    gap: 0.625rem;
  }

  .filter-container {
    padding: 0 0.625rem;
  }

  .form-select-sm,
  .form-control-sm {
    font-size: 0.8rem;
    padding: 0.3rem 0.5rem;
  }
}

/* 🟡 768px: Tablet Portrait */
@media (max-width: 768px) {
  .filter-grid {
    gap: 0.75rem;
  }

  .filter-row {
    gap: 0.75rem;
  }

  .filter-container {
    padding: 0 0.75rem;
  }

  .form-select-sm,
  .form-control-sm {
    font-size: 0.8rem;
  }
}

/* 🟢 1024px-1365px: Tablet Landscape */
@media (min-width: 769px) and (max-width: 1365px) {
  .filter-container {
    padding: 0 0.875rem;
  }
}

/* 🔵 1366px+: Laptop & Desktop */
@media (min-width: 1366px) {
  .filter-container {
    padding: 0 1rem;
  }
}
</style>
