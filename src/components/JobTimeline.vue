<script setup>
/**
 * ============================================
 * JobTimeline.vue
 * ============================================
 * 
 * WAS MACHT DIESE KOMPONENTE?
 * Diese Komponente kombiniert TimelineFilterPanel + CommunicationsList 
 * für einen Job. Sie ist quasi der "Kommunikations-Container" innerhalb 
 * eines Jobs. Sie managed die Filter und zeigt die gefilterten 
 * Kommunikationen an.
 * 
 * WANN WIRD SIE EINGESETZT?
 * - Innerhalb eines expandierten Jobs (Level 3 in der Hierarchie)
 * - Nur sichtbar wenn Nutzer auf "Kommunikationen" klickt
 * - Mit Filter Panel oben, Kommunikations-Liste darunter
 * - Loading State während Daten vom Backend kommen
 * 
 * PROPS:
 * - jobId: Number - Der Job zu dem diese Timeline gehört
 * - timelineData: Object - { content: [], currentPage, pageable... } vom Backend
 * - isLoading: Boolean - Zeigt Loading State
 * - availablePeople: String[] - Für Filter
 * - communicationTypes: String[] - Für Filter
 * - communicationStatuses: String[] - Für Filter
 * 
 * EMIT:
 * - load-page: Neue Seite laden (forwarded to Parent)
 * - update: Communication aktualisiert (forwarded)
 * - delete: Communication gelöscht (forwarded)
 */

import { ref, computed } from 'vue';
import TimelineFilterPanel from './TimelineFilterPanel.vue';
import CommunicationsList from './CommunicationsList.vue';
import { createLogger } from '@/utils/logger.js';

const log = createLogger('[JobTimeline]');

const props = defineProps({
  jobId: {
    type: Number,
    required: true,
  },
  timelineData: {
    type: Object,
    default: () => ({ content: [], currentPage: 0, pageable: {} }),
  },
  isLoading: {
    type: Boolean,
    default: false,
  },
  availablePeople: {
    type: Array,
    default: () => [],
  },
  communicationTypes: {
    type: Array,
    default: () => [],
  },
  communicationStatuses: {
    type: Array,
    default: () => [],
  },
});

const emit = defineEmits(['load-page', 'update', 'delete']);

/**
 * Lokale Filter State für diese Timeline
 */
const timelineFilters = ref({
  person: null,
  type: null,
  status: null,
  fromDate: null,
});

/**
 * Gefilterte Kommunikationen - berechnet aus timelineData basierend auf Filters
 */
const filteredCommunications = computed(() => {
  if (!props.timelineData?.content) return [];
  
  let filtered = props.timelineData.content;

  if (timelineFilters.value.person) {
    filtered = filtered.filter(c => c.person === timelineFilters.value.person);
  }
  if (timelineFilters.value.type) {
    filtered = filtered.filter(c => c.type === timelineFilters.value.type);
  }
  if (timelineFilters.value.status) {
    filtered = filtered.filter(c => c.status === timelineFilters.value.status);
  }
  if (timelineFilters.value.fromDate) {
    filtered = filtered.filter(c => 
      new Date(c.date) >= new Date(timelineFilters.value.fromDate)
    );
  }

  log.debug(`Gefiltert: ${filtered.length} von ${props.timelineData.content.length} Kommunikationen`, {
    filters: timelineFilters.value
  });

  return filtered;
});

const availablePeopleForTimeline = computed(() => {
  if (!Array.isArray(props.timelineData?.content)) return [];

  const people = new Set();

  props.timelineData.content.forEach((communication) => {
    if (communication?.person) {
      people.add(communication.person);
    }
  });

  return Array.from(people).sort((a, b) => a.localeCompare(b, 'de'));
});

/**
 * Pagination Info
 */
const totalPages = computed(() => {
  return props.timelineData?.pageable?.totalPages || 1;
});

const handleFilterChange = (newFilters) => {
  timelineFilters.value = newFilters;
};

const handleResetFilters = () => {
  timelineFilters.value = {
    person: null,
    type: null,
    status: null,
    fromDate: null,
  };
};

const handleNextPage = () => {
  const nextPage = (props.timelineData?.currentPage || 0) + 1;
  if (nextPage < totalPages.value) {
    emit('load-page', nextPage);
  }
};

const handlePrevPage = () => {
  const prevPage = (props.timelineData?.currentPage || 0) - 1;
  if (prevPage >= 0) {
    emit('load-page', prevPage);
  }
};

const handleCreateCommunication = (newCommunication) => {
  if (!props.timelineData) {
    return;
  }

  if (!Array.isArray(props.timelineData.content)) {
    props.timelineData.content = [];
  }

  props.timelineData.content.unshift(newCommunication);
};
</script>

<template>
  <div class="job-timeline">
    <!-- Filter Panel -->
    <TimelineFilterPanel
      :communication-filters="timelineFilters"
      :available-people="availablePeopleForTimeline"
      :communication-types="communicationTypes"
      :communication-statuses="communicationStatuses"
      @update:filters="handleFilterChange"
      @reset-filters="handleResetFilters"
    />

    <!-- Communications List -->
    <CommunicationsList
      :communications="filteredCommunications"
      :is-loading="isLoading"
      :current-page="timelineData?.currentPage || 0"
      :total-pages="totalPages"
      :communication-types="communicationTypes"
      :communication-statuses="communicationStatuses"
      :job-id="jobId"
      @next-page="handleNextPage"
      @prev-page="handlePrevPage"
      @create="handleCreateCommunication"
      @update="$emit('update', $event)"
      @delete="$emit('delete', $event)"
    />
  </div>
</template>

<style scoped>
.job-timeline {
  padding: 1rem;
  background: #d4d0d0;
  border-left: 0px solid #667eea;
  border-radius: 4px;
}
</style>
