<script setup>
/**
 * DashboardView.vue - Hauptansicht nach Login
 * 
 * Integriert:
 * ✅ Header (sticky, Logout)
 * ✅ FilterBar (7 Dropdowns)
 * ✅ HierarchicalDataTree (Firma > Job > Timeline)
 * ✅ Data Fetching (useData Composable)
 * ✅ Error Handling + Loading States
 * 
 * Flow:
 * 1. Mount: loadCompanies() + loadEnums()
 * 2. User wählt Filter: Daten neu laden
 * 3. User klickt Job: Timeline laden (lazy loading)
 */

import { onMounted, onUnmounted, ref } from 'vue';
import { useRouter } from 'vue-router';
import { useAuth } from '@/composables/useAuth.js';
import { useData } from '@/composables/useData.js';
import { useAppStore } from '@/stores';
import FilterBar from '@/components/FilterBar.vue';
import HierarchicalDataTree from '@/components/HierarchicalDataTree.vue';
import SkeletonCard from '@/components/SkeletonCard.vue';

const router = useRouter();
const { user, logout } = useAuth();
const store = useAppStore();

/**
 * ============================================
 * Filter Panel State
 * ============================================
 */
const showFilters = ref(false); // Toggle Filter-Panel Sichtbarkeit

// Messung der Header-Höhe für sticky filter-section
const headerRef = ref(null);
let headerResizeObserver = null;

const updateHeaderHeight = () => {
  const h = headerRef.value?.offsetHeight || 0;
  document.documentElement.style.setProperty('--header-height', h + 'px');
};

const {
  companies,
  jobs,
  timelines,
  loading,
  loadingCompanies,
  loadingJobsMap: loadingJobs,
  loadingTimelineMap: loadingTimeline,
  error,
  filters,
  jobStatuses,
  communicationStatuses,
  communicationTypes,
  allJobsForFilter,
  currentCompany,
  filteredCompanies,
  currentJobs,
  availablePeople,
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
} = useData();

/**
 * ============================================
 * Initialization (onMounted)
 * ============================================
 */

onMounted(async () => {
  // Header-Höhe messen und bei Resize aktualisieren
  updateHeaderHeight();
  if (window.ResizeObserver && headerRef.value) {
    headerResizeObserver = new ResizeObserver(updateHeaderHeight);
    headerResizeObserver.observe(headerRef.value);
  }

  // Lade Enums (Job-Status, Communication-Status)
  await loadEnums();

  // Lade alle Firmen
  await loadCompanies();

  // Lade Jobs für erste Firma
  if (filters.companyId) {
    await loadJobsForCompany(filters.companyId);
  }
});

/**
 * ============================================
 * Filter Handlers
 * ============================================
 */

const handleCompanyChange = async (companyId) => {
  await setCompanyFilter(companyId);
};

const handleJobChange = async (jobId) => {
  await setJobFilter(jobId);
};

const handleJobStatusChange = async (status) => {
  await setJobStatusFilter(status);
};

const handleReset = async () => {
  store.resetFilters();
};

/**
 * Timeline Filter Handlers (Filter auf Firma / Job setzen)
 */
const handleTimelineFilterByCompany = async (companyId) => {
  const selectedJob = allJobsForFilter.value?.find(job => job.id === store.state.filters.jobId);

  store.setFilter('companyId', companyId);

  if (selectedJob && companyId && selectedJob.companyId !== companyId) {
    store.setFilter('jobId', null);
  }
};

const handleTimelineFilterByJob = async (jobId) => {
  store.setFilter('jobId', jobId);
};

/**
 * ============================================
 * Data Loading Handlers (von HierarchicalDataTree)
 * ============================================
 */

const handleLoadJobs = async (companyId) => {
  await loadJobsForCompany(companyId);
};

const handleLoadTimeline = async (jobId) => {
  await loadTimelineForJob(jobId);
};

/**
 * ============================================
 * Edit/Delete Handlers (später implementiert)
 * ============================================
 */

const handleLogout = async () => {
  await logout();
  router.push('/login');
};

onUnmounted(() => {
  headerResizeObserver?.disconnect();
});
</script>

<template>
  <div class="dashboard-wrapper">
    <!-- ============================================ -->
    <!-- HEADER (Sticky) -->
    <!-- ============================================ -->
    <header ref="headerRef" class="dashboard-header sticky-top">
      <div class="container-fluid">
        <div class="header-content d-flex justify-content-between align-items-center">
          <div class="d-flex align-items-center gap-2">
            <h1 class="h4 mb-0">📋 JobSearch</h1>
            <span v-if="user" class="header-user">
              <span class="header-user-icon" aria-hidden="true"></span>
              {{ user.username }}
            </span>
          </div>
          <div class="d-flex align-items-center gap-2">
            <button
              @click="handleReset"
              class="btn btn-outline-secondary btn-sm header-filter-toggle-btn"
              title="Alle Filter zurücksetzen"
            >
              🔄 Reset Filter
            </button>
            <!-- Filter Toggle Button -->
            <button
              @click="showFilters = !showFilters"
              class="btn btn-outline-secondary btn-sm header-filter-toggle-btn"
              :title="showFilters ? 'Filter ausblenden' : 'Filter anzeigen'"
            >
              {{ showFilters ? '🔽' : '▶️' }} Filter
            </button>
            <!-- Logout Button -->
            <button
              @click="handleLogout"
              class="btn btn-danger btn-sm"
            >
              🚪 Logout
            </button>
          </div>
        </div>
      </div>
    </header>

    <!-- ============================================ -->
    <!-- FILTER SECTION (Sticky unter Header, nicht scrollbar) -->
    <!-- ============================================ -->
    <div class="filter-section sticky-top" v-if="showFilters">
      <div class="container-fluid">
        <!-- ✨ FilterBar jetzt mit Store Integration: keine Props/Emit mehr nötig! -->
        <FilterBar
          :companies="companies"
          :jobs="currentJobs"
          :current-company="currentCompany"
          :all-jobs-for-filter="allJobsForFilter"
          :job-statuses="jobStatuses"
        />
      </div>
    </div>

    <!-- ============================================ -->
    <!-- MAIN CONTENT (Scrollbar) -->
    <!-- ============================================ -->
    <main class="dashboard-content">
      <div class="max-content-container">
        <!-- Error Alert -->
        <div v-if="error" class="alert alert-danger alert-dismissible fade show" role="alert">
          <strong>⚠️ Error:</strong> {{ error }}
          <button
            type="button"
            class="btn-close"
            @click="error = null"
          ></button>
        </div>

        <!-- Loading State (Skeleton) -->
        <div v-if="loadingCompanies">
          <SkeletonCard :count="5" />
        </div>

        <!-- Main Tree (Data Display) -->
        <div v-else>
          <HierarchicalDataTree
            :companies="filteredCompanies"
            :jobs-map="jobs"
            :all-jobs-for-filter="allJobsForFilter"
            :timelines-map="timelines"
            :loading-jobs-map="loadingJobs"
            :loading-timeline-map="loadingTimeline"
            :filters="filters"
            :communication-statuses="communicationStatuses"
            :job-statuses="jobStatuses"
            :communication-types="communicationTypes"
            :available-people="availablePeople"
            @load-jobs="handleLoadJobs"
            @load-timeline="handleLoadTimeline"
            @next-page="(jobId) => loadTimelineForJob(jobId, (timelines[jobId]?.currentPage || 0) + 1)"
            @prev-page="(jobId) => loadTimelineForJob(jobId, Math.max(0, (timelines[jobId]?.currentPage || 1) - 1))"
            @filter-by-company="handleTimelineFilterByCompany"
            @filter-by-job="handleTimelineFilterByJob"
          />
        </div>
      </div>
    </main>
  </div>
</template>

<style scoped>
/**
 * Dashboard Layout: Header (sticky) + Filter (sticky unter Header) + Content (scroll)
 */

.container-fluid {
  background-image: url('@/assets/textures/irongrip.png');
  background-repeat: repeat;
  border-bottom: 1px solid #646464;
}

.dashboard-wrapper {
  min-height: 100vh;
  display: flex;
  flex-direction: column;
  width: 100%;
  background-color: #f8f9fa;
  background-image: url('@/assets/textures/escheresque_ste.png');
  background-repeat: repeat;
}

/**
 * Header (nicht mitscrollend)
 */
.dashboard-header {
  /*background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);*/
  color: white;
  padding: 0px 0;
  /*box-shadow: 0 2px 18px rgba(0, 0, 0, 0.1);*/
  z-index: 100;
}

.dashboard-header h1 {
  font-weight: 700;
}

.header-content {
  padding: 0.5rem 0;
}

.header-user {
  color: #d6d9dd;
  display: inline-flex;
  align-items: center;
  gap: 0.35rem;
}

.header-user-icon {
  position: relative;
  width: 0.9rem;
  height: 0.9rem;
  display: inline-block;
  flex: 0 0 auto;
}

.header-user-icon::before,
.header-user-icon::after {
  content: '';
  position: absolute;
  left: 50%;
  transform: translateX(-50%);
  background-color: #eef1f4;
}

.header-user-icon::before {
  top: 0.02rem;
  width: 0.34rem;
  height: 0.34rem;
  border-radius: 50%;
}

.header-user-icon::after {
  bottom: 0.02rem;
  width: 0.72rem;
  height: 0.42rem;
  border-radius: 0.42rem 0.42rem 0.18rem 0.18rem;
}

.header-filter-toggle-btn {
  background-color: #595f66;
  color: #fff;
  border-color: #6c757d;
}

.header-filter-toggle-btn:hover:not(:disabled) {
  background-color: #50565d;
  color: #fff;
  border-color: #6c757d;
}

/**
 * Filter Section (nicht scrollend, aber kollapsibel)
 */
.filter-section {
  background: #ffffff;
  border-bottom: 1px solid #e9ecef;
  box-shadow: 0 2px 4px rgba(0, 0, 0, 0.05);
  z-index: 99;
  padding: 0rem 0;
  top: var(--header-height, 0px);
}

.filter-section .container-fluid {
  padding: 0 0rem;
}

/**
 * Main Content (scrollbar)
 * 🔒 Max-Width kontrolliert die maximale Breite
 * Alle Children sind 100% width und respektieren diese max-width
 */
.dashboard-content {
  width: 100%;          /* 🔒 CRITICAL: Full width so margin-auto centering works */
  flex: 1;
  padding: 0 1rem 1rem;
  background-color: #f8f9fa;
  background-image: url('@/assets/textures/escheresque_ste.png');
  background-repeat: repeat;
  max-width: 1600px;    /* 🔒 Maximum content width */
  margin-left: auto;    /* 🔒 Center horizontally */
  margin-right: auto;   /* 🔒 Center horizontally */
}

.dashboard-content .max-content-container {
  width: 100%;
  /* Respektiert max-width des parent .dashboard-content */
}

/**
 * === RESPONSIVE BREAKPOINTS ===
 * 320px: Mobile Small
 * 480px: Mobile Large
 * 768px: Tablet Portrait
 * 1024px: Tablet Landscape
 * 1366px: Laptop
 * 1920px: Desktop (default)
 */

/* 🔴 320px: Ultra-kleine Mobile */
@media (max-width: 320px) {
  .dashboard-header {
    padding: 0.0rem 0;
  }

  .dashboard-header h1 {
    font-size: 1rem;
    margin: 0;
  }

  .dashboard-content {
    padding: 0 0.5rem 0.5rem;
  }
}

/* 🟠 480px: Standard Mobile */
@media (max-width: 480px) {
  .dashboard-header {
    padding: 0.0rem 0;
  }

  .dashboard-header h1 {
    font-size: 1.1rem;
  }

  .dashboard-content {
    padding: 0 0.75rem 0.75rem;
  }
}

/* 🟡 768px: Tablet Portrait */
@media (max-width: 768px) {
  .dashboard-header {
    padding: 0.0rem 0;
    
  }

  .dashboard-header h1 {
    font-size: 1.2rem;
  }

  .dashboard-content {
    padding: 0 0 1rem;
  }
}

/* 🟢 1024px-1365px: Tablet Landscape */
@media (min-width: 769px) and (max-width: 1365px) {
  .dashboard-header {
    padding: 0rem 0;
  }

  .dashboard-header h1 {
    font-size: 1.25rem;
  }

  .dashboard-content {
    padding: 0 0.75rem 1.5rem;
  }
}

/* 🔵 1366px+: Laptop & Desktop */
@media (min-width: 1366px) {
  .dashboard-header {
    padding: 0rem 0;
  }

  .dashboard-header h1 {
    font-size: 1.4rem;
  }

  .dashboard-content {
    padding: 0 1rem 2rem;
  }
}
</style>
