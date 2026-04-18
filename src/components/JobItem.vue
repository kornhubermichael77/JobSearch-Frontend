<script setup>
/**
 * JobItem.vue - Ein einzelner Job (Company-spezifisch)
 * 
 * Features:
 * - View Mode: Anzeige aller Job-Felder
 * - Edit Mode: Inline Editing mit Save/Discard
 * - Create Mode: Leere Felder, wird aus DOM entfernt bei Discard
 * - Expand/Collapse
 * - Delete mit Bestätigung (mit Kommunikations-Warnung)
 * - Status als Select/Radio (APPLIED, INTERVIEW, REJECTED, etc.)
 */

import { ref, watch, computed } from 'vue';
import { jobApi } from '@/services/api.js';
import { useData } from '@/composables/useData.js';
import { useForm } from '@/composables/useForm.js';
import { createLogger } from '@/utils/logger.js';
import { PropValidators } from '@/utils/propValidators.js';
import { useEditorConflict } from '@/composables/useEditorConflict.js';  // 🔒 Single-edit: Blockieren wenn anderes Element editiert wird

const log = createLogger('[JobItem]');

const props = defineProps({
  job: {
    type: Object,
    default: null,
  },
  companyId: PropValidators.number,
  company: {
    type: Object,
    default: null,
  },
  isExpanded: PropValidators.booleanOptional,
  mode: {
    type: String,
    enum: ['view', 'edit', 'create'],
    default: 'view',
  },
  jobStatuses: PropValidators.arrayOfStrings,
  hasAddress: PropValidators.booleanOptional,
  communicationsCount: PropValidators.numberOptional,
  areAddressesExpanded: PropValidators.booleanOptional,
  areCommunicationsExpanded: PropValidators.booleanOptional,
});

const emit = defineEmits([
  'toggle',
  'update',
  'delete',
  'toggle-addresses',
  'toggle-communications',
  'filter-by-job',
  'filter-by-company',
]);

// 🔒 SINGLE-EDIT LOGIC: Editor Conflict Management
const editorConflict = useEditorConflict();

/**
 * Konstruiere eindeutige Editor-ID für diesen Job
 * Format: "job-{id}-edit" oder "job-create-{companyId}" für neue
 */
const elementId = computed(() => {
  if (props.job?.id) {
    return `job-${props.job.id}-edit`;
  }
  // Für Create-Mode: Nutze companyId als Fallback
  return `job-create-${props.companyId}`;
});

/**
 * Safe wrapper um startEdit - prüft Konflikte vorher
 * Wird aufgerufen von Edit-Button im Template
 * 🔒 Wenn anderes Element editiert wird: Notification + Block
 */
const safeStartEdit = () => {
  if (editorConflict.canStartEdit(elementId.value)) {
    form.startEdit();  // ✅ OK - In Edit-Mode gehen
  }
  // ❌ Wenn nicht: useEditorConflict zeigt Notification
};

// Job form fields
const jobFields = ['found', 'source', 'url', 'text', 'status', 'mail', 'mailPerson', 'tel', 'telPerson', 'teilzeit', 'gleitzeit', 'homeoffice', 'features'];

// Initialize useForm composable
const formRef = ref(null);
const form = useForm({
  initialMode: props.mode,
  initialData: props.job,
  fields: jobFields,
  scrollRef: formRef,
  validate: (data) => {
    // Validierung: status ist erforderlich
    if (!data.status || !data.status.trim()) {
      return { isValid: false, errors: ['Status ist erforderlich'] };
    }
    return { isValid: true, errors: null };
  },
  onSave: async (formData, currentMode) => {
    // Baue Payload (nur nicht-leere Felder oder sinnvolle Defaults)
    const payload = {
      // Konvertiere Datum zu LocalDateTime Format (yyyy-MM-ddT00:00:00) für Backend
      found: formData.found ? `${formData.found}T00:00:00` : null,
      source: formData.source?.trim() || null,
      url: formData.url?.trim() || null,
      text: formData.text ? formData.text.replace(/\r\n/g, '\n').replace(/\r/g, '\n').trim() : null,
      status: formData.status, // ERFORDERLICH
      mail: formData.mail?.trim() || null,
      mailPerson: formData.mailPerson?.trim() || null,
      tel: formData.tel?.trim() || null,
      telPerson: formData.telPerson?.trim() || null,
      teilzeit: formData.teilzeit?.trim() || null,
      gleitzeit: formData.gleitzeit?.trim() || null,
      homeoffice: formData.homeoffice?.trim() || null,
      features: formData.features ? formData.features.replace(/\r\n/g, '\n').replace(/\r/g, '\n').trim() : null,
    };

    // Bei CREATE-Mode: füge companyId hinzu
    // WICHTIG: addressId wird NICHT hier mitgeschickt!
    // Adresse wird separat via updateAddress() nach Job-Erstellung gesetzt.
    if (currentMode === 'create') {
      payload.companyId = props.companyId;
    }

    let response;
    if (currentMode === 'create') {
      response = await jobApi.create(payload);
    } else {
      response = await jobApi.update(props.job.id, payload);
    }

    // Emit updated job
    emit('update', response.data);

    // � CLEANUP: Editor-Konflikt-State aufräumen nach erfolgreichem Save
    editorConflict.stopEdit(elementId.value);

    // 🔄 Smart Store Updates (Option B: Data Consistency)
    const { refreshJobFilterAfterSave, updateJobInStore } = useData();
    updateJobInStore(response.data); // Update Job im Store
    
    // 🔄 Refresh Job-Filter nach Save
    await refreshJobFilterAfterSave(response.data);
  },
  onCancel: (action) => {
    if (action === 'delete') {
      emit('delete', props.job?.id);
    } else if (action === 'undo') {
      if (props.mode === 'create') {
        emit('delete');
      }
    }
    // 🔒 CLEANUP: Editor-Konflikt-State aufräumen nach Cancel
    editorConflict.stopEdit(elementId.value);
  },
  onDelete: async () => {
    emit('delete', props.job?.id);
    // 🔒 CLEANUP: Editor-Konflikt-State aufräumen nach Delete
    editorConflict.stopEdit(elementId.value);
  },
});

// Computed: isEditMode from form (FIXED: Was eine Funktion, sollte computed sein)
const isEditMode = computed(() => form.isEditMode.value);

// Normalisiere "found" auf YYYY-MM-DD sobald Edit-Mode aktiv wird
// Backend liefert z.B. "2024-01-15T00:00:00" – type="date" braucht YYYY-MM-DD
watch(isEditMode, (active) => {
  if (active && form.state.found) {
    const d = new Date(String(form.state.found).replace(' ', 'T'));
    if (!isNaN(d.getTime())) {
      const pad = n => String(n).padStart(2, '0');
      form.state.found = `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
    }
  }
});

/**
 * Formatiere Job-Summary für collapsed view
 */
const formatJobSummary = () => {
  if (!props.job) return '(neuer Job)';
  
  const parts = [];
  
  // Status
  if (props.job.status) {
    const statusLabels = {
      'APPLIED': '📮 Bewerbung gesendet',
      'INTERVIEW': '📞 Interview',
      'REJECTED': '❌ Abgelehnt',
      'OFFER': '✅ Angebot',
    };
    parts.push(statusLabels[props.job.status] || props.job.status);
  }
  
  // Source
  if (props.job.source) {
    parts.push(`📌 ${props.job.source}`);
  }
  
  // Datum
  if (props.job.found) {
    const date = new Date(props.job.found);
    parts.push(`📅 ${date.toLocaleDateString('de-DE')}`);
  }
  
  return parts.join(' · ') || '(Job)';
};

/**
 * Job Status Enum Values (von Parent über jobStatuses API)
 * Computed statt watch: immer reaktiv, kein Timing-Problem
 */
const statusOptions = computed(() => {
  if (props.jobStatuses && props.jobStatuses.length > 0) {
    return props.jobStatuses.map(s => s.id || s);
  }
  // Fallback: Hardcodierte Standard-Status
  return ['OFFEN', 'BEWORBEN', 'INFORMATION_ERHALTEN', 'ZUSAGE', 'ABSAGE'];
});

/**
 * Berechne CSS-Klasse für Status-Badge basierend auf Status
 */
const getStatusClass = (status) => {
  if (!status) return 'status-default';
  
  const normalized = status.toLowerCase();
  const validClasses = ['applied', 'interview', 'rejected', 'offer'];
  
  if (validClasses.includes(normalized)) {
    return `status-${normalized}`;
  }
  
  // Für unbekannte Status: verwende Default-Stil
  return 'status-default';
};

const fillContactFromCompany = () => {
  if (!props.company) {
    return;
  }

  form.state.mail = props.company.mail || '';
  form.state.mailPerson = props.company.mailPerson || '';
  form.state.tel = props.company.tel || '';
  form.state.telPerson = props.company.telPerson || '';
};
</script>

<template>
  <div ref="formRef" class="job-item" :class="`job-item--${mode}`">
    <!-- Collapsed Header -->
    <div class="job-header" :class="{ 'edit-mode': isEditMode }">
      <!-- View Mode Header -->
      <div class="header-view" v-if="!form.isEditMode.value" @click="emit('toggle')">
        <!-- Toggle Button -->
        <button class="toggle-btn" :title="isExpanded ? 'Einklappen' : 'Ausklappen'">
          {{ isExpanded ? '▼' : '▶' }}
        </button>

        <!-- Job Summary -->
        <div class="job-summary">
          <!-- Erste Zeile von text (max 2 Zeilen, overflow hidden) -->
          <p v-if="props.job?.text" class="job-summary-text">
            {{ props.job.text.split('\n')[0] }}
          </p>

          <!-- Meta-Informationen: Datum, Quelle, Status (umgekehrte Reihenfolge) -->
          <span v-if="!isExpanded" class="job-text">
            <span v-if="props.job?.found" class="meta-part">
              📅 {{ new Date(props.job.found).toLocaleDateString('de-DE') }}
            </span>
            <span v-if="props.job?.source" class="meta-part">
              📌 {{ props.job.source }}
            </span>
            <span v-if="props.job?.status" class="meta-part">
              {{ props.job.status }}
            </span>
          </span>
        </div>

        <div v-if="mode === 'view' && props.job" class="job-header-filter-actions" @click.stop>
          <button
            class="btn btn-sm job-header-filter-btn"
            @click="emit('filter-by-job', props.job.id)"
            title="Jobfilter auf diesen Job setzen"
          >
            🔍 Job
          </button>
          <button
            class="btn btn-sm job-header-filter-btn"
            @click="emit('filter-by-company', props.companyId)"
            title="Firmenfilter auf diese Firma setzen"
          >
            🔍 Firma
          </button>
        </div>

        <!-- RIGHT: Badges + Toggles (für Adresse und Kommunikationen) -->
        <div class="job-badges-section">
          <!-- Address Toggle Badge (immer sichtbar im View-Mode) -->
          <span
            v-if="mode === 'view'"
            :class="['badge', 'bg-light', 'text-dark', 'address-badge', { 'expanded': areAddressesExpanded }]"
            @click.stop="emit('toggle-addresses')"
            title="Klick zum Adresse ein-/ausblenden"
          >
            📍 {{ hasAddress ? 1 : 0 }} <span class="toggle-icon">▼</span>
          </span>

          <!-- Communications Toggle Badge (immer sichtbar im View-Mode) -->
          <span
            v-if="mode === 'view'"
            :class="['badge', 'bg-light', 'text-dark', 'communications-badge', { 'expanded': areCommunicationsExpanded }]"
            @click.stop="emit('toggle-communications')"
            title="Klick zum Kommunikationen ein-/ausblenden"
          >
            💬 {{ communicationsCount }} <span class="toggle-icon">▼</span>
          </span>
        </div>
      </div>

      <!-- Edit Mode Header -->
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
        </div>
      </div>

      <!-- Action Buttons (nur wenn expandiert und nicht editMode) -->
        <div v-if="isExpanded && props.job && !form.isEditMode.value" class="job-actions" @click.stop>
          <button
            class="btn btn-sm btn-secondary job-edit-btn"
            @click="safeStartEdit()"
            title="Job bearbeiten"
          >
            ✏️
        </button>
        <button
          class="btn btn-sm btn-danger"
          @click="form.requestDelete()"
          title="Job löschen"
        >
          🗑️
        </button>
      </div>
    </div>

    <!-- Detailed View (expanded) -->
    <div class="job-details" v-if="isExpanded && !isEditMode && props.job">
      <!-- Header mit Status und Meta-Info -->
      <div class="job-details-header">
        <!-- Meta Info (in neuer Reihenfolge): Datum, Quelle, Link, Status -->
        <div class="job-meta">
          <!-- Datum -->
          <span v-if="props.job.found" class="meta-date">
            {{ new Date(props.job.found).toLocaleDateString('de-DE') }}
          </span>
          
          <!-- Quelle -->
          <span v-if="props.job.source" class="meta-source">{{ props.job.source }}</span>
          
          <!-- Link -->
          <span v-if="props.job.url" class="meta-link">
            <a :href="props.job.url" target="_blank" title="Jobausschreibung öffnen">Link</a>
          </span>

          <!-- Status Badge mit Farbe (am Ende) -->
          <span class="status-badge" :class="getStatusClass(props.job.status)">
            {{ props.job.status }}
          </span>
        </div>

      </div>

      <!-- Beschreibung und Features (als Fieldsets) -->
      <div class="job-details-content">
        <!-- Beschreibung -->
        <fieldset v-if="props.job.text" class="details-fieldset">
          <legend>📝 Beschreibung und Anforderungen</legend>
          <div class="fieldset-content">
            <p style="margin: 0; color: #212529; line-height: 1.5; white-space: pre-wrap;">{{ props.job.text }}</p>
          </div>
        </fieldset>

        <!-- Features -->
        <fieldset v-if="props.job.features" class="details-fieldset">
          <legend>⭐ Wir bieten:</legend>
          <div class="fieldset-content">
            <p style="margin: 0; color: #212529; line-height: 1.5; white-space: pre-wrap;">{{ props.job.features }}</p>
          </div>
        </fieldset>
      </div>

      <!-- Kontakt Details (Fieldset) -->
      <fieldset v-if="props.job.mail || props.job.tel || props.job.mailPerson || props.job.telPerson" class="details-fieldset">
        <legend>📧 Kontakt</legend>
        <div class="fieldset-content">
          <div v-if="props.job.mail || props.job.mailPerson" class="detail-row">
            <span class="detail-label">E-Mail:</span>
            <span class="detail-value">
              <span v-if="props.job.mail">
                <a :href="`mailto:${props.job.mail}`">{{ props.job.mail }}</a>
              </span>
              <span v-if="props.job.mailPerson" class="text-muted ms-2">{{ props.job.mailPerson }}</span>
            </span>
          </div>
          <div v-if="props.job.tel || props.job.telPerson" class="detail-row">
            <span class="detail-label">Telefon:</span>
            <span class="detail-value">
              <span v-if="props.job.tel">
                <a :href="`tel:${props.job.tel}`">{{ props.job.tel }}</a>
              </span>
              <span v-if="props.job.telPerson" class="text-muted ms-2">{{ props.job.telPerson }}</span>
            </span>
          </div>
        </div>
      </fieldset>

      <!-- Arbeitsplatz Details (Fieldset) -->
      <fieldset v-if="props.job.teilzeit || props.job.gleitzeit || props.job.homeoffice" class="details-fieldset">
        <legend>⚙️ Arbeitsplatz</legend>
        <div class="fieldset-content">
          <div v-if="props.job.teilzeit" class="detail-row">
            <span class="detail-label">Teilzeit:</span>
            <span class="detail-value">{{ props.job.teilzeit }}</span>
          </div>
          <div v-if="props.job.gleitzeit" class="detail-row">
            <span class="detail-label">Gleitzeit:</span>
            <span class="detail-value">{{ props.job.gleitzeit }}</span>
          </div>
          <div v-if="props.job.homeoffice" class="detail-row">
            <span class="detail-label">Homeoffice:</span>
            <span class="detail-value">{{ props.job.homeoffice }}</span>
          </div>
        </div>
      </fieldset>
    </div>

    <!-- Edit/Create Form -->
    <div class="job-form" v-if="form.isEditMode.value || form.showDeleteConfirm.value">
      <!-- Error Message -->
      <div v-if="form.errorMessage.value" class="alert alert-danger">
        {{ form.errorMessage.value }}
      </div>

      <!-- Top Fullwidth Fields -->
      <div class="job-form-top-fields">
        <div class="form-row form-row--fullwidth">
          <label for="text" class="form-label">Beschreibung und Anforderungen</label>
          <textarea
            id="text"
            v-model="form.state.text"
            class="job-textarea"
            rows="4"
            placeholder="Jobausschreibung, Anforderungen, etc."
          ></textarea>
        </div>

        <div class="form-row form-row--fullwidth">
          <label for="features" class="form-label">Wir bieten:</label>
          <textarea
            id="features"
            v-model="form.state.features"
            class="job-textarea"
            rows="3"
            placeholder="Besondere Anforderungen oder Features"
          ></textarea>
        </div>
      </div>

      <!-- Form Fields -->
      <div class="form-container">
        <!-- Status (erforderlich) -->
        <div class="form-row">
          <label for="status" class="form-label">Status *</label>
          <select
            id="status"
            v-model="form.state.status"
            class="form-control"
            required
          >
            <option v-for="opt in statusOptions" :key="opt" :value="opt">
              {{ opt }}
            </option>
          </select>
        </div>

        <!-- Quelle -->
        <div class="form-row">
          <label for="source" class="form-label">Quelle</label>
          <input
            id="source"
            v-model="form.state.source"
            type="text"
            class="form-control"
            placeholder="z.B. LinkedIn, Indeed"
          />
        </div>

        <!-- URL -->
        <div class="form-row">
          <label for="url" class="form-label">URL</label>
          <input
            id="url"
            v-model="form.state.url"
            type="url"
            class="form-control"
            placeholder="https://..."
          />
        </div>

        <!-- Gefunden am -->
        <div class="form-row">
          <label for="found" class="form-label">Gefunden am</label>
          <input
            id="found"
            v-model="form.state.found"
            type="date"
            class="form-control"
          />
        </div>

        <!-- Kontakt Section -->
        <fieldset class="form-section">
          <legend class="form-section-header">
            <span>📞 Kontakt</span>
            <button
              type="button"
              class="btn btn-sm btn-outline-secondary form-section-copy-btn"
              @click="fillContactFromCompany"
              :disabled="!props.company"
              title="Kontaktfelder mit den Werten der Firma befüllen"
            >
              → wie Firma
            </button>
          </legend>
          
          <div class="form-row">
            <label for="mail" class="form-label">E-Mail</label>
            <input
              id="mail"
              v-model="form.state.mail"
              type="email"
              class="form-control"
              placeholder="hr@example.com"
            />
          </div>

          <div class="form-row">
            <label for="mailPerson" class="form-label">Ansprechperson (E-Mail)</label>
            <input
              id="mailPerson"
              v-model="form.state.mailPerson"
              type="text"
              class="form-control"
              placeholder="Name"
            />
          </div>

          <div class="form-row">
            <label for="tel" class="form-label">Telefon</label>
            <input
              id="tel"
              v-model="form.state.tel"
              type="tel"
              class="form-control"
              placeholder="+43 1 123456"
            />
          </div>

          <div class="form-row">
            <label for="telPerson" class="form-label">Ansprechperson (Telefon)</label>
            <input
              id="telPerson"
              v-model="form.state.telPerson"
              type="text"
              class="form-control"
              placeholder="Name"
            />
          </div>
        </fieldset>

        <!-- Arbeitsplatz Section -->
        <fieldset class="form-section">
          <legend>💼 Arbeitsplatz</legend>
          
          <div class="form-row">
            <label for="teilzeit" class="form-label">Teilzeit</label>
            <input
              id="teilzeit"
              v-model="form.state.teilzeit"
              type="text"
              class="form-control"
              placeholder="ja / nein / optional"
            />
          </div>

          <div class="form-row">
            <label for="gleitzeit" class="form-label">Gleitzeit</label>
            <input
              id="gleitzeit"
              v-model="form.state.gleitzeit"
              type="text"
              class="form-control"
              placeholder="ja / nein"
            />
          </div>

          <div class="form-row">
            <label for="homeoffice" class="form-label">Homeoffice</label>
            <input
              id="homeoffice"
              v-model="form.state.homeoffice"
              type="text"
              class="form-control"
              placeholder="ja / nein / optional"
            />
          </div>
        </fieldset>
      </div>

      <!-- Undo Confirmation Modal -->
      <div v-if="form.showUndoConfirm.value" class="modal-overlay" @click="form.cancelUndo()">
        <div class="modal-dialog" @click.stop>
          <div class="modal-content discard-modal-content">
            <h5 class="modal-title">
              {{ props.mode === 'create' ? 'Neuen Job verwerfen?' : 'Änderungen verwerfen?' }}
            </h5>
            <p v-if="props.mode === 'create'">
              Der neue Job wird nicht gespeichert und aus der Liste entfernt.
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

      <!-- Delete Confirmation Modal -->
      <div v-if="form.showDeleteConfirm.value" class="modal-overlay" @click="form.cancelDelete()">
        <div class="modal-dialog" @click.stop>
          <div class="modal-content">
            <h5 class="modal-title">Job löschen?</h5>
            <p>
              Dieser Job wird permanent gelöscht.
              <strong v-if="props.job?.communicationCount">
                Alle {{ props.job.communicationCount }} Kommunikation(en) werden ebenfalls gelöscht.
              </strong>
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
  </div>
</template>

<style scoped>
/**
 * Job Item Container
 */
.job-item {
  border: 1px solid #0e2b47;
  border-radius: 0.375rem;
  margin-bottom: 0.5rem;
  background-color: #94c1ee;
  transition: all 0.2s ease;
}

.job-item:hover {
  border-color: #adb5bd;
  background-color: #bbdbfc;
}

.job-item--create {
  background-color: #e7f3ff;
  border-color: #0d6efd;
}

.job-item--view {
  margin-top: 8px;
  margin-bottom: 8px;
}

/**
 * Header
 */
.job-header {
  display: flex;
  align-items: center;
  gap: 0.75rem;
  padding: 0.75rem 1rem;
  user-select: none;
  border-radius: 0.375rem;
  width: 100%;
  background-color: #94c1ee;
  min-width: 0;
  /* 🔒 Flex-Children respektieren diese Breite */
}

.job-header.edit-mode {
  background-color: #94c1ee;
  justify-content: flex-end;
}

.header-view {
  display: flex;
  align-items: center;
  gap: 0.75rem;
  flex: 1;
  cursor: pointer;
}

.header-edit {
  width: 100%;
}

.header-edit .form-actions {
  display: flex;
  gap: 0.5rem;
  justify-content: flex-end;
}

.toggle-btn {
  background: none;
  border: none;
  color: #6c757d;
  font-size: 0.875rem;
  cursor: pointer;
  padding: 0;
  min-width: 1.5rem;
  text-align: center;
  transition: color 0.2s;
  align-self: flex-start;
}

.toggle-btn:hover {
  color: #495057;
}

/**
 * Summary
 */
.job-summary {
  flex: 1;
  display: flex;
  flex-direction: column;
  gap: 0.5rem;
}

/**
 * Summary Text - erste Zeile von text-Feld
 * Max 2 Zeilen, overflow hidden (kein "..."), Text wird abgeschnitten
 */
.job-summary-text {
  margin: 0;
  padding: 0;
  font-weight: 500;
  color: #212529;
  font-size: 0.95rem;
  line-height: 1.4;
  
  /* Max 2 Zeilen */
  display: -webkit-box;
  -webkit-line-clamp: 2;
  line-clamp: 2;
  -webkit-box-orient: vertical;
  overflow: hidden;
}

/**
 * Meta Information (Datum, Quelle, Status)
 * Nur im collapsed state sichtbar
 */
.job-text {
  display: flex;
  align-items: center;
  gap: 0.75rem;
  font-size: 0.85rem;
  color: #6c757d;
  flex-wrap: wrap;
}

.meta-part {
  display: inline-flex;
  align-items: center;
  gap: 0.25rem;
}

.meta-part::after {
  content: '·';
  margin-left: 0.75rem;
  color: #bbb;
}

.meta-part:last-child::after {
  content: '';
  margin-left: 0;
}

/**
 * Job Badges Section
 */
.job-badges-section {
  display: flex;
  flex-direction: column;
  gap: 0.5rem;
  flex-shrink: 0;
}

.job-header-filter-actions {
  display: flex;
  flex-direction: column;
  gap: 0.5rem;
  flex-shrink: 0;
}

.job-header-filter-btn {
  min-width: 6.9rem;
  height: 1.6rem;
  padding: 0 0.5rem;
  display: inline-flex;
  align-items: center;
  justify-content: flex-start;
  background-color: #94c1ee;
  color: #17344f;
  border: 1px solid #94c1ee;
  line-height: 1;
  white-space: nowrap;
}

.job-header-filter-btn:hover:not(:disabled) {
  background-color: #86b6e5;
  color: #17344f;
  border-color: #86b6e5;
}

.address-badge,
.communications-badge {
  cursor: pointer;
  display: inline-flex;
  align-items: center;
  gap: 0.25rem;
  transition: background-color 0.2s, transform 0.2s;
  min-height: 1.6rem;
}

.address-badge:hover,
.communications-badge:hover {
  background-color: #e9ecef !important;
  transform: scale(1.05);
}

.address-badge .toggle-icon,
.communications-badge .toggle-icon {
  font-size: 0.7rem;
  transition: transform 0.2s;
  display: inline-block;
}

.address-badge.expanded .toggle-icon,
.communications-badge.expanded .toggle-icon {
  transform: rotate(180deg);
}

/**
 * Actions (nur wenn expandiert)
 */
.job-actions {
  display: flex;
  gap: 0.25rem;
}

/**
 * Details View
 */
.job-details {
  padding: 1.5rem;
  background-color: rgba(187, 208, 231, 0.671);
  border-top: 0px solid #dee2e6;
  border-radius: 0.375rem;
  width: 100%;
  min-width: 0;
  /* 🔒 Flex-Children respektieren diese Breite */
}

/**
 * Details Header: Status, Meta
 */
.job-details-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 1rem;
  flex-wrap: wrap;
  margin-bottom: 1.5rem;
}

.job-meta {
  display: flex;
  align-items: center;
  gap: 1rem;
  flex-wrap: wrap;
}

/* Status Badge mit Farben je nach Status */
.status-badge {
  display: inline-block;
  padding: 0.35rem 0.75rem;
  border-radius: 0.25rem;
  font-weight: 600;
  font-size: 0.85rem;
  text-transform: uppercase;
  letter-spacing: 0.5px;
}

.status-applied {
  background-color: #cfe2ff;
  color: #084298;
  border: 1px solid #b6d4fe;
}

.status-interview {
  background-color: #fff3cd;
  color: #664d03;
  border: 1px solid #ffecb5;
}

.status-rejected {
  background-color: #f8d7da;
  color: #842029;
  border: 1px solid #f5c2c7;
}

.status-offer {
  background-color: #d1e7dd;
  color: #0f5132;
  border: 1px solid #badbcc;
}

/* Default Status für unbekannte Status (z.B. NACHGEFRAGT) */
.status-default {
  background-color: #e2e3e5;
  color: #383d41;
  border: 1px solid #d3d6d8;
}

/* Meta Info: Quelle, Datum, Link */
.meta-info {
  display: flex;
  align-items: center;
  gap: 0.75rem;
  font-size: 0.9rem;
  color: #6c757d;
}

.meta-source {
  font-weight: 500;
}

.meta-date {
  font-size: 0.85rem;
}

.meta-link a {
  color: #0d6efd;
  text-decoration: none;
}

.meta-link a:hover {
  text-decoration: underline;
}

/**
 * Details Content: Beschreibung, Features
 */
.job-details-content {
  margin-bottom: 1.5rem;
}

.detail-box {
  background-color: #f8f9fa;
  padding: 0.875rem;
  border-radius: 0.375rem;
  margin-bottom: 0.75rem;
  border-left: 3px solid #0d6efd;
  line-height: 1.5;
  color: #212529;
}

.detail-box:last-child {
  margin-bottom: 0;
}

.detail-box strong {
  color: #495057;
  display: block;
  margin-bottom: 0.25rem;
  font-weight: 600;
}

/**
 * Fieldsets für Kontakt & Arbeitsplatz
 */
.details-fieldset {
  border: 1px solid #80a5cc;
  border-radius: 0.375rem;
  padding: 1rem;
  background-color: rgb(181, 208, 235);
  margin-bottom: 1rem;
}

.details-fieldset:last-of-type {
  margin-bottom: 0;
}

.details-fieldset legend {
  font-weight: 700;
  color: #212529;
  padding: 0 0.5rem;
  margin-bottom: 0.75rem;
  font-size: 0.95rem;
}

.fieldset-content {
  display: flex;
  flex-direction: column;
  gap: 0.75rem;
}

.fieldset-content .detail-row {
  margin-bottom: 0;
  gap: 0.5rem;
  align-items: flex-start;
}

.fieldset-content .detail-label {
  min-width: auto;
  flex-shrink: 0;
  font-weight: 600;
  color: #495057;
}

.fieldset-content .detail-row {
  align-items: flex-start;
}

.fieldset-content .detail-value {
  flex: 1;
  text-align: left;
}

/**
 * Generic Detail Rows
 */
.detail-row {
  display: flex;
  gap: 1rem;
  margin-bottom: 0.75rem;
}

.detail-label {
  font-weight: 600;
  color: #495057;
  min-width: 150px;
  flex-shrink: 0;
}

.detail-value {
  color: #212529;
  flex: 1;
  word-break: break-word;
}

.detail-value a {
  color: #0d6efd;
  text-decoration: none;
}

.detail-value a:hover {
  text-decoration: underline;
}

.text-muted {
  color: #6c757d;
  font-size: 0.9rem;
}

.ms-2 {
  margin-left: 0.5rem;
}

.detail-section {
  margin-top: 1.5rem;
  padding-top: 1rem;
  border-top: 1px solid #dee2e6;
}

.section-title {
  font-weight: 700;
  color: #212529;
  margin-bottom: 0.75rem;
  font-size: 0.95rem;
}

/**
 * Form Styling
 */
.job-form {
  padding: 1.5rem;
  background-color: rgba(187, 208, 231, 0.671);
  border-top: 1px solid #dee2e6;
  border-radius: 0.375rem;
}

.job-form-top-fields {
  display: flex;
  flex-direction: column;
  gap: 1rem;
  margin-bottom: 1.25rem;
}

.form-container {
  display: grid;
  grid-template-columns: 1fr;
  gap: 1.25rem;
}

/* Responsive Grid: 2 Spalten bei breiterem Viewport */
/* 🔴 320px: Mobile Small - 1 Spalte */
@media (max-width: 320px) {
  .form-container {
    grid-template-columns: 1fr;
    gap: 0.75rem;
  }
}

/* 🟠 480px: Mobile Large - 1 Spalte */
@media (max-width: 480px) {
  .form-container {
    grid-template-columns: 1fr;
    gap: 1rem;
  }
}

/* 🟡 768px: Tablet - 1 Spalte */
@media (max-width: 768px) {
  .form-container {
    grid-template-columns: 1fr;
  }
}

/* 🟢 1024px-1365px: Tablet Landscape - 2 Spalten */
@media (min-width: 769px) and (max-width: 1365px) {
  .form-container {
    grid-template-columns: 1fr 1fr;
  }
}

/* 🔵 1366px+: Laptop & Desktop - 2 Spalten */
@media (min-width: 1366px) {
  .form-container {
    grid-template-columns: 1fr 1fr;
  }
}

/**
 * Form Row - bei schmal vertikal, bei breit horizontal (Label links, Input rechts)
 */
.form-row {
  display: flex;
  flex-direction: column;
  gap: 0.25rem;
}

/* 🟢 1024px+: Label und Input nebeneinander */
@media (min-width: 1024px) {
  .form-row {
    flex-direction: row;
    align-items: center;
    gap: 0.75rem;
  }

  .form-row .form-label {
    flex: 0 0 25px;
    margin-bottom: 0;
  }

  .form-row .form-control {
    flex: 1;
  }
}

/**
 * Fullwidth Form Row - für Beschreibung und Features
 * Immer vertikal (Label oben, Textarea unten)
 * Nimmt beide Spalten bei breit ein
 */
.form-row--fullwidth {
  display: flex;
  flex-direction: column;
  gap: 0.25rem;
}

/* 🟢 1024px+: Fullwidth spans 2 columns */
@media (min-width: 1024px) {
  .form-row--fullwidth {
    grid-column: 1 / -1;
    flex-direction: column;
  }
}

.form-label {
  font-weight: 600;
  color: #495057;
  font-size: 0.95rem;
}

.form-label::after {
  content: '';
}

.form-control,
.form-check-input {
  padding: 0.5rem 0.75rem;
  border: 1px solid #dee2e6;
  border-radius: 0.375rem;
  font-size: 0.95rem;
  font-family: inherit;
  transition: border-color 0.2s;
}

.form-control:focus,
.form-check-input:focus {
  outline: none;
  background-color: #fff;
  border-color: #8f3b3b;
  box-shadow: 0 0 0 0.2rem rgba(143, 59, 59, 0.25);
}

textarea.form-control {
  resize: vertical !important;
  min-height: 80px;
  font-family: monospace;
}

.job-textarea {
  display: block;
  width: 100%;
  padding: 0.375rem 0.75rem;
  font-size: 1rem;
  font-weight: 400;
  line-height: 1.5;
  color: #212529;
  background-color: #fff;
  border: 1px solid #ced4da;
  border-radius: 0.375rem;
  transition: border-color 0.15s ease-in-out, box-shadow 0.15s ease-in-out;
  resize: vertical;
  min-height: 80px;
}

.job-textarea:focus {
  outline: none;
  background-color: #fff;
  border-color: #8f3b3b;
  box-shadow: 0 0 0 0.25rem rgba(143, 59, 59, 0.25);
}

.form-section {
  border: 1px solid #dee2e6;
  border-radius: 0.375rem;
  padding: 1rem;
  background-color: #f8f9fa;
}

.form-section legend {
  font-weight: 600;
  color: #212529;
  padding: 0 0.5rem;
  margin-bottom: 0.75rem;
}

.form-section-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 0.75rem;
  margin-bottom: 0.75rem;
  width: 100%;
  padding: 0 0.5rem;
}

.form-section .form-row {
  margin-bottom: 1rem;
}

.form-section .form-row:last-child {
  margin-bottom: 0;
}

/**
 * Buttons
 */
.btn {
  padding: 0.375rem 0.75rem;
  border: 1px solid transparent;
  border-radius: 0.375rem;
  font-size: 0.875rem;
  font-weight: 500;
  cursor: pointer;
  transition: all 0.2s;
  white-space: nowrap;
}

.btn-sm {
  padding: 0.25rem 0.5rem;
  font-size: 0.75rem;
}

.btn:disabled {
  opacity: 0.65;
  cursor: not-allowed;
}

.btn-success {
  background-color: #198754;
  color: #fff;
  border: 1px solid #000;
  display: inline-flex;
  align-items: center;
}

.btn-success:hover:not(:disabled) {
  background-color: #157347;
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

.btn-warning {
  background-color: #ffc107;
  color: #000;
  border-color: #ffc107;
}

.btn-warning:hover:not(:disabled) {
  background-color: #ffb800;
  border-color: #ffb800;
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

.btn-secondary {
  background-color: #2f6fd1;
  color: #fff;
  border: 1px solid #dee2e6;
}

.btn-secondary:hover:not(:disabled) {
  background-color: #255bb0;
  border-color: #dee2e6;
}

.form-section-copy-btn {
  background-color: #595f66;
  color: #fff;
  border-color: #6c757d;
}

.form-section-copy-btn:hover:not(:disabled) {
  background-color: #50565d;
  color: #fff;
  border-color: #6c757d;
}

/**
 * Modal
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
  background-color: #fff;
  border-radius: 0.5rem;
  max-width: 500px;
  width: 90%;
  box-shadow: 0 0.5rem 1rem rgba(0, 0, 0, 0.15);
}

.modal-content {
  padding: 1.5rem;
}

.discard-modal-content {
  background-color: #f7f4ee;
}

.modal-title {
  font-size: 1.25rem;
  font-weight: 600;
  margin: 0 0 1rem 0;
  color: #212529;
}

.modal-actions {
  display: flex;
  gap: 0.75rem;
  justify-content: flex-end;
  margin-top: 1.5rem;
}

/**
 * Alert
 */
.alert {
  padding: 0.75rem 1rem;
  border-radius: 0.375rem;
  margin-bottom: 1rem;
}

.alert-danger {
  background-color: #f8d7da;
  color: #842029;
  border: 1px solid #f5c2c7;
}
</style>
