/**
 * API Service - zentrale Stelle für alle HTTP-Requests zum Backend
 * 
 * Warum dieser Aufbau?
 * ✅ Alle API-Calls an einer Stelle → leicht zu maintainen
 * ✅ Error-Handling zentralisiert
 * ✅ Cookies automatisch mit jedem Request gesendet (withCredentials)
 * ✅ Session-basierte Authentifizierung
 * 
 * NOTE: Relative URL (/api) ermöglicht Vite Proxy Umleitung
 * In Development: localhost:5173/api → localhost:8080/api (Vite Proxy)
 * In Production: /api bleibt relativ (Frontend & Backend auf gleichem Origin)
 */

import axios from 'axios';
import { createLogger } from '@/utils/logger.js';
import { errorHandler } from '@/utils/errorHandler.js';

const log = createLogger('[API]');

// WICHTIG: Relative URL damit Vite Proxy funktioniert!
const API_URL = '/api';

// Axios-Instanz mit Base-URL und Cookies
const axiosInstance = axios.create({
  baseURL: API_URL,
  withCredentials: true, // Sendet Cookies automatisch mit jedem Request
  headers: {
    'Content-Type': 'application/json',
  },
});

/**
 * ============================================
 * CSRF Token Management
 * ============================================
 * Backend: GET /api/auth/csrf setzt XSRF-TOKEN Cookie.
 * Client liest Cookie-Wert und sendet ihn als X-XSRF-TOKEN Header
 * bei jedem mutierenden Request (POST/PUT/DELETE/PATCH).
 */

/**
 * Liest den Wert eines Cookies nach Name.
 */
const getCookie = (name) => {
  const match = document.cookie.match(new RegExp('(^|;\\s*)' + name + '=([^;]*)'));
  return match ? decodeURIComponent(match[2]) : null;
};

/**
 * Holt CSRF-Token vom Backend (setzt XSRF-TOKEN Cookie).
 * Muss VOR dem ersten mutierenden Request aufgerufen werden (z.B. vor Login).
 */
export const fetchCsrfToken = async () => {
  try {
    await axiosInstance.get('/auth/csrf');
    log.debug('CSRF cookie set');
  } catch (err) {
    log.error('Failed to fetch CSRF token:', err.message);
    throw err;
  }
};

/**
 * Request-Interceptor: CSRF-Token aus Cookie lesen und als Header anhängen
 */
axiosInstance.interceptors.request.use((config) => {
  const method = config.method?.toLowerCase();
  if (['post', 'put', 'delete', 'patch'].includes(method)) {
    const token = getCookie('XSRF-TOKEN');
    if (token) {
      config.headers['X-XSRF-TOKEN'] = token;
    }
  }
  return config;
});

/**
 * Interceptor: Fehlerbehandlung zentralisiert
 * - 401 (Unauthorized) = Session abgelaufen → zurück zu Login
 * - 400/422 = Validation Errors → Lass Client Error Handling durchführen
 * - 5xx = Server Error → Log + propagate
 */
axiosInstance.interceptors.response.use(
  (response) => response,
  (error) => {
    if (error.response?.status === 401 && !error.config?.skipAuthRedirect) {
      // Session fehlgeschlagen oder abgelaufen
      log.warn('Unauthorized [401] - Session expired, redirecting to login');
      window.location.href = '/login';
    }

    // Validation errors (400, 422): Pass to caller's catch block
    if (error.response?.status === 400 || error.response?.status === 422) {
      const { formErrors, globalError } = errorHandler.parseApiError(error);
      log.debug(`Validation Error [${error.response.status}]:`, {
        fields: Object.keys(formErrors),
        message: globalError,
      });
      // Don't log error here - let caller decide what to do with validation errors
    }

    // Server errors: Log für debugging
    if (error.response?.status >= 500) {
      const context = errorHandler.createErrorContext(error);
      log.error(`Server Error [${error.response.status}]:`, context);
    }

    // Network error: Log attempt
    if (!error.response) {
      log.error('Network Error:', { message: error.message });
    }

    return Promise.reject(error);
  }
);

/**
 * ============================================
 * AUTH Endpoints
 * ============================================
 */

export const authApi = {
  // GET /api/auth/csrf (kein Login nötig, setzt XSRF-TOKEN Cookie)
  getCsrf: () => axiosInstance.get('/auth/csrf'),

  // POST /api/auth/register
  register: (username, password, email) =>
    axiosInstance.post('/auth/register', { username, password, email }),

  // POST /api/auth/login (Form-Request, benötigt CSRF-Token)
  // Content-Type: application/x-www-form-urlencoded
  login: (username, password, rememberMe = false) => {
    const params = new URLSearchParams();
    params.append('username', username);
    params.append('password', password);
    if (rememberMe) {
      params.append('rememberMe', 'true');
    }
    return axiosInstance.post('/auth/login', params, {
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    });
  },

  // GET /api/auth/me (User-Info nach Login)
  getMe: (config = {}) => axiosInstance.get('/auth/me', config),

  // POST /api/auth/forgot-password
  forgotPassword: (email) =>
    axiosInstance.post('/auth/forgot-password', { email }),

  // POST /api/auth/reset-password
  resetPassword: (token, newPassword) =>
    axiosInstance.post('/auth/reset-password', { token, newPassword }),
};

/**
 * ============================================
 * COMPANY Endpoints
 * ============================================
 */

export const companyApi = {
  // GET /api/companies
  getAll: () => axiosInstance.get('/companies'),

  // GET /api/companies/{id}
  getById: (id) => axiosInstance.get(`/companies/${id}`),

  // POST /api/companies
  create: (data) => axiosInstance.post('/companies', data),

  // PUT /api/companies/{id}
  update: (id, data) => axiosInstance.put(`/companies/${id}`, data),

  // DELETE /api/companies/{id}
  delete: (id) => axiosInstance.delete(`/companies/${id}`),
};

/**
 * ============================================
 * ADDRESS Endpoints
 * ============================================
 */

export const addressApi = {
  // GET /api/addresses/{id}
  getById: (id) => axiosInstance.get(`/addresses/${id}`),

  // POST /api/addresses (standalone, keine Company erforderlich)
  create: (data) => axiosInstance.post('/addresses', data),

  // POST /api/companies/{companyId}/addresses
  createForCompany: (companyId, data) =>
    axiosInstance.post(`/companies/${companyId}/addresses`, data),

  // PUT /api/addresses/{id}
  update: (id, data) => axiosInstance.put(`/addresses/${id}`, data),

  // DELETE /api/addresses/{id}
  delete: (id) => axiosInstance.delete(`/addresses/${id}`),
};

/**
 * ============================================
 * JOB Endpoints
 * ============================================
 * 
 * WICHTIG: Job-Feld-Regeln
 * - companyId: REQUIRED bei CREATE, NOT UPDATABLE
 * - addressId: NICHT in create/update payloads enthalten
 *   → Adresse wird separat via PATCH /jobs/{id}/address gesetzt
 * - communicationCount: Wird in Response autom. mitgeliefert (read-only)
 */

export const jobApi = {
  // GET /api/jobs (alle oder gefiltert)
  // Params: status, companyId
  getAll: (params = {}) =>
    axiosInstance.get('/jobs', { params }),

  // POST /api/jobs
  // REQUIRED: companyId
  // Job-Felder: found, source, url, text, status, mail, mailPerson, tel, telPerson, teilzeit, gleitzeit, homeoffice, features
  // NOT IN PAYLOAD: addressId (wird separat gesetzt), communicationCount (read-only)
  create: (data) => axiosInstance.post('/jobs', data),

  // PUT /api/jobs/{id}
  // Updatable: found, source, url, text, status, mail, mailPerson, tel, telPerson, teilzeit, gleitzeit, homeoffice, features
  // NOT UPDATABLE: companyId, addressId (nutze updateAddress() stattdessen)
  update: (id, data) => axiosInstance.put(`/jobs/${id}`, data),

  // PATCH /api/jobs/{id}/address (aktualisiere nur die addressId)
  updateAddress: (id, addressId) =>
    axiosInstance.patch(`/jobs/${id}/address`, { addressId }),

  // DELETE /api/jobs/{id}
  delete: (id) => axiosInstance.delete(`/jobs/${id}`),

  // GET /api/job-status-options (Enum-Werte für Job Status)
  getStatuses: () => axiosInstance.get('/job-status-options'),

  // GET /api/jobs/options (Alle Jobs für Dropdown mit Filtermöglichkeit)
  // Params: companyId (optional), status (optional)
  getAllForFilter: (params = {}) =>
    axiosInstance.get('/jobs/options', { params }),
};

/**
 * ============================================
 * USER ADDRESS Endpoints (für aktuellen User)
 * ============================================
 * 
 * User-Adressen sind persönliche Adressen des eingeloggten Users
 * (getrennt von Company-Adressen und Job-Adressen)
 */

export const userAddressApi = {
  // GET /api/users/me/addresses
  // Alle Adressen des aktuellen Users
  getAll: () => axiosInstance.get('/users/me/addresses'),

  // POST /api/users/me/addresses
  // Neue Adresse für aktuellen User anlegen
  create: (data) => axiosInstance.post('/users/me/addresses', data),
};

/**
 * ============================================
 * COMMUNICATION Endpoints
 * ============================================
 */

export const communicationApi = {
  // GET /api/timeline (paginiert + gefiltert)
  // Params: jobId, type, person, from, status, page, size
  getTimeline: (params = {}) =>
    axiosInstance.get('/timeline', { params }),

  // GET /api/communications/{id}
  getById: (id) => axiosInstance.get(`/communications/${id}`),

  // POST /api/communications
  create: (data) => axiosInstance.post('/communications', data),

  // PUT /api/communications/{id}?id={id}
  // Backend erwartet: ID im Path UND Query-Param (redundant aber korrekt)
  update: (id, data) =>
    axiosInstance.put(`/communications/${id}`, data, { params: { id } }),

  // DELETE /api/communications/{id}
  delete: (id) => axiosInstance.delete(`/communications/${id}`),

  // GET /api/communication-status-options (Enum-Werte)
  getStatuses: () => axiosInstance.get('/communication-status-options'),
};

/**
 * ============================================
 * Utility Helper
 * ============================================
 */

/**
 * Logout: Informiert Backend um Session zu beenden
 */
export const logout = async () => {
  try {
    await axiosInstance.post('/auth/logout');
  } catch (err) {
    console.error('Logout request failed:', err);
  }
};

export default axiosInstance;
