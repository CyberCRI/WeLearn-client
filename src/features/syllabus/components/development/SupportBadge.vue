<script setup lang="ts">
import { computed } from 'vue';
import GenericPillComponent from '@/components/GenericPillComponent.vue';
import { changeSupport } from '@/features/syllabus/utils/connections';
import type { AdaptationProposal } from '@/types';

// how well a proposed change is supported, as one coloured pill next to its title; the reason
// is in "Sources and evidence" (ChangeEvidence). not supported stays neutral
const TONES = { strong: 'primary', partial: 'warning', unchecked: 'warning' } as const;

const props = defineProps<{ proposal: AdaptationProposal }>();
const support = computed(() => changeSupport(props.proposal));
</script>

<template>
  <GenericPillComponent
    :content="$t(support.head)"
    :tone="TONES[support.level as keyof typeof TONES]"
    isFull
    role="status"
    :data-testid="`support-${proposal.support}`"
  />
</template>
