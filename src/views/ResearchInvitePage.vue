<script setup lang="ts">
import { onMounted, watch } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import ButtonComponent from '@/components/ButtonComponent.vue';
import LoadingComponent from '@/components/LoadingComponent.vue';
import ToasterComponent from '@/components/ToasterComponent.vue';
import { useAuthStore } from '@/features/user/stores/auth';
import { useResearchInviteStore } from '@/features/user/stores/researchInvite';

// the invitation link of a research study: the code is kept until the participant answers the
// research consent, which App.vue asks once they are logged in
const route = useRoute();
const router = useRouter();
const authStore = useAuthStore();
const researchInvite = useResearchInviteStore();

researchInvite.keep(String(route.params.code));

// answered, or nothing to answer: the app as usual (an ended study says so in a toast)
watch(
  () => researchInvite.status,
  (status) => {
    if (status === 'done' || status === 'ended') router.replace('/');
  },
  { immediate: true }
);

onMounted(() => researchInvite.check());

// a study with one identity provider: keycloak sends straight to it
const login = () => {
  const providers = researchInvite.invite?.identity_providers ?? [];
  authStore.login(window.location.href, providers.length === 1 ? providers[0] : undefined);
};

// logging in through the study's provider over another login could link the two accounts in
// keycloak: log out first, back to this page
const logout = () => authStore.logout({ redirectUri: window.location.href });
</script>

<template>
  <div class="research-invite py-6" data-testid="research-invite">
    <h1 class="title is-size-3 is-size-4-mobile">{{ $t('researchInvite.page.title') }}</h1>
    <p v-if="researchInvite.invite?.label" class="subtitle is-size-6">
      {{ $t('researchInvite.page.group', { label: researchInvite.invite.label }) }}
    </p>

    <template v-if="researchInvite.status === 'loginNeeded'">
      <p class="mb-5">{{ $t('researchInvite.page.intro') }}</p>
      <ButtonComponent color="primary" data-testid="research-invite-login" @click="login">
        {{ $t('researchInvite.page.login') }}
      </ButtonComponent>
    </template>

    <template v-else-if="researchInvite.status === 'wrongProvider'">
      <p class="mb-5" data-testid="research-invite-wrong-provider">
        {{ $t('researchInvite.page.wrongProvider') }}
      </p>
      <ButtonComponent color="primary" data-testid="research-invite-logout" @click="logout">
        {{ $t('researchInvite.page.logout') }}
      </ButtonComponent>
    </template>

    <p v-else-if="researchInvite.status === 'asking'">{{ $t('researchInvite.page.asking') }}</p>

    <ToasterComponent
      v-else-if="researchInvite.status === 'error'"
      level="error"
      headingTag="h2"
      :title="$t('researchInvite.page.error')"
      data-testid="research-invite-error"
    >
      <ButtonComponent
        class="mt-3"
        color="primary"
        data-testid="research-invite-retry"
        @click="researchInvite.check()"
      >
        {{ $t('researchInvite.page.retry') }}
      </ButtonComponent>
    </ToasterComponent>

    <LoadingComponent v-else :label="$t('researchInvite.page.checking')" />
  </div>
</template>

<style scoped>
.research-invite {
  width: 60%;
  max-width: 40rem;
  margin: auto;
}

@media (max-width: 767px) {
  .research-invite {
    width: 90%;
  }
}
</style>
