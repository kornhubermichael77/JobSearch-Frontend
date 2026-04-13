/**
 * ============================================
 * useForm.js - Form State Management Composable
 * ============================================
 * 
 * Zentrale Form-Handling für Create/Edit Operationen
 * 
 * Features:
 * ✅ Mode Management (view/edit/create)
 * ✅ Form Data State
 * ✅ Original Data (für Undo)
 * ✅ Save/Cancel/Delete Handlers template
 * ✅ Validation Integration
 * ✅ Error Handling
 * ✅ Loading States
 * 
 * Verwendung:
 * ```vue
 * <script setup>
 * const form = useForm({
 *   initialMode: 'view',
 *   initialData: company,
 *   fields: ['name', 'summary', 'mail', ...],
 *   validate: (data) => ({ isValid, errors }),
 *   onSave: (data) => api.save(data),
 * });
 * 
 * // In template:
 * <input v-model="form.state.name" />
 * <button @click="form.save()">Speichern</button>
 * <button @click="form.cancel()">Abbrechen</button>
 * </script>
 * ```
 */

import { ref, reactive, watch, nextTick } from 'vue';
import { createLogger } from '@/utils/logger.js';
import { parseValidationErrors, getGlobalError } from '@/utils/parseValidationErrors.js';
import { scrollToElement } from '@/utils/scrollUtils.js';

const log = createLogger('[useForm]');

/**
 * ============================================
 * Main Composable
 * ============================================
 */
export const useForm = (options = {}) => {
  const {
    initialMode = 'view',
    initialData = null,
    fields = [],
    validate = null,
    onSave = null,
    onCancel = null,
    onDelete = null,
    scrollRef = null,
  } = options;

  // ============================================
  // STATE
  // ============================================

  // Current Mode: 'view' | 'edit' | 'create'
  const mode = ref(initialMode);

  // Is in edit mode?
  const isEditMode = ref(false);

  // Is saving?
  const isSaving = ref(false);

  // Error message (global)
  const errorMessage = ref('');

  // Field-level errors from validation (Backend Format parsing)
  const fieldErrors = ref({});

  // Form data (reactive object with all fields)
  const state = reactive({});

  // Original data (for undo/restore)
  const originalData = ref({});

  // Confirmation dialogs
  const showDeleteConfirm = ref(false);
  const showUndoConfirm = ref(false);

  // ============================================
  // INITIALIZATION: Setup form data from fields
  // ============================================

  const initializeFormData = (data = null) => {
    // Reset state
    Object.keys(state).forEach(key => delete state[key]);

    if (mode.value === 'create') {
      // CREATE: Initialize empty fields
      fields.forEach(field => {
        state[field] = '';
      });
      originalData.value = {};
    } else if (data) {
      // EDIT/VIEW: Initialize from data - preserviere null/undefined Werte!
      fields.forEach(field => {
        // Nutze nullish coalescing (??) statt OR (||) um null/undefined Werte zu bewahren
        state[field] = data[field] ?? '';
      });
      originalData.value = { ...state };
    }
  };

  // Initialize on mount
  if (initialData) {
    initializeFormData(initialData);
  }

  // ============================================
  // MODE CHANGES: Trigger initializeFormData
  // ============================================

  watch(
    mode,
    async (newMode) => {
      if (newMode === 'create' || newMode === 'edit') {
        await nextTick();
        startEdit();
      }
    },
    { immediate: true }  // ← Auch bei initialer Mode reagieren (z.B. create-mode in AddressItem)
  );

  // ============================================
  // HANDLERS
  // ============================================

  /**
   * Start Edit Mode
   * Called from watcher when mode changes to 'edit' or 'create'
   */
  const startEdit = () => {
    // Initialisiere Form-Daten wenn noch nicht geschehen
    // (Wichtig für create-mode wenn initialData null ist)
    if (Object.keys(state).length === 0) {
      initializeFormData(initialData);
    }
    log.debug(`Started edit mode: ${mode.value}`, { state });
    isEditMode.value = true;

    // Auto-Scroll zum Formular
    if (scrollRef) {
      nextTick(() => scrollToElement(scrollRef.value));
    }
  };

  /**
   * Save Form
   * - Validate data
   * - Call onSave callback
   * - Handle errors (including Backend validation errors)
   */
  const save = async () => {
    try {
      isSaving.value = true;
      errorMessage.value = '';
      fieldErrors.value = {};

      // Validate if validator provided
      if (validate) {
        const validation = validate(state);
        if (!validation.isValid) {
          errorMessage.value = validation.errors?.[0] || 'Validierungsfehler';
          log.warn('Validation failed:', validation.errors);
          return;
        }
      }

      // Call onSave callback if provided
      if (onSave) {
        await onSave(state, mode.value);
      }

      // Reset mode
      isEditMode.value = false;
      log.debug('Form saved successfully');
    } catch (err) {
      // Parse Backend validation errors (400/422 status)
      if (err.response?.status === 400 || err.response?.status === 422) {
        const parsed = parseValidationErrors(err.response);
        fieldErrors.value = parsed;
        
        // Set global error message from Backend
        errorMessage.value = getGlobalError(err.response) || 'Validierungsfehler';
        
        log.warn('Validation error from Backend:', {
          fields: Object.keys(parsed),
          message: errorMessage.value,
        });
      } else {
        // Other error types
        errorMessage.value = err.message || 'Fehler beim Speichern';
        log.error('Save error:', err);
      }
    } finally {
      isSaving.value = false;
    }
  };

  /**
   * Request Undo/Cancel
   * Shows confirmation dialog
   */
  const requestUndo = () => {
    showUndoConfirm.value = true;
  };

  /**
   * Confirm Undo
   */
  const confirmUndo = () => {
    // In CREATE mode: Remove from DOM
    if (mode.value === 'create') {
      if (onCancel) onCancel('delete');
      return;
    }

    // In EDIT mode: Restore original data and close edit
    Object.assign(state, originalData.value);
    isEditMode.value = false;
    if (onCancel) onCancel('restore');
    showUndoConfirm.value = false;

    log.debug('Form undo confirmed');
  };

  /**
   * Cancel Undo Dialog
   */
  const cancelUndo = () => {
    showUndoConfirm.value = false;
  };

  /**
   * Request Delete
   * Shows confirmation dialog
   */
  const requestDelete = () => {
    showDeleteConfirm.value = true;
  };

  /**
   * Confirm Delete
   */
  const confirmDelete = async () => {
    try {
      if (onDelete) {
        await onDelete(state);
      }
      showDeleteConfirm.value = false;
      log.debug('Form delete confirmed');
    } catch (err) {
      errorMessage.value = err.message || 'Fehler beim Löschen';
      log.error('Delete error:', err);
    }
  };

  /**
   * Cancel Delete Dialog
   */
  const cancelDelete = () => {
    showDeleteConfirm.value = false;
  };

  /**
   * Reset form to original data
   */
  const reset = () => {
    if (mode.value === 'create') {
      fields.forEach(field => {
        state[field] = '';
      });
    } else {
      Object.assign(state, originalData.value);
    }
    errorMessage.value = '';
    log.debug('Form reset');
  };

  /**
   * Clear Error für ein spezifisches Feld
   * (wird aufgerufen, wenn User in das Feld tippt)
   */
  const clearFieldError = (fieldName) => {
    if (fieldName in fieldErrors.value) {
      delete fieldErrors.value[fieldName];
    }
  };

  /**
   * Clear alle Fehler
   */
  const clearAllFieldErrors = () => {
    fieldErrors.value = {};
  };

  /**
   * Get Error Message für ein Feld (oder null wenn kein Fehler)
   */
  const getFieldError = (fieldName) => {
    return fieldErrors.value[fieldName]?.message || null;
  };

  /**
   * Check ob ein Feld einen Fehler hat
   */
  const hasFieldError = (fieldName) => {
    return fieldName in fieldErrors.value && !!fieldErrors.value[fieldName]?.message;
  };

  /**
   * Watcher: Auto-clear field error wenn User in das Feld tippt
   * (makes error feedback real-time)
   */
  watch(
    state,
    (newState, oldState) => {
      // Wenn ein Feld sich ändert, clear seinen error
      Object.keys(newState).forEach((fieldName) => {
        if (newState[fieldName] !== oldState?.[fieldName]) {
          clearFieldError(fieldName);
        }
      });
    },
    { deep: true, flush: 'sync' }
  );

  // ============================================
  // RETURN PUBLIC API
  // ============================================

  return {
    // State
    mode,
    isEditMode,
    isSaving,
    errorMessage,
    fieldErrors,
    state,
    showDeleteConfirm,
    showUndoConfirm,

    // Handlers
    startEdit,
    save,
    reset,
    requestUndo,
    confirmUndo,
    cancelUndo,
    requestDelete,
    confirmDelete,
    cancelDelete,

    // Error Handling
    clearFieldError,
    clearAllFieldErrors,
    getFieldError,
    hasFieldError,

    // Utilities
    initializeFormData,
  };
};

export default useForm;
