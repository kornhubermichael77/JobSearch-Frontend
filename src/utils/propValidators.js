/**
 * ============================================
 * PROP VALIDATORS - Runtime Props Validation
 * ============================================
 * 
 * Diese Validatoren überprüfen Props zur Runtime:
 * - Typ-Checks
 * - Required-Property Checks
 * - Custom Validation Logic
 * 
 * Nutzen in Components:
 * ```vue
 * <script setup>
 * const props = defineProps({
 *   company: PropValidators.company,
 *   jobs: PropValidators.arrayOfJobs,
 *   status: PropValidators.jobStatus,
 * });
 * </script>
 * ```
 * 
 * Bei Development: Custom __vueParseComponent Hook erkennt ungültige Props und zeigt Console.warn
 */

/**
 * Validator Helper: Erstelle einen Validierungs-Funktion für Props
 * 
 * Beispiel:
 * ```
 * customValidator(value, 'userName', 'string', 1, 255)
 * → true wenn Wert string mit 1-255 chars
 * → false + warning sonst
 * ```
 */
const customValidator = (value, propName, type, min = null, max = null, required = false) => {
  if (value === undefined || value === null) {
    if (required) {
      console.warn(`[PropValidator] ⚠️ Required prop missing: ${propName}`);
      return false;
    }
    return true;
  }

  if (typeof value !== type) {
    console.warn(
      `[PropValidator] ⚠️ Invalid prop type: ${propName} should be ${type}, got ${typeof value}`
    );
    return false;
  }

  if (type === 'string') {
    if (min !== null && value.length < min) {
      console.warn(`[PropValidator] ⚠️ ${propName} too short: min ${min}, got ${value.length}`);
      return false;
    }
    if (max !== null && value.length > max) {
      console.warn(`[PropValidator] ⚠️ ${propName} too long: max ${max}, got ${value.length}`);
      return false;
    }
  }

  if (type === 'number') {
    if (min !== null && value < min) {
      console.warn(`[PropValidator] ⚠️ ${propName} too small: min ${min}, got ${value}`);
      return false;
    }
    if (max !== null && value > max) {
      console.warn(`[PropValidator] ⚠️ ${propName} too large: max ${max}, got ${value}`);
      return false;
    }
  }

  return true;
};

/**
 * ============================================
 * DOMAIN VALIDATORS
 * ============================================
 */

/**
 * Company Object Validator
 */
const companyValidator = (value) => {
  if (typeof value !== 'object' || value === null) {
    return false;
  }
  if (typeof value.id !== 'number' || typeof value.name !== 'string') {
    return false;
  }
  return true;
};

/**
 * Job Object Validator
 */
const jobValidator = (value) => {
  if (typeof value !== 'object' || value === null) {
    return false;
  }
  // Minimal Job: id, source (title)
  if (typeof value.id !== 'number' || typeof value.source !== 'string') {
    return false;
  }
  return true;
};

/**
 * Timeline/Communication Object Validator
 */
const communicationValidator = (value) => {
  if (typeof value !== 'object' || value === null) {
    return false;
  }
  if (typeof value.id !== 'number' || typeof value.type !== 'string') {
    return false;
  }
  return true;
};

/**
 * Array of Companies Validator
 */
const arrayOfCompaniesValidator = (value) => {
  if (!Array.isArray(value)) {
    return false;
  }
  return value.every(company => companyValidator(company));
};

/**
 * Array of Jobs Validator
 */
const arrayOfJobsValidator = (value) => {
  if (!Array.isArray(value)) {
    return false;
  }
  return value.every(job => jobValidator(job));
};

/**
 * Array of Communications Validator
 */
const arrayOfCommunicationsValidator = (value) => {
  if (!Array.isArray(value)) {
    return false;
  }
  return value.every(comm => communicationValidator(comm));
};

/**
 * Job Status Enum Validator
 */
const jobStatusValidator = (value) => {
  if (typeof value !== 'string') {
    return false;
  }
  const validStatuses = ['OPEN', 'APPLIED', 'INTERVIEW', 'REJECTED', 'ACCEPTED'];
  return validStatuses.includes(value);
};

/**
 * Communication Type Enum Validator
 */
const communicationTypeValidator = (value) => {
  if (typeof value !== 'string') {
    return false;
  }
  const validTypes = ['MAIL', 'PHONE', 'TALK', 'TRIAL', 'INTERVIEW', 'WEBFORM'];
  return validTypes.includes(value);
};

/**
 * Communication Status Enum Validator
 */
const communicationStatusValidator = (value) => {
  if (typeof value !== 'string') {
    return false;
  }
  const validStatuses = ['OPEN', 'IN_PROGRESS', 'COMPLETED'];
  return validStatuses.includes(value);
};

/**
 * ============================================
 * EXPORT: PropValidators Object
 * ============================================
 * 
 * Usage in Components:
 * ```
 * const props = defineProps({
 *   company: PropValidators.company,
 *   jobs: PropValidators.arrayOfJobs,
 * });
 * ```
 */
export const PropValidators = {
  /**
   * Single Objects
   */
  company: {
    type: Object,
    required: true,
    validator: companyValidator,
  },
  job: {
    type: Object,
    required: false,
    validator: jobValidator,
  },
  communication: {
    type: Object,
    required: false,
    validator: communicationValidator,
  },

  /**
   * Arrays
   */
  arrayOfCompanies: {
    type: Array,
    required: true,
    validator: arrayOfCompaniesValidator,
  },
  arrayOfJobs: {
    type: Array,
    required: true,
    validator: arrayOfJobsValidator,
  },
  arrayOfCommunications: {
    type: Array,
    required: true,
    validator: arrayOfCommunicationsValidator,
  },

  /**
   * Enums
   */
  jobStatus: {
    type: String,
    required: false,
    validator: jobStatusValidator,
  },
  communicationType: {
    type: String,
    required: false,
    validator: communicationTypeValidator,
  },
  communicationStatus: {
    type: String,
    required: false,
    validator: communicationStatusValidator,
  },

  /**
   * Primitives
   */
  string: {
    type: String,
    required: true,
  },
  stringOptional: {
    type: String,
    required: false,
  },
  number: {
    type: Number,
    required: true,
  },
  numberOptional: {
    type: Number,
    required: false,
  },
  boolean: {
    type: Boolean,
    required: true,
  },
  booleanOptional: {
    type: Boolean,
    required: false,
    default: false,
  },

  /**
   * Arrays of Primitives
   */
  arrayOfStrings: {
    type: Array,
    required: false,
    validator: (value) => Array.isArray(value) && value.every(v => typeof v === 'string'),
  },
  arrayOfNumbers: {
    type: Array,
    required: false,
    validator: (value) => Array.isArray(value) && value.every(v => typeof v === 'number'),
  },

  /**
   * Objects
   */
  filters: {
    type: Object,
    required: false,
    default: () => ({}),
  },
  loadingMap: {
    type: Object,
    required: false,
    default: () => ({}),
  },
};

export default PropValidators;
