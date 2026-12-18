<script setup lang="ts">
import ToasterComponent from '@/components/ToasterComponent.vue';
import ButtonComponent from '@/components/ButtonComponent.vue';
import CloseIcon from '@/components/icons/CloseIcon.vue';

withDefaults(
  defineProps<{
    title: string;
    description?: string;
    level?: 'info' | 'warning' | 'error';
    closeTestId?: string;
  }>(),
  { level: 'info' }
);
const emit = defineEmits<{ close: [] }>();
</script>

<template>
  <!-- an app-wide message at the bottom of the screen, until it is closed (App.vue) -->
  <div class="closable-toast" :role="level === 'error' ? 'alert' : 'status'">
    <ToasterComponent :level="level" headingTag="h2" :title="title" :description="description">
      <ButtonComponent
        class="is-small close"
        :aria-label="$t('close')"
        :data-testid="closeTestId"
        @click="emit('close')"
      >
        <CloseIcon />
      </ButtonComponent>
    </ToasterComponent>
  </div>
</template>

<style scoped>
.closable-toast {
  position: fixed;
  bottom: 1rem;
  left: 50%;
  transform: translateX(-50%);
  z-index: 40;
  width: min(32rem, calc(100% - 2rem));
}

.closable-toast :deep(.toaster) {
  position: relative;
  padding-right: 3rem;
}

.close {
  position: absolute;
  top: 0.5rem;
  right: 0.5rem;
}
</style>
