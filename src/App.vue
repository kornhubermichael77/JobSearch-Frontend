<script setup>
// App.vue ist jetzt nur noch ein Wrapper für den Router
// Der Router rendert die verschiedenen Views (LoginView, DashboardView)
import NotificationContainer from '@/components/NotificationContainer.vue';
</script>

<template>
  <!-- Globale Notification Container (fixed position, top-right) -->
  <NotificationContainer />

  <!-- RouterView: rendert aktuelle Route Component -->
  <RouterView />
</template>

<style scoped>
/* Globale Styles sind in style.css */
</style>
