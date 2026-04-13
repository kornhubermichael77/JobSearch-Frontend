/**
 * ============================================
 * appStore.js - Centralized State Management
 * ============================================
 * 
 * WAS IST DAS?
 * Der zentrale Store für das gesamte Dashboard. Hier leben alle reaktiven States:
 * - Filter (Job, Status, Person, Type, etc.)
 * - Expand-States (welche Companies/Jobs/Adressen/Timelines sind aufgeklappt)
 * - Loading-States (wann lädt welche Komponente gerade Daten)
 * - UI-State (Create-Modus, Edit-Modus, etc.)
 * 
 * WARUM BRAUCHEN WIR DAS?
 * Ohne Store: Jede Komponente managed ihren eigenen State → Chaos
 * Mit Store: Ein zentraler Ort für alle State-Änderungen → Übersichtlich
 * 
 * WIE FUNKTIONIERT ES?
 * export function useAppStore() {
 *   return {
 *     state (reaktive State),
 *     getters (computed properties),
 *     actions (Methods zum Betätigen der State)
 *   }
 * }
 * 
 * In Komponenten:
 * const store = useAppStore()
 * store.state.filters.jobId = 123 // ändert den State
 * store.setFilter('jobId', 123)   // gleich, nur über Action
 * store.getters.isFilterActive()  // computed property
 * 
 * Die Idee: Zentrale Quelle der Wahrheit (Single Source of Truth)
 */

import { reactive, computed } from 'vue';
import { createLogger } from '@/utils/logger.js';

const log = createLogger('[appStore]');

/**
 * ============================================
 * STATE DEFINITION
 * Die Quelle der Wahrheit für die ganze App
 * ============================================
 */
const state = reactive({
  /**
   * ============================================
   * FILTERS - Globale Filtereinstellungen
   * ============================================
   * 
   * Diese Filter werden vom FilterBar gesetzt und beeinflussen,
   * welche Companies/Jobs/Communications sichtbar sind.
   * 
   * Struktur:
   * - jobId: Number | null - Filtere auf einen bestimmten Job
   * - jobStatus: String | null - Filtere auf einen Job-Status ("OFFEN", "IN_PROGRESS", etc.)
   * - person: String | null - Filtere auf einen Namen
   * - type: String | null - Filtere auf Kommunikationstyp ("MAIL", "PHONE", etc.)
   * - status: String | null - Filtere auf Kommunikations-Status ("SENT", "RECEIVED", etc.)
   * - fromDate: String | null - Filtere ab diesem Datum
   * 
   * Beispiel:
   * {
   *   jobId: 42,
   *   jobStatus: null,
   *   person: null,
   *   type: null,
   *   status: null,
   *   fromDate: null
   * }
   */
  filters: {
    jobId: null,
    jobStatus: null,
    person: null,
    type: null,
    status: null,
    fromDate: null,
  },

  /**
   * ============================================
   * EXPAND STATES - Was ist aufgeklappt?
   * ============================================
   * 
   * Speichert für jedes UI-Element ob es expanded oder collapsed ist.
   * Alle sind Sets (nicht Arrays!) für schnelle Lookups.
   * 
   * Set vs. Array:
   * - Set.has(id) ist O(1) - super schnell! ✅
   * - Array.includes(id) ist O(n) - langsam bei vielen Items ❌
   * 
   * Beispiel: expandedCompanies.has(5) → true/false
   */
  expandedCompanies: new Set(),
  expandedJobs: new Set(),
  expandedAddresses: new Set(),
  expandedCommunications: new Set(),

  /**
   * Job-Listen pro Company: sind die Jobs sichtbar?
   * Beispiel: expandedJobsListsByCompanyId.has(3) → true bedeutet:
   * "Zeige die Jobsliste von Company 3"
   */
  expandedJobsListsByCompanyId: new Set(),

  /**
   * Adressen-Listen pro Company: sind die Adressen sichtbar?
   */
  expandedAddressListsByCompanyId: new Set(),

  /**
   * Adressen-Listen pro Job: sind die Adressen sichtbar?
   */
  expandedAddressListsByJobId: new Set(),

  /**
   * Timeline/Kommunikations-Listen pro Job: sind sie sichtbar?
   */
  expandedCommunicationsListsByJobId: new Set(),

  /**
   * ============================================
   * LOADING STATES - Was lädt gerade?
   * ============================================
   * 
   * Objekte mit Key = Resource ID, Value = true/false
   * 
   * Beispiel:
   * loadingJobsMap: {
   *   1: true,  // Firma 1: Jobs werden geladen
   *   5: false, // Firma 5: Jobs sind fertig
   * }
   */
  loadingJobsMap: {},
  loadingTimelineMap: {},

  /**
   * ============================================
   * CREATE/EDIT MODES
   * ============================================
   * 
   * Speichert welche Entity gerade im Edit/Create Mode ist
   */
  creatingCompanyId: null,
  editingCompanyId: null,
  creatingJobForCompanyId: null,
  creatingAddressForCompanyId: null,

  /**
   * ============================================
   * ACTIVE EDITOR TRACKING (Variante B)
   * ============================================
   * 
   * Zentrale Verwaltung: Nur EINE Entity kann gleichzeitig editiert/erstellt werden
   * Format: "type-id-mode"
   * Z.B.: "company-5-edit", "address-20-create", "communication-42-create"
   * null = kein Editor aktiv
   * 
   * Damit garantieren wir: Nur ein Element zur Zeit ist changeable
   */
  activeEditorId: null,

  /**
   * ============================================
   * ENUMS UND DATEN CACHES
   * ============================================
   * 
   * Gecachte Werte vom Backend um nicht mehrmals zu laden
   */
  communicationTypes: [],
  communicationStatuses: [],
  jobStatuses: [],
  availablePeople: [],
});

/**
 * ============================================
 * GETTERS - Berechnete Eigenschaften
 * ============================================
 * 
 * Diese sind wie computed() Properties - sie lesen State und
 * geben berechnete Werte zurück. Sie werden nur neu berechnet
 * wenn ihre Dependencies sich ändern.
 * 
 * Beispiel:
 * const hasActiveFilters = computed(() => {
 *   return state.filters.jobId !== null || state.filters.jobStatus !== null
 * })
 */
const getters = {
  /**
   * Ist irgendein Filter aktiv?
   * Nutzen zur Entscheidung: Sollen wir expandieren oder nicht?
   */
  isFilterActive: computed(() => {
    return (
      state.filters.jobId !== null ||
      state.filters.jobStatus !== null ||
      state.filters.person !== null ||
      state.filters.type !== null ||
      state.filters.status !== null ||
      state.filters.fromDate !== null
    );
  }),

  /**
   * Ist ein bestimmter Company expanded?
   */
  isCompanyExpanded: (companyId) => state.expandedCompanies.has(companyId),

  /**
   * Ist ein bestimmter Job expanded?
   */
  isJobExpanded: (jobId) => state.expandedJobs.has(jobId),

  /**
   * Sind die Jobs einer Company sichtbar?
   */
  isJobsListShown: (companyId) => state.expandedJobsListsByCompanyId.has(companyId),

  /**
   * Sind die Adressen einer Company sichtbar?
   */
  isAddressListShown: (companyId) => state.expandedAddressListsByCompanyId.has(companyId),

  /**
   * Sind die Kommunikationen eines Jobs sichtbar?
   */
  isCommunicationsListShown: (jobId) => state.expandedCommunicationsListsByJobId.has(jobId),

  /**
   * Ladet ein bestimmter Job gerade?
   */
  isJobLoading: (companyId) => state.loadingJobsMap[companyId] === true,

  /**
   * Ladet eine bestimmte Timeline gerade?
   */
  isTimelineLoading: (jobId) => state.loadingTimelineMap[jobId] === true,

  /**
   * Welche Filter sind gerade aktiv? (zur Anzeige)
   */
  activeFilterCount: computed(() => {
    return Object.values(state.filters).filter(v => v !== null).length;
  }),

  /**
   * Alle Filter auf einen Blick (für Debugging)
   */
  allFilters: computed(() => state.filters),

  /**
   * Wie viele Companies sind gerade expanded?
   */
  expandedCompaniesCount: computed(() => state.expandedCompanies.size),

  /**
   * Wie viele Jobs sind gerade expanded?
   */
  expandedJobsCount: computed(() => state.expandedJobs.size),

  /**
   * Ist gerade EIN Element im Edit/Create-Mode?
   * activeEditorId z.B.: "company-5-edit" oder "address-20-create"
   */
  hasActiveEditor: computed(() => state.activeEditorId !== null),

  /**
   * Welche Editor-ID ist gerade aktiv? (für Debugging)
   */
  getActiveEditorId: computed(() => state.activeEditorId),

  /**
   * Kann ein bestimmtes Element in Edit-Mode gehen?
   * Gibt true wenn: Es ist kein anderes Element editiert
   * oder: Es ist das GLEICHE Element (erlaubt Edit→Edit Wechsel)
   */
  canEditElement: (elementId) => {
    if (!state.activeEditorId) return true;  // Nichts aktiv → ja
    if (state.activeEditorId === elementId) return true;  // Gleiche Element → ja
    return false;  // Anderes Element aktiv → nein
  },
};

/**
 * ============================================
 * ACTIONS - Methoden um State zu ändern
 * ============================================
 * 
 * Nicht direkt state.filters.jobId = 5 schreiben!
 * Stattdessen: store.setFilter('jobId', 5)
 * 
 * Warum? Weil wir so Debug-Logging, Validierung, Side-Effects
 * zentral kontrollieren können.
 * 
 * Wenn wir überall im Code den State direkt ändern, wird das
 * zu Chaos wenn wir Bugs beheben müssen.
 */
const actions = {
  /**
   * ============================================
   * FILTER ACTIONS
   * ============================================
   */

  /**
   * Setze einen Filter
   * Beispiel: setFilter('jobId', 42)
   */
  setFilter(filterKey, value) {
    log.debug(`🔍 Filter setzen: ${filterKey} = ${value}`);
    state.filters[filterKey] = value || null;
  },

  /**
   * Ändere mehrere Filter auf einmal
   * Beispiel: setFilters({ jobId: 42, person: 'John' })
   */
  setFilters(newFilters) {
    log.debug('🔍 Multiple Filter setzen:', newFilters);
    Object.assign(state.filters, newFilters);
  },

  /**
   * Lösche alle Filter
   * + Collapse alle Firmen, Jobs, Adressen
   * 
   * Wird aufgerufen von:
   * 1. FilterBar Reset Button
   * 2. Wenn User alle Filter zurücksetzen möchte
   * 
   * Sorgt für sauberen Zustand:
   * - Alle Filter gelöscht (companyId, jobId, status, etc.)
   * - Alle Expand-States gelöscht (geklappt)
   * - UI Zustand reset
   */
  resetFilters() {
    log.debug('🔄 Alle Filter + UI Zustand zurückgesetzt');
    
    // 1️⃣ FILTER RESET - Alle Filter Felder auf null
    state.filters = {
      companyId: null,
      jobId: null,
      jobStatus: null,
      person: null,
      type: null,
      status: null,
      fromDate: null,
    };

    // 2️⃣ COLLAPSE ALL EXPAND STATES
    // Sorgt dafür dass nach Reset alles zugeklappt ist
    state.expandedCompanies.clear();
    state.expandedJobs.clear();
    state.expandedAddresses.clear();
    state.expandedCommunications.clear();
    state.expandedJobsListsByCompanyId.clear();
    state.expandedAddressListsByCompanyId.clear();
    state.expandedAddressListsByJobId.clear();
    state.expandedCommunicationsListsByJobId.clear();

    log.debug('✅ Alle Expand-States gelöscht (alles zugeklappt):', {
      companiesCount: state.expandedCompanies.size,
      jobsCount: state.expandedJobs.size,
      addressesCount: state.expandedAddresses.size,
      communicationsCount: state.expandedCommunications.size,
      jobsListsCount: state.expandedJobsListsByCompanyId.size,
      addressListsByCompanyCount: state.expandedAddressListsByCompanyId.size,
      addressListsByJobCount: state.expandedAddressListsByJobId.size,
      communicationsListsByJobCount: state.expandedCommunicationsListsByJobId.size
    });
  },

  /**
   * ============================================
   * EXPAND ACTIONS
   * ============================================
   */

  /**
   * Toggle Company (aufklappen/zuklappen)
   */
  toggleCompany(companyId) {
    if (state.expandedCompanies.has(companyId)) {
      state.expandedCompanies.delete(companyId);
      log.debug(`📦 Company ${companyId} ZUGEKLAPPT`);
    } else {
      state.expandedCompanies.add(companyId);
      log.debug(`📦 Company ${companyId} AUFGEKLAPPT`);
    }
  },

  /**
   * Expandiere eine Company (nur aufklappen, nicht zuklappen)
   */
  expandCompany(companyId) {
    if (!state.expandedCompanies.has(companyId)) {
      state.expandedCompanies.add(companyId);
      log.debug(`📦 Company ${companyId} EXPANDIERT`);
    }
  },

  /**
   * Collapse eine Company (nur zuklappen, nicht aufklappen)
   */
  collapseCompany(companyId) {
    if (state.expandedCompanies.has(companyId)) {
      state.expandedCompanies.delete(companyId);
      log.debug(`📦 Company ${companyId} COLLAPSED`);
    }
  },

  /**
   * Collapse alle Companies
   */
  collapseAllCompanies() {
    state.expandedCompanies.clear();
    log.debug('📦 Alle Companies COLLAPSED');
  },

  /**
   * Toggle Job (aufklappen/zuklappen)
   */
  toggleJob(jobId) {
    if (state.expandedJobs.has(jobId)) {
      state.expandedJobs.delete(jobId);
      log.debug(`💼 Job ${jobId} ZUGEKLAPPT`);
    } else {
      state.expandedJobs.add(jobId);
      log.debug(`💼 Job ${jobId} AUFGEKLAPPT`);
    }
  },

  /**
   * Expandiere einen Job (nur aufklappen)
   */
  expandJob(jobId) {
    if (!state.expandedJobs.has(jobId)) {
      state.expandedJobs.add(jobId);
      log.debug(`💼 Job ${jobId} EXPANDIERT`);
    }
  },

  /**
   * Collapse einen Job (nur zuklappen)
   */
  collapseJob(jobId) {
    if (state.expandedJobs.has(jobId)) {
      state.expandedJobs.delete(jobId);
      log.debug(`💼 Job ${jobId} COLLAPSED`);
    }
  },

  /**
   * Toggle Jobsliste für Company (sind Jobs sichtbar?)
   */
  toggleJobsList(companyId) {
    if (state.expandedJobsListsByCompanyId.has(companyId)) {
      state.expandedJobsListsByCompanyId.delete(companyId);
      log.debug(`📋 Jobsliste von Company ${companyId} VERSTECKT`);
    } else {
      state.expandedJobsListsByCompanyId.add(companyId);
      log.debug(`📋 Jobsliste von Company ${companyId} GEZEIGT`);
    }
  },

  /**
   * Zeige Jobsliste einer Company
   */
  showJobsList(companyId) {
    state.expandedJobsListsByCompanyId.add(companyId);
    log.debug(`📋 Jobsliste von Company ${companyId} GEZEIGT`);
  },

  /**
   * Toggle Kommunikationsliste für Job (sind Timelines sichtbar?)
   */
  toggleCommunicationsList(jobId) {
    if (state.expandedCommunicationsListsByJobId.has(jobId)) {
      state.expandedCommunicationsListsByJobId.delete(jobId);
      log.debug(`📞 Timeline von Job ${jobId} VERSTECKT`);
    } else {
      state.expandedCommunicationsListsByJobId.add(jobId);
      log.debug(`📞 Timeline von Job ${jobId} GEZEIGT`);
    }
  },

  /**
   * Zeige Kommunikationsliste eines Jobs
   */
  showCommunicationsList(jobId) {
    state.expandedCommunicationsListsByJobId.add(jobId);
    log.debug(`📞 Timeline von Job ${jobId} GEZEIGT`);
  },

  /**
   * Toggle Adressenliste für Company
   */
  toggleAddressList(companyId) {
    if (state.expandedAddressListsByCompanyId.has(companyId)) {
      state.expandedAddressListsByCompanyId.delete(companyId);
      log.debug(`📍 Adressliste von Company ${companyId} VERSTECKT`);
    } else {
      state.expandedAddressListsByCompanyId.add(companyId);
      log.debug(`📍 Adressliste von Company ${companyId} GEZEIGT`);
    }
  },

  /**
   * ============================================
   * LOADING ACTIONS
   * ============================================
   */

  /**
   * Markiere Jobs einer Company als "wird gerade geladen"
   */
  setJobsLoading(companyId, isLoading) {
    state.loadingJobsMap[companyId] = isLoading;
    log.debug(`⏳ Jobs für Company ${companyId}: ${isLoading ? 'LÄDT' : 'FERTIG'}`);
  },

  /**
   * Markiere Timeline eines Jobs als "wird gerade geladen"
   */
  setTimelineLoading(jobId, isLoading) {
    state.loadingTimelineMap[jobId] = isLoading;
    log.debug(`⏳ Timeline von Job ${jobId}: ${isLoading ? 'LÄDT' : 'FERTIG'}`);
  },

  /**
   * ============================================
   * ACTIVE EDITOR ACTIONS (Variante B)
   * ============================================
   * 
   * Zentrale Verwaltung: Nur ein Element darf gleichzeitig editiert/erstellt werden
   */

  /**
   * Versuche ein Element in Edit/Create-Mode zu setzen
   * Gibt true zurück wenn möglich, false wenn konflikt
   * 
   * Format elementId: "company-5-edit" oder "address-20-create"
   * 
   * Nutze in Komponenten wie:
   * if (store.actions.startEditingElement(elementId)) {
   *   form.startEdit()  // Nur wenn collision-free
   * } else {
   *   form.showBlockedToast()  // UI informiert User
   * }
   */
  startEditingElement(elementId) {
    if (state.activeEditorId === null || state.activeEditorId === elementId) {
      state.activeEditorId = elementId;
      log.debug(`✏️ Element gegenwärtig editierbar: ${elementId}`);
      return true;
    } else {
      log.warn(`🚫 Konflikt: ${elementId} kann nicht editiert werden, weil ${state.activeEditorId} aktiv ist`);
      return false;
    }
  },

  /**
   * Beende das Editieren des Elements
   * (Aufgerufen nach Speichern ODER Abbrechen)
   */
  stopEditingElement(elementId) {
    if (state.activeEditorId === elementId) {
      state.activeEditorId = null;
      log.debug(`✅ Editor beendet: ${elementId}`);
    }
  },

  /**
   * Erzwinge das Beenden aller Edits (bei Mode-Wechsel zu neuem Element)
   * Gibt die alte Editor-ID zurück
   */
  forceStopAllEditing() {
    const previousId = state.activeEditorId;
    state.activeEditorId = null;
    if (previousId) {
      log.debug(`⚠️ Editieren erzwungen beendet: ${previousId} → null`);
    }
    return previousId;
  },

  /**
   * ============================================
   * CREATE/EDIT MODE ACTIONS
   * ============================================
   */

  /**
   * Starte Create Company Mode
   */
  startCreateCompany() {
    state.creatingCompanyId = true;
    log.debug('➕ Company Create-Mode gestartet');
  },

  /**
   * Beende Create Company Mode
   */
  cancelCreateCompany() {
    state.creatingCompanyId = null;
    log.debug('✖️ Company Create-Mode abgebrochen');
  },

  /**
   * Starte Edit Company Mode
   */
  startEditCompany(companyId) {
    state.editingCompanyId = companyId;
    log.debug(`✏️ Company ${companyId} Edit-Mode gestartet`);
  },

  /**
   * Beende Edit Company Mode
   */
  cancelEditCompany() {
    state.editingCompanyId = null;
    log.debug('✖️ Company Edit-Mode abgebrochen');
  },

  /**
   * Starte Create Job Mode für Company
   */
  startCreateJob(companyId) {
    state.creatingJobForCompanyId = companyId;
    log.debug(`➕ Job Create-Mode für Company ${companyId} gestartet`);
  },

  /**
   * Beende Create Job Mode
   */
  cancelCreateJob() {
    state.creatingJobForCompanyId = null;
    log.debug('✖️ Job Create-Mode abgebrochen');
  },

  /**
   * ============================================
   * DROPDOWN ACTIONS
   * ============================================
   */

  /**
   * Toggle Address Dropdown für Job
   * 
   * DEPRECATED: Bootstrap verwaltet das Dropdown-State jetzt automatisch
   */
  toggleAddressDropdown(jobId) {
    log.debug(`🔽 Address Dropdown für Job ${jobId}: managed by Bootstrap`);
  },

  /**
   * ============================================
   * ENUM CACHING ACTIONS
   * ============================================
   * 
   * Speichere Enums vom Backend um sie nicht mehrmals zu laden
   */

  /**
   * Speichere Communication Types
   */
  setCommunicationTypes(types) {
    state.communicationTypes = types;
    log.debug(`💾 ${types.length} Communication Types gecacht`);
  },

  /**
   * Speichere Communication Statuses
   */
  setCommunicationStatuses(statuses) {
    state.communicationStatuses = statuses;
    log.debug(`💾 ${statuses.length} Communication Statuses gecacht`);
  },

  /**
   * Speichere Job Statuses
   */
  setJobStatuses(statuses) {
    state.jobStatuses = statuses;
    log.debug(`💾 ${statuses.length} Job Statuses gecacht`);
  },

  /**
   * Speichere Available People
   */
  setAvailablePeople(people) {
    state.availablePeople = people;
    log.debug(`💾 ${people.length} Available People gecacht`);
  },

  /**
   * ============================================
   * RESET ACTIONS
   * ============================================
   */

  /**
   * Setzt den GESAMTEN Store zurück
   * Nutze mit Vorsicht! Nur wenn wirklich alles reset werden soll.
   */
  resetAll() {
    log.warn('⚠️ STORE WIRD KOMPLETT ZURÜCKGESETZT!');
    
    Object.assign(state, {
      filters: {
        jobId: null,
        jobStatus: null,
        person: null,
        type: null,
        status: null,
        fromDate: null,
      },
      expandedCompanies: new Set(),
      expandedJobs: new Set(),
      expandedAddresses: new Set(),
      expandedCommunications: new Set(),
      expandedJobsListsByCompanyId: new Set(),
      expandedAddressListsByCompanyId: new Set(),
      expandedAddressListsByJobId: new Set(),
      expandedCommunicationsListsByJobId: new Set(),
      loadingJobsMap: {},
      loadingTimelineMap: {},
      creatingCompanyId: null,
      editingCompanyId: null,
      creatingJobForCompanyId: null,
      creatingAddressForCompanyId: null,
      activeEditorId: null,  // ✅ Auch Active Editor zurücksetzen
    });
    
    log.debug('✅ Store komplett zurückgesetzt');
  },
};

/**
 * ============================================
 * COMPOSABLE: useAppStore()
 * ============================================
 * 
 * Das ist die Schnittstelle zum Store.
 * Nutze in Komponenten wie:
 * 
 * import { useAppStore } from '@/stores/appStore.js'
 * 
 * export default {
 *   setup() {
 *     const store = useAppStore()
 *     return {
 *       store,
 *       isCompanyExpanded: () => store.getters.isCompanyExpanded,
 *       toggleCompany: (id) => store.actions.toggleCompany(id),
 *     }
 *   }
 * }
 */
export function useAppStore() {
  return {
    /**
     * Der reaktive State - bitte über Actions ändern, nicht direkt!
     */
    state: state,

    /**
     * Getter (computed properties)
     */
    getters: getters,

    /**
     * Actions (Methoden um State zu ändern)
     */
    actions: actions,

    /**
     * Convenience: Kurzer Zugriff auf häufige Operationen
     * Statt store.actions.toggleCompany(5) kann man schreiben:
     * store.toggleCompany(5)
     */
    toggleCompany: (id) => actions.toggleCompany(id),
    expandCompany: (id) => actions.expandCompany(id),
    collapseCompany: (id) => actions.collapseCompany(id),

    toggleJob: (id) => actions.toggleJob(id),
    expandJob: (id) => actions.expandJob(id),
    collapseJob: (id) => actions.collapseJob(id),

    toggleJobsList: (id) => actions.toggleJobsList(id),
    showJobsList: (id) => actions.showJobsList(id),

    setFilter: (key, value) => actions.setFilter(key, value),
    setFilters: (filters) => actions.setFilters(filters),
    resetFilters: () => actions.resetFilters(),

    setJobsLoading: (companyId, isLoading) => actions.setJobsLoading(companyId, isLoading),
    setTimelineLoading: (jobId, isLoading) => actions.setTimelineLoading(jobId, isLoading),

    toggleCommunicationsList: (jobId) => actions.toggleCommunicationsList(jobId),
    showCommunicationsList: (jobId) => actions.showCommunicationsList(jobId),

    toggleAddressList: (companyId) => actions.toggleAddressList(companyId),
    toggleAddressDropdown: (jobId) => actions.toggleAddressDropdown(jobId),

    // ✅ Active Editor Management (Variante B)
    startEditingElement: (elementId) => actions.startEditingElement(elementId),
    stopEditingElement: (elementId) => actions.stopEditingElement(elementId),
    forceStopAllEditing: () => actions.forceStopAllEditing(),

    // ✅ Create Job Mode
    startCreateJob: (companyId) => actions.startCreateJob(companyId),
    cancelCreateJob: () => actions.cancelCreateJob(),
  };
}
