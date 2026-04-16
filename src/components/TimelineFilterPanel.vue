<script setup>
/**
 * ============================================
 * TimelineFilterPanel.vue
 * ============================================
 * 
 * WAS MACHT DIESE KOMPONENTE?
 * Diese Komponente zeigt die Filter-Controls für eine Kommunikations-Timeline.
 * Sie erlaubt dem User nach Person, Typ, Status und Datum zu filtern.
 * Die Filters werden live angewendet - keine Buttons nötig!
 * 
 * WANN WIRD SIE EINGESETZT?
 * - Oben in jeder Timeline (für jeden Job)
 * - Person, Typ, Status, Datum Dropdowns/Inputs
 * - Mit einem "Clear" Button um alle Filter zu resetten
 * - Nur sichtbar wenn Timeline geladen ist (nicht beim Loading)
 * 
 * PROPS:
 * - communicationFilters: { person, type, status, fromDate } - aktuelle Filter
 * - availablePeople: String[] - Liste von Personen zum Filtern
 * - communicationTypes: String[] - Liste von Comm-Typen (MAIL, PHONE, etc.)
 * - communicationStatuses: String[] - Liste von Status (OPEN, COMPLETED, etc.)
 * 
 * EMIT:
 * - update:filters: Wenn ein Filter geändert wird
 * - reset-filters: Wenn alle Filter gelöscht werden
 */

import { computed } from 'vue';
import { createLogger } from '@/utils/logger.js';
import { FILTER_LABELS } from '@/constants';
import { COMMUNICATION_TYPES } from '@/constants';

const log = createLogger('[TimelineFilterPanel]');

const props = defineProps({
  communicationFilters: {
    type: Object,
    default: () => ({ person: null, type: null, status: null, fromDate: null }),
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

const emit = defineEmits(['update:filters', 'reset-filters']);

/**
 * Hilfsfunktion: Kommunikations-Types mit Icons formatieren
 */
const communicationTypesWithLabels = computed(() => {
  return props.communicationTypes.map(typeValue => {
    const typeConfig = COMMUNICATION_TYPES[typeValue];
    if (typeConfig) {
      return {
        value: typeValue,
        label: `${typeConfig.icon} ${typeConfig.label}`,
        icon: typeConfig.icon
      };
    }
    return { value: typeValue, label: typeValue, icon: '🔧' };
  });
});

/**
 * Update Filter wenn Benutzer ändert
 */
const setFilter = (filterName, value) => {
  const newFilters = { ...props.communicationFilters, [filterName]: value || null };
  emit('update:filters', newFilters);
  log.debug(`Filter geändert: ${filterName} = ${value}`);
};

/**
 * Prüfe ob ein Filter aktiv ist
 */
const hasActiveFilter = computed(() => {
  return Object.values(props.communicationFilters).some(v => v !== null && v !== undefined && v !== '');
});
</script>

<template>
  <div class="timeline-filter-panel">
    <div class="filter-group">
      <!-- 👤 Person Filter -->
      <select 
        class="form-select form-select-sm"
        :value="communicationFilters.person || ''"
        :placeholder="FILTER_LABELS.person.placeholder"
        @change="setFilter('person', $event.target.value)"
        title="Nach Person filtern"
      >
        <option value="">{{ FILTER_LABELS.person.icon }} {{ FILTER_LABELS.person.placeholder }}</option>
        <option v-for="person in availablePeople" :key="person" :value="person">
          {{ person }}
        </option>
      </select>

      <!-- 💬 Communication Type Filter -->
      <select 
        class="form-select form-select-sm"
        :value="communicationFilters.type || ''"
        :placeholder="FILTER_LABELS.type.placeholder"
        @change="setFilter('type', $event.target.value)"
        title="Nach Kommunikationstyp filtern"
      >
        <option value="">{{ FILTER_LABELS.type.icon }} {{ FILTER_LABELS.type.placeholder }}</option>
        <option v-for="type in communicationTypesWithLabels" :key="type.value" :value="type.value">
          {{ type.label }}
        </option>
      </select>

      <!-- ✓ Communication Status Filter -->
      <select 
        class="form-select form-select-sm"
        :value="communicationFilters.status || ''"
        :placeholder="FILTER_LABELS.status.placeholder"
        @change="setFilter('status', $event.target.value)"
        title="Nach Status filtern"
      >
        <option value="">{{ FILTER_LABELS.status.icon }} {{ FILTER_LABELS.status.placeholder }}</option>
        <option v-for="status in communicationStatuses" :key="status" :value="status">
          {{ status }}
        </option>
      </select>

      <!-- 📅 From Date Filter -->
      <input 
        type="date"
        class="form-control form-control-sm"
        :value="communicationFilters.fromDate || ''"
        @change="setFilter('fromDate', $event.target.value)"
        title="Ab Datum filtern"
      />

      <!-- 🔄 Reset Button (nur wenn Filter aktiv) -->
      <button
        v-if="hasActiveFilter"
        class="btn btn-sm btn-outline-secondary"
        @click="$emit('reset-filters')"
        title="Alle Filter löschen"
      >
        🔄 Löschen
      </button>
    </div>
  </div>
</template>

<style scoped>
.timeline-filter-panel {
  background: #f8f9fa;
  border-radius: 4px;
  border: 1px solid rgb(122, 122, 122);
  padding: 0.75rem;
  margin-bottom: 1rem;
}

.filter-group {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(140px, 1fr));
  gap: 0.5rem;
  align-items: flex-end;
}

.btn-outline-secondary {
  white-space: nowrap;
}
</style>
