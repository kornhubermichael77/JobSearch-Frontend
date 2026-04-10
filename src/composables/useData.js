/**
 * useData.js - Data Management Composable für Dashboard
 * 
 * Verwaltet:
 * ✅ Alle Daten laden (Firmen, Jobs, Timeline)
 * ✅ Filter-State (7 Dropdowns)
 * ✅ Pagination (für Timeline)
 * ✅ Daten aktualisieren (nach Edit/Delete)
 * 
 * Gedanken:
 * - Kein großer Vuex Store nötig, Composable reicht
 * - Reactive mit ref() für Daten, computed() für gefilterte Ergebnisse
 * - Lazy Loading: Jobs/Timeline nur wenn nötig laden
 */

import { ref, computed, reactive } from 'vue';
import { companyApi, jobApi, communicationApi, addressApi } from '@/services/api.js';
import { generateMockCompanies, generateMockJobsForCompany, generateMockTimeline, generateMockEnums } from '@/utils/mockData.js';
import { createLogger } from '@/utils/logger.js';
import { errorHandler } from '@/utils/errorHandler.js';
import { getCommunicationTypesList } from '@/constants';

const log = createLogger('[useData]');

/**
 * ============================================
 * State
 * ============================================
 */

// Rohdaten
const companies = ref([]);
const jobs = ref({}); // { [companyId]: [jobs...] } - geladen on-demand
const timelines = ref({}); // { [jobId]: { content: [...], ...pageable } }

// Loading States
const loading = ref(false);
const loadingCompanies = ref(false);
const loadingJobs = ref({});
const loadingTimeline = ref({});

// Error
const error = ref(null);

// Filter State (7 Filterkriterien)
const filters = reactive({
  companyId: null, // (1) Firma
  jobId: null, // (1b) Job (neu!)
  jobStatus: null, // (2) Job-Status
  person: null, // (3) Person
  communicationType: null, // (4) Kommunikations-Typ
  communicationStatus: null, // (5) Kommunikations-Status
  fromDate: null, // (6) Datum (from)
  // (7) Pagination für Timeline (in Daten-Struktur)
});

// Enum-Werte (Cache)
const jobStatuses = ref([]); // Alle möglichen Job-States vom Backend
const communicationStatuses = ref([]); // Vom Backend geholt
// COMMUNICATION_TYPES wird aus @/constants importiert (siehe imports oben)

// Jobs für Filter-Dropdown (alle Jobs mit notwendigen Infos)
const allJobsForFilter = ref([]);

/**
 * ============================================
 * Exported Data
 * ============================================
 */

/**
 * lade Firmen (beim Dashboard-Mount)
 */
export const loadCompanies = async () => {
  loadingCompanies.value = true;
  error.value = null;

  try {
    const response = await companyApi.getAll();
    companies.value = response.data;

    // Filter auf "alle Firmen" setzen (keine Vorauswahl)
    filters.companyId = null;
  } catch (err) {
    log.warn('API fehler, nutze Mock-Daten:', err.message);
    companies.value = generateMockCompanies();
    filters.companyId = null;
  } finally {
    loadingCompanies.value = false;
  }
};

/**
 * Lade Jobs für eine Firma mit dem /api/jobs?companyId=x Endpoint
 */
export const loadJobsForCompany = async (companyId) => {
  if (!companyId) return;

  // Gib an dass diese Company gerade lädt
  loadingJobs.value[companyId] = true;
  error.value = null;

  try {
    // GET /api/jobs?companyId=x → liefert alle Jobs dieser Firma
    const params = { companyId };
    
    // Optional: Filtere nach jobStatus falls gesetzt
    if (filters.jobStatus) {
      params.status = filters.jobStatus;
    }
    
    const response = await jobApi.getAll(params);
    const companyjobs = response.data || [];
    
    jobs.value[companyId] = companyjobs;
    log.debug(`Geladen ${companyjobs.length} Jobs für companyId ${companyId}`);
  } catch (err) {
    log.warn(`API fehler, nutze Mock-Daten für companyId ${companyId}:`, err.message);
    jobs.value[companyId] = generateMockJobsForCompany(companyId);
  } finally {
    loadingJobs.value[companyId] = false;
  }
};

/**
 * Lade Timeline für einen Job (mit allen Filtern)
 * 
 * Parameters:
 * - jobId: required
 * - page: optional (default 0)
 * - size: optional (default 20)
 */
export const loadTimelineForJob = async (jobId, page = 0, size = 20) => {
  if (!jobId) return;

  loadingTimeline.value[jobId] = true;
  error.value = null;

  try {
    const params = {
      jobId,
      page,
      size,
    };

    // Optionale Filter
    if (filters.communicationType) {
      params.type = filters.communicationType;
    }
    if (filters.person) {
      params.person = filters.person;
    }
    if (filters.communicationStatus) {
      params.status = filters.communicationStatus;
    }
    if (filters.fromDate) {
      params.from = filters.fromDate; // ISO date string
    }

    const response = await communicationApi.getTimeline(params);
    timelines.value[jobId] = {
      ...response.data,
      currentPage: page, // Speichere aktuelle Page
    };
  } catch (err) {
    log.warn(`API fehler, nutze Mock-Daten für jobId ${jobId}:`, err.message);
    timelines.value[jobId] = generateMockTimeline(jobId);
  } finally {
    loadingTimeline.value[jobId] = false;
  }
};

/**
 * Lade vollständige Adressdaten für einen Job
 * 
 * Der /api/jobs?companyId=x Endpunkt liefert nur:
 * - addressId (für lazy-loading)
 * - Basis-Adressfelder (street, city, postcode, number)
 * 
 * Diese Funktion lädt die vollständigen Daten von /api/addresses/{addressId}:
 * - Land, Distanz, und weitere Details
 * 
 * Die geladenen Daten werden mit dem Job-Objekt zusammengeführt
 */
export const loadAddressForJob = async (job) => {
  if (!job || !job.addressId) return;

  try {
    const response = await addressApi.getById(job.addressId);
    const addressData = response.data;

    // Merge: Alle Adressfelder vom Backend zum Job hinzufügen
    Object.assign(job, {
      country: addressData.country,
      distance: addressData.distance,
      // Weitere Felder falls vorhanden:
      // ...addressData
    });

    log.debug(`Adressdaten geladen für Job ${job.id}`, job);
  } catch (err) {
    console.warn(`⚠️ Fehler beim Laden der Adressdaten für Job ${job.id}:`, err.message);
    // Fallback: Nutze Mock-Werte falls vorhanden
    if (!job.country) job.country = 'Deutschland';
    if (!job.distance) job.distance = null;
  }
};

/**
 * Lade alle nötigen Enum-Werte vom Backend
 */
export const loadEnums = async () => {
  try {
    // Communication-Status vom Backend holen (nur für Communication Timeline)
    const statusResponse = await communicationApi.getStatuses();
    communicationStatuses.value = statusResponse.data;
    log.debug('Communication-Status geladen');

    // Job-Status vom Backend holen
    const jobStatusResponse = await jobApi.getStatuses();
    jobStatuses.value = jobStatusResponse.data;
    log.debug('Job-Status geladen');

    // ALLE Jobs für Filter-Dropdown laden
    log.debug('API-Call: GET /jobs/for-filter startet...');
    const allJobsResponse = await jobApi.getAllForFilter();
    allJobsForFilter.value = allJobsResponse.data;
    log.debug('getAllForFilter() erfolgreich:', {
      count: allJobsForFilter.value.length,
      firstJob: allJobsForFilter.value[0],
      sample: allJobsForFilter.value.slice(0,2).map(j => ({ id: j.id, text: j.text, companyId: j.companyId }))
    });
  } catch (err) {
    log.error('API-Fehler beim Laden von allJobsForFilter:', {
      message: err.message,
      status: err.response?.status,
      url: err.config?.url
    });
    
    // Kein Fallback auf Mock-Daten - echte Fehler sollten sichtbar sein
    allJobsForFilter.value = [];
  }
};

/**
 * ============================================
 * Filter Handling
 * ============================================
 */

/**
 * Firma wechseln → andere Jobs laden
 */
export const setCompanyFilter = async (companyId) => {
  filters.companyId = companyId;
  filters.jobId = null; // Reset Job-Filter wenn Firma wechselt
  await loadJobsForCompany(companyId);
};

/**
 * Job filtern → nur dieser Job anzeigen
 * Lädt keine neuen Daten, wird nur in Timeline-Filter verwendet
 */
export const setJobFilter = (jobId) => {
  filters.jobId = jobId;
};

/**
 * Job-Status Filter → Jobs neu laden
 */
export const setJobStatusFilter = async (status) => {
  filters.jobStatus = status;
  if (filters.companyId) {
    await loadJobsForCompany(filters.companyId);
  }
};

/**
 * Kommunikations-Filter (Person, Type, Status, Datum)
 * → Timeline(s) neu laden
 * 
 * Note: Person, Type, Status, Date beeinflussen sich NICHT gegenseitig
 * Sie alle beeinflussen nur die Timeline
 */
export const setCommunicationTypeFilter = (type) => {
  filters.communicationType = type;
  // Timeline wird automatisch neu geladen wenn in View gebraucht
};

export const setCommunicationStatusFilter = (status) => {
  filters.communicationStatus = status;
};

export const setPersonFilter = (person) => {
  filters.person = person;
};

export const setFromDateFilter = (date) => {
  filters.fromDate = date;
};

/**
 * Alle Filter zurücksetzen
 */
export const resetFilters = () => {
  filters.companyId = null; // "Alle Firmen"
  filters.jobId = null;
  filters.jobStatus = null;
  filters.person = null;
  filters.communicationType = null;
  filters.communicationStatus = null;
  filters.fromDate = null;
};

/**
 * ============================================
 * Computed Properties - abgeleitete Daten
 * ============================================
 */

/**
 * Aktuelle kompanie (basierend auf Filter)
 */
const currentCompany = computed(() => {
  return companies.value.find((c) => c.id === filters.companyId);
});

/**
 * Gefilterte Firmen: zeige nur die ausgewählte Firma, oder alle wenn keine ausgewählt
 */
const filteredCompanies = computed(() => {
  if (!filters.companyId) {
    // "Alle Firmen" - zeige alle
    return companies.value;
  }
  // Nur eine Firma - zeige nur die ausgewählte
  const company = companies.value.find((c) => c.id === filters.companyId);
  return company ? [company] : [];
});

/**
 * Jobs der aktuellen Firma oder alle Jobs wenn keine Firma ausgewählt
 * Wird für Job-Filter Dropdown verwendet
 */
const currentJobs = computed(() => {
  // Wenn keine Firma ausgewählt: alle Jobs aus allen Firmen
  if (!filters.companyId) {
    return Object.values(jobs.value).flat();
  }
  return jobs.value[filters.companyId] || [];
});

/**
 * Extrahiere alle unique Personen aus Timeline Communications
 * (für Person-Dropdown)
 */
const availablePeople = computed(() => {
  const people = new Set();

  // Durchlaufe alle geladenen Timelines
  Object.values(timelines.value).forEach((timeline) => {
    if (timeline.content) {
      timeline.content.forEach((comm) => {
        if (comm.person) {
          people.add(comm.person);
        }
      });
    }
  });

  return Array.from(people).sort();
});

/**
 * ============================================
 * Job Save Event - Filter Adjustment
 * ============================================
 */

/**
 * Nach Job CREATE/UPDATE aufrufen
 * 
 * 1. Refresh allJobsForFilter (um neuen/geänderten Job in Dropdown zu zeigen)
 * 2. Überprüfe aktive Filter - wenn zu restriktiv für neuen Job → lockern
 * 
 * Beispiel: User erstellt Job mit Status "REJECTED", aber Filter ist auf "APPLIED"
 *          → lockere Filter zurück auf null, damit neuer Job sofort sichtbar ist
 */
export const refreshJobFilterAfterSave = async (savedJob) => {
  try {
    log.debug('refreshJobFilterAfterSave aufgerufen für Job:', {
      jobId: savedJob.id,
      status: savedJob.status,
      currentFilters: { jobId: filters.jobId, jobStatus: filters.jobStatus }
    });

    // 1. Lade allJobsForFilter neu vom Backend
    const allJobsResponse = await jobApi.getAllForFilter();
    allJobsForFilter.value = allJobsResponse.data;
    log.debug('allJobsForFilter aktualisiert:', {
      newCount: allJobsForFilter.value.length,
      savedJobNow: allJobsForFilter.value.find(j => j.id === savedJob.id)
    });

    // 2. Validiere Filter: sind sie noch kompatibel mit dem neuen/geänderten Job?
    const filterAdjustment = {
      statusAdjusted: false,
      jobIdAdjusted: false
    };

    // Wenn jobStatus Filter aktiv: Prüfe ob savedJob diesen Status hat
    if (filters.jobStatus !== null) {
      const jobHasFilteredStatus = savedJob.status === filters.jobStatus;
      
      if (!jobHasFilteredStatus) {
        log.debug('Filter-Anpassung: jobStatus ist zu restriktiv');
        log.debug(`Job hat Status "${savedJob.status}", aber Filter erfordert "${filters.jobStatus}"`);
        log.debug('Lockere jobStatus auf null');
        
        filters.jobStatus = null;
        filterAdjustment.statusAdjusted = true;
      }
    }

    // Wenn jobId Filter aktiv: Prüfe ob savedJob die selbe ID hat
    if (filters.jobId !== null) {
      const isSelectedJob = savedJob.id === filters.jobId;
      
      if (!isSelectedJob) {
        log.debug('Filter-Anpassung: jobId ist zu restriktiv');
        log.debug(`Job ID ist "${savedJob.id}", aber Filter erfordert "${filters.jobId}"`);
        log.debug('Lockere jobId auf null');
        
        filters.jobId = null;
        filterAdjustment.jobIdAdjusted = true;
      }
    }

    if (filterAdjustment.statusAdjusted || filterAdjustment.jobIdAdjusted) {
      log.debug('Filter angepasst, UI aktualisiert sich automatisch via Watcher');
    } else {
      log.debug('Filter sind kompatibel, keine Anpassung nötig');
    }

    return filterAdjustment;
  } catch (err) {
    console.error('[useData] ❌ Fehler in refreshJobFilterAfterSave:', {
      message: err.message,
      jobId: savedJob?.id
    });
    throw err; // Bubble up zum Aufrufer
  }
};

/**
 * ============================================
 * CRUD Operationen & Smart Store Updates (Phase 2.5+)
 * ============================================
 * 
 * Funktionen für Option B: Data Consistency
 * - Nach Job Create/Update: Job in Store aktualisieren
 * - Nach Address Link to Job: addressId in Job aktualisieren
 * - Nach Communication Create: communicationCount inkrement
 * - Nach Communication Delete: communicationCount dekrement
 */

/**
 * Aktualisiere einen Job im Store nach Save
 * Nutzt das zurückgegebene Job-Objekt vom Backend
 */
export const updateJobInStore = (updatedJob) => {
  if (!updatedJob || !updatedJob.id) return;
  
  const companyId = updatedJob.companyId;
  if (!companyId || !jobs.value[companyId]) {
    log.warn('[updateJobInStore] Company nicht im Store oder jobsArray existiert nicht');
    return;
  }
  
  // Finde Job im Store und update ihn komplett
  const jobIndex = jobs.value[companyId].findIndex(j => j.id === updatedJob.id);
  if (jobIndex >= 0) {
    jobs.value[companyId][jobIndex] = { ...jobs.value[companyId][jobIndex], ...updatedJob };
    log.debug('[updateJobInStore] Job aktualisiert:', { jobId: updatedJob.id, companyId });
  } else {
    log.warn('[updateJobInStore] Job nicht gefunden in Store');
  }
};

/**
 * Aktualisiere addressId eines Jobs
 * (wird aufgerufen nach PATCH /api/jobs/{id}/address)
 */
export const updateJobAddressInStore = (jobId, addressId) => {
  if (!jobId) return;
  
  // Durchsuche alle Companies um den Job zu finden
  for (const companyId in jobs.value) {
    const job = jobs.value[companyId].find(j => j.id === jobId);
    if (job) {
      job.addressId = addressId;
      log.debug('[updateJobAddressInStore] Job addressId updated:', { 
        jobId, 
        addressId, 
        companyId 
      });
      return;
    }
  }
  
  log.warn('[updateJobAddressInStore] Job nicht gefunden in Store');
};

/**
 * Inkrementiere communicationCount eines Jobs
 * (wird aufgerufen nach Communication CREATE)
 */
export const incrementJobCommunicationCount = (jobId) => {
  if (!jobId) return;
  
  for (const companyId in jobs.value) {
    const job = jobs.value[companyId].find(j => j.id === jobId);
    if (job) {
      job.communicationCount = (job.communicationCount || 0) + 1;
      log.debug('[incrementJobCommunicationCount] Count increased:', { 
        jobId, 
        newCount: job.communicationCount 
      });
      return;
    }
  }
  
  log.warn('[incrementJobCommunicationCount] Job nicht gefunden');
};

/**
 * Dekrementiere communicationCount eines Jobs
 * (wird aufgerufen nach Communication DELETE)
 */
export const decrementJobCommunicationCount = (jobId) => {
  if (!jobId) return;
  
  for (const companyId in jobs.value) {
    const job = jobs.value[companyId].find(j => j.id === jobId);
    if (job) {
      job.communicationCount = Math.max(0, (job.communicationCount || 0) - 1);
      log.debug('[decrementJobCommunicationCount] Count decreased:', { 
        jobId, 
        newCount: job.communicationCount 
      });
      return;
    }
  }
  
  log.warn('[decrementJobCommunicationCount] Job nicht gefunden');
};

/**
 * ============================================
 * TODO: CRUD Operationen (Phase 3+)
 * ============================================
 */

// TODO: Später implementieren
// export const createCompany = async (data) => { ... }
// export const updateCompany = async (id, data) => { ... }
// export const deleteCompany = async (id) => { ... }
// export const createJob = async (data) => { ... }
// etc.

/**
 * ============================================
 * Helper: COMMUNICATION_TYPES Export
 * ============================================
 */

/**
 * ============================================
 * Helper: COMMUNICATION_TYPES Export
 * ============================================
 */

export const getCommunicationTypes = () => getCommunicationTypesList();

/**
 * Computed: COMMUNICATION_TYPES als Array für HierarchicalDataTree
 * Konvertiert { MAIL: {...}, PHONE: {...} } zu ['MAIL', 'PHONE', ...]
 */
const communicationTypesArray = computed(() => getCommunicationTypesList());

/**
 * ============================================
 * Compose Function
 * ============================================
 */

export function useData() {
  return {
    // Rohdaten
    companies,
    jobs,
    timelines,

    // Loading States
    loading,
    loadingCompanies,
    loadingJobs,
    loadingTimeline,

    // Error
    error,

    // Filter State
    filters,
    jobStatuses,
    communicationStatuses,
    communicationTypes: communicationTypesArray,
    allJobsForFilter,

    // Helper Methods
    getCommunicationTypes,

    // Computed
    currentCompany,
    filteredCompanies,
    currentJobs,
    availablePeople,

    // Methoden
    loadCompanies,
    loadJobsForCompany,
    loadTimelineForJob,
    loadEnums,
    setCompanyFilter,
    setJobFilter,
    setJobStatusFilter,
    setCommunicationTypeFilter,
    setCommunicationStatusFilter,
    setPersonFilter,
    setFromDateFilter,
    resetFilters,
    refreshJobFilterAfterSave,
    
    // Smart Store Updates (Option B: Data Consistency)
    updateJobInStore,
    updateJobAddressInStore,
    incrementJobCommunicationCount,
    decrementJobCommunicationCount,
  };
}

export default useData;
