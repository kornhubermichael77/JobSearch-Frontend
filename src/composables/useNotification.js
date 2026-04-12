/**
 * useNotification.js - Simple Notification/Toast System
 * 
 * Nutzt einen reaktiven Store zur Verwaltung von Notifications.
 * Diese können programmatisch hinzugefügt + entfernt werden.
 * 
 * Problem: Brauchen eine zentrale Stelle um Notifications zu speichern
 * Lösung: Ein einfacher Reactive Store mit History
 * 
 * USAGE:
 * const notify = useNotification()
 * notify.success('Gespeichert!')
 * notify.warning('Achtung: Element wird editiert')
 * notify.error('Fehler beim Speichern')
 */

import { reactive, ref } from 'vue';

/**
 * State für alle aktiven Notifications
 */
const notificationState = reactive({
  items: [],  // Array von { id, type, message, timeout }
});

let notificationIdCounter = 0;

/**
 * useNotification() Composable
 * Wird in Komponenten importiert und genutzt
 */
export function useNotification() {
  /**
   * Zeige eine Notification für X Sekunden
   * @param {string} type - 'success' | 'warning' | 'error' | 'info'
   * @param {string} message - Anzuzeigende Nachricht
   * @param {number} duration - Wie lange sichtbar in ms (0 = manually dismiss)
   */
  const showNotification = (type, message, duration = 5000) => {
    const id = ++notificationIdCounter;
    
    const notification = {
      id,
      type,  // success, warning, error, info
      message,
    };

    notificationState.items.push(notification);

    // Auto-remove nach duration
    if (duration > 0) {
      setTimeout(() => {
        removeNotification(id);
      }, duration);
    }

    return id;
  };

  /**
   * Entferne eine Notification
   */
  const removeNotification = (id) => {
    const index = notificationState.items.findIndex(n => n.id === id);
    if (index !== -1) {
      notificationState.items.splice(index, 1);
    }
  };

  /**
   * Convenience Methods
   */
  const success = (message, duration = 5000) => showNotification('success', message, duration);
  const warning = (message, duration = 5000) => showNotification('warning', message, duration);
  const error = (message, duration = 7000) => showNotification('error', message, duration);  // Länger für Fehler
  const info = (message, duration = 5000) => showNotification('info', message, duration);

  return {
    notificationState,
    showNotification,
    removeNotification,
    success,
    warning,
    error,
    info,
  };
}

/**
 * Singleton für globale Nutzung
 * (Z.B. aus Server-Fehlern oder Global Events)
 */
let globalNotify = null;

export function getGlobalNotification() {
  if (!globalNotify) {
    globalNotify = useNotification();
  }
  return globalNotify;
}
