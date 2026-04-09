/**
 * ============================================
 * ERROR HANDLER - Centralized Error Management
 * ============================================
 * 
 * Diese Utility verwaltet:
 * - API Error Handling (mit Backend Validation Errors)
 * - Field-Level Validation Error Display
 * - Global Error Logging (Logger Utility)
 * - Error Message Formatting für verschiedene Fehlertypen
 * 
 * Nutzen in API Calls:
 * ```
 * try {
 *   await companyApi.create(data);
 * } catch (err) {
 *   const { formErrors, globalError } = errorHandler.parseApiError(err);
 *   // formErrors: { fieldName: 'Fehlermeldung', ...}
 *   // globalError: 'Netzwerkfehler' oder Backend-Error
 * }
 * ```
 */

import { createLogger } from './logger.js';

const log = createLogger('[ErrorHandler]');

/**
 * ============================================
 * ERROR TYPES & PATTERNS
 * ============================================
 */

/**
 * Standard Backend Error Response Format:
 * {
 *   status: 400
 *   data: {
 *     message: 'Validation failed',
 *     timestamp: '2024-01-15T10:30:00',
 *     errors: [
 *       {
 *         field: 'email',
 *         message: 'must be a valid email address'
 *       },
 *       {
 *         field: 'name',
 *         message: 'must not be blank'
 *       }
 *     ]
 *   }
 * }
 */

/**
 * Parse API Error Response
 * 
 * Returns:
 * {
 *   formErrors: { field1: 'message', field2: 'message' }
 *   globalError: 'message'
 *   originalError: error object
 * }
 */
export const parseApiError = (error) => {
  const result = {
    formErrors: {},
    globalError: null,
    originalError: error,
  };

  // 1. Network Error (no response from server)
  if (!error.response) {
    result.globalError = error.message || 'Netzwerkfehler - Bitte versuchen Sie später erneut';
    log.error('Network Error:', { message: error.message, code: error.code });
    return result;
  }

  // 2. Backend Response Error
  const { status, data } = error.response;

  // Handle 400/422 Validation Errors (field-level)
  if ((status === 400 || status === 422) && data?.errors && Array.isArray(data.errors)) {
    log.warn(`Validation Error [${status}]:`, {
      message: data.message,
      fieldCount: data.errors.length,
      fields: data.errors.map(e => e.field),
    });

    // Parse field errors
    data.errors.forEach(err => {
      const fieldName = err.field;
      const message = err.message;
      result.formErrors[fieldName] = message;
    });

    // Fallback global message
    result.globalError = data.message || `Validierungsfehler - Bitte überprüfenSie die Eingaben`;
    return result;
  }

  // 3. 401 Unauthorized (Session expired)
  if (status === 401) {
    result.globalError = 'Sitzung abgelaufen - Bitte melden Sie sich erneut an';
    log.warn('Unauthorized [401]:', { url: error.config?.url });
    return result;
  }

  // 4. 403 Forbidden (Permission denied)
  if (status === 403) {
    result.globalError = 'Sie haben keine Berechtigung für diese Aktion';
    log.warn('Forbidden [403]:', { url: error.config?.url });
    return result;
  }

  // 5. 404 Not Found
  if (status === 404) {
    result.globalError = 'Ressource nicht gefunden';
    log.warn('Not Found [404]:', { url: error.config?.url });
    return result;
  }

  // 6. 500+ Server Errors
  if (status >= 500) {
    result.globalError = data?.message || 'Serverfehler - Bitte versuchen Sie später erneut';
    log.error(`Server Error [${status}]:`, {
      message: data?.message,
      url: error.config?.url,
    });
    return result;
  }

  // 7. Default Error
  result.globalError = data?.message || error.message || 'Ein Fehler ist aufgetreten';
  log.error(`Unhandled Error [${status}]:`, {
    message: result.globalError,
    status,
  });

  return result;
};

/**
 * Validation Error Helper - Format field errors für UI
 * 
 * Input:
 * {
 *   email: 'must be a valid email address',
 *   name: 'must not be blank'
 * }
 * 
 * Output:
 * [
 *   { field: 'email', message: '📧 Email: must be a valid email address' },
 *   { field: 'name', message: '👤 Name: must not be blank' }
 * ]
 */
export const formatFieldErrors = (formErrors, fieldLabels = {}) => {
  return Object.entries(formErrors).map(([field, message]) => {
    const label = fieldLabels[field] || toTitleCase(field);
    return {
      field,
      message: `${label}: ${message}`,
      displayMessage: message, // Nur die Meldung ohne Label
    };
  });
};

/**
 * Validation Rule Helper - Prüfe ob ein Feld einen Error hat
 * 
 * Nutzen in Vue Template:
 * ```vue
 * <div :class="{ 'is-invalid': hasFieldError(validationErrors, 'email') }">
 * ```
 */
export const hasFieldError = (formErrors, fieldName) => {
  return formErrors?.[fieldName] !== undefined;
};

/**
 * Get Field Error Message
 */
export const getFieldError = (formErrors, fieldName) => {
  return formErrors?.[fieldName] || null;
};

/**
 * ============================================
 * FORM VALIDATION TRACKING
 * ============================================
 */

/**
 * Liefere Default State für Form Validation Tracking
 * 
 * Nutzen in Components:
 * ```vue
 * const validationState = ref(createValidationState(['email', 'name', 'tel']));
 * // → { errors: {}, touched: {} }
 * ```
 */
export const createValidationState = (fieldNames = []) => {
  return {
    errors: {},
    touched: {},
  };
};

/**
 * Mark Field als "touched" (user hat das Feld interagiert)
 * Nur dann zeige Errors an (UX besser als "error on every keystroke")
 */
export const markFieldTouched = (validationState, fieldName) => {
  validationState.touched[fieldName] = true;
};

/**
 * Set Field Error
 */
export const setFieldError = (validationState, fieldName, message) => {
  validationState.errors[fieldName] = message;
};

/**
 * Clear Field Error
 */
export const clearFieldError = (validationState, fieldName) => {
  delete validationState.errors[fieldName];
};

/**
 * Set Multiple Field Errors (from API response)
 */
export const setFormErrors = (validationState, formErrors) => {
  validationState.errors = { ...formErrors };
};

/**
 * Clear All Errors
 */
export const clearFormErrors = (validationState) => {
  validationState.errors = {};
  validationState.touched = {};
};

/**
 * ============================================
 * HELPERS
 * ============================================
 */

const toTitleCase = (str) => {
  return str
    .replace(/([A-Z])/g, ' $1')
    .replace(/^./, (char) => char.toUpperCase())
    .trim();
};

/**
 * Create detailed error context for logging
 */
export const createErrorContext = (error, context = {}) => {
  return {
    message: error?.message || String(error),
    status: error?.response?.status,
    url: error?.config?.url,
    method: error?.config?.method,
    timestamp: new Date().toISOString(),
    ...context,
  };
};

/**
 * ============================================
 * EXPORT: ErrorHandler Object
 * ============================================
 */
export const errorHandler = {
  parseApiError,
  formatFieldErrors,
  hasFieldError,
  getFieldError,
  createValidationState,
  markFieldTouched,
  setFieldError,
  clearFieldError,
  setFormErrors,
  clearFormErrors,
  createErrorContext,
};

export default errorHandler;
