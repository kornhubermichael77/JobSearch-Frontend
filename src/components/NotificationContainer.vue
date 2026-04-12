<template>
  <!-- Notification Container - Fixed im oberen rechten Bereich -->
  <div class="notification-container">
    <transition-group name="notification" tag="div">
      <div
        v-for="notification in notificationState.items"
        :key="notification.id"
        :class="['alert', `alert-${getAlertClass(notification.type)}`, 'notification-item']"
        role="alert"
      >
        <span class="notification-icon">{{ getIcon(notification.type) }}</span>
        <span class="notification-message">{{ notification.message }}</span>
        <button 
          type="button" 
          class="btn-close" 
          @click="removeNotification(notification.id)"
          aria-label="Close"
        ></button>
      </div>
    </transition-group>
  </div>
</template>

<script setup>
import { useNotification } from '@/composables/useNotification.js';

const { notificationState, removeNotification } = useNotification();

/**
 * Bestimme Bootstrap Alert-Klasse basierend auf Type
 */
const getAlertClass = (type) => {
  const map = {
    success: 'success',
    warning: 'warning',
    error: 'danger',
    info: 'info',
  };
  return map[type] || 'info';
};

/**
 * Emoji-Icons für verschiedene Notification Types
 */
const getIcon = (type) => {
  const icons = {
    success: '✅',
    warning: '⚠️',
    error: '❌',
    info: 'ℹ️',
  };
  return icons[type] || '•';
};
</script>

<style scoped>
.notification-container {
  position: fixed;
  top: 20px;
  right: 20px;
  z-index: 9999;
  max-width: 400px;
  pointer-events: none;  /* Notifications erlauben Events durchzulassen */
}

.notification-item {
  margin-bottom: 10px;
  pointer-events: all;  /* Aber selbst sind sie interaktiv */
  display: flex;
  align-items: center;
  gap: 10px;
  box-shadow: 0 2px 8px rgba(0, 0, 0, 0.15);
  animation: slideIn 0.3s ease-out;
}

.notification-icon {
  flex-shrink: 0;
  font-size: 1.2rem;
}

.notification-message {
  flex-grow: 1;
  word-break: break-word;
}

.btn-close {
  flex-shrink: 0;
  opacity: 0.7;
  transition: opacity 0.2s;
}

.btn-close:hover {
  opacity: 1;
}

/**
 * Animations
 */
@keyframes slideIn {
  from {
    transform: translateX(400px);
    opacity: 0;
  }
  to {
    transform: translateX(0);
    opacity: 1;
  }
}

.notification-enter-active,
.notification-leave-active {
  transition: all 0.3s ease;
}

.notification-enter-from {
  transform: translateX(400px);
  opacity: 0;
}

.notification-leave-to {
  transform: translateX(400px);
  opacity: 0;
}
</style>
