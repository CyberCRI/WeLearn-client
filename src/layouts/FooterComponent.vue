<script setup lang="ts">
import { useAuth } from '@/features/user/composables/useAuth';
import { useFeatureFlipStore } from '@/stores/featureFlip';

const { isAuthenticated } = useAuth();
const isAnalyticsEnabled = useFeatureFlipStore().isFeatureEnabled('analytics');
</script>

<template>
  <div class="footer-wrapper">
    <div>
      <a class="contact" href="mailto:welearn@learningplanetinstitute.org">{{ $t('contactUs') }}</a>
    </div>
    <div>
      <router-link class="terms" to="/terms">
        <span class="item-name">{{ $t('terms') }}</span>
      </router-link>
    </div>
    <!-- logged-in users find their choices in their profile -->
    <div v-if="isAnalyticsEnabled && !isAuthenticated">
      <router-link class="consent-settings" to="/mes-choix" data-testid="consent-settings">
        {{ $t('consent.settings') }}
      </router-link>
    </div>
  </div>
</template>

<style scoped>
.footer-wrapper {
  padding: 0 5rem;
  padding-right: 1.7rem;
  display: flex;
  justify-content: flex-end;
  color: var(--neutral-70);
  font-size: 0.9rem;
}

a {
  all: unset;
  cursor: pointer;
}

.footer-wrapper > div:not(:last-child) a {
  margin-right: 1rem;
  padding-right: 1rem;
  border-right: 1px solid var(--neutral-70);
}

a:hover {
  text-decoration: underline;
}

@media (max-width: 767px) {
  .footer-wrapper {
    padding: 0 1rem;
    justify-content: center;
    font-size: 0.8rem;
  }

  .footer-wrapper > div:not(:last-child) a {
    margin-right: 0.5rem;
    padding-right: 0.5rem;
  }
}
</style>
