/**
 * ============================================
 * useFilter.js - Centralized Filter Logic
 * ============================================
 * 
 * Eliminiert DRY-Violation durch zentrale Filter-Funktionen
 * 
 * Features:
 * ✅ Job Filtering (by status, type, etc.)
 * ✅ Company Filtering
 * ✅ Communication Filtering
 * ✅ Reusable across all components
 * ✅ Consistent filter behavior
 * 
 * Verwendung:
 * ```vue
 * <script setup>
 * import { createJobFilter, createCommunicationFilter } from '@/composables/useFilter.js';
 * 
 * const filteredJobs = computed(() => 
 *   createJobFilter(allJobs.value, filters.value)
 * );
 *
 * const filteredComms = computed(() =>
 *   createCommunicationFilter(communications.value, timelineFilters.value)
 * );
 * </script>
 * ```
 */

import { createLogger } from '@/utils/logger.js';

const log = createLogger('[useFilter]');

/**
 * ============================================
 * JOB FILTERS
 * ============================================
 */

/**
 * Filter Jobs by criteria
 * 
 * @param {Array} jobs - Array of jobs to filter
 * @param {Object} filters - Filter criteria
 * @returns {Array} Filtered jobs
 */
export const createJobFilter = (jobs, filters = {}) => {
  if (!Array.isArray(jobs)) return [];

  let result = [...jobs];

  // Filter by jobId (specific job selected)
  if (filters.jobId) {
    result = result.filter(j => j.id === filters.jobId);
    log.debug(`Filtered by jobId: ${filters.jobId}`, { before: jobs.length, after: result.length });
  }

  // Filter by job status
  if (filters.jobStatus) {
    result = result.filter(j => j.status === filters.jobStatus);
    log.debug(`Filtered by jobStatus: ${filters.jobStatus}`, {
      before: jobs.length,
      after: result.length,
    });
  }

  return result;
};

/**
 * Filter Companies by criteria
 * 
 * @param {Array} companies - Array of companies to filter
 * @param {Object} filters - Filter criteria
 * @returns {Array} Filtered companies
 */
export const createCompanyFilter = (companies, filters = {}) => {
  if (!Array.isArray(companies)) return [];

  let result = [...companies];

  // Filter by companyId (specific company selected)
  if (filters.companyId) {
    result = result.filter(c => c.id === filters.companyId);
    log.debug(`Filtered by companyId: ${filters.companyId}`, {
      before: companies.length,
      after: result.length,
    });
  }

  return result;
};

/**
 * ============================================
 * COMMUNICATION FILTERS
 * ============================================
 */

/**
 * Filter Communications by criteria
 * 
 * @param {Array} communications - Array of communications to filter
 * @param {Object} filters - Filter criteria
 *   - person: string (person name)
 *   - type: string (communication type: MAIL, PHONE, etc.)
 *   - status: string (communication status)
 *   - fromDate: string (ISO date, filter from this date onwards)
 * @returns {Array} Filtered communications
 */
export const createCommunicationFilter = (communications, filters = {}) => {
  if (!Array.isArray(communications)) return [];

  let result = [...communications];

  // Filter by person
  if (filters.person) {
    result = result.filter(c => c.person === filters.person);
    log.debug(`Filtered by person: ${filters.person}`, {
      before: communications.length,
      after: result.length,
    });
  }

  // Filter by communication type
  if (filters.type) {
    result = result.filter(c => c.type === filters.type);
    log.debug(`Filtered by type: ${filters.type}`, {
      before: communications.length,
      after: result.length,
    });
  }

  // Filter by communication status
  if (filters.status) {
    result = result.filter(c => c.status === filters.status);
    log.debug(`Filtered by status: ${filters.status}`, {
      before: communications.length,
      after: result.length,
    });
  }

  // Filter by date (from date onwards)
  if (filters.fromDate) {
    const fromDateObj = new Date(filters.fromDate);
    result = result.filter(c => new Date(c.date) >= fromDateObj);
    log.debug(`Filtered by fromDate: ${filters.fromDate}`, {
      before: communications.length,
      after: result.length,
    });
  }

  return result;
};

/**
 * ============================================
 * MATCHING FUNCTIONS (for visibility checks)
 * ============================================
 */

/**
 * Check if a job matches current filters
 * Used to determine if company should show jobs section
 * 
 * @param {Array} jobs - Jobs to check
 * @param {Object} filters - Filter criteria
 * @returns {boolean} True if any job matches
 */
export const hasMatchingJobs = (jobs, filters = {}) => {
  if (!Array.isArray(jobs) || jobs.length === 0) return false;

  // If no job-specific filters, all jobs match
  if (!filters.jobId && !filters.jobStatus) {
    return true;
  }

  // Check if any job matches the filters
  return jobs.some(job => {
    if (filters.jobId && job.id !== filters.jobId) return false;
    if (filters.jobStatus && job.status !== filters.jobStatus) return false;
    return true;
  });
};

/**
 * Check if a communication matches current filters
 * 
 * @param {Object} communication - Communication to check
 * @param {Object} filters - Filter criteria
 * @returns {boolean} True if communication matches all filters
 */
export const hasMatchingCommunication = (communication, filters = {}) => {
  if (!communication) return false;

  if (filters.person && communication.person !== filters.person) return false;
  if (filters.type && communication.type !== filters.type) return false;
  if (filters.status && communication.status !== filters.status) return false;
  if (filters.fromDate && new Date(communication.date) < new Date(filters.fromDate)) return false;

  return true;
};

/**
 * ============================================
 * COMBINED FILTERS
 * ============================================
 */

/**
 * Apply all global + local filters
 * 
 * @param {Object} data - Data to filter { communications, jobs, companies }
 * @param {Object} globalFilters - Global filters from FilterBar
 * @param {Object} localFilters - Component-specific filters
 * @returns {Object} { communications, jobs, companies } filtered
 */
export const applyAllFilters = (data = {}, globalFilters = {}, localFilters = {}) => {
  const mergedFilters = {
    ...globalFilters,
    ...localFilters,
  };

  return {
    communications: createCommunicationFilter(data.communications || [], mergedFilters),
    jobs: createJobFilter(data.jobs || [], mergedFilters),
    companies: createCompanyFilter(data.companies || [], mergedFilters),
  };
};

export default {
  createJobFilter,
  createCompanyFilter,
  createCommunicationFilter,
  hasMatchingJobs,
  hasMatchingCommunication,
  applyAllFilters,
};
