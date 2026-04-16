<script setup>
/**
 * AddressItem.vue - Eine einzelne Adresse (für Company oder Job)
 * 
 * Features:
 * - View Mode: Anzeige aller Adressfelder
 * - Edit Mode: Inline Editing mit Save/Discard
 * - Create Mode: Leere Felder mit Defaults, wird aus DOM entfernt bei Discard
 * - Expand/Collapse
 * - Delete mit Bestätigung
 * - Time Picker für traveltime (HH:MM only)
 * - Distance mit 2 Dezimalstellen
 * - Headquarter Boolean Checkbox
 */

import { ref, computed, watch } from 'vue';
import { addressApi, jobApi } from '@/services/api.js';
import { useForm } from '@/composables/useForm.js';
import { createLogger } from '@/utils/logger.js';
import { useEditorConflict } from '@/composables/useEditorConflict.js';  // 🔒 Single-edit: Blockieren wenn anderes Element editiert wird
import { PropValidators } from '@/utils/propValidators.js';

const log = createLogger('[AddressItem]');

const props = defineProps({
  address: {
    type: Object,
    default: null,  // null für create-mode
  },
  parentType: {
    type: String,
    enum: ['company', 'job', 'user'],
    required: true,
  },
  parentId: PropValidators.numberOptional,
  isExpanded: PropValidators.booleanOptional,
  mode: {
    type: String,
    enum: ['view', 'edit', 'create'],
    default: 'view',
  },
  userAddressMode: PropValidators.booleanOptional,  // true = User-Adresse (nur 5 Felder), false/undefined = Company/Job-Adresse (8 Felder)
});

const emit = defineEmits(['toggle', 'update', 'delete']);

// 🔒 SINGLE-EDIT LOGIC: Editor Conflict Management
const editorConflict = useEditorConflict();

/**
 * Konstruiere eindeutige Editor-ID für diese Adresse
 * Format: "address-{id}-edit" oder "address-create-{parentId}" für neue
 */
const elementId = computed(() => {
  if (props.address?.id) {
    return `address-${props.address.id}-edit`;
  }
  // Für Create-Mode: Nutze parentType + parentId als Fallback
  return `address-create-${props.parentType}-${props.parentId}`;
});

/**
 * Safe wrapper um startEdit - prüft Konflikte vorher
 * Wird aufgerufen von Edit-Button im Template
 * 🔒 Wenn anderes Element editiert wird: Notification + Block
 */
const safeStartEdit = () => {
  if (editorConflict.canStartEdit(elementId.value)) {
    form.startEdit();  // ✅ OK - InEdit-Mode gehen
  }
  // ❌ Wenn nicht: useEditorConflict zeigt Notification
};

// Address form fields
// Bei userAddressMode: nur 5 Felder (nicht traveltime, headquarter, distance)
const addressFields = props.userAddressMode 
  ? ['street', 'number', 'postcode', 'city', 'country']
  : ['street', 'number', 'postcode', 'city', 'country', 'traveltime', 'headquarter', 'distance'];

// Initialize useForm composable
const formRef = ref(null);
const form = useForm({
  initialMode: props.mode,
  initialData: props.address,
  fields: addressFields,
  scrollRef: formRef,
  validate: (data) => {
    // Keine erforderlichen Felder
    // Aber für Company/Job-Adressen: Distance sollte zwischen 0-999.99 sein
    if (!props.userAddressMode && data.distance != null && (data.distance < 0 || data.distance > 999.99)) {
      return { isValid: false, errors: ['Distance muss zwischen 0 und 999.99 liegen'] };
    }
    return { isValid: true, errors: null };
  },
  onSave: async (formData, currentMode) => {
    try {
      // Basis-Payload (nur Address-Felder, laut CreateAddressRequest DTO)
      const payload = {
        street: formData.street?.trim() || null,
        number: formData.number?.trim() || null,
        postcode: formData.postcode?.trim() || null,
        city: formData.city?.trim() || null,
        country: formData.country?.trim() || null,
      };

      // Zusätzliche Felder nur für Company/Job-Adressen (nicht für User-Adressen)
      if (!props.userAddressMode) {
        payload.traveltime = formData.traveltime ? `1970-01-01T${formData.traveltime}:00` : null;
        payload.headquarter = formData.headquarter === true;  // ✅ Explicit boolean conversion
        payload.distance = formData.distance ? parseFloat(formData.distance).toFixed(2) : null;
      }

      let response;
      
      if (currentMode === 'create') {
        // CREATE: Endpunkt bestimmt den Context, Body enthält nur Address-Felder
        if (props.userAddressMode) {
          // User-Adresse: POST /api/users/me/addresses
          const { userAddressApi } = await import('@/services/api.js');
          response = await userAddressApi.create(payload);
        } else if (props.parentType === 'company') {
          // Company-Adresse: POST /api/companies/{companyId}/addresses
          response = await addressApi.createForCompany(props.parentId, payload);
        } else if (props.parentType === 'job') {
          // Job-Adresse: POST /api/jobs/{jobId}/addresses (falls Endpunkt existiert)
          // Sonst Fallback zu /api/addresses
          response = await addressApi.create(payload);
        }
      } else {
        // UPDATE: Nutze standard addressApi.update für alle Typen
        response = await addressApi.update(props.address.id, payload);
      }

      emit('update', response.data);
      
      // 🔒 CLEANUP: Editor-Konflikt-State aufräumen nach erfolgreichem Save
      editorConflict.stopEdit(elementId.value);

      // Update form.state mit den neuesten Daten vom Server (für View-Mode Anzeige)
      if (response.data) {
        addressFields.forEach(field => {
          // Nutze Object.assign um sicherzustellen, dass auch null Werte aktualisiert werden
          form.state[field] = response.data[field] ?? '';
        });
        log.debug('Address updated in form:', form.state);
      }
    } catch (err) {
      throw new Error('Fehler beim Speichern: ' + (err.response?.data?.message || err.message));
    }
  },
  onCancel: (action) => {
    if (action === 'delete') {
      emit('delete', props.address?.id);
    }
    // 🔒 CLEANUP: Editor-Konflikt-State aufräumen nach Cancel
    editorConflict.stopEdit(elementId.value);
  },
  onDelete: async () => {
    await addressApi.delete(props.address.id);
    emit('delete', props.address.id);
    // 🔒 CLEANUP: Editor-Konflikt-State aufräumen nach Delete
    editorConflict.stopEdit(elementId.value);
  },
});

// Watcher: Re-sync form.state wenn props.address sich ändert
// (z.B. wenn Adresse aus- und eingeblendet wird)
// Kein Sync während aktiver Bearbeitung – verhindert Überschreiben laufender Edits
watch(
  () => props.address,
  (newAddress) => {
    if (form.isEditMode.value) return;
    if (newAddress && props.address) {
      // Aktualisiere form.state mit neuen Props nur im View-Mode
      // Dies ist wichtig wenn Komponente neu gemountet wird nach Ausblenden
      log.debug('Props.address changed, syncing form.state from:', newAddress);
      
      // Nutze Object.assign um alle Felder zu aktualisieren
      const updatedState = {};
      addressFields.forEach(field => {
        let value = newAddress[field] ?? form.state[field] ?? '';
        
        // ✅ CRITICAL: Convert traveltime from "1970-01-01T01:30:00" to "HH:MM"
        if (field === 'traveltime' && value && value.includes('T')) {
          value = value.split('T')[1]?.substring(0, 5) || value;  // Extract HH:MM
        }
        
        updatedState[field] = value;
      });
      Object.assign(form.state, updatedState);
      
      log.debug('Form state after sync:', { 
        traveltime: form.state.traveltime,
        distance: form.state.distance,
        headquarter: form.state.headquarter
      });
    }
  },
  { deep: true, immediate: true }  // immediate: auch abgerufen wenn "watch" zuerst ausgeführt wird
);

/**
 * Locale Decimal Separator für Dezimalzahlen
 */
const getDecimalSeparator = () => {
  const num = (1.5).toLocaleString(navigator.language);
  return num.substring(1, 2); // Extrahiere das Trennzeichen
};

const decimalSeparator = getDecimalSeparator();

/**
 * Computed Properties für direkten Zugriff auf form-Properties
 */
const isEditMode = computed(() => form.isEditMode.value);

// Reaktiver Hauptsitz-Status: form.state hat Priorität (reagiert sofort auf Änderungen im Edit-Mode)
const isHeadquarter = computed(() => {
  const hasFormState = form.state.street || form.state.postcode || form.state.city;
  if (form.isEditMode.value || hasFormState) return !!form.state.headquarter;
  return !!props.address?.headquarter;
});

// Normalisiere traveltime auf HH:MM wenn Edit-Mode aktiv wird
// Backend liefert z.B. "1970-01-01T01:30:00" – type="time" braucht HH:MM
watch(isEditMode, (active) => {
  if (active && form.state.traveltime) {
    const val = String(form.state.traveltime);
    if (val.includes('T')) {
      form.state.traveltime = val.split('T')[1]?.substring(0, 5) || '';
    } else if (val.length > 5) {
      form.state.traveltime = val.substring(0, 5);
    }
  }
});

/**
 * Formatiere Adresse zur Anzeige
 */
const formatAddress = () => {
  // ✅ CRITICAL: After save, use form.state even if not in edit mode (props.address updates async)
  // Use form.state if: (1) in edit mode OR (2) form.state has been recently updated (has content)
  const hasFormState = form.state.street || form.state.postcode || form.state.city;
  const addr = (form.isEditMode.value || hasFormState) ? form.state : props.address;
  
  if (!addr) return '';
  const parts = [addr.street];
  if (addr.number) parts.push(addr.number);
  parts.push((addr.postcode || '') + ' ' + (addr.city || ''));
  if (addr.country) parts.push(addr.country);
  return parts.join(', ');
};

/**
 * Traveltime formatieren für die Anzeige (nur HH:MM aus ISO-Format oder direkter Angabe)
 */
const formatTraveltime = (time) => {
  if (!time) return '—';
  
  // Format: "1970-01-01T01:30:00" oder "01:30:00" → "01:30"
  if (time.includes('T')) {
    const timePart = time.split('T')[1];
    return timePart.substring(0, 5); // HH:MM
  } else if (time.includes(':')) {
    // Falls schon nur HH:MM:SS oder HH:MM
    return time.substring(0, 5); // HH:MM
  }
  
  return time;
};

/**
 * Distance formatieren mit 2 Dezimalstellen und lokalem Dezimaltrennzeichen
 */
const formatDistance = (dist) => {
  if (dist == null) return '—';
  
  if (typeof dist === 'number') {
    const formatted = dist.toFixed(2);
    // Ersetze Punkt durch Locale-spezifisches Trennzeichen
    if (decimalSeparator !== '.') {
      return formatted.replace('.', decimalSeparator);
    }
    return formatted;
  }
  
  const parsed = parseFloat(dist);
  if (isNaN(parsed)) return '—';
  
  const formatted = parsed.toFixed(2);
  // Ersetze Punkt durch Locale-spezifisches Trennzeichen
  if (decimalSeparator !== '.') {
    return formatted.replace('.', decimalSeparator);
  }
  return formatted;
};
</script>

<template>
  <!-- Address Item Container -->
  <div ref="formRef" class="address-item" :class="`address-item--${parentType}`">
    <!-- Header (View mode: Toggle + Summary | Edit mode: Action Buttons) -->
      <div class="address-header" :class="{ 'edit-mode': form.isEditMode.value }">
        <!-- View Mode: Toggle + Summary + Actions -->
        <div class="header-view" v-if="!form.isEditMode.value" @click="emit('toggle')">
          <button
            class="toggle-btn"
            :aria-expanded="isExpanded"
          @click.stop="emit('toggle')"
        >
          {{ isExpanded ? '▼' : '▶' }}
        </button>

        <!-- Address Summary (collapsed view) -->
        <div class="address-summary">
          <span class="address-text">
            <span v-if="isHeadquarter" title="Hauptsitz">[HQ] </span>{{ formatAddress() }}<template v-if="props.parentType === 'job' && (props.address?.traveltime || props.address?.distance != null)"> ({{ [props.address?.traveltime ? formatTraveltime(props.address.traveltime) : null, props.address?.distance != null ? formatDistance(props.address.distance) + ' km' : null].filter(Boolean).join(', ') }})</template>
          </span>
        </div>

        <!-- Action Buttons (nur im expanded view und nur für Company-Adressen) -->
        <div class="address-actions" @click.stop v-if="isExpanded && props.address && props.parentType !== 'job'">
          <button
            class="btn btn-sm btn-secondary"
            @click="safeStartEdit()"
            title="Adresse bearbeiten"
          >
            ✏️
          </button>
          <button
            class="btn btn-sm btn-danger"
            @click="form.requestDelete()"
            title="Adresse löschen"
          >
            🗑️
          </button>
        </div>
      </div>

      <!-- Edit Mode: Form Actions -->
      <div class="header-edit" v-if="form.isEditMode.value">
        <div class="form-actions">
          <button
            class="btn btn-success btn-sm"
            @click="form.save()"
            :disabled="form.isSaving.value"
            title="Änderungen speichern"
          >
            <span class="save-btn-icon">💾</span>
            <span class="save-btn-label">{{ form.isSaving.value ? 'Speichert...' : 'Speichern' }}</span>
          </button>
          <button
            class="btn btn-warning btn-sm discard-btn"
            @click="form.requestUndo()"
            :disabled="form.isSaving.value"
            title="Änderungen verwerfen"
          >
            <span class="discard-btn-icon">↶</span>
            <span class="discard-btn-label">Verwerfen</span>
          </button>
          <button
            v-if="props.address && props.parentType !== 'job' && props.parentType !== 'company'"
            class="btn btn-danger btn-sm"
            @click="form.requestDelete()"
            :disabled="form.isSaving.value"
            title="Adresse löschen"
          >
            🗑️ Löschen
          </button>
        </div>
      </div>
    </div>

    <!-- Detailed View (expanded) -->
    <div class="address-details" v-if="isExpanded && !isEditMode">
      <!-- Nutze form.state für Anzeige (wird nach Save aktualisiert) -->
      <!-- Straße + Hausnummer (kombiniert) -->
      <div class="form-row-combined">
        <label class="form-label-combined">Straße, Nr.</label>
        <span class="detail-value">
          {{ [(form.state.street || props.address?.street), (form.state.number || props.address?.number)].filter(Boolean).join(' ') || '—' }}
        </span>
      </div>

      <!-- PLZ + Stadt (kombiniert) -->
      <div class="form-row-combined">
        <label class="form-label-combined">PLZ, Stadt</label>
        <span class="detail-value">
          {{ [(form.state.postcode || props.address?.postcode), (form.state.city || props.address?.city)].filter(Boolean).join(' ') || '—' }}
        </span>
      </div>

      <!-- Land -->
      <div class="form-row-combined form-row-country">
        <label class="form-label-combined">Land</label>
        <span class="detail-value">{{ form.state.country || props.address?.country || '—' }}</span>
      </div>

      <!-- Anfahrtszeit + Entfernung + Hauptsitz (nur für Company/Job-Adressen) -->
      <div v-if="!props.userAddressMode" class="form-row-flex detail-view-flex">
        <div class="form-field-group">
          <label class="form-label-combined">Anfahrtszeit (HH:MM)</label>
          <span class="detail-value">{{ formatTraveltime(form.state.traveltime || props.address?.traveltime) }}</span>
        </div>
        <div class="form-field-group">
          <label class="form-label-combined">Entfernung (km)</label>
          <span class="detail-value">{{ formatDistance(form.state.distance ?? props.address?.distance) || '—' }} km</span>
        </div>
        <div class="form-field-group">
          <label class="form-label-combined">Hauptsitz</label>
          <span class="detail-value">{{ (form.state.headquarter !== undefined ? form.state.headquarter : props.address?.headquarter) ? '✔️ Ja' : '—' }}</span>
        </div>
      </div>
    </div>

    <!-- Edit/Create Form -->
    <div class="address-form" v-if="form.isEditMode.value">
      <!-- Error Message -->
      <div v-if="form.errorMessage.value" class="alert alert-danger">
        {{ form.errorMessage.value }}
      </div>

      <!-- Form Fields -->
      <div class="form-container">
        <!-- Straße + Hausnummer (kombiniertes Label) -->
        <div class="form-row-combined">
          <label class="form-label-combined">Straße, Nr.</label>
          <div class="form-inputs-group">
            <input
              id="street"
              v-model="form.state.street"
              type="text"
              class="form-control form-control-wide"
              placeholder="Hauptstraße"
            />
            <input
              id="number"
              v-model="form.state.number"
              type="text"
              class="form-control form-control-narrow"
              placeholder="123"
            />
          </div>
        </div>

        <!-- PLZ + Stadt (kombiniertes Label) -->
        <div class="form-row-combined">
          <label class="form-label-combined">PLZ, Stadt</label>
          <div class="form-inputs-group">
            <input
              id="postcode"
              v-model="form.state.postcode"
              type="text"
              class="form-control form-control-narrow"
              placeholder="10115"
            />
            <input
              id="city"
              v-model="form.state.city"
              type="text"
              class="form-control form-control-wide"
              placeholder="Berlin"
            />
          </div>
        </div>

        <!-- Land (inline mit Label in einer Zeile) -->
        <div class="form-row-combined form-row-country">
          <label for="country" class="form-label-combined">Land</label>
          <input
            id="country"
            v-model="form.state.country"
            type="text"
            class="form-control form-control-country"
            placeholder="Deutschland"
          />
        </div>

        <!-- Anfahrtszeit + Entfernung + Hauptsitz (nur für Company/Job-Adressen) -->
        <div v-if="!props.userAddressMode" class="form-row-flex">
          <!-- Anfahrtszeit -->
          <div class="form-field-group">
            <label for="traveltime" class="form-label-combined">Anfahrtszeit (HH:MM)</label>
            <input
              id="traveltime"
              v-model="form.state.traveltime"
              type="time"
              class="form-control"
            />
          </div>

          <!-- Distance -->
          <div class="form-field-group">
            <label for="distance" class="form-label-combined">Entfernung (km)</label>
            <input
              id="distance"
              v-model.number="form.state.distance"
              type="number"
              class="form-control"
              placeholder="0.00"
              min="0"
              max="999.99"
              step="0.01"
            />
          </div>

          <!-- Hauptsitz -->
          <div class="form-field-group">
            <label for="headquarter" class="form-label-combined">Hauptsitz</label>
            <input
              id="headquarter"
              v-model="form.state.headquarter"
              type="checkbox"
              class="form-check-input"
            />
          </div>
        </div>
      </div>
    </div>

    <!-- Discard Confirmation Modal (außerhalb isEditMode) -->
    <div v-if="form.showUndoConfirm.value" class="modal-overlay" @click="form.cancelUndo()">
      <div class="modal-dialog" @click.stop>
        <div class="modal-content discard-modal-content">
          <h5 class="modal-title">
            {{ props.mode === 'create' ? 'Neue Adresse verwerfen?' : 'Änderungen verwerfen?' }}
          </h5>
          <p v-if="props.mode === 'create'">
            Die neue Adresse wird nicht gespeichert und aus der Liste entfernt.
          </p>
          <p v-else>
            Alle Änderungen werden verworfen und können nicht wiederhergestellt werden.
          </p>
          <div class="modal-actions">
            <button
              class="btn btn-secondary btn-sm"
              @click="form.cancelUndo()"
            >
              Abbrechen
            </button>
            <button
              class="btn btn-warning btn-sm"
              @click="form.confirmUndo()"
            >
              Ja, verwerfen
            </button>
          </div>
        </div>
      </div>
    </div>

    <!-- Delete Confirmation Modal (außerhalb isEditMode) -->
    <div v-if="form.showDeleteConfirm.value" class="modal-overlay" @click="form.cancelDelete()">
      <div class="modal-dialog" @click.stop>
        <div class="modal-content">
          <h5 class="modal-title">Adresse löschen?</h5>
          <p>
            Die Adresse wird permanent gelöscht und kann nicht wiederhergestellt werden.
          </p>
          <div class="modal-actions">
            <button
              class="btn btn-secondary btn-sm"
              @click="form.cancelDelete()"
            >
              Abbrechen
            </button>
            <button
              class="btn btn-danger btn-sm"
              @click="form.confirmDelete()"
            >
              Ja, löschen
            </button>
          </div>
        </div>
      </div>
    </div>
  </div>
</template>

<style scoped>
/**
 * Address Item Container
 */
.address-item {
  border: 1px solid #cecece;
  border-radius: 0.375rem;
  margin-bottom: 0;
  background-color: #505050;
  transition: all 0.2s ease;
}

.address-item:hover {
  border-color: rgb(236, 182, 182);
  background-color: transparent;
}

/**
 * Parent-type specific styling
 */
.address-item--company {
  border-color: #000000;
}

.address-item--job {
  border-left: 1px solid #000000;
}

/**
 * Header
 */
.address-header {
  display: flex;
  align-items: center;
  gap: 0.75rem;
  padding: 0.75rem 1rem;
  user-select: none;
  position: relative;
  overflow: hidden;
  background-color: rgb(224, 152, 152);
  border-radius: 0.375rem;
  border: 1px solid #000;
}

.address-header::before {
  content: '';
  position: absolute;
  inset: 0;
  background-image: url('@/assets/images/address.jpg');
  background-position: right center;
  background-size: auto 100%;
  background-repeat: no-repeat;
  -webkit-mask-image: linear-gradient(
    to left,
    rgba(0, 0, 0, 0.5) 0px,
    rgba(0, 0, 0, 0.15) 80px,
    rgba(0, 0, 0, 0) 180px
  );
  mask-image: linear-gradient(
    to left,
    rgba(0, 0, 0, 0.5) 0px,
    rgba(0, 0, 0, 0.15) 80px,
    rgba(0, 0, 0, 0) 180px
  );
  pointer-events: none;
}

.address-header.edit-mode {
  background-color:  rgb(224, 152, 152);
}

.address-item--company .address-header.edit-mode {
  background-color:  rgb(224, 152, 152);
}

.header-view {
  display: flex;
  align-items: center;
  gap: 0.75rem;
  flex: 1;
  cursor: pointer;
  position: relative;
  z-index: 1;
}

.header-edit {
  width: 100%;
  display: flex;
  justify-content: flex-end;
  position: relative;
  z-index: 1;
}

.header-edit .form-actions {
  border-top: none;
  padding: 0;
  margin-bottom: 0;
  gap: 0.5rem;
}

.toggle-btn {
  background: none;
  border: none;
  color: #70564a;
  font-size: 0.875rem;
  cursor: pointer;
  padding: 0;
  min-width: 1.5rem;
  text-align: center;
  transition: color 0.2s;
}

.toggle-btn:hover {
  color: #513e35;
}

/**
 * Summary
 */
.address-summary {
  flex: 1;
  display: flex;
  align-items: center;
  gap: 0.5rem;
}

.address-text {
  font-weight: 500;
  color: #382923;
}

.address-text-muted {
  font-style: italic;
  color: #7f6a60;
}

/**
 * Actions (collapsed)
 */
.address-actions {
  display: flex;
  gap: 0.25rem;
}

/**
 * Badge
 */
.badge {
  font-size: 0.75rem;
  padding: 0.25rem 0.5rem;
  border-radius: 0.25rem;
  white-space: nowrap;
}

.badge-warning {
  background-color: #ffc107;
  color: #000;
}

/**
 * Details (expanded, read-only)
 */
.address-details {
  padding: 1rem;
  background-color:  rgb(236, 182, 182);
  border-radius: 0.375rem;
  border: 0;
}

.detail-row {
  display: flex;
  gap: 1rem;
  margin-bottom: 0.5rem;
  min-height: 1.5rem;
}

.detail-label {
  flex: 0 0 150px;
  font-weight: 600;
  color: #9e9e9e;
}

.detail-value {
  flex: 1;
  color: #222222;
  word-break: break-word;
}

/**
 * Detail View (linksbündig, kompakt)
 */
.address-details .form-row-combined {
  gap: 0;
  align-items: flex-start;
}

.address-details .form-label-combined {
  margin-right: 0.25rem;
}

.address-details .form-row-combined .detail-value {
  flex: none;
}

.address-details .form-row-combined.form-row-country .detail-value {
  flex: none;
}

.address-details .form-row-flex.detail-view-flex {
  gap: 2rem;
}

.address-details .form-row-flex.detail-view-flex .form-field-group {
  flex: none;
  min-width: auto;
}

.address-details .form-row-flex.detail-view-flex .form-field-group .form-label-combined {
  display: block;
  margin-bottom: 0.25rem;
}

.address-details .form-row-flex.detail-view-flex .form-field-group .detail-value {
  padding: 0.5rem 0.75rem;
  border: 1px solid #727272;
  border-radius: 0.375rem;
  background-color:  rgb(236, 182, 182);
  min-height: 2rem;
  display: flex;
  align-items: center;
}

/**
 * Form (edit/create)
 */
.address-form {
  padding: 1rem;
  background-color:  rgb(236, 182, 182);
  border-radius: 0.375rem;
  border: 1px solid #797979;
}

.address-item--company .address-form {
  background-color:  rgb(236, 182, 182);
}

.address-item--company .address-form .form-label-combined,
.address-item--company .address-form .detail-value,
.address-item--company .header-edit {
  color: #60473d;
}

.form-container {
  margin-bottom: 1rem;
}

.form-row {
  display: flex;
  flex-wrap: wrap;
  gap: 0;
  margin-bottom: 0;
}

/**
 * Form Row Combined (Label links, Inputs rechts)
 */
.form-row-combined {
  display: flex;
  align-items: center;
  gap: 1rem;
  margin-bottom: 0.75rem;
  flex-wrap: wrap;
}

/**
 * Combined Label (fixed width)
 */
.form-label-combined {
  flex: 0 0 auto;
  min-width: 120px;
  font-size: 0.875rem;
  font-weight: 600;
  color: #5b4a42;
  margin: 0;
}

/**
 * Group von Inputs (z.B. Straße + Hausnummer)
 */
.form-inputs-group {
  display: flex;
  gap: 0.5rem;
  flex: 1;
  min-width: 300px;
}

/**
 * Form Control Base
 */
.form-control {
  padding: 0.5rem 0.75rem;
  border: 1px solid #a79f99;
  border-radius: 0.375rem;
  font-size: 0.875rem;
  transition: border-color 0.2s;
}

.address-item--company .form-control {
  background-color:  rgb(255, 231, 231);
  border-color: #494949;
  color: #25201d;
}

.form-control:focus {
  outline: none;
  background-color:  rgb(255, 251, 251);
  border-color:  rgb(214, 158, 158);
  box-shadow: 0 0 0 0.2rem  rgb(214, 158, 158);
}

.address-item--company .form-control:focus {
  border-color: rgb(88, 88, 88);
  box-shadow: 0 0 0 0.2rem  rgb(196, 145, 145);
}

/**
 * Wide Input (für Straße, Stadt)
 */
.form-control-wide {
  flex: 2;
  min-width: 200px;
}

/**
 * Narrow Input (für Hausnummer, PLZ)
 */
.form-control-narrow {
  flex: 1;
  min-width: 80px;
}

/**
 * Flex Row für Anfahrtszeit + Entfernung (nebeneinander responsive)
 */
.form-row-flex {
  display: flex;
  flex-wrap: wrap;
  gap: 2rem;
  margin-bottom: 0.75rem;
}

/**
 * Field Group (Anfahrtszeit, Entfernung)
 */
.form-field-group {
  display: flex;
  flex-direction: column;
  gap: 0.25rem;
  flex: 0 1 150px;
  min-width: 150px;
}

.form-field-group .form-label-combined {
  flex: none;
  min-width: none;
  margin-bottom: 0;
}

.form-field-group .form-control {
  width: 100%;
}

/**
 * Country Field (inline, nicht full-width)
 */
.form-row-country {
  align-items: center;
  gap: 1rem;
}

.form-control-country {
  flex: 0 1 250px;
}

.form-group {
  display: flex;
  flex-direction: row;
  align-items: center;
  gap: 1rem;
  margin-bottom: 0.75rem;
  flex-wrap: wrap;
}

.form-label {
  flex: 0 0 150px;
  font-size: 0.875rem;
  font-weight: 600;
  color: #495057;
  margin-bottom: 0;
}

/**
 * Checkbox Row
 */
.form-check-row {
  align-items: center;
  gap: 0.5rem;
}

.form-check-input {
  flex: 0 0 auto;
  width: 1rem;
  height: 1rem;
  cursor: pointer;
  margin: 0;
}

.form-check-label {
  flex: 0 0 150px;
  cursor: pointer;
  margin: 0;
  font-weight: normal;
  font-size: 0.875rem;
  color: #5b4a42;
}

/**
 * Error Alert
 */
.alert {
  padding: 0.75rem 1rem;
  border-radius: 0.375rem;
  margin-bottom: 1rem;
  font-size: 0.875rem;
}

.alert-danger {
  background-color: #f3e3de;
  color: #7b4137;
  border: 1px solid #ba9d95;
}

/**
 * Action Buttons
 */
.form-actions {
  display: flex;
  gap: 0.5rem;
  flex-wrap: wrap;
  margin-bottom: 1rem;
}

.btn {
  padding: 0.375rem 0.75rem;
  border: 1px solid #dee2e6;
  border-radius: 0.375rem;
  font-size: 0.875rem;
  font-weight: 500;
  cursor: pointer;
  transition: all 0.2s;
  white-space: nowrap;
  display: inline-flex;
  align-items: center;
  gap: 0.25rem;
}

.btn-sm {
  padding: 0.25rem 0.5rem;
  font-size: 0.75rem;
}

.btn-success {
  background-color: #28a745;
  color: white;
  border: 1px solid #000;
  display: inline-flex;
  align-items: center;
}

.btn-success:hover:not(:disabled) {
  background-color: #218838;
  border-color: #000;
}

.save-btn-icon {
  flex: 0 0 auto;
}

.save-btn-label {
  max-width: 0;
  overflow: hidden;
  white-space: nowrap;
  opacity: 0;
  transition: max-width 0.4s ease, opacity 0.4s ease, margin-left 0.4s ease;
}

.btn-success:hover .save-btn-label,
.btn-success:focus-visible .save-btn-label {
  max-width: 8rem;
  opacity: 1;
  margin-left: 0.25rem;
}

.discard-btn {
  display: inline-flex;
  align-items: center;
  border: 1px solid #000;
}

.discard-btn-icon {
  flex: 0 0 auto;
}

.discard-btn-label {
  max-width: 0;
  overflow: hidden;
  white-space: nowrap;
  opacity: 0;
  transition: max-width 0.4s ease, opacity 0.4s ease, margin-left 0.4s ease;
}

.discard-btn:hover .discard-btn-label,
.discard-btn:focus-visible .discard-btn-label {
  max-width: 9rem;
  opacity: 1;
  margin-left: 0.25rem;
}

.btn-secondary {
  background-color: #2f6fd1;
  color: #fff;
  border: 1px solid #dee2e6;
}

.btn-secondary:hover:not(:disabled) {
  background-color: #255bb0;
  border-color: #dee2e6;
}

.btn-info {
  background-color: #d7a88f;
  color: #fffaf6;
  border-color: #9d938c;
}

.btn-info:hover:not(:disabled) {
  background-color: #c58f73;
  border-color: #8f857e;
}

.btn-warning {
  background-color: #ffc107;
  color: #000;
  border-color: #ffc107;
}

.btn-warning:hover:not(:disabled) {
  background-color: #e0a800;
  border-color: #d39e00;
}

.btn-warning.discard-btn {
  border-color: #000;
}

.btn-warning.discard-btn:hover:not(:disabled) {
  border-color: #000;
}

.btn-danger {
  background-color: #dc3545;
  color: #fff;
  border: 1px solid #dee2e6;
}

.btn-danger:hover:not(:disabled) {
  background-color: #c82333;
  border-color: #dee2e6;
}

.btn-outline-secondary {
  background-color: transparent;
  color: #715f56;
  border-color: #8e8782;
}

.btn-outline-secondary:hover:not(:disabled) {
  background-color: #8d6c5d;
  color: white;
}

.btn:disabled {
  opacity: 0.65;
  cursor: not-allowed;
}

/**
 * Modal Overlay (Confirmation Dialogs)
 */
.modal-overlay {
  position: fixed;
  top: 0;
  left: 0;
  right: 0;
  bottom: 0;
  background-color: rgba(0, 0, 0, 0.5);
  display: flex;
  align-items: center;
  justify-content: center;
  z-index: 1000;
}

.modal-dialog {
  background-color: #f5e7de;
  border-radius: 0.375rem;
  box-shadow: 0 0.5rem 1rem rgba(0, 0, 0, 0.15);
  max-width: 500px;
  width: 90%;
  border: 1px solid #9f9791;
}

.modal-content {
  padding: 1.5rem;
}

.discard-modal-content {
  background-color: #f7f4ee;
}

.modal-title {
  font-weight: 600;
  color: #4f3a31;
  margin-bottom: 1rem;
}

.modal-actions {
  display: flex;
  gap: 0.5rem;
  justify-content: flex-end;
}
</style>
