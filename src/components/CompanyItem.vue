<script setup>
/**
 * CompanyItem.vue - Eine einzelne Firma (Company/Arbeitgeber)
 * 
 * Features:
 * - View Mode: Anzeige aller Company-Felder
 * - Edit Mode: Inline Editing mit Save/Discard
 * - Create Mode: Leere Felder, wird aus DOM entfernt bei Discard
 * - Delete mit Bestätigung
 */

import { computed, ref } from 'vue';
import { companyApi } from '@/services/api.js';
import { createLogger } from '@/utils/logger.js';
import { PropValidators } from '@/utils/propValidators.js';
import { useForm } from '@/composables/useForm.js';
import { useEditorConflict } from '@/composables/useEditorConflict.js';  // 🔒 Single-edit: Blockieren wenn anderes Element editiert wird

const log = createLogger('[CompanyItem]');

const props = defineProps({
  company: {
    type: Object,
    default: null,  // null für create-mode
  },
  mode: {
    type: String,
    enum: ['view', 'edit', 'create'],
    default: 'view',
  },
  isExpanded: PropValidators.booleanOptional,
  jobCount: PropValidators.numberOptional,
  areAddressesExpanded: PropValidators.booleanOptional,
  areJobsExpanded: PropValidators.booleanOptional,
});

const emit = defineEmits(['update', 'delete', 'cancel', 'toggle', 'edit-request', 'toggle-addresses', 'toggle-jobs']);

/**
 * ============================================
 * FORM STATE MANAGEMENT via useForm Composable
 * ============================================
 */

const companyFields = ['name', 'summary', 'url', 'urlJobs', 'mail', 'mailPerson', 'tel', 'telPerson'];

const formRef = ref(null);
const form = useForm({
  initialMode: props.mode,
  initialData: props.company,
  fields: companyFields,
  scrollRef: formRef,
  
  // Validation callback
  validate: (data) => {
    const errors = [];
    if (!data.name || !data.name.trim()) {
      errors.push('Firmenname ist erforderlich');
    }
    return { isValid: errors.length === 0, errors };
  },

  // Save callback
  onSave: async (formData, currentMode) => {
      const payload = {
        name: formData.name.trim(),
        summary: formData.summary ? formData.summary.replace(/\r\n/g, '\n').replace(/\r/g, '\n').trim() : null,
        url: formData.url?.trim() || null,
        urlJobs: formData.urlJobs?.trim() || null,
        mail: formData.mail?.trim() || null,
        mailPerson: formData.mailPerson?.trim() || null,
      tel: formData.tel?.trim() || null,
      telPerson: formData.telPerson?.trim() || null,
    };

    let response;
    if (currentMode === 'create') {
      response = await companyApi.create(payload);
    } else {
      response = await companyApi.update(props.company.id, payload);
    }

    emit('update', response.data);
    log.debug('Company saved:', response.data);
  },

  // Cancel callback
  onCancel: (action) => {
    if (action === 'delete') {
      // CREATE mode: Remove from DOM
      emit('delete');
    } else {
      // EDIT mode: Close form
      emit('cancel');
    }
  },

  // Delete callback
  onDelete: async () => {
    // ⚠️ WICHTIG: Nicht hier löschen! Parent (HierarchicalDataTree) kümmert sich um den API-Delete
    // CompanyItem emitted nur das Event, damit Parent die volle Kontrolle hat (optimistic delete, rollback, etc.)
    emit('delete', props.company.id);
    log.debug('Company deleted (event emitted):', props.company.id);
  },
});

// Computed: Update form mode when props.mode changes
const isEditMode = computed(() => form.isEditMode.value);

const normalizedSummary = computed(() => {
  return props.company?.summary
    ? props.company.summary.replace(/\r\n/g, '\n').replace(/\r/g, '\n')
    : '';
});

const collapsedSummary = computed(() => {
  if (!normalizedSummary.value) return '';

  const firstEmptyLineIndex = normalizedSummary.value.indexOf('\n\n');
  if (firstEmptyLineIndex === -1) {
    return normalizedSummary.value;
  }

  return `${normalizedSummary.value.slice(0, firstEmptyLineIndex)} (...)`;
});
</script>

<template>
  <div ref="formRef" class="company-item-editor" :class="`company-item--${mode}`">
    <!-- View Mode: Company Header (aus HierarchicalDataTree verschoben) -->
    <div v-if="mode === 'view' && props.company" class="company-header" :class="{ expanded: isExpanded }" @click="$emit('toggle')">
      <!-- LEFT: Toggle Button + Actions (nur Actions im expanded) -->
      <div class="company-header-left">
          <button
            class="toggle-btn"
            :aria-expanded="isExpanded"
            @click.stop="$emit('toggle')"
            title="Expand/Collapse"
          >
            {{ isExpanded ? '▼' : '▶' }}
          </button>

          <!-- Action Buttons (nur im expanded) -->
          <div v-if="isExpanded" class="company-actions" @click.stop>
              <button 
                class="btn btn-sm btn-outline-primary company-edit-btn" 
                title="Bearbeiten"
              @click="$emit('edit-request')"
            >
              ✏️
            </button>
          <button 
            class="btn btn-sm btn-danger" 
            title="Löschen"
            @click="form.requestDelete()"
          >
            🗑️
          </button>
        </div>
      </div>

      <!-- MIDDLE: Company Info (Name, Summary, URLs, Personen) -->
      <div class="company-info flex-grow-1">
        <h4 class="company-name">{{ company.name }}</h4>
        
        <!-- Summary -->
        <h5
          v-if="company.summary"
          class="company-summary"
          :class="isExpanded ? 'company-summary--expanded' : 'company-summary--collapsed'"
        >
          {{ isExpanded ? normalizedSummary : collapsedSummary }}
        </h5>

        <!-- Expandierte Details: URLs und Personen -->
        <div v-if="isExpanded" class="company-details">
          <!-- URLs -->
          <div v-if="company.url || company.urlJobs" class="company-links">
            <a v-if="company.url" :href="company.url" target="_blank">
              {{ company.url }}
            </a>
            <a v-if="company.urlJobs" :href="company.urlJobs" target="_blank" class="ms-2">
              (Jobs)
            </a>
          </div>

          <!-- Tel Person -->
          <div v-if="company.telPerson || company.tel" class="company-person">
            <strong>   Ansprechperson (Tel):</strong>
            <span v-if="company.telPerson">{{ company.telPerson }}</span>
            <span v-if="company.tel" class="ms-2">
              <a :href="`tel:${company.tel}`">{{ company.tel }}</a>
            </span>
          </div>

          <!-- Mail Person -->
          <div v-if="company.mailPerson || company.mail" class="company-person">
            <strong>   Ansprechperson (Mail):</strong>
            <span v-if="company.mailPerson">{{ company.mailPerson }}</span>
            <span v-if="company.mail" class="ms-2">
              <a :href="`mailto:${company.mail}`">{{ company.mail }}</a>
            </span>
          </div>
        </div>
      </div>

      <!-- RIGHT: Badges + Toggles -->
      <div class="company-badges-section">
        <!-- Address Toggle Badge (immer sichtbar im View-Mode) -->
          <span
            v-if="mode === 'view'"
            :class="['badge', 'bg-light', 'text-dark', 'address-badge', { 'expanded': areAddressesExpanded }]"
            @click.stop="emit('toggle-addresses')"
            title="Klick zum Adressen ein-/ausblenden"
          >
            📍 {{ company.addresses?.length || 0 }} <span class="toggle-icon">▼</span>
          </span>

        <!-- Jobs Toggle Badge (immer sichtbar im View-Mode) -->
          <span
            v-if="mode === 'view'"
            :class="['badge', 'bg-light', 'text-dark', 'job-badge', { 'expanded': areJobsExpanded }]"
            @click.stop="emit('toggle-jobs')"
            title="Klick zum Jobs ein-/ausblenden"
          >
            💼 {{ jobCount }} <span class="toggle-icon">▼</span>
          </span>
      </div>
    </div>

    <!-- Edit/Create Mode Form -->
    <div v-if="mode === 'edit' || mode === 'create' || isEditMode" class="company-edit-form">
      <!-- Action Buttons (rechts oben) -->
      <div class="form-actions-top d-flex gap-2 justify-content-end mb-3">
          <button
            class="btn btn-success btn-sm"
            @click="form.save()"
            :disabled="form.isSaving.value"
            title="Änderungen speichern"
          >
            <span class="save-btn-icon">{{ form.isSaving.value ? '💾' : '💾' }}</span>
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

      <!-- Global Error Banner -->
      <div v-if="form.errorMessage.value" class="form-error-banner">
        {{ form.errorMessage.value }}
      </div>

      <!-- Form Fields -->
      <div class="form-group mb-3">
        <label for="company-name" class="form-label">Firmenname *</label>
        <input
          id="company-name"
          v-model="form.state.name"
          type="text"
          class="form-control"
          :class="{ 'is-error': form.hasFieldError('name') }"
          placeholder="z.B. Google, Apple, Microsoft"
          maxlength="100"
          required
        />
        <span v-if="form.getFieldError('name')" class="form-field-error">
          {{ form.getFieldError('name') }}
        </span>
      </div>

      <div class="form-group mb-3">
        <label for="company-summary" class="form-label">Zusammenfassung</label>
        <textarea
          id="company-summary"
          v-model="form.state.summary"
          class="form-control"
          :class="{ 'is-error': form.hasFieldError('summary') }"
          rows="2"
          placeholder="Kurze Beschreibung der Firma"
          maxlength="5000"
        ></textarea>
        <span v-if="form.getFieldError('summary')" class="form-field-error">
          {{ form.getFieldError('summary') }}
        </span>
      </div>

      <div class="form-group mb-3">
        <label for="company-url" class="form-label">Website-URL</label>
        <input
          id="company-url"
          v-model="form.state.url"
          type="url"
          class="form-control"
          placeholder="https://example.com"
          maxlength="500"
        />
      </div>

      <div class="form-group mb-3">
        <label for="company-jobs-url" class="form-label">Jobs-URL</label>
        <input
          id="company-jobs-url"
          v-model="form.state.urlJobs"
          type="url"
          class="form-control"
          placeholder="https://example.com/jobs"
          maxlength="500"
        />
      </div>

      <div class="form-group mb-3">
        <label for="company-mail" class="form-label">E-Mail</label>
        <input
          id="company-mail"
          v-model="form.state.mail"
          type="email"
          class="form-control"
          placeholder="contact@example.com"
          maxlength="150"
        />
      </div>

      <div class="form-group mb-3">
        <label for="company-mail-person" class="form-label">Ansprechperson (E-Mail)</label>
        <input
          id="company-mail-person"
          v-model="form.state.mailPerson"
          type="text"
          class="form-control"
          placeholder="z.B. Max Mustermann"
          maxlength="100"
        />
      </div>

      <div class="form-group mb-3">
        <label for="company-tel" class="form-label">Telefon</label>
        <input
          id="company-tel"
          v-model="form.state.tel"
          type="tel"
          class="form-control"
          placeholder="+49 123 456789"
          maxlength="25"
        />
      </div>

      <div class="form-group mb-3">
        <label for="company-tel-person" class="form-label">Ansprechperson (Telefon)</label>
        <input
          id="company-tel-person"
          v-model="form.state.telPerson"
          type="text"
          class="form-control"
          placeholder="z.B. Max Mustermann"
          maxlength="100"
        />
      </div>

    </div>

    <!-- Delete Confirmation Modal -->
    <div v-if="form.showDeleteConfirm.value" class="modal d-block" style="background: rgba(0, 0, 0, 0.5);">
      <div class="modal-dialog modal-dialog-centered">
        <div class="modal-content discard-modal-content">
          <div class="modal-header">
            <h5 class="modal-title">🗑️ Firma löschen?</h5>
            <button type="button" class="btn-close" @click="form.cancelDelete()"></button>
          </div>
          <div class="modal-body">
            <p>Soll die Firma <strong>{{ props.company.name }}</strong> wirklich gelöscht werden?</p>
            <p class="text-muted">⚠️ Diese Aktion kann nicht rückgängig gemacht werden.</p>
          </div>
          <div class="modal-footer">
            <button type="button" class="btn btn-secondary" @click="form.cancelDelete()">
              Abbrechen
            </button>
            <button
              type="button"
              class="btn btn-danger"
              @click="form.confirmDelete()"
              :disabled="form.isSaving.value"
            >
              {{ form.isSaving.value ? '⏳ Wird gelöscht...' : '🗑️ Ja, löschen' }}
            </button>
          </div>
        </div>
      </div>
    </div>

    <!-- Undo Confirmation Modal -->
    <div v-if="form.showUndoConfirm.value" class="modal d-block" style="background: rgba(0, 0, 0, 0.5);">
      <div class="modal-dialog modal-dialog-centered">
        <div class="modal-content">
          <div class="modal-header">
            <h5 class="modal-title">↶ Änderungen verwerfen?</h5>
            <button type="button" class="btn-close" @click="form.cancelUndo()"></button>
          </div>
          <div class="modal-body">
            <p>Sollen alle Änderungen verworfen werden?</p>
            <p v-if="form.mode.value === 'create'" class="text-muted">
              💡 Diese neue Firma wird aus der Liste entfernt.
            </p>
          </div>
          <div class="modal-footer">
            <button type="button" class="btn btn-secondary" @click="form.cancelUndo()">
              Abbrechen
            </button>
              <button
                type="button"
                class="btn btn-warning"
                @click="form.confirmUndo()"
              >
                ↶ Ja, verwerfen
              </button>
          </div>
        </div>
      </div>
    </div>
  </div>
</template>

<style scoped>
.company-item-editor {
  padding: 1rem;
  background: #f8f9fa;
  border: 1px solid #a5a4a4;
  border-radius: 0.375rem;
  margin-bottom: 0.5rem;
  background-color: #838282;
  background-image: url('../assets/textures/floating-cogs.svg');
}

.company-item--view {
  
}

/* ============================================
   VIEW MODE: Company Header Styling
   ============================================ */

.company-header {
  display: flex;
  align-items: center;
  gap: 1rem;
  padding: 1rem;
  cursor: pointer;
  flex-wrap: wrap;
  overflow: visible;
  width: 100%;
  min-width: 0;
  /* 🔒 Flex-Children respektieren diese Breite */
}

.company-header:hover {
}

/**
 * Expanded: Align items to top
 */
.company-header.expanded {
  align-items: flex-start;
}

/**
 * LEFT: Toggle + Actions (vertikal angeordnet)
 */
.company-header-left {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: flex-start;
  flex-shrink: 0;
  order: 1;
  align-self: flex-start;
}

.toggle-btn {
  background: none;
  border: none;
  color: currentColor;
  cursor: pointer;
  padding: 0;
  font-size: 1rem;
  min-width: 24px;
  text-align: center;
  transition: transform 0.2s;
}

.toggle-btn:hover {
  transform: scale(1.1);
}

/**
 * MIDDLE: Company Info (Name, Summary, URLs, Personen)
 */
.company-info {
  flex: 1;
  order: 2;
  min-width: 0;
}

.company-name {
  font-size: 1.1rem;
  font-weight: 600;
  margin: 0;
  margin-bottom: 0.25rem;
}

.company-summary {
  font-size: 0.95rem;
  font-weight: 500;
  margin: 0.25rem 0;
  color: rgba(255, 255, 255, 0.9);
  white-space: pre-wrap;
  line-height: 1.4;
}

.company-summary--collapsed {
  max-height: 9.8em;
  overflow: hidden;
}

.company-summary--expanded {
  max-height: none;
  overflow: visible;
}

.company-meta {
  display: flex;
  gap: 0.5rem;
  flex-wrap: wrap;
  margin-top: 0.25rem;
  margin-bottom: 0;
}

.company-meta .badge {
  font-size: 0.75rem;
  padding: 0.25rem 0.5rem;
}

/**
 * Expandierte Details
 */
.company-details {
  display: flex;
  flex-direction: column;
  gap: 0.5rem;
  margin-top: 0.75rem;
  padding-top: 0.75rem;
  border-top: 1px solid rgba(255, 255, 255, 0.3);
  width: 100%;
  min-width: 0;
  /* 🔒 Flex-Children respektieren diese Breite */
}

.company-links {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  font-size: 0.9rem;
}

.company-links a {
  color: rgba(255, 255, 255, 0.95);
  text-decoration: none;
  padding: 0.25rem 0.5rem;
  border-radius: 4px;
  transition: background 0.2s;
}

.company-links a:hover {
  background: rgba(255, 255, 255, 0.2);
  text-decoration: underline;
}

.company-person {
  font-size: 0.9rem;
  display: flex;
  align-items: baseline;
  gap: 0.5rem;
  flex-wrap: wrap;
}

.company-details .company-person:nth-child(2),
.company-details .company-person:nth-child(3) {
  padding-left: 8px;
}

.company-person strong {
  color: rgba(255, 255, 255, 0.95);
  white-space: nowrap;
}

.company-person a {
  color: rgba(255, 255, 255, 0.95);
  text-decoration: none;
  padding: 0.1rem 0.3rem;
  border-radius: 3px;
  transition: background 0.2s;
}

.company-person a:hover {
  background: rgba(255, 255, 255, 0.2);
  text-decoration: underline;
}

/**
 * RIGHT: Badges Section (Adressen Toggle + Jobs Badge)
 * ⭐ WICHTIG: Badges sollten IMMER sichtbar sein!
 */
.company-badges-section {
  display: flex;
  flex-direction: column;
  gap: 0.5rem;
  flex-shrink: 0;
  order: 3;
  min-width: max-content;
  align-self: flex-start;
}

.address-badge {
  cursor: pointer;
  display: inline-flex;
  align-items: center;
  gap: 0.25rem;
  transition: background-color 0.2s, transform 0.2s;
}

.address-badge:hover {
  background-color: #e9ecef !important;
  transform: scale(1.05);
}

.address-badge .toggle-icon {
  font-size: 0.7rem;
  transition: transform 0.2s;
  display: inline-block;
}

.address-badge.expanded .toggle-icon {
  transform: rotate(180deg);
}

.job-badge {
  cursor: pointer;
  display: inline-flex;
  align-items: center;
  gap: 0.25rem;
  transition: background-color 0.2s, transform 0.2s;
}

.job-badge:hover {
  background-color: #e9ecef !important;
  transform: scale(1.05);
}

.job-badge .toggle-icon {
  font-size: 0.7rem;
  transition: transform 0.2s;
  display: inline-block;
}

.job-badge.expanded .toggle-icon {
  transform: rotate(180deg);
}

/**
 * RIGHT: Badges (nur im collapsed, untereinander)
 */
.company-badges {
  display: flex;
  flex-direction: column;
  gap: 0.5rem;
  flex-shrink: 0;
}

.company-badges .badge {
  font-size: 0.8rem;
  padding: 0.35rem 0.6rem;
  white-space: nowrap;
}

/**
 * LEFT: Action Buttons (nur im expanded)
 */
.company-actions {
  display: flex;
  flex-direction: column;
  gap: 0.25rem;
}

.company-actions button {
  font-size: 0.85rem;
  padding: 0.3rem 0.4rem !important;
  min-width: 32px;
}

.company-edit-btn {
  background-color: #2f6fd1;
  border: 1px solid #dee2e6;
  color: #fff;
}

.company-edit-btn:hover:not(:disabled) {
  background-color: #255bb0;
  border-color: #dee2e6;
  color: #fff;
}

.company-actions .btn-danger {
  border: 1px solid #dee2e6;
}

/* ============================================
   EDIT/CREATE MODE: Form Styling
   ============================================ */

.company-edit-form {
  padding: 1.5rem;
  border-radius: 0.375rem;
}

.company-edit-form .form-control {
  background-color: #eceff3;
}

.company-edit-form .form-control:focus {
  background-color: #fff;
  border-color: #8f3b3b;
  box-shadow: 0 0 0 0.2rem rgba(143, 59, 59, 0.25);
}

.btn-success {
  display: inline-flex;
  align-items: center;
  border: 1px solid #000;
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

.company-edit-view {
  display: flex;
  gap: 1rem;
  align-items: flex-start;
}

.company-edit-buttons {
  display: flex;
  gap: 0.5rem;
  flex-shrink: 0;
}

.company-edit-display {
  flex: 1;
}

.company-edit-name {
  margin: 0 0 0.5rem 0;
  font-weight: 500;
}

.company-edit-summary {
  font-size: 0.9rem;
  color: #6c757d;
  margin-bottom: 0.5rem;
}

.company-edit-links {
  font-size: 0.9rem;
}

.company-edit-links a {
  color: #0d6efd;
  text-decoration: none;
  margin-right: 1rem;
}

.company-edit-links a:hover {
  text-decoration: underline;
}

.form-actions {
  margin-top: 1rem;
}

.modal {
  position: fixed;
  top: 0;
  left: 0;
  width: 100%;
  height: 100%;
  display: flex;
  align-items: center;
  justify-content: center;
  z-index: 1050;
}

.modal-dialog {
  width: 100%;
  margin: 0;
  max-width: 500px;
}

.modal-dialog-centered {
  display: flex;
  align-items: center;
  min-height: calc(100% - 1rem);
}

.modal-content {
  border-radius: 0.375rem;
  box-shadow: 0 4px 12px rgba(0, 0, 0, 0.15);
}

.discard-modal-content {
  background-color: #f7f4ee;
}

.modal-header {
  background-color: #f8f9fa;
  border-bottom: 1px solid #dee2e6;
  padding: 1rem;
  display: flex;
  justify-content: space-between;
  align-items: center;
}

.modal-title {
  margin: 0;
  font-weight: 600;
  font-size: 1.1rem;
}

.modal-body {
  padding: 1.5rem;
}

.modal-footer {
  background-color: #f8f9fa;
  border-top: 1px solid #dee2e6;
  padding: 1rem;
  display: flex;
  gap: 0.5rem;
  justify-content: flex-end;
}

/* === RESPONSIVE BREAKPOINTS ===
 * 320px: Mobile Small - ultra compact
 * 480px: Mobile Large - standard mobile
 * 768px: Tablet Portrait
 * 1024px: Tablet Landscape
 * 1366px: Laptop
 * 1920px: Desktop (default)
 */

/* 🔴 320px: Ultra-kleine Mobile */
@media (max-width: 320px) {
  .company-header {
    flex-direction: column;
    align-items: flex-start;
    gap: 0.25rem;
    padding: 0.5rem;
  }

  .company-header-left {
    width: 100%;
    flex-direction: row;
    justify-content: space-between;
    align-items: center;
    margin-bottom: 0.25rem;
  }

  .toggle-btn {
    order: 1;
  }

  .company-actions {
    order: 2;
    width: auto;
    flex-direction: row;
    gap: 0.1rem;
  }

  .company-info {
    order: 3;
    width: 100%;
  }

  .company-badges-section {
    order: 4;
    width: 100%;
  }

  .company-name {
    font-size: 0.85rem;
  }

  .company-summary {
    font-size: 0.8rem;
  }
}

/* 🟠 480px: Standard Mobile */
@media (max-width: 480px) {
  .company-header {
    flex-direction: column;
    align-items: flex-start;
    gap: 0.5rem;
    padding: 0.75rem;
  }

  .company-header-left {
    width: 100%;
    flex-direction: row;
    justify-content: space-between;
    align-items: center;
    margin-bottom: 0.5rem;
  }

  .toggle-btn {
    order: 1;
  }

  .company-actions {
    order: 2;
    width: auto;
    flex-direction: row;
  }

  .company-info {
    order: 3;
    width: 100%;
  }

  .company-badges {
    order: 4;
    width: 100%;
  }

  .company-name {
    font-size: 0.95rem;
  }
}

/* 🟡 768px: Tablet Portrait */
@media (max-width: 768px) {
  .company-header {
    gap: 0.5rem;
    padding: 0.75rem;
  }

  .company-name {
    font-size: 1rem;
  }

  .company-actions {
    width: 100%;
    justify-content: flex-end;
  }
}

/* 🟢 1024px-1365px: Tablet Landscape */
@media (min-width: 769px) and (max-width: 1365px) {
  .company-header {
    gap: 0.75rem;
    padding: 0.875rem;
  }

  .company-name {
    font-size: 1.05rem;
  }

  .company-details {
    gap: 0.4rem;
  }
}

/* 🔵 1366px+: Laptop & Desktop */
@media (min-width: 1366px) {
  .company-header {
    gap: 1rem;
    padding: 1rem;
  }

  .company-name {
    font-size: 1.1rem;
  }

  .company-details {
    gap: 0.5rem;
  }
}
</style>
