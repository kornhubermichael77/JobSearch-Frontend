/**
 * ============================================
 * ENUMS - Zentrale Definition aller Enum-Werte
 * ============================================
 * 
 * Diese Datei definiert alle Business-Enums:
 * - COMMUNICATION_TYPES: Arten von Kommunikationen
 * - JOB_STATUSES: Mögliche Job-Status (wird vom Backend geholt)
 * - COMM_STATUSES: Kommunikations-Status (wird vom Backend geholt)
 * 
 * WICHTIG: JOB_STATUSES und COMM_STATUSES werden von der API gefüllt,
 * diese hier sind nur der DEFAULT-Fallback!
 */

/**
 * COMMUNICATION_TYPES - Alle Kommunikationstypen
 * 
 * Structure: { value, label, icon }
 * - value: Backend-ID (wird verwendet für API)
 * - label: Deutsche Beschreibung (für UI)
 * - icon: Unicode-Emoji (für visuelle Info)
 * 
 * Beispiel: COMMUNICATION_TYPES.MAIL.label → "E-Mail"
 */
export const COMMUNICATION_TYPES = {
  MAIL: {
    value: 'MAIL',
    label: 'E-Mail',
    icon: '✉️',
  },
  PHONE: {
    value: 'PHONE',
    label: 'Telefonat',
    icon: '📞',
  },
  TALK: {
    value: 'TALK',
    label: 'Gespräch',
    icon: '👥',
  },
  TRIAL: {
    value: 'TRIAL',
    label: 'Praktikum/Schnuppern',
    icon: '🧪',
  },
  INTERVIEW: {
    value: 'INTERVIEW',
    label: 'Job-Interview',
    icon: '👔',
  },
  WEBFORM: {
    value: 'WEBFORM',
    label: 'Web-Bewerbung',
    icon: '🌐',
  },
};

/**
 * Konvertiere COMMUNICATION_TYPES zu einfaches Array von Values
 * Nützlich für .map() und v-for in Templates
 * 
 * Beispiel: getCommunicationTypesList() → ['MAIL', 'PHONE', 'TALK', ...]
 */
export const getCommunicationTypesList = () =>
  Object.values(COMMUNICATION_TYPES).map(type => type.value);

/**
 * JOB_STATUSES - Mögliche Job-Status
 * 
 * HINWEIS: Diese werden beim App-Start von der API gefüllt!
 * Diese hier sind nur ein Fallback-Beispiel.
 * 
 * Format: { value, label }
 * - value: Backend-ID
 * - label: Deutsche Beschreibung
 */
export const JOB_STATUSES_DEFAULT = {
  OPEN: {
    value: 'OPEN',
    label: 'Offen',
  },
  APPLIED: {
    value: 'APPLIED',
    label: 'Bewerbung gesendet',
  },
  INTERVIEW: {
    value: 'INTERVIEW',
    label: 'Interview',
  },
  REJECTED: {
    value: 'REJECTED',
    label: 'Abgelehnt',
  },
  ACCEPTED: {
    value: 'ACCEPTED',
    label: 'Angenommen',
  },
};

/**
 * COMMUNICATION_STATUSES - Status einer Kommunikation
 * 
 * HINWEIS: Diese werden beim App-Start von der API geholt!
 * Diese hier sind nur ein Fallback-Beispiel.
 */
export const COMMUNICATION_STATUSES_DEFAULT = {
  OPEN: {
    value: 'OPEN',
    label: 'Offen',
  },
  IN_PROGRESS: {
    value: 'IN_PROGRESS',
    label: 'In Bearbeitung',
  },
  COMPLETED: {
    value: 'COMPLETED',
    label: 'Abgeschlossen',
  },
};
