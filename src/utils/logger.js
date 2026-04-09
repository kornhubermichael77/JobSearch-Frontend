/**
 * Logger Utility - zentralisierte Logging-Funktion
 * 
 * In DEVELOPMENT: Logs werden angezeigt (console.log)
 * In PRODUCTION: Logs werden NICHT angezeigt (optimiert für Performance & Sicherheit)
 * 
 * Warn & Error werden IMMER angezeigt (unabhängig von NODE_ENV)
 */

const isDevelopment = process.env.NODE_ENV === 'development';

/**
 * Erstelle einen Logger für eine spezifische Komponente/Datei
 * 
 * Beispiel:
 * const log = createLogger('[HierarchicalDataTree]');
 * log.debug('Filter geändert:', { jobId, status });  // Nur in Development
 * log.warn('⚠️ Props.companies nicht verfügbar');     // Immer
 * log.error('❌ Fehler beim Speichern:', err);        // Immer
 */
export const createLogger = (namespace) => ({
  /**
   * debug(message, data?) - Nur in DEVELOPMENT angezeigt
   * In Production wird diese Zeile komplett ignoriert
   */
  debug: (message, data) => {
    if (isDevelopment) {
      if (data) {
        console.log(`${namespace} ${message}`, data);
      } else {
        console.log(`${namespace} ${message}`);
      }
    }
  },

  /**
   * warn(message, data?) - IMMER angezeigt (Development & Production)
   * Für wichtige Warnungen die User wissen müssen
   */
  warn: (message, data) => {
    if (data) {
      console.warn(`${namespace} ${message}`, data);
    } else {
      console.warn(`${namespace} ${message}`);
    }
  },

  /**
   * error(message, err?) - IMMER angezeigt (Development & Production)
   * Für Fehler die User oder Developer wissen müssen
   */
  error: (message, err) => {
    if (err) {
      console.error(`${namespace} ${message}`, err);
    } else {
      console.error(`${namespace} ${message}`);
    }
  },

  /**
   * info(message, data?) - Wichtige Informationen (optional)
   * Für Business-relevante Meldungen
   */
  info: (message, data) => {
    if (isDevelopment) {
      if (data) {
        console.info(`${namespace} ${message}`, data);
      } else {
        console.info(`${namespace} ${message}`);
      }
    }
  }
});
