<script setup lang="ts">
import CloseButton from '@/components/CloseButton.vue';

defineProps({
  title: {
    type: String,
    required: true
  },
  description: {
    type: String,
    required: false
  },
  level: {
    type: String,
    default: 'info'
  },
  // h1 by default for existing usages; pages that already have an h1 pass h2
  headingTag: {
    type: String,
    default: 'h1'
  },
  // an app-wide message (App.vue): fixed at the bottom of the screen
  isFloating: {
    type: Boolean,
    default: false
  },
  // a close button, which emits close
  isClosable: {
    type: Boolean,
    default: false
  }
});
const emit = defineEmits<{ close: [] }>();
</script>
<template>
  <div class="toaster" :class="[level, { 'is-floating': isFloating, 'is-closable': isClosable }]">
    <component :is="headingTag" class="header">{{ title }}</component>
    <p v-if="description" class="body">{{ description }}</p>
    <slot></slot>
    <CloseButton v-if="isClosable" class="close" @click="emit('close')" />
  </div>
</template>
<style scoped>
.toaster {
  border: 1px solid var(--neutral-20);
  border-radius: 0.25rem;
  padding: 0.5rem;
}

.toaster.info {
  background-color: var(--info-10);
  border-color: var(--info-20);
  color: var(--info-100);
}

.toaster.warning {
  background-color: var(--warning-10);
  border-color: var(--warning-20);
  color: var(--warning-100);
}

.toaster.error {
  background-color: var(--error-10);
  border-color: var(--error-20);
  color: var(--error-100);
}

.header {
  width: 100%;
  border-bottom: var(--neutral-20) 1px solid;
}

.body {
  width: 100%;
  padding: 1rem 0;
}

.toaster.is-floating {
  position: fixed;
  bottom: 1rem;
  left: 50%;
  transform: translateX(-50%);
  z-index: 40;
  width: min(32rem, calc(100% - 2rem));
}

.toaster.is-closable {
  position: relative;
  padding-right: 3rem;
}

.toaster.is-floating.is-closable {
  position: fixed;
}

.close {
  position: absolute;
  top: 0.5rem;
  right: 0.5rem;
}
</style>
