/**
 * useEditorConflict.js - Central Editor Conflict Management
 * 
 * Prüft ob ein Element in Edit/Create-Mode gehen darf
 * und zeigt Notifications wenn es nicht geht.
 * 
 * USAGE in Komponenten:
 * 
 * import { useEditorConflict } from '@/composables/useEditorConflict.js'
 * 
 * const editorConflict = useEditorConflict()
 * 
 * // Bevor Form in Edit-Mode geht:
 * if (editorConflict.canStartEdit(elementId)) {
 *   form.startEdit()  // OK - Fortfahren
 * }
 * // Bei Speichern/Abbrechen:
 * editorConflict.stopEdit(elementId)
 */

import { useAppStore } from '@/stores/appStore.js';
import { useNotification } from '@/composables/useNotification.js';
import { createLogger } from '@/utils/logger.js';

const log = createLogger('[useEditorConflict]');

export function useEditorConflict() {
  const store = useAppStore();
  const notify = useNotification();

  /**
   * Versuche ein Element in Edit/Create-Mode zu setzen
   * Gibt true zurück wenn OK, false wenn konflikt
   * 
   * Format elementId: "company-5-edit", "address-20-create", etc.
   */
  const canStartEdit = (elementId, displayName = 'Element') => {
    if (!store.startEditingElement(elementId)) {
      // ❌ Konflikt: Anderes Element ist gerade aktiv
      const activeId = store.getters.getActiveEditorId.value;
      log.warn(`🚫 Konflikt: ${elementId} kann nicht editiert werden, weil ${activeId} aktiv ist`);
      
      // Zeige User-Nachricht
      notify.warning(`⚠️ Bitte speichern oder verwerfen Sie zunächst die laufende Änderung`, 6000);
      
      return false;
    }

    log.debug(`✅ Element kann editiert werden: ${elementId}`);
    return true;  // ✅ OK
  };

  /**
   * Beende das Editieren eines Elements
   * (Aufgerufen von onSave() oder onCancel() in den Komponenten)
   */
  const stopEdit = (elementId) => {
    store.stopEditingElement(elementId);
    log.debug(`✅ Editor beendet: ${elementId}`);
  };

  /**
   * Erzwinge das Beenden aller aktiven Edits
   * (Z.B. wenn Komponente unmountet wird)
   */
  const forceStop = () => {
    const previousId = store.forceStopAllEditing();
    if (previousId) {
      log.warn(`⚠️ Editieren erzwungen beendet: ${previousId}`);
    }
  };

  return {
    canStartEdit,
    stopEdit,
    forceStop,
  };
}
