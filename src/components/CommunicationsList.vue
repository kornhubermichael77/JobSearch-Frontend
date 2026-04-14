<script setup>
/**
 * ============================================
 * CommunicationsList.vue
 * ============================================
 * 
 * WAS MACHT DIESE KOMPONENTE?
 * Diese Komponente zeigt eine Liste von Kommunikationen (Mails, Anrufe, etc.) 
 * für einen Job an. Sie iteriert durch alle Kommunikationen und zeigt für jede 
 * ein TimelineItem an. Sie verwaltet auch die Expand/Collapse States für 
 * einzelne Kommunikationen.
 * 
 * WANN WIRD SIE EINGESETZT?
 * - Innerhalb eines expandierten Jobs
 * - Nach der TimelineFilterPanel (shows filtered results)
 * - Mit Pagination (Next/Prev Buttons wenn mehrere Seiten)
 * - Loading State wenn noch am Daten laden
 * 
 * PROPS:
 * - communications: Object[] - Array von Kommunikationen zum Anzeigen
 * - isLoading: Boolean - Zeigt Loading Spinner wenn true
 * - currentPage: Number - Aktuelle Seite der Pagination
 * - totalPages: Number - Gesamte Pagtes (from Backend)
 * - communicationStatuses: String[] - Verfügbare Status für Editing
 * 
 * EMIT:
 * - next-page: User klickt "Nächste" Button
 * - prev-page: User klickt "Vorherige" Button
 * - update: Wenn Kommunikation bearbeitet wurde
 * - delete: Wenn Kommunikation gelöscht wurde
 */

import { ref } from 'vue';
import TimelineItem from './TimelineItem.vue';
import { createLogger } from '@/utils/logger.js';
import { useEditorConflict } from '@/composables/useEditorConflict.js';  // 🔒 Single-edit: Blockieren wenn anderes Element editiert wird

const log = createLogger('[CommunicationsList]');

const props = defineProps({
  communications: {
    type: Array,
    default: () => [],
  },
  isLoading: {
    type: Boolean,
    default: false,
  },
  currentPage: {
    type: Number,
    default: 0,
  },
  totalPages: {
    type: Number,
    default: 1,
  },
  communicationStatuses: {
    type: Array,
    default: () => [],
  },
  jobId: {
    type: Number,
    required: true,
  },
});

const emit = defineEmits(['next-page', 'prev-page', 'update', 'delete', 'create']);

// 🔒 SINGLE-EDIT LOGIC: Editor Conflict Management
const editorConflict = useEditorConflict();

/**
 * Konstruiere eindeutige Editor-ID für das Create-Form
 * Format: "communication-create-{jobId}" da wir nur 1 Create-Form pro Job haben
 */
const createElementId = `communication-create-${props.jobId}`;

/**
 * State für Expand/Collapse einzelner Kommunikationen
 */
const expandedCommunications = ref(new Set());
const creatingCommunicationMode = ref(false);

const toggleCommunication = (commId) => {
  if (expandedCommunications.value.has(commId)) {
    expandedCommunications.value.delete(commId);
  } else {
    expandedCommunications.value.add(commId);
  }
};

const handleStartCreate = () => {
  // 🔒 PRÜFUNG: Darf neue Kommunikation erstellt werden?
  if (editorConflict.canStartEdit(createElementId)) {
    creatingCommunicationMode.value = true;  // ✅ OK - Create-Mode aktivieren
  }
  // ❌ Wenn nicht: useEditorConflict zeigt Notification
};

const handleCancelCreate = () => {
  creatingCommunicationMode.value = false;
  // 🔒 CLEANUP: Editor-Konflikt-State aufräumen nach Cancel
  editorConflict.stopEdit(createElementId);
};

const handleCommunicationCreated = (newCommunication) => {
  creatingCommunicationMode.value = false;
  // 🔒 CLEANUP: Editor-Konflikt-State aufräumen nach erfolgreichem Create
  editorConflict.stopEdit(createElementId);
  emit('create', newCommunication);
  log.debug('Neue Kommunikation erstellt:', newCommunication);
};

/**
 * Pagination Helpers
 */
const canGoPrev = () => props.currentPage > 0;
const canGoNext = () => props.currentPage < props.totalPages - 1;
</script>

<template>
  <div class="communications-list">
    <!-- Loading State -->
    <div v-if="isLoading" class="text-center py-3">
      <span class="spinner-border spinner-border-sm me-2"></span>
      Lade Kommunikationen...
    </div>

    <!-- Communications Items -->
    <div v-else-if="communications.length > 0" class="communications-container">
      <TimelineItem
        v-for="(comm, idx) in communications"
        :key="comm.id"
        :communication="comm"
        :is-expanded="expandedCommunications.has(comm.id)"
        :job-id="jobId"
        :communication-statuses="communicationStatuses"
        mode="edit"
        @toggle="toggleCommunication(comm.id)"
        @update="$emit('update', $event)"
        @delete="$emit('delete', $event)"
      />
    </div>

    <!-- Empty State -->
    <div v-else class="empty-state">
      <p class="text-muted">Keine Kommunikationen gefunden</p>
    </div>

    <!-- Create Communication Form (wenn aktiv) -->
    <div v-if="creatingCommunicationMode" class="create-communication-container">
      <TimelineItem
        :communication="null"
        :is-expanded="true"
        :job-id="jobId"
        :communication-statuses="communicationStatuses"
        mode="create"
        @update="handleCommunicationCreated"
        @delete="handleCancelCreate"
      />
    </div>

    <!-- Create Button (nur wenn nicht gerade eine erstellt wird) -->
    <div v-else class="create-communication-button mt-2">
        <button
          class="btn btn-sm btn-info communication-create-btn"
          @click="handleStartCreate"
        >
          ➕ Neue Kommunikation erstellen
        </button>
    </div>

    <!-- Pagination Controls -->
    <div v-if="totalPages > 1" class="pagination-controls mt-2">
      <button
        class="btn btn-sm btn-outline-secondary"
        :disabled="!canGoPrev()"
        @click="$emit('prev-page')"
      >
        ← Vorherige
      </button>
      <span class="mx-2 small text-muted">
        Seite {{ currentPage + 1 }} von {{ totalPages }}
      </span>
      <button
        class="btn btn-sm btn-outline-secondary"
        :disabled="!canGoNext()"
        @click="$emit('next-page')"
      >
        Nächste →
      </button>
    </div>
  </div>
</template>

<style scoped>
.communications-list {
  margin-top: 1rem;
}

.communication-create-btn {
  background-color: #c98d74;
  color: #fffaf6;
  border-color: #c98d74;
}

.communication-create-btn:hover:not(:disabled) {
  background-color: #b67b63;
  border-color: #ad725b;
}

.communications-container {
  display: flex;
  flex-direction: column;
  gap: 0.5rem;
}

.empty-state {
  padding: 2rem 1rem;
  text-align: center;
  background: #f8f9fa;
  border-radius: 4px;
}

.pagination-controls {
  display: flex;
  justify-content: center;
  align-items: center;
  gap: 1rem;
  padding: 1rem 0;
  border-top: 1px solid #dee2e6;
  margin-top: 1rem;
}
</style>
