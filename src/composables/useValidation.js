/**
 * ============================================
 * useValidation.js - Form Validation Composable
 * ============================================
 * 
 * Zentrale Validierungs-Logik für Forms
 * 
 * Features:
 * ✅ Field-by-field Validation
 * ✅ Rules: required, minLength, maxLength, email, custom
 * ✅ Async Validation Support
 * ✅ Error Message Management
 * ✅ Validation State Tracking
 * 
 * Verwendung:
 * ```vue
 * <script setup>
 * const form = useForm({ ... });
 * const validation = useValidation({
 *   formData: form.state,
 *   rules: {
 *     name: [
 *       { type: 'required', message: 'Name ist erforderlich' },
 *       { type: 'minLength', value: 3, message: 'Min 3 Zeichen' },
 *       { type: 'maxLength', value: 255 },
 *     ],
 *     email: [
 *       { type: 'required' },
 *       { type: 'email' },
 *     ],
 *   },
 * });
 *
 * // In template:
 * <input v-model="form.state.name" />
 * <span v-if="validation.errors.name">{{ validation.errors.name }}</span>
 * <button @click="() => validation.validate()" :disabled="!validation.isValid">
 *   Speichern
 * </button>
 * </script>
 * ```
 */

import { ref, computed, watch } from 'vue';
import { createLogger } from '@/utils/logger.js';

const log = createLogger('[useValidation]');

/**
 * ============================================
 * Validation Rules
 * ============================================
 */

/**
 * Built-in validation rules
 */
const validationRules = {
  required: (value, options) => {
    if (value === null || value === undefined || value === '') {
      return options?.message || 'Feld ist erforderlich';
    }
    return null; // null = valid
  },

  email: (value, options) => {
    if (!value) return null; // Let required rule handle empty
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailRegex.test(value)) {
      return options?.message || 'Ungültige E-Mail';
    }
    return null;
  },

  minLength: (value, options) => {
    if (!value) return null;
    if (value.length < (options?.value || 0)) {
      return options?.message || `Minimum ${options?.value} Zeichen erforderlich`;
    }
    return null;
  },

  maxLength: (value, options) => {
    if (!value) return null;
    if (value.length > (options?.value || 0)) {
      return options?.message || `Maximum ${options?.value} Zeichen`;
    }
    return null;
  },

  minValue: (value, options) => {
    if (value === null || value === undefined) return null;
    if (value < (options?.value || 0)) {
      return options?.message || `Wert muss mindestens ${options?.value} sein`;
    }
    return null;
  },

  maxValue: (value, options) => {
    if (value === null || value === undefined) return null;
    if (value > (options?.value || 0)) {
      return options?.message || `Wert darf maximal ${options?.value} sein`;
    }
    return null;
  },

  pattern: (value, options) => {
    if (!value) return null;
    if (!new RegExp(options?.value || '').test(value)) {
      return options?.message || 'Format ungültig';
    }
    return null;
  },

  custom: (value, options) => {
    if (!options?.validator) return null;
    try {
      const isValid = options.validator(value);
      return isValid ? null : (options?.message || 'Validierung fehlgeschlagen');
    } catch (err) {
      return `Validation error: ${err.message}`;
    }
  },
};

/**
 * ============================================
 * Main Composable
 * ============================================
 */
export const useValidation = (options = {}) => {
  const {
    formData = {},
    rules = {},
    validateOnChange = false,
  } = options;

  // ============================================
  // STATE
  // ============================================

  // Errors: { fieldName: 'error message' }
  const errors = ref({});

  // Touched fields: { fieldName: boolean }
  const touched = ref({});

  // Is validating?
  const isValidating = ref(false);

  // ============================================
  // COMPUTED
  // ============================================

  /**
   * Check if form is valid
   */
  const isValid = computed(() => {
    return Object.keys(errors.value).length === 0;
  });

  /**
   * Get all validation errors in array format
   */
  const errorsList = computed(() => {
    return Object.entries(errors.value).map(([field, message]) => ({
      field,
      message,
    }));
  });

  // ============================================
  // VALIDATION LOGIC
  // ============================================

  /**
   * Validate a single field
   */
  const validateField = async (fieldName, value) => {
    const fieldRules = rules[fieldName];
    if (!fieldRules) return null;

    // Rules can be array or single rule
    const rulesArray = Array.isArray(fieldRules) ? fieldRules : [fieldRules];

    for (const rule of rulesArray) {
      const ruleType = rule.type || 'custom';
      const ruleValidator = validationRules[ruleType];

      if (!ruleValidator) {
        log.warn(`Unknown validation rule: ${ruleType}`);
        continue;
      }

      const error = await ruleValidator(value, rule);
      if (error) {
        errors.value[fieldName] = error;
        return error;
      }
    }

    // No errors
    delete errors.value[fieldName];
    return null;
  };

  /**
   * Validate all fields
   */
  const validate = async () => {
    try {
      isValidating.value = true;
      errors.value = {};

      for (const fieldName of Object.keys(rules)) {
        const value = formData[fieldName];
        await validateField(fieldName, value);
      }

      log.debug('Validation complete', { isValid: isValid.value, errors: errors.value });
      return isValid.value;
    } finally {
      isValidating.value = false;
    }
  };

  /**
   * Mark field as touched
   */
  const markTouched = (fieldName) => {
    touched.value[fieldName] = true;
  };

  /**
   * Get error for field (only if touched)
   */
  const getError = (fieldName) => {
    return touched.value[fieldName] ? errors.value[fieldName] : null;
  };

  /**
   * Reset validation state
   */
  const reset = () => {
    errors.value = {};
    touched.value = {};
    log.debug('Validation reset');
  };

  // ============================================
  // AUTO-VALIDATE ON CHANGE (optional)
  // ============================================

  if (validateOnChange) {
    watch(
      () => formData,
      async (newData) => {
        for (const fieldName of Object.keys(rules)) {
          if (touched.value[fieldName]) {
            await validateField(fieldName, newData[fieldName]);
          }
        }
      },
      { deep: true }
    );
  }

  // ============================================
  // RETURN PUBLIC API
  // ============================================

  return {
    // State
    errors,
    touched,
    isValidating,

    // Computed
    isValid,
    errorsList,

    // Methods
    validate,
    validateField,
    markTouched,
    getError,
    reset,

    // Helpers
    validationRules,
  };
};

export default useValidation;
