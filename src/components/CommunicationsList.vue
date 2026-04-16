<script setup>
/**
 * ============================================
 * CommunicationsList.vue
 * ============================================
 */

import { computed, onMounted, onUnmounted, ref } from 'vue';
import TimelineItem from './TimelineItem.vue';
import { createLogger } from '@/utils/logger.js';
import { useEditorConflict } from '@/composables/useEditorConflict.js';
import { COMMUNICATION_TYPES } from '@/constants';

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
  communicationTypes: {
    type: Array,
    default: () => [],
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

const editorConflict = useEditorConflict();
const createElementId = `communication-create-${props.jobId}`;

const expandedCommunications = ref(new Set());
const creatingCommunicationMode = ref(false);
const creatingCommunicationType = ref(null);
const showCreateDropdown = ref(false);
const createDropdownRef = ref(null);

const communicationTypeOptions = computed(() => {
  return props.communicationTypes.map(typeValue => {
    const typeConfig = COMMUNICATION_TYPES[typeValue];
    if (typeConfig) {
      return {
        value: typeValue,
        label: typeConfig.label,
        icon: typeConfig.icon,
      };
    }

    return {
      value: typeValue,
      label: typeValue,
      icon: '+',
    };
  });
});

const toggleCommunication = (commId) => {
  if (expandedCommunications.value.has(commId)) {
    expandedCommunications.value.delete(commId);
  } else {
    expandedCommunications.value.add(commId);
  }
};

const handleStartCreate = (type) => {
  if (editorConflict.canStartEdit(createElementId)) {
    creatingCommunicationType.value = type;
    creatingCommunicationMode.value = true;
    showCreateDropdown.value = false;
  }
};

const handleCancelCreate = () => {
  creatingCommunicationMode.value = false;
  creatingCommunicationType.value = null;
  editorConflict.stopEdit(createElementId);
};

const handleCommunicationCreated = (newCommunication) => {
  creatingCommunicationMode.value = false;
  creatingCommunicationType.value = null;
  editorConflict.stopEdit(createElementId);
  emit('create', newCommunication);
  log.debug('Neue Kommunikation erstellt:', newCommunication);
};

const handleClickOutside = (event) => {
  if (createDropdownRef.value && !createDropdownRef.value.contains(event.target)) {
    showCreateDropdown.value = false;
  }
};

const canGoPrev = () => props.currentPage > 0;
const canGoNext = () => props.currentPage < props.totalPages - 1;

onMounted(() => {
  document.addEventListener('click', handleClickOutside);
});

onUnmounted(() => {
  document.removeEventListener('click', handleClickOutside);
});
</script>

<template>
  <div class="communications-list">
    <div v-if="isLoading" class="text-center py-3">
      <span class="spinner-border spinner-border-sm me-2"></span>
      Lade Kommunikationen...
    </div>

    <div v-else-if="communications.length > 0" class="communications-container">
      <TimelineItem
        v-for="comm in communications"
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

    <div v-else class="empty-state">
      <p class="text-muted">Keine Kommunikationen gefunden</p>
    </div>

    <div v-if="creatingCommunicationMode" class="create-communication-container">
      <TimelineItem
        :communication="null"
        :is-expanded="true"
        :job-id="jobId"
        :communication-type="creatingCommunicationType"
        :communication-statuses="communicationStatuses"
        mode="create"
        @update="handleCommunicationCreated"
        @delete="handleCancelCreate"
      />
    </div>

    <div v-else ref="createDropdownRef" class="create-communication-button mt-2">
      <div class="dropdown create-communication-dropdown">
        <button
          class="btn btn-sm btn-info dropdown-toggle communication-create-btn"
          type="button"
          @click="showCreateDropdown = !showCreateDropdown"
          :aria-expanded="showCreateDropdown"
        >
          + Neue Kommunikation
        </button>
        <ul class="dropdown-menu" :class="{ show: showCreateDropdown }">
          <li v-for="type in communicationTypeOptions" :key="type.value">
            <button
              type="button"
              class="dropdown-item"
              @click="handleStartCreate(type.value)"
            >
              {{ type.icon }} {{ type.label }}
            </button>
          </li>
        </ul>
      </div>
    </div>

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
  background-color: #8e949b;
  color: #ffffff;
  border-color: #8e949b;
}

.communication-create-btn:hover:not(:disabled) {
  background-color: #7d838a;
  border-color: #757b81;
}

.create-communication-dropdown {
  position: relative;
  display: inline-block;
  z-index: 1100;
}

.create-communication-dropdown .dropdown-menu {
  display: none;
  position: absolute;
  top: 100%;
  left: 0;
  z-index: 1101;
  min-width: 14rem;
  margin-top: 0.25rem;
  padding: 0.25rem 0;
  border: 1px solid #c98d74;
  border-radius: 0.375rem;
  background-color: #f7f4ee;
  box-shadow: 0 0.5rem 1rem rgba(0, 0, 0, 0.15);
}

.create-communication-dropdown .dropdown-menu.show {
  display: block;
}

.create-communication-dropdown .dropdown-item {
  width: 100%;
  border: 0;
  background: transparent;
  color: #3f3029;
  text-align: left;
  padding: 0.5rem 0.75rem;
}

.create-communication-dropdown .dropdown-item:hover,
.create-communication-dropdown .dropdown-item:focus {
  background-color: #ead9d0;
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
