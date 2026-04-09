/**
 * ============================================
 * FILTER LABELS - UI-Labels für Filter-Selects
 * ============================================
 * 
 * Diese Datei definiert die Anzeige von Filtern in der Timeline:
 * - Icons (Emojis)
 * - Placeholder-Text
 * - Titel
 * 
 * Format:
 * {
 *   icon: string (Emoji oder Unicode)
 *   placeholder: string (Text im Select wenn nichts ausgewählt)
 *   label: string (optional - Label oberhalb)
 *   tooltip: string (optional - Hover-Text)
 * }
 */

export const FILTER_LABELS = {
  /**
   * Person Filter - nach Ansprechpartner filtern
   */
  person: {
    icon: '👤',
    placeholder: 'Person...',
    label: 'Nach Person filtern',
    tooltip: 'Zeige nur Kommunikationen mit dieser Person',
  },

  /**
   * Type Filter - nach Kommunikationstyp filtern
   */
  type: {
    icon: '📞',
    placeholder: 'Typ...',
    label: 'Nach Typ filtern',
    tooltip: 'Nur MAIL, PHONE, INTERVIEW etc.',
  },

  /**
   * Status Filter - nach Kommunikationsstatus filtern
   */
  status: {
    icon: '✓',
    placeholder: 'Status...',
    label: 'Nach Status filtern',
    tooltip: 'OPEN, IN_PROGRESS, COMPLETED, ...',
  },

  /**
   * From Date Filter - ab Datum filtern
   */
  fromDate: {
    icon: '📅',
    placeholder: 'Ab Datum...',
    label: 'Ab Datum filtern',
    tooltip: 'Zeige Kommunikationen ab diesem Datum',
  },

  /**
   * Global Filter Labels (für FilterBar oben)
   */
  global: {
    /**
     * Company Filter - nach Firma wählen
     */
    company: {
      icon: '🏢',
      placeholder: 'Firma auswählen...',
      label: 'Firma',
    },

    /**
     * Job Filter - nach Job wählen
     */
    job: {
      icon: '💼',
      placeholder: 'Job auswählen...',
      label: 'Job',
    },

    /**
     * Job Status Filter - nach Job-Status filtern
     */
    jobStatus: {
      icon: '📊',
      placeholder: 'Job-Status...',
      label: 'Job-Status',
    },
  },
};

/**
 * Helper: Hole Icon + Placeholder zusammen
 * Beispiel: getFilterPlaceholder('person') → '👤 Person...'
 */
export const getFilterPlaceholder = (filterKey) => {
  const config = FILTER_LABELS[filterKey] || FILTER_LABELS.global[filterKey];
  if (!config) return filterKey;

  return `${config.icon} ${config.placeholder}`;
};

/**
 * Helper: Hole nur das Icon
 * Beispiel: getFilterIcon('type') → '📞'
 */
export const getFilterIcon = (filterKey) => {
  const config = FILTER_LABELS[filterKey] || FILTER_LABELS.global[filterKey];
  return config?.icon || '';
};

/**
 * Helper: Hole nur den Placeholder-Text
 * Beispiel: getFilterText('status') → 'Status...'
 */
export const getFilterText = (filterKey) => {
  const config = FILTER_LABELS[filterKey] || FILTER_LABELS.global[filterKey];
  return config?.placeholder || '';
};
