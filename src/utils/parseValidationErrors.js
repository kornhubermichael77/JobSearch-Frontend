/**
 * parseValidationErrors.js - Helper für Backend Validierungsfehler
 * 
 * Konvertiert Backend-Format zu Frontend-Format für Fehlerbehandlung
 */

/**
 * Parst Backend Validierungsfehler aus Response
 * 
 * Backend-Format:
 * {
 *   "fieldErrors": [
 *     {
 *       "field": "name",
 *       "message": "Name must be between 1 and 255 characters",
 *       "rejectedValue": "",
 *       "constraints": { "min": 1, "max": 255 }
 *     }
 *   ]
 * }
 * 
 * Frontend-Output: { fieldName: { message, constraints, rejectedValue }, ... }
 */
export const parseValidationErrors = (response) => {
  if (!response?.data?.fieldErrors) {
    return {};
  }

  const fieldErrors = response.data.fieldErrors || [];
  return fieldErrors.reduce((acc, err) => {
    acc[err.field] = {
      message: err.message,
      constraints: err.constraints || {},
      rejectedValue: err.rejectedValue,
    };
    return acc;
  }, {});
};

/**
 * Extrahiere erste Fehlermeldung pro Feld (für inline Error Display)
 * 
 * Input: { name: { message: "...", constraints: {...} }, ... }
 * Output: { name: "...", ... }
 */
export const getFieldMessages = (fieldErrors) => {
  const messages = {};
  Object.entries(fieldErrors).forEach(([field, error]) => {
    if (error?.message) {
      messages[field] = error.message;
    }
  });
  return messages;
};

/**
 * Extrahiere globale Fehlermeldung aus Response
 * 
 * Nutzt "message" oder "error" Feld, fallback zu generischer Nachricht
 */
export const getGlobalError = (response) => {
  return response?.data?.message ||
         response?.data?.error ||
         'Ein Fehler ist aufgetreten';
};

/**
 * Check ob bestimmtes Feld einen Fehler hat
 */
export const hasFieldError = (fieldErrors, fieldName) => {
  return fieldName in fieldErrors && fieldErrors[fieldName]?.message;
};

/**
 * Get Error Message für ein spezifisches Feld
 */
export const getFieldError = (fieldErrors, fieldName) => {
  return fieldErrors[fieldName]?.message || null;
};

export default {
  parseValidationErrors,
  getFieldMessages,
  getGlobalError,
  hasFieldError,
  getFieldError,
};
