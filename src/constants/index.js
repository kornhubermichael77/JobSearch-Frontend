/**
 * ============================================
 * CONSTANTS INDEX - Zentral Export alle
 * ============================================
 * 
 * Diese Datei vereinfacht Imports:
 * 
 * ❌ Statt:
 * import { COMMUNICATION_TYPES } from '@/constants/enums.js';
 * import { VALIDATION_RULES } from '@/constants/validation.js';
 * import { FILTER_LABELS } from '@/constants/filterLabels.js';
 * 
 * ✅ Einfach:
 * import { COMMUNICATION_TYPES, VALIDATION_RULES, FILTER_LABELS } from '@/constants';
 */

// Enums
export {
  COMMUNICATION_TYPES,
  getCommunicationTypesList,
  JOB_STATUSES_DEFAULT,
  COMMUNICATION_STATUSES_DEFAULT,
} from './enums.js';

// Validation Rules
export {
  VALIDATION_RULES,
  validateField,
  getMaxLength,
} from './validation.js';

// Filter Labels
export {
  FILTER_LABELS,
  getFilterPlaceholder,
  getFilterIcon,
  getFilterText,
} from './filterLabels.js';
