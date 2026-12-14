<script setup lang="ts">
import { ref } from 'vue';
import { track } from '@/utils/analytics';
import PlayIcon from '@/components/icons/PlayIcon.vue';

const props = defineProps<{ videoId: string; title: string; poster?: string }>();

// youtube is only contacted once the visitor asks for the video, not on page load
const isLoaded = ref(false);

const handlePlay = () => {
  isLoaded.value = true;
  track('Video Played', { videoId: props.videoId });
};
</script>

<template>
  <figure class="youtube-embed">
    <div class="frame">
      <!-- ponytail: the site sends Referrer-Policy: no-referrer, and the youtube player refuses
           to play without a referrer (error 153), so this iframe sends the origin only -->
      <iframe
        v-if="isLoaded"
        :src="`https://www.youtube-nocookie.com/embed/${videoId}?autoplay=1&rel=0`"
        :title="title"
        allow="autoplay; fullscreen"
        allowfullscreen
        referrerpolicy="strict-origin-when-cross-origin"
      />
      <button
        v-else
        type="button"
        class="poster"
        :aria-label="`${$t('video.play')}: ${title}`"
        @click="handlePlay"
      >
        <img v-if="poster" :src="poster" alt="" />
        <span class="play" aria-hidden="true"><PlayIcon /></span>
      </button>
    </div>
    <figcaption class="notice">{{ $t('video.notice') }}</figcaption>
  </figure>
</template>

<style scoped>
.frame {
  position: relative;
  aspect-ratio: 16 / 9;
  border: 1px solid var(--neutral-20);
  border-radius: 12px;
  overflow: hidden;
  background: var(--primary-lighter);
}

.frame iframe,
.poster {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  border: 0;
}

.poster {
  display: grid;
  /* low, so a title card's text stays readable */
  place-items: end center;
  padding: 0 0 10%;
  background: transparent;
  cursor: pointer;
}

.poster img {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  object-fit: cover;
}

.play {
  position: relative;
  display: grid;
  place-items: center;
  width: 4rem;
  height: 4rem;
  border-radius: 50%;
  background: var(--primary-dark);
  color: var(--neutral-0);
  box-shadow: 0 2px 8px rgb(0 0 0 / 20%);
  transition: transform 0.15s;
}

.play :deep(svg) {
  width: 1.5rem;
  height: 1.5rem;
  margin-left: 0.2rem;
}

.poster:hover .play,
.poster:focus-visible .play {
  transform: scale(1.08);
}

.notice {
  margin-top: 0.5rem;
  font-size: 0.85rem;
  color: var(--neutral-70);
}
</style>
